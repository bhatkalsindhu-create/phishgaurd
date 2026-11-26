"""URL scanning, bulk scanning, email phishing analysis, scan history, and CSV export."""

from __future__ import annotations

import csv
import io
import json
from datetime import datetime, timezone
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import StreamingResponse
from sqlalchemy import desc, asc, func, or_, select
from sqlalchemy.orm import Session

from backend.app.api.deps import get_current_user
from backend.app.database.session import get_db
from backend.app.middleware.security import scan_rate_limiter
from backend.app.models.tables import BlockchainRecord, Notification, Scan, User
from backend.app.schemas.dto import BulkScanRequest, EmailAnalyzeRequest, UrlScanRequest
from backend.app.services.blockchain_service import BlockchainService
from backend.app.services.email_analyzer_service import analyze_email_content
from backend.app.services.ml_service import MlInferenceService


def serialize_scan(scan: Scan) -> dict[str, Any]:
    bc = scan.blockchain_record
    return {
        "scanId": scan.id,
        "scanType": scan.scan_type,
        "hostname": scan.hostname,
        "redactedUrl": scan.redacted_url,
        "urlHash": scan.url_hash,
        "prediction": scan.prediction,
        "phishingProbability": scan.phishing_probability,
        "riskScore": scan.risk_score,
        "riskLevel": scan.risk_level,
        "confidence": scan.confidence,
        "modelName": scan.model_name,
        "modelVersion": scan.model_version,
        "createdAt": scan.created_at.isoformat(),
        "observedCharacteristics": json.loads(scan.extracted_features),
        "recommendations": json.loads(scan.recommendations),
        "blockchainStatus": bc.status if bc else "not_recorded",
        "transactionHash": bc.transaction_hash if bc else None,
        "blockNumber": bc.block_number if bc else None,
        "recordHash": bc.record_hash if bc else None,
        "scanIdHash": bc.scan_id_hash if bc else None,
    }


