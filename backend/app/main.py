"""PhishGuard FastAPI application entrypoint."""

from __future__ import annotations

import os
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from backend.app.api.routes.auth import router as auth_router
from backend.app.api.routes.blockchain import build_blockchain_router
from backend.app.api.routes.dashboard import build_dashboard_router
from backend.app.api.routes.ml_health import build_ml_and_health_routers
from backend.app.api.routes.platform import (
    build_admin_router,
    notifications_router,
    profile_router,
    reports_router,
    threats_router,
)
from backend.app.api.routes.scans import build_scans_router
from backend.app.core.config import get_settings
from backend.app.database.session import init_db
from backend.app.middleware.security import (
    RequestSizeLimitMiddleware,
    SecurityHeadersMiddleware,
)
from backend.app.services.blockchain_service import BlockchainService
from backend.app.services.ml_service import MlInferenceService


def create_app(
    *,
    ml_dir: str | None = None,
    blockchain_service: BlockchainService | None = None,
) -> FastAPI:
    settings = get_settings()
    init_db()

    app = FastAPI(
        title="PhishGuard API",
        description="Intelligent Phishing Detection and Blockchain-Based Threat Verification System",
        version="2.0.0",
    )

    app.add_middleware(RequestSizeLimitMiddleware, max_bytes=2 * 1024 * 1024)
    app.add_middleware(SecurityHeadersMiddleware)

    allow_origin_regex = (
        r"https://.*\.vercel\.app" if settings.cors_allow_vercel_previews else None
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_origin_regex=allow_origin_regex,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    ml_svc = MlInferenceService(ml_dir=ml_dir)
    bc_svc = blockchain_service or BlockchainService()

    ml_router, health_router = build_ml_and_health_routers(ml_svc, bc_svc)

    app.include_router(auth_router)
    app.include_router(build_scans_router(ml_svc, bc_svc))
    app.include_router(build_dashboard_router(ml_svc))
    app.include_router(build_blockchain_router(bc_svc))
    app.include_router(ml_router)
    app.include_router(health_router)
    app.include_router(threats_router)
    app.include_router(reports_router)
    app.include_router(notifications_router)
    app.include_router(profile_router)
    app.include_router(build_admin_router(ml_svc, bc_svc))

    exp_dir = Path(ml_svc.ml_dir) / "experiments"
    if exp_dir.exists():
        app.mount("/ml-experiments", StaticFiles(directory=str(exp_dir)), name="ml-experiments")

    @app.get("/")
    def root():
        return {
            "service": "PhishGuard API",
            "version": "2.0.0",
            "docs": "/docs",
            "health": "/api/health",
        }

    return app


app = create_app()

if __name__ == "__main__":
    import uvicorn

    port = int(os.environ.get("PORT", get_settings().fastapi_port))
    uvicorn.run("backend.app.main:app", host="0.0.0.0", port=port, reload=False)
