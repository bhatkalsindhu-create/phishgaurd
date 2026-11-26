"""Reproducible Academic Research Experiments 1-10 for PhishGuard."""

from __future__ import annotations

import csv
import json
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from fastapi.testclient import TestClient

from backend.app.core.security import compute_canonical_record_hash
from backend.app.database.session import Base, build_engine
from backend.app.services.blockchain_service import BlockchainService
from sqlalchemy.orm import sessionmaker


def run_experiments() -> dict:
    root = Path(__file__).resolve().parents[1]
    ml_dir = root / "ml"
    exp_dir = ml_dir / "experiments"
    exp_dir.mkdir(parents=True, exist_ok=True)

    metrics = json.loads((ml_dir / "metrics.json").read_text(encoding="utf-8"))

    # Experiments 1-5 directly extracted from actual UCI PhiUSIIL evaluation
    lr_m = next(m for m in metrics["models"] if m["modelName"] == "Logistic Regression")
    rf_m = next(m for m in metrics["models"] if m["modelName"] == "Random Forest")

    # Experiments 6-10: measure actual FastAPI prediction latency, validation, and Hardhat blockchain metrics
    bc_svc = BlockchainService()
    bc_status = bc_svc.get_status()

    with tempfile.TemporaryDirectory() as tmp:
        db_url = f"sqlite:///{Path(tmp) / 'exp.db'}"
        import backend.app.core.config as cfg
        import backend.app.database.session as db_sess

        cfg.get_settings.cache_clear()
        eng = build_engine(db_url)
        SessionLocal = sessionmaker(bind=eng, autoflush=False, autocommit=False, expire_on_commit=False)
        db_sess.engine = eng
        db_sess.SessionLocal = SessionLocal
        import backend.app.models.tables  # noqa: F401
        Base.metadata.create_all(bind=eng)

        from backend.app.main import create_app

        app = create_app(blockchain_service=bc_svc)
        with TestClient(app) as client:
            reg = client.post(
                "/api/auth/register",
                json={
                    "full_name": "Experiment Runner",
                    "email": "exp@phishguard.local",
                    "password": "ExpPassword123!",
                    "confirm_password": "ExpPassword123!",
                    "accept_terms": True,
                },
            ).json()
            headers = {"Authorization": f"Bearer {reg['accessToken']}"}

            # Exp 8: API prediction response time measurement across 10 live requests
            sample_urls = [
                "https://www.stanford.edu/",
                "http://paypal.login-verify.tk/update/account?id=99",
                "https://secure-verify-account.example.com/auth/confirm",
                "http://192.0.2.45/webmail/update-credentials.php",
                "https://www.github.com/explore",
            ]
            latencies_ms = []
            last_scan = None
            for u in sample_urls:
                t0 = time.perf_counter()
                r = client.post("/api/scans/url", json={"url": u}, headers=headers)
                latencies_ms.append((time.perf_counter() - t0) * 1000.0)
                if r.status_code == 200:
                    last_scan = r.json()

            # Exp 10: Input validation and authorization testing
            with TestClient(app) as anon_client:
                unauth_status = anon_client.get("/api/dashboard/stats").status_code
            admin_forbidden_status = client.get("/api/admin/stats", headers=headers).status_code
            invalid_url_status = client.post(
                "/api/scans/url", json={"url": "javascript:alert(1)"}, headers=headers
            ).status_code

            # Exp 6, 7, 9: Blockchain tx creation, tamper verification, gas & confirmation time
            bc_exp = {"connected": bc_status["connected"]}
            if bc_status["connected"] and last_scan:
                rec = client.post(
                    f"/api/blockchain/record/{last_scan['scanId']}", headers=headers
                ).json()
                verify_orig = client.get(
                    f"/api/blockchain/verify/{last_scan['scanId']}", headers=headers
                ).json()
                verify_tampered = client.post(
                    "/api/blockchain/verify-demo",
                    json={
                        "scan_id": last_scan["scanId"],
                        "modified_prediction": "Legitimate"
                        if last_scan["prediction"] == "Phishing"
                        else "Phishing",
                        "modified_risk_score": 5 if last_scan["riskScore"] > 50 else 95,
                    },
                    headers=headers,
                ).json()
                bc_exp.update(
                    {
                        "transactionHash": rec.get("transactionHash"),
                        "blockNumber": rec.get("blockNumber"),
                        "gasUsed": rec.get("gasUsed"),
                        "confirmationDurationSeconds": rec.get("confirmationDuration"),
                        "originalVerificationMatched": verify_orig.get("verified"),
                        "tamperedVerificationMatched": verify_tampered.get("verified"),
                        "tamperedStatus": verify_tampered.get("status"),
                    }
                )

    summary = {
        "generatedAt": metrics["activeModel"]["trainedAt"],
        "experiments": [
            {
                "id": 1,
                "name": "Logistic Regression Phishing Classification",
                "result": lr_m,
            },
            {
                "id": 2,
                "name": "Random Forest Phishing Classification",
                "result": rf_m,
            },
            {
                "id": 3,
                "name": "Model Performance Comparison on Identical Held-Out Test Set",
                "winnerByValidationF1": metrics["activeModel"]["name"],
                "testingSamples": metrics["dataset"]["testingSamples"],
            },
            {
                "id": 4,
                "name": "Confusion Matrix & ROC-AUC Evaluation",
                "logisticRegressionAuc": lr_m["rocAuc"],
                "randomForestAuc": rf_m["rocAuc"],
                "activeConfusionMatrix": metrics["confusionMatrix"],
            },
            {
                "id": 5,
                "name": "Global Feature Importance Analysis (Random Forest)",
                "topFeatures": metrics["featureImportance"][:8],
            },
            {
                "id": 6,
                "name": "Blockchain Transaction Creation & Retrieval",
                "result": bc_exp,
            },
            {
                "id": 7,
                "name": "Tamper-Evident Integrity Verification (Original vs Modified Copy)",
                "originalMatched": bc_exp.get("originalVerificationMatched"),
                "modifiedMatched": bc_exp.get("tamperedVerificationMatched"),
                "modifiedStatus": bc_exp.get("tamperedStatus"),
            },
            {
                "id": 8,
                "name": "FastAPI Live Prediction Response Time",
                "averageMs": round(sum(latencies_ms) / max(len(latencies_ms), 1), 2),
                "minMs": round(min(latencies_ms), 2),
                "maxMs": round(max(latencies_ms), 2),
            },
            {
                "id": 9,
                "name": "Blockchain Confirmation Time & Gas Consumption",
                "confirmationDurationSeconds": bc_exp.get("confirmationDurationSeconds"),
                "gasUsed": bc_exp.get("gasUsed"),
            },
            {
                "id": 10,
                "name": "Input Validation & Authorization Security Verification",
                "unauthenticatedDashboardStatus": unauth_status,
                "nonAdminAccessStatus": admin_forbidden_status,
                "malformedUrlStatus": invalid_url_status,
            },
        ],
    }

    (exp_dir / "experiments_summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    with (exp_dir / "experiments_summary.csv").open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["Experiment_ID", "Experiment_Name", "Key_Observed_Metric"])
        for item in summary["experiments"]:
            w.writerow([item["id"], item["name"], json.dumps(item)])

    return summary


if __name__ == "__main__":
    print(json.dumps(run_experiments(), indent=2))