def _persist_scan_and_notify(
    db: Session,
    user: User,
    analyzed: dict[str, Any],
    *,
    blockchain_service: BlockchainService | None = None,
    record_on_blockchain: bool = False,
) -> Scan:
    scan = Scan(
        id=analyzed["scanId"],
        user_id=user.id,
        scan_type=analyzed["scanType"],
        hostname=analyzed["hostname"],
        redacted_url=analyzed["redactedUrl"],
        url_hash=analyzed["urlHash"],
        prediction=analyzed["prediction"],
        phishing_probability=analyzed["phishingProbability"],
        risk_score=analyzed["riskScore"],
        risk_level=analyzed["riskLevel"],
        confidence=analyzed["confidence"],
        extracted_features=json.dumps(analyzed["extractedFeatures"]),
        recommendations=json.dumps(analyzed["recommendations"]),
        model_name=analyzed["modelName"],
        model_version=analyzed["modelVersion"],
        created_at=analyzed["createdAt"],
    )
    db.add(scan)
    db.flush()

    prefs = user.preferences
    if not prefs or prefs.notify_scan_complete:
        db.add(
            Notification(
                user_id=user.id,
                title=f"Scan Complete: {scan.hostname}",
                message=f"Classified as {scan.prediction} ({scan.risk_level} risk, score {scan.risk_score}/100).",
                type="warning" if scan.prediction == "Phishing" else "success",
            )
        )
    if scan.risk_score >= 60 and (not prefs or prefs.notify_high_risk):
        db.add(
            Notification(
                user_id=user.id,
                title=f"High-Risk Threat Detected ({scan.risk_score}/100)",
                message=f"{scan.redacted_url} triggered high phishing probability ({scan.phishing_probability * 100:.1f}%).",
                type="danger",
            )
        )

    if record_on_blockchain and blockchain_service is not None:
        try:
            bc_res = blockchain_service.record_scan(
                scan_id=scan.id,
                url_hash=scan.url_hash,
                prediction=scan.prediction,
                risk_score=scan.risk_score,
                model_version=scan.model_version,
                created_at_iso=scan.created_at.isoformat(),
            )
            db.add(
                BlockchainRecord(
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
            )
            if not prefs or prefs.notify_blockchain:
                db.add(
                    Notification(
                        user_id=user.id,
                        title="Blockchain Transaction Confirmed",
                        message=f"Scan {scan.id} anchored in block #{bc_res['blockNumber']}.",
                        type="success",
                    )
                )
        except Exception as exc:  # noqa: BLE001
            db.add(
                BlockchainRecord(
                    scan_id=scan.id,
                    scan_id_hash="",
                    url_hash=f"0x{scan.url_hash}",
                    record_hash="",
                    transaction_hash=None,
                    block_number=None,
                    chain_id=None,
                    contract_address="unavailable",
                    status="failed",
                    error_message=str(exc),
                )
            )
            if not prefs or prefs.notify_blockchain:
                db.add(
                    Notification(
                        user_id=user.id,
                        title="Blockchain Transaction Failed",
                        message=f"Scan {scan.id} was saved off-chain, but Ethereum anchoring failed: {exc}",
                        type="warning",
                    )
                )

    db.commit()
    db.refresh(scan)
    return scan


def build_scans_router(
    ml_service: MlInferenceService, blockchain_service: BlockchainService
) -> APIRouter:
    router = APIRouter(prefix="/api/scans", tags=["Scanning"])

    @router.post("/url")
    def scan_single_url(
        payload: UrlScanRequest,
        request: Request,
        current_user: User = Depends(get_current_user),
        db: Session = Depends(get_db),
    ):
        scan_rate_limiter.check(f"scan:{current_user.id}")
        try:
            analyzed = ml_service.analyze_url(payload.url, scan_type=payload.scan_type)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except RuntimeError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc

        scan = _persist_scan_and_notify(
            db,
            current_user,
            analyzed,
            blockchain_service=blockchain_service,
            record_on_blockchain=payload.record_on_blockchain,
        )
        return serialize_scan(scan)

    @router.post("/bulk")
    def scan_bulk_urls(
        payload: BulkScanRequest,
        current_user: User = Depends(get_current_user),
        db: Session = Depends(get_db),
    ):
        scan_rate_limiter.check(f"bulk:{current_user.id}")
        batch = payload.urls[: payload.batch_limit]
        results: list[dict[str, Any]] = []
        errors: list[dict[str, str]] = []

        for raw in batch:
            candidate = raw.strip()
            if not candidate:
                continue
            try:
                analyzed = ml_service.analyze_url(candidate, scan_type="bulk")
                scan = _persist_scan_and_notify(
                    db,
                    current_user,
                    analyzed,
                    blockchain_service=blockchain_service,
                    record_on_blockchain=payload.record_on_blockchain,
                )
                results.append(serialize_scan(scan))
            except ValueError as exc:
                errors.append({"input": candidate[:120], "error": str(exc)})
            except RuntimeError as exc:
                raise HTTPException(status_code=503, detail=str(exc)) from exc

        return {
            "processedCount": len(results),
            "errorCount": len(errors),
            "results": results,
            "errors": errors,
        }

    @router.post("/email")
    def scan_email(
        payload: EmailAnalyzeRequest,
        current_user: User = Depends(get_current_user),
    ):
        scan_rate_limiter.check(f"email:{current_user.id}")
        if not ml_service.is_ready:
            raise HTTPException(
                status_code=503,
                detail=ml_service.load_error or "ML model unavailable for URL analysis.",
            )
        return analyze_email_content(
            sender_email=payload.sender_email,
            reply_to_email=payload.reply_to_email,
            subject=payload.subject,
            body=payload.body,
            ml_service=ml_service,
        )

    @router.get("/export")
    def export_scans_csv(
        current_user: User = Depends(get_current_user),
        db: Session = Depends(get_db),
    ):
        rows = db.scalars(
            select(Scan).where(Scan.user_id == current_user.id).order_by(desc(Scan.created_at))
        ).all()

        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(
            [
                "Scan ID",
                "Scan Type",
                "Hostname",
                "Redacted URL",
                "Prediction",
                "Phishing Probability",
                "Risk Score",
                "Risk Level",
                "Model Name",
                "Model Version",
                "Created At (UTC)",
                "Blockchain Status",
                "Transaction Hash",
                "URL SHA-256",
            ]
        )
        for s in rows:
            bc = s.blockchain_record
            writer.writerow(
                [
                    s.id,
                    s.scan_type,
                    s.hostname,
                    s.redacted_url,
                    s.prediction,
                    s.phishing_probability,
                    s.risk_score,
                    s.risk_level,
                    s.model_name,
                    s.model_version,
                    s.created_at.isoformat(),
                    bc.status if bc else "not_recorded",
                    bc.transaction_hash if bc else "",
                    s.url_hash,
                ]
            )

        buf.seek(0)
        return StreamingResponse(
            iter([buf.getvalue()]),
            media_type="text/csv",
            headers={"Content-Disposition": 'attachment; filename="phishguard-scan-history.csv"'},
        )

    @router.get("")
    def list_scans(
        page: int = Query(1, ge=1),
        page_size: int = Query(10, ge=1, le=100),
        search: str | None = None,
        classification: Literal["Phishing", "Legitimate"] | None = None,
        risk_level: Literal["Low", "Moderate", "High", "Critical"] | None = None,
        scan_type: Literal["url", "bulk", "email", "qr"] | None = None,
        blockchain_status: Literal["confirmed", "pending", "failed", "not_recorded"] | None = None,
        date_from: str | None = None,
        date_to: str | None = None,
        sort_by: Literal["createdAt", "riskScore"] = "createdAt",
        sort_order: Literal["asc", "desc"] = "desc",
        current_user: User = Depends(get_current_user),
        db: Session = Depends(get_db),
    ):
        stmt = select(Scan).where(Scan.user_id == current_user.id)

        if search:
            like = f"%{search.strip()}%"
            stmt = stmt.where(
                or_(Scan.id.ilike(like), Scan.hostname.ilike(like), Scan.redacted_url.ilike(like))
            )
        if classification:
            stmt = stmt.where(Scan.prediction == classification)
        if risk_level:
            stmt = stmt.where(Scan.risk_level == risk_level)
        if scan_type:
            stmt = stmt.where(Scan.scan_type == scan_type)
        if date_from:
            try:
                dt_from = datetime.fromisoformat(date_from).replace(tzinfo=timezone.utc)
                stmt = stmt.where(Scan.created_at >= dt_from)
            except ValueError:
                pass
        if date_to:
            try:
                dt_to = datetime.fromisoformat(date_to).replace(tzinfo=timezone.utc)
                stmt = stmt.where(Scan.created_at <= dt_to)
            except ValueError:
                pass

        if blockchain_status:
            if blockchain_status == "not_recorded":
                stmt = stmt.outerjoin(BlockchainRecord).where(BlockchainRecord.id.is_(None))
            else:
                stmt = stmt.join(BlockchainRecord).where(
                    BlockchainRecord.status == blockchain_status
                )

        total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
        order_col = Scan.risk_score if sort_by == "riskScore" else Scan.created_at
        stmt = stmt.order_by(asc(order_col) if sort_order == "asc" else desc(order_col))
        stmt = stmt.offset((page - 1) * page_size).limit(page_size)

        items = db.scalars(stmt).all()
        total_pages = max(1, (total + page_size - 1) // page_size)
        return {
            "items": [serialize_scan(s) for s in items],
            "total": int(total),
            "page": page,
            "pageSize": page_size,
            "totalPages": total_pages,
        }

    @router.get("/{scan_id}")
    def get_scan(
        scan_id: str,
        current_user: User = Depends(get_current_user),
        db: Session = Depends(get_db),
    ):
        scan = db.get(Scan, scan_id)
        if not scan or (scan.user_id != current_user.id and current_user.role != "admin"):
            raise HTTPException(status_code=404, detail="Scan record not found.")
        return serialize_scan(scan)

    @router.delete("/{scan_id}")
    def delete_scan(
        scan_id: str,
        current_user: User = Depends(get_current_user),
        db: Session = Depends(get_db),
    ):
        scan = db.get(Scan, scan_id)
        if not scan or scan.user_id != current_user.id:
            raise HTTPException(status_code=404, detail="Scan record not found.")
        had_onchain = (
            scan.blockchain_record is not None and scan.blockchain_record.status == "confirmed"
        )
        db.delete(scan)
        db.commit()
        return {
            "deleted": True,
            "scanId": scan_id,
            "onChainNote": (
                "Off-chain database record deleted. Previously anchored Ethereum transaction hashes remain immutable on the blockchain."
                if had_onchain
                else "Off-chain database record deleted."
            ),
        }

    return router
