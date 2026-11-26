"""Community Threat Intelligence, Reports, Notifications, Profile, Quiz, and Admin endpoints."""

from __future__ import annotations

import csv
import io
import json
from collections import Counter
from datetime import datetime, timezone
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from sqlalchemy import desc, func, or_, select
from sqlalchemy.orm import Session

from backend.app.api.deps import get_current_user, require_admin
from backend.app.api.routes.scans import serialize_scan
from backend.app.core.security import hash_password, verify_password
from backend.app.database.session import get_db
from backend.app.models.tables import (
    AdminAuditLog,
    BlockchainRecord,
    Notification,
    QuizResult,
    RefreshSession,
    Scan,
    ThreatReport,
    User,
    UserPreference,
)
from backend.app.schemas.dto import (
    AccountDeleteRequest,
    AdminUserStatusRequest,
    ChangePasswordRequest,
    ModerationUpdateRequest,
    PreferencesUpdateRequest,
    ProfileUpdateRequest,
    QuizSubmitRequest,
    ThreatReportCreateRequest,
)
from backend.app.services.blockchain_service import BlockchainService
from backend.app.services.ml_service import MlInferenceService, validate_submitted_url

# ---------------- THREAT INTELLIGENCE ---------------- #
threats_router = APIRouter(prefix="/api/threats", tags=["Threat Intelligence"])


def _serialize_report(rep: ThreatReport) -> dict:
    return {
        "id": rep.id,
        "redactedDomain": rep.redacted_domain,
        "category": rep.category,
        "description": rep.description,
        "status": rep.status,
        "moderationNotes": rep.moderation_notes,
        "scanId": rep.scan_id,
        "createdAt": rep.created_at.isoformat(),
        "moderatedAt": rep.moderated_at.isoformat() if rep.moderated_at else None,
    }


