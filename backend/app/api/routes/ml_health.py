"""Machine learning analytics, experiments, and health check endpoints."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from backend.app.database.session import get_db
from backend.app.services.blockchain_service import BlockchainService
from backend.app.services.ml_service import MlInferenceService


def build_ml_and_health_routers(
    ml_service: MlInferenceService,
    blockchain_service: BlockchainService,
) -> tuple[APIRouter, APIRouter]:
    ml_router = APIRouter(prefix="/api/ml", tags=["Machine Learning"])
    health_router = APIRouter(prefix="/api/health", tags=["Health"])

    @ml_router.get("/status")
    def get_ml_status():
        return {
            "ready": ml_service.is_ready,
            "modelName": ml_service.model_name,
            "modelVersion": ml_service.model_version,
            "trainedAt": ml_service.trained_at,
            "accuracy": ml_service.evaluation_accuracy,
            "error": ml_service.load_error,
        }

    @ml_router.get("/metrics")
    def get_ml_metrics():
        metrics = ml_service.get_metrics()
        if not metrics:
            raise HTTPException(status_code=503, detail="ML evaluation metrics unavailable.")
        return metrics

    @ml_router.get("/models")
    def get_ml_models():
        metrics = ml_service.get_metrics()
        if not metrics:
            raise HTTPException(status_code=503, detail="ML metrics unavailable.")
        return {
            "activeModel": metrics.get("activeModel"),
            "models": metrics.get("models", []),
            "validationModels": metrics.get("validationModels", []),
        }

    @ml_router.get("/features")
    def get_ml_features():
        metrics = ml_service.get_metrics()
        if not metrics:
            raise HTTPException(status_code=503, detail="ML metrics unavailable.")
        return {
            "featureImportance": metrics.get("featureImportance", []),
            "supportsFeatureImportance": metrics.get("supportsFeatureImportance", False),
            "note": metrics.get("featureImportanceNote", ""),
        }

    @ml_router.get("/experiments")
    def get_ml_experiments():
        exp_file = Path(ml_service.ml_dir) / "experiments" / "experiments_summary.json"
        metrics = ml_service.get_metrics() or {}
        charts_dir = Path(ml_service.ml_dir) / "experiments"
        chart_urls = [
            f"/ml-experiments/{p.name}"
            for p in sorted(charts_dir.glob("*.png"))
        ]
        if exp_file.exists():
            exp_data = json.loads(exp_file.read_text(encoding="utf-8"))
        else:
            exp_data = None
        return {
            "metrics": metrics,
            "experiments": exp_data,
            "chartUrls": chart_urls,
        }

    @health_router.get("")
    def overall_health(db: Session = Depends(get_db)):
        db_ok = True
        db_msg = "SQLite database connection active."
        try:
            db.execute(text("SELECT 1"))
        except Exception as exc:  # noqa: BLE001
            db_ok = False
            db_msg = str(exc)

        bc = blockchain_service.get_status()
        return {
            "backend": {
                "status": "online" if db_ok else "degraded",
                "message": "FastAPI API server operational." if db_ok else db_msg,
                "version": "2.0.0",
            },
            "database": {
                "status": "online" if db_ok else "offline",
                "message": db_msg,
            },
            "mlModel": {
                "status": "online" if ml_service.is_ready else "offline",
                "message": (
                    f"Loaded {ml_service.model_name} (v{ml_service.model_version})"
                    if ml_service.is_ready
                    else (ml_service.load_error or "Model artifact missing.")
                ),
                "activeModel": ml_service.model_name,
                "version": ml_service.model_version,
                "trainedAt": ml_service.trained_at,
            },
            "blockchain": {
                "status": "online" if bc["connected"] else "offline",
                "message": bc["message"],
                "networkName": bc["networkName"],
                "chainId": bc["chainId"],
                "contractAddress": bc["contractAddress"],
                "latestBlock": bc["latestBlock"],
            },
            "checkedAt": datetime.now(timezone.utc).isoformat(),
        }

    @health_router.get("/database")
    def db_health(db: Session = Depends(get_db)):
        try:
            db.execute(text("SELECT 1"))
            return {"status": "online", "message": "SQLite relational store connected."}
        except Exception as exc:  # noqa: BLE001
            raise HTTPException(status_code=503, detail=str(exc)) from exc

    @health_router.get("/model")
    def model_health():
        return {
            "status": "online" if ml_service.is_ready else "offline",
            "modelName": ml_service.model_name,
            "modelVersion": ml_service.model_version,
            "error": ml_service.load_error,
        }

    @health_router.get("/blockchain")
    def blockchain_health():
        bc = blockchain_service.get_status()
        return {
            "status": "online" if bc["connected"] else "offline",
            **bc,
        }

    return ml_router, health_router
