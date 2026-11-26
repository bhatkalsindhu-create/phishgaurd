"""Dashboard telemetry endpoints backed strictly by SQLite and ML metrics."""

from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from backend.app.api.deps import get_current_user
from backend.app.api.routes.scans import serialize_scan
from backend.app.database.session import get_db
from backend.app.models.tables import BlockchainRecord, Scan, ThreatReport, User
from backend.app.services.ml_service import MlInferenceService


def build_dashboard_router(ml_service: MlInferenceService) -> APIRouter:
    router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])

    @router.get("/stats")
    def get_stats(
        current_user: User = Depends(get_current_user),
        db: Session = Depends(get_db),
    ):
        uid = current_user.id
        total_scans = db.scalar(select(func.count(Scan.id)).where(Scan.user_id == uid)) or 0
        phishing_count = (
            db.scalar(
                select(func.count(Scan.id)).where(
                    Scan.user_id == uid, Scan.prediction == "Phishing"
                )
            )
            or 0
        )
        legit_count = (
            db.scalar(
                select(func.count(Scan.id)).where(
                    Scan.user_id == uid, Scan.prediction == "Legitimate"
                )
            )
            or 0
        )
        high_risk_count = (
            db.scalar(
                select(func.count(Scan.id)).where(Scan.user_id == uid, Scan.risk_score >= 60)
            )
            or 0
        )
        verified_bc = (
            db.scalar(
                select(func.count(BlockchainRecord.id))
                .join(Scan)
                .where(Scan.user_id == uid, BlockchainRecord.status == "confirmed")
            )
            or 0
        )
        pending_bc = (
            db.scalar(
                select(func.count(BlockchainRecord.id))
                .join(Scan)
                .where(Scan.user_id == uid, BlockchainRecord.status == "pending")
            )
            or 0
        )
        community_reports = (
            db.scalar(select(func.count(ThreatReport.id))) or 0
        )

        recent_scans = db.scalars(
            select(Scan).where(Scan.user_id == uid).order_by(desc(Scan.created_at)).limit(6)
        ).all()

        return {
            "totalUrlsScanned": int(total_scans),
            "phishingPredictions": int(phishing_count),
            "legitimatePredictions": int(legit_count),
            "highRiskUrlsDetected": int(high_risk_count),
            "verifiedBlockchainRecords": int(verified_bc),
            "pendingBlockchainRecords": int(pending_bc),
            "communityReports": int(community_reports),
            "modelEvaluationAccuracy": ml_service.evaluation_accuracy,
            "activeModelName": ml_service.model_name,
            "modelVersion": ml_service.model_version,
            "recentScans": [serialize_scan(s) for s in recent_scans],
        }

    @router.get("/activity")
    def get_activity(
        current_user: User = Depends(get_current_user),
        db: Session = Depends(get_db),
    ):
        since = datetime.now(timezone.utc) - timedelta(days=35)
        scans = db.scalars(
            select(Scan).where(Scan.user_id == current_user.id, Scan.created_at >= since)
        ).all()

        daily_buckets: dict[str, dict[str, int]] = defaultdict(
            lambda: {"total": 0, "phishing": 0, "legitimate": 0}
        )
        weekly_buckets: dict[str, dict[str, int]] = defaultdict(
            lambda: {"total": 0, "phishing": 0, "legitimate": 0}
        )
        bc_daily: dict[str, int] = defaultdict(int)

        for s in scans:
            day_key = s.created_at.strftime("%Y-%m-%d")
            iso_year, iso_week, _ = s.created_at.isocalendar()
            week_key = f"{iso_year}-W{iso_week:02d}"

            daily_buckets[day_key]["total"] += 1
            weekly_buckets[week_key]["total"] += 1
            if s.prediction == "Phishing":
                daily_buckets[day_key]["phishing"] += 1
                weekly_buckets[week_key]["phishing"] += 1
            else:
                daily_buckets[day_key]["legitimate"] += 1
                weekly_buckets[week_key]["legitimate"] += 1

            if s.blockchain_record and s.blockchain_record.status == "confirmed":
                bc_daily[day_key] += 1

        return {
            "dailyActivity": [
                {"date": k, **daily_buckets[k]} for k in sorted(daily_buckets.keys())
            ],
            "weeklyTrends": [
                {"week": k, **weekly_buckets[k]} for k in sorted(weekly_buckets.keys())
            ],
            "blockchainActivity": [
                {"date": k, "confirmed": bc_daily[k]} for k in sorted(bc_daily.keys())
            ],
        }

    @router.get("/threat-distribution")
    def get_threat_distribution(
        current_user: User = Depends(get_current_user),
        db: Session = Depends(get_db),
    ):
        scans = db.scalars(select(Scan).where(Scan.user_id == current_user.id)).all()
        phishing = sum(1 for s in scans if s.prediction == "Phishing")
        legit = sum(1 for s in scans if s.prediction == "Legitimate")

        risk_counts = {"Low": 0, "Moderate": 0, "High": 0, "Critical": 0}
        for s in scans:
            if s.risk_level in risk_counts:
                risk_counts[s.risk_level] += 1

        classification = []
        if scans:
            classification = [
                item
                for item in [
                    {"name": "Phishing", "value": phishing, "color": "#EF4444"},
                    {"name": "Legitimate", "value": legit, "color": "#22C55E"},
                ]
                if item["value"] > 0
            ]

        risk_dist = [
            {"level": lvl, "count": cnt}
            for lvl, cnt in risk_counts.items()
            if scans
        ]

        return {
            "classificationDistribution": classification,
            "riskLevelDistribution": risk_dist,
        }

    return router