@threats_router.post("/report", status_code=status.HTTP_201_CREATED)
def submit_threat_report(
    payload: ThreatReportCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        valid_url = validate_submitted_url(payload.url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    host = (urlparse(valid_url).hostname or "").lower()
    redacted_domain = host.replace(".", "[.]")

    if payload.scan_id:
        scan = db.get(Scan, payload.scan_id)
        if not scan or scan.user_id != current_user.id:
            raise HTTPException(status_code=404, detail="Referenced scan record not found.")

    report = ThreatReport(
        user_id=current_user.id,
        scan_id=payload.scan_id,
        redacted_domain=redacted_domain,
        category=payload.category,
        description=payload.description.strip(),
        status="pending",
    )
    db.add(report)
    db.add(
        Notification(
            user_id=current_user.id,
            title="Threat Report Submitted",
            message=f"Community report for {redacted_domain} ({payload.category}) is pending moderation.",
            type="info",
        )
    )
    db.commit()
    db.refresh(report)
    return _serialize_report(report)


@threats_router.get("/stats")
def get_threat_stats(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    reports = db.scalars(select(ThreatReport)).all()
    domain_counts = Counter(r.redacted_domain for r in reports)
    cat_counts = Counter(r.category for r in reports)
    status_counts = Counter(r.status for r in reports)

    return {
        "totalReports": len(reports),
        "statusBreakdown": {
            "pending": status_counts.get("pending", 0),
            "reviewed": status_counts.get("reviewed", 0),
            "rejected": status_counts.get("rejected", 0),
        },
        "topReportedDomains": [
            {"domain": dom, "count": cnt} for dom, cnt in domain_counts.most_common(8)
        ],
        "categoryTrends": [
            {"category": cat, "count": cnt} for cat, cnt in cat_counts.most_common()
        ],
    }


@threats_router.get("")
def list_threat_reports(
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    search: str | None = None,
    category: str | None = None,
    report_status: str | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(ThreatReport)
    if search:
        like = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                ThreatReport.redacted_domain.ilike(like),
                ThreatReport.description.ilike(like),
            )
        )
    if category:
        stmt = stmt.where(ThreatReport.category == category)
    if report_status:
        stmt = stmt.where(ThreatReport.status == report_status)

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(
        stmt.order_by(desc(ThreatReport.created_at))
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    return {
        "items": [_serialize_report(r) for r in rows],
        "total": int(total),
        "page": page,
        "pageSize": page_size,
        "totalPages": max(1, (total + page_size - 1) // page_size),
    }


@threats_router.get("/{report_id}")
def get_threat_report(
    report_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rep = db.get(ThreatReport, report_id)
    if not rep:
        raise HTTPException(status_code=404, detail="Threat report not found.")
    return _serialize_report(rep)


# ---------------- REPORTS ---------------- #
reports_router = APIRouter(prefix="/api/reports", tags=["Reports"])


@reports_router.get("")
def list_reports(
    search: str | None = None,
    classification: str | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(Scan).where(Scan.user_id == current_user.id)
    if search:
        like = f"%{search.strip()}%"
        stmt = stmt.where(or_(Scan.id.ilike(like), Scan.hostname.ilike(like)))
    if classification:
        stmt = stmt.where(Scan.prediction == classification)
    scans = db.scalars(stmt.order_by(desc(Scan.created_at))).all()
    return {
        "items": [
            {
                "reportId": f"RPT-{s.id.upper()}",
                "scanId": s.id,
                "scanType": s.scan_type,
                "redactedUrl": s.redacted_url,
                "hostname": s.hostname,
                "prediction": s.prediction,
                "riskScore": s.risk_score,
                "riskLevel": s.risk_level,
                "modelName": s.model_name,
                "modelVersion": s.model_version,
                "blockchainStatus": s.blockchain_record.status if s.blockchain_record else "not_recorded",
                "transactionHash": s.blockchain_record.transaction_hash if s.blockchain_record else None,
                "createdAt": s.created_at.isoformat(),
            }
            for s in scans
        ]
    }


@reports_router.get("/{scan_id}")
def get_report_detail(
    scan_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    scan = db.get(Scan, scan_id)
    if not scan or (scan.user_id != current_user.id and current_user.role != "admin"):
        raise HTTPException(status_code=404, detail="Report not found.")
    data = serialize_scan(scan)
    return {
        "reportId": f"RPT-{scan.id.upper()}",
        "disclaimer": (
            "PhishGuard ML classifications evaluate lexical URL structure and do not inspect live "
            "webpage content. A legitimate verdict does not guarantee website safety. "
            "Blockchain records prove hash integrity, not ML prediction accuracy."
        ),
        **data,
    }


@reports_router.get("/{scan_id}/download")
def download_report(
    scan_id: str,
    format: str = Query("json", pattern="^(json|csv)$"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    scan = db.get(Scan, scan_id)
    if not scan or (scan.user_id != current_user.id and current_user.role != "admin"):
        raise HTTPException(status_code=404, detail="Report not found.")
    detail = serialize_scan(scan)

    if format == "csv":
        buf = io.StringIO()
        w = csv.writer(buf)
        w.writerow(["Field", "Value"])
        for key in [
            "scanId",
            "scanType",
            "hostname",
            "redactedUrl",
            "prediction",
            "phishingProbability",
            "riskScore",
            "riskLevel",
            "modelName",
            "modelVersion",
            "createdAt",
            "blockchainStatus",
            "transactionHash",
            "urlHash",
        ]:
            w.writerow([key, detail.get(key, "")])
        buf.seek(0)
        return StreamingResponse(
            iter([buf.getvalue()]),
            media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="phishguard-report-{scan.id}.csv"'},
        )

    payload = json.dumps(
        {
            "reportId": f"RPT-{scan.id.upper()}",
            "generatedBy": "PhishGuard Cybersecurity Platform",
            **detail,
        },
        indent=2,
    )
    return StreamingResponse(
        iter([payload]),
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="phishguard-report-{scan.id}.json"'},
    )


# ---------------- NOTIFICATIONS ---------------- #
notifications_router = APIRouter(prefix="/api/notifications", tags=["Notifications"])


@notifications_router.get("")
def list_notifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = db.scalars(
        select(Notification)
        .where(Notification.user_id == current_user.id)
        .order_by(desc(Notification.created_at))
        .limit(100)
    ).all()
    unread = sum(1 for n in items if not n.is_read)
    return {
        "unreadCount": unread,
        "items": [
            {
                "id": n.id,
                "title": n.title,
                "message": n.message,
                "type": n.type,
                "isRead": n.is_read,
                "createdAt": n.created_at.isoformat(),
            }
            for n in items
        ],
    }


@notifications_router.patch("/read-all")
def mark_all_notifications_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = db.scalars(
        select(Notification).where(
            Notification.user_id == current_user.id, Notification.is_read == False  # noqa: E712
        )
    ).all()
    for item in items:
        item.is_read = True
    db.commit()
    return {"markedCount": len(items)}


@notifications_router.patch("/{notification_id}/read")
def mark_notification_read(
    notification_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item = db.get(Notification, notification_id)
    if not item or item.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Notification not found.")
    item.is_read = True
    db.commit()
    return {"id": item.id, "isRead": True}


@notifications_router.delete("/{notification_id}")
def delete_notification(
    notification_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item = db.get(Notification, notification_id)
    if not item or item.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Notification not found.")
    db.delete(item)
    db.commit()
    return {"deleted": True}


# ---------------- PROFILE, PREFERENCES & QUIZ ---------------- #
profile_router = APIRouter(prefix="/api/profile", tags=["Profile"])


def _ensure_prefs(db: Session, user: User) -> UserPreference:
    if user.preferences:
        return user.preferences
    prefs = UserPreference(user_id=user.id)
    db.add(prefs)
    db.commit()
    db.refresh(prefs)
    return prefs


@profile_router.get("")
def get_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    total_scans = (
        db.scalar(select(func.count(Scan.id)).where(Scan.user_id == current_user.id)) or 0
    )
    phishing_scans = (
        db.scalar(
            select(func.count(Scan.id)).where(
                Scan.user_id == current_user.id, Scan.prediction == "Phishing"
            )
        )
        or 0
    )
    bc_count = (
        db.scalar(
            select(func.count(BlockchainRecord.id))
            .join(Scan)
            .where(Scan.user_id == current_user.id, BlockchainRecord.status == "confirmed")
        )
        or 0
    )
    quizzes = db.scalars(
        select(QuizResult)
        .where(QuizResult.user_id == current_user.id)
        .order_by(desc(QuizResult.completed_at))
        .limit(10)
    ).all()

    return {
        "user": {
            "id": current_user.id,
            "fullName": current_user.full_name,
            "email": current_user.email,
            "role": current_user.role,
            "isActive": current_user.is_active,
            "createdAt": current_user.created_at.isoformat(),
        },
        "stats": {
            "totalScans": int(total_scans),
            "phishingDetected": int(phishing_scans),
            "blockchainRecords": int(bc_count),
        },
        "quizHistory": [
            {
                "id": q.id,
                "score": q.score,
                "totalQuestions": q.total_questions,
                "completedAt": q.completed_at.isoformat(),
            }
            for q in quizzes
        ],
    }


@profile_router.patch("")
def update_profile(
    payload: ProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    current_user.full_name = payload.full_name.strip()
    db.commit()
    db.refresh(current_user)
    return {"fullName": current_user.full_name}


@profile_router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")
    if payload.new_password != payload.confirm_password:
        raise HTTPException(status_code=400, detail="New passwords do not match.")

    current_user.password_hash = hash_password(payload.new_password)
    sessions = db.scalars(
        select(RefreshSession).where(
            RefreshSession.user_id == current_user.id, RefreshSession.revoked == False  # noqa: E712
        )
    ).all()
    for s in sessions:
        s.revoked = True
    db.add(
        Notification(
            user_id=current_user.id,
            title="Password Changed",
            message="Your account password was updated successfully.",
            type="info",
        )
    )
    db.commit()
    return {"message": "Password changed successfully."}


@profile_router.get("/preferences")
def get_preferences(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    p = _ensure_prefs(db, current_user)
    return {
        "theme": p.theme,
        "notifyScanComplete": p.notify_scan_complete,
        "notifyHighRisk": p.notify_high_risk,
        "notifyBlockchain": p.notify_blockchain,
        "notifyReports": p.notify_reports,
        "defaultBlockchainRecord": p.default_blockchain_record,
    }


@profile_router.patch("/preferences")
def update_preferences(
    payload: PreferencesUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    p = _ensure_prefs(db, current_user)
    if payload.theme is not None:
        p.theme = payload.theme
    if payload.notify_scan_complete is not None:
        p.notify_scan_complete = payload.notify_scan_complete
    if payload.notify_high_risk is not None:
        p.notify_high_risk = payload.notify_high_risk
    if payload.notify_blockchain is not None:
        p.notify_blockchain = payload.notify_blockchain
    if payload.notify_reports is not None:
        p.notify_reports = payload.notify_reports
    if payload.default_blockchain_record is not None:
        p.default_blockchain_record = payload.default_blockchain_record
    db.commit()
    db.refresh(p)
    return {
        "theme": p.theme,
        "notifyScanComplete": p.notify_scan_complete,
        "notifyHighRisk": p.notify_high_risk,
        "notifyBlockchain": p.notify_blockchain,
        "notifyReports": p.notify_reports,
        "defaultBlockchainRecord": p.default_blockchain_record,
    }


@profile_router.get("/export-data")
def export_personal_data(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    scans = db.scalars(select(Scan).where(Scan.user_id == current_user.id)).all()
    reports = db.scalars(
        select(ThreatReport).where(ThreatReport.user_id == current_user.id)
    ).all()
    bundle = {
        "exportedAt": datetime.now(timezone.utc).isoformat(),
        "user": {
            "id": current_user.id,
            "fullName": current_user.full_name,
            "email": current_user.email,
            "role": current_user.role,
        },
        "scans": [serialize_scan(s) for s in scans],
        "threatReports": [_serialize_report(r) for r in reports],
        "blockchainLimitationNotice": (
            "Any SHA-256 hashes previously submitted to Ethereum smart contracts cannot be erased."
        ),
    }
    return StreamingResponse(
        iter([json.dumps(bundle, indent=2)]),
        media_type="application/json",
        headers={"Content-Disposition": 'attachment; filename="phishguard-personal-data.json"'},
    )


@profile_router.post("/delete-account")
def delete_account(
    payload: AccountDeleteRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")
    if payload.confirmation_text.strip().upper() != "DELETE":
        raise HTTPException(status_code=400, detail="Type DELETE to confirm account removal.")

    db.delete(current_user)
    db.commit()
    return {
        "deleted": True,
        "message": (
            "Off-chain account and personal records deleted. Cryptographic hashes previously "
            "recorded on the Ethereum blockchain remain immutable."
        ),
    }


@profile_router.post("/quiz-results")
def save_quiz_result(
    payload: QuizSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rec = QuizResult(
        user_id=current_user.id,
        score=payload.score,
        total_questions=payload.total_questions,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return {
        "id": rec.id,
        "score": rec.score,
        "totalQuestions": rec.total_questions,
        "completedAt": rec.completed_at.isoformat(),
    }


# ---------------- ADMIN DASHBOARD ---------------- #
def build_admin_router(
    ml_service: MlInferenceService, blockchain_service: BlockchainService
) -> APIRouter:
    admin_router = APIRouter(prefix="/api/admin", tags=["Administration"])

    @admin_router.get("/stats")
    def get_admin_stats(
        admin_user: User = Depends(require_admin),
        db: Session = Depends(get_db),
    ):
        total_users = db.scalar(select(func.count(User.id))) or 0
        active_users = (
            db.scalar(select(func.count(User.id)).where(User.is_active == True)) or 0  # noqa: E712
        )
        total_scans = db.scalar(select(func.count(Scan.id))) or 0
        phishing_scans = (
            db.scalar(select(func.count(Scan.id)).where(Scan.prediction == "Phishing")) or 0
        )
        bc_records = db.scalar(select(func.count(BlockchainRecord.id))) or 0
        total_reports = db.scalar(select(func.count(ThreatReport.id))) or 0
        pending_reports = (
            db.scalar(
                select(func.count(ThreatReport.id)).where(ThreatReport.status == "pending")
            )
            or 0
        )
        bc_status = blockchain_service.get_status()
        return {
            "totalUsers": int(total_users),
            "activeUsers": int(active_users),
            "totalScans": int(total_scans),
            "phishingPredictions": int(phishing_scans),
            "blockchainRecords": int(bc_records),
            "communityReports": int(total_reports),
            "pendingModeration": int(pending_reports),
            "systemHealth": {
                "backend": "online",
                "database": "online",
                "mlModel": "online" if ml_service.is_ready else "offline",
                "modelVersion": ml_service.model_version,
                "blockchain": "online" if bc_status["connected"] else "offline",
                "contractAddress": bc_status["contractAddress"],
            },
        }

    @admin_router.get("/users")
    def list_users(
        search: str | None = None,
        role: str | None = None,
        admin_user: User = Depends(require_admin),
        db: Session = Depends(get_db),
    ):
        stmt = select(User)
        if search:
            like = f"%{search.strip()}%"
            stmt = stmt.where(or_(User.full_name.ilike(like), User.email.ilike(like)))
        if role:
            stmt = stmt.where(User.role == role)
        users = db.scalars(stmt.order_by(desc(User.created_at))).all()
        items = []
        for u in users:
            scan_cnt = db.scalar(select(func.count(Scan.id)).where(Scan.user_id == u.id)) or 0
            items.append(
                {
                    "id": u.id,
                    "fullName": u.full_name,
                    "email": u.email,
                    "role": u.role,
                    "isActive": u.is_active,
                    "scanCount": int(scan_cnt),
                    "createdAt": u.created_at.isoformat(),
                }
            )
        return {"items": items}

    @admin_router.patch("/users/{user_id}/status")
    def update_user_status(
        user_id: str,
        payload: AdminUserStatusRequest,
        admin_user: User = Depends(require_admin),
        db: Session = Depends(get_db),
    ):
        target = db.get(User, user_id)
        if not target:
            raise HTTPException(status_code=404, detail="User not found.")
        if target.id == admin_user.id and payload.is_active is False:
            raise HTTPException(status_code=400, detail="Cannot disable your own admin account.")
        if target.id == admin_user.id and payload.role == "user":
            raise HTTPException(status_code=400, detail="Cannot demote your own admin account.")

        changes = []
        if payload.is_active is not None:
            target.is_active = payload.is_active
            changes.append(f"is_active={payload.is_active}")
        if payload.role is not None:
            target.role = payload.role
            changes.append(f"role={payload.role}")

        db.add(
            AdminAuditLog(
                admin_id=admin_user.id,
                action="UPDATE_USER",
                target_type="user",
                target_id=target.id,
                details=", ".join(changes) or "no-op",
            )
        )
        db.commit()
        return {
            "id": target.id,
            "role": target.role,
            "isActive": target.is_active,
        }

    @admin_router.get("/threats")
    def admin_list_threats(
        status_filter: str | None = None,
        admin_user: User = Depends(require_admin),
        db: Session = Depends(get_db),
    ):
        stmt = select(ThreatReport)
        if status_filter:
            stmt = stmt.where(ThreatReport.status == status_filter)
        rows = db.scalars(stmt.order_by(desc(ThreatReport.created_at))).all()
        return {"items": [_serialize_report(r) for r in rows]}

    @admin_router.patch("/threats/{report_id}")
    def moderate_threat(
        report_id: str,
        payload: ModerationUpdateRequest,
        admin_user: User = Depends(require_admin),
        db: Session = Depends(get_db),
    ):
        rep = db.get(ThreatReport, report_id)
        if not rep:
            raise HTTPException(status_code=404, detail="Threat report not found.")
        rep.status = payload.status
        rep.moderation_notes = payload.moderation_notes.strip()
        rep.moderated_at = datetime.now(timezone.utc)

        db.add(
            Notification(
                user_id=rep.user_id,
                title=f"Threat Report {payload.status.title()}",
                message=f"Your report on {rep.redacted_domain} was marked '{payload.status}'.",
                type="info",
            )
        )
        db.add(
            AdminAuditLog(
                admin_id=admin_user.id,
                action="MODERATE_THREAT_REPORT",
                target_type="threat_report",
                target_id=rep.id,
                details=f"status={payload.status}; notes={rep.moderation_notes[:120]}",
            )
        )
        db.commit()
        db.refresh(rep)
        return _serialize_report(rep)

    @admin_router.get("/audit-logs")
    def get_audit_logs(
        admin_user: User = Depends(require_admin),
        db: Session = Depends(get_db),
    ):
        logs = db.scalars(
            select(AdminAuditLog).order_by(desc(AdminAuditLog.created_at)).limit(100)
        ).all()
        return {
            "items": [
                {
                    "id": log.id,
                    "adminId": log.admin_id,
                    "action": log.action,
                    "targetType": log.target_type,
                    "targetId": log.target_id,
                    "details": log.details,
                    "createdAt": log.created_at.isoformat(),
                }
                for log in logs
            ]
        }

    return admin_router
