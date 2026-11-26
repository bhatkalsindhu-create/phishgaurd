"""Blockchain status, anchoring, explorer records, and integrity verification endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import desc, func, or_, select
from sqlalchemy.orm import Session

from backend.app.api.deps import get_current_user
from backend.app.core.security import compute_canonical_record_hash, sha256_hex
from backend.app.database.session import get_db
from backend.app.models.tables import BlockchainRecord, Notification, Scan, User
from backend.app.schemas.dto import TamperDemoRequest
from backend.app.services.blockchain_service import BlockchainService


def _serialize_record(rec: BlockchainRecord, scan: Scan | None = None) -> dict:
    linked = scan or rec.scan
    return {
        "id": rec.id,
        "scanId": rec.scan_id,
        "scanIdHash": rec.scan_id_hash,
        "urlHash": rec.url_hash,
        "recordHash": rec.record_hash,
        "transactionHash": rec.transaction_hash,
        "blockNumber": rec.block_number,
        "chainId": rec.chain_id,
        "contractAddress": rec.contract_address,
        "status": rec.status,
        "gasUsed": rec.gas_used,
        "confirmationDuration": rec.confirmation_duration,
        "recordedAt": rec.recorded_at.isoformat(),
        "prediction": linked.prediction if linked else None,
        "riskScore": linked.risk_score if linked else None,
        "hostname": linked.hostname if linked else None,
        "modelVersion": linked.model_version if linked else None,
    }


def build_blockchain_router(blockchain_service: BlockchainService) -> APIRouter:
    router = APIRouter(prefix="/api/blockchain", tags=["Blockchain"])

    @router.get("/status")
    def get_status():
        return blockchain_service.get_status()

    @router.get("/stats")
    def get_stats(
        current_user: User = Depends(get_current_user),
        db: Session = Depends(get_db),
    ):
        status_info = blockchain_service.get_status()
        base_stmt = select(BlockchainRecord).join(Scan)
        if current_user.role != "admin":
            base_stmt = base_stmt.where(Scan.user_id == current_user.id)

        confirmed_count = (
            db.scalar(
                select(func.count())
                .select_from(base_stmt.where(BlockchainRecord.status == "confirmed").subquery())
            )
            or 0
        )
        avg_confirm = db.scalar(
            select(func.avg(BlockchainRecord.confirmation_duration))
            .join(Scan)
            .where(
                BlockchainRecord.status == "confirmed",
                *([] if current_user.role == "admin" else [Scan.user_id == current_user.id]),
            )
        )

        return {
            **status_info,
            "confirmedTransactionCount": int(confirmed_count),
            "averageConfirmationSeconds": round(float(avg_confirm), 4)
            if avg_confirm is not None
            else None,
        }

    @router.post("/record/{scan_id}")
    def record_scan(
        scan_id: str,
        current_user: User = Depends(get_current_user),
        db: Session = Depends(get_db),
    ):
        scan = db.get(Scan, scan_id)
        if not scan or (scan.user_id != current_user.id and current_user.role != "admin"):
            raise HTTPException(status_code=404, detail="Scan record not found.")

        existing = db.scalar(select(BlockchainRecord).where(BlockchainRecord.scan_id == scan_id))
        if existing and existing.status == "confirmed":
            return _serialize_record(existing, scan)

        try:
            bc_res = blockchain_service.record_scan(
                scan_id=scan.id,
                url_hash=scan.url_hash,
                prediction=scan.prediction,
                risk_score=scan.risk_score,
                model_version=scan.model_version,
                created_at_iso=scan.created_at.isoformat(),
            )
        except ValueError as exc:
            raise HTTPException(status_code=409, detail=str(exc)) from exc
        except ConnectionError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        except Exception as exc:  # noqa: BLE001
            raise HTTPException(status_code=502, detail=str(exc)) from exc

        if existing:
            existing.scan_id_hash = bc_res["scanIdHash"]
            existing.url_hash = bc_res["urlHash"]
            existing.record_hash = bc_res["recordHash"]
            existing.transaction_hash = bc_res["transactionHash"]
            existing.block_number = bc_res["blockNumber"]
            existing.chain_id = bc_res["chainId"]
            existing.contract_address = bc_res["contractAddress"]
            existing.status = bc_res["status"]
            existing.gas_used = bc_res["gasUsed"]
            existing.confirmation_duration = bc_res["confirmationDuration"]
            existing.recorded_at = bc_res["recordedAt"]
            existing.error_message = None
            rec = existing
        else:
            rec = BlockchainRecord(
                scan_id=scan.id,
                scan_id_hash=bc_res["scanIdHash"],
                url_hash=bc_res["urlHash"],
                record_hash=bc_res["recordHash"],
                transaction_hash=bc_res["transactionHash"],
                block_number=bc_res["blockNumber"],
                chain_id=bc_res["chainId"],
                contract_address=bc_res["contractAddress"],
                status=bc_res["status"],
                gas_used=bc_res["gasUsed"],
                confirmation_duration=bc_res["confirmationDuration"],
                recorded_at=bc_res["recordedAt"],
            )
            db.add(rec)

        db.add(
            Notification(
                user_id=scan.user_id,
                title="Blockchain Transaction Confirmed",
                message=f"Scan {scan.id} anchored in block #{bc_res['blockNumber']}.",
                type="success",
            )
        )
        db.commit()
        db.refresh(rec)
        return _serialize_record(rec, scan)

    @router.get("/records")
    def list_records(
        page: int = Query(1, ge=1),
        page_size: int = Query(10, ge=1, le=100),
        search: str | None = None,
        current_user: User = Depends(get_current_user),
        db: Session = Depends(get_db),
    ):
        stmt = select(BlockchainRecord).join(Scan)
        if current_user.role != "admin":
            stmt = stmt.where(Scan.user_id == current_user.id)
        if search:
            like = f"%{search.strip()}%"
            stmt = stmt.where(
                or_(
                    BlockchainRecord.transaction_hash.ilike(like),
                    BlockchainRecord.scan_id.ilike(like),
                    BlockchainRecord.scan_id_hash.ilike(like),
                    BlockchainRecord.url_hash.ilike(like),
                )
            )

        total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
        stmt = (
            stmt.order_by(desc(BlockchainRecord.recorded_at))
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        records = db.scalars(stmt).all()
        total_pages = max(1, (total + page_size - 1) // page_size)
        return {
            "items": [_serialize_record(r) for r in records],
            "total": int(total),
            "page": page,
            "pageSize": page_size,
            "totalPages": total_pages,
        }

    @router.get("/transaction/{tx_hash}")
    def get_transaction(
        tx_hash: str,
        current_user: User = Depends(get_current_user),
        db: Session = Depends(get_db),
    ):
        rec = db.scalar(
            select(BlockchainRecord).where(
                func.lower(BlockchainRecord.transaction_hash) == tx_hash.lower()
            )
        )
        if not rec:
            raise HTTPException(status_code=404, detail="Transaction record not found.")
        if rec.scan.user_id != current_user.id and current_user.role != "admin":
            raise HTTPException(status_code=403, detail="Not permitted to view this transaction.")

        try:
            on_chain = blockchain_service.get_transaction_details(tx_hash)
        except ConnectionError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        except Exception as exc:  # noqa: BLE001
            raise HTTPException(status_code=502, detail=str(exc)) from exc

        return {
            "offChainRecord": _serialize_record(rec),
            "onChainReceipt": on_chain,
        }

    @router.get("/verify/{scan_id}")
    def verify_scan(
        scan_id: str,
        current_user: User = Depends(get_current_user),
        db: Session = Depends(get_db),
    ):
        scan = db.get(Scan, scan_id)
        if not scan or (scan.user_id != current_user.id and current_user.role != "admin"):
            raise HTTPException(status_code=404, detail="Scan record not found.")

        try:
            result = blockchain_service.verify_scan_integrity(
                scan_id=scan.id,
                url_hash=scan.url_hash,
                prediction=scan.prediction,
                risk_score=scan.risk_score,
                model_version=scan.model_version,
                created_at_iso=scan.created_at.isoformat(),
            )
        except ConnectionError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        except Exception as exc:  # noqa: BLE001
            raise HTTPException(status_code=502, detail=str(exc)) from exc

        bc = scan.blockchain_record
        return {
            **result,
            "scan": {
                "scanId": scan.id,
                "hostname": scan.hostname,
                "redactedUrl": scan.redacted_url,
                "urlHash": f"0x{scan.url_hash}",
                "prediction": scan.prediction,
                "riskScore": scan.risk_score,
                "modelVersion": scan.model_version,
                "createdAt": scan.created_at.isoformat(),
                "transactionHash": bc.transaction_hash if bc else None,
                "blockNumber": bc.block_number if bc else None,
            },
        }

    @router.post("/verify-demo")
    def verify_tamper_demo(
        payload: TamperDemoRequest,
        current_user: User = Depends(get_current_user),
        db: Session = Depends(get_db),
    ):
        """Recompute hash of a temporary modified record copy and compare against immutable on-chain hash."""
        scan = db.get(Scan, payload.scan_id)
        if not scan or (scan.user_id != current_user.id and current_user.role != "admin"):
            raise HTTPException(status_code=404, detail="Scan record not found.")

        original_hash = "0x" + compute_canonical_record_hash(
            scan_id=scan.id,
            url_hash=scan.url_hash,
            prediction=scan.prediction,
            risk_score=scan.risk_score,
            model_version=scan.model_version,
            created_at_iso=scan.created_at.isoformat(),
        )
        try:
            result = blockchain_service.verify_scan_integrity(
                scan_id=scan.id,
                url_hash=scan.url_hash,
                prediction=payload.modified_prediction,
                risk_score=payload.modified_risk_score,
                model_version=scan.model_version,
                created_at_iso=scan.created_at.isoformat(),
            )
        except ConnectionError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        except Exception as exc:  # noqa: BLE001
            raise HTTPException(status_code=502, detail=str(exc)) from exc

        return {
            **result,
            "originalRecordHash": original_hash,
            "scanIdHash": f"0x{sha256_hex(scan.id)}",
            "note": (
                "Temporary verification only: neither database records nor blockchain state were modified. "
                "Blockchain verifies record integrity, not ML prediction correctness."
            ),
        }

    return router
