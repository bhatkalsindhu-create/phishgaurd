"""Centralized Pydantic settings for PhishGuard FastAPI backend."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[3]
BACKEND_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=[str(REPO_ROOT / ".env"), str(BACKEND_ROOT / ".env")],
        env_file_encoding="utf-8",
        extra="ignore",
    )

    environment: str = "development"
    fastapi_host: str = "0.0.0.0"
    fastapi_port: int = 8000
    database_url: str = f"sqlite:///{BACKEND_ROOT / 'phishguard.db'}"

    jwt_secret_key: str = "dev-only-change-before-production-9f8e7d6c5b4a3210"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 15
    refresh_token_expire_days: int = 7
    cookie_secure: bool = False
    cookie_samesite: str = "lax"

    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    cors_allow_vercel_previews: bool = True

    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_from_email: str = "noreply@phishguard.local"
    smtp_use_tls: bool = True

    ml_dir: str = str(REPO_ROOT / "ml")
    eth_rpc_url: str = "http://127.0.0.1:8545"
    eth_network_name: str = "Hardhat Local Development Network"
    chain_id: int = 31337
    phishguard_contract_address: str = ""
    deployer_private_key: str = ""
    contract_artifact_path: str = str(
        BACKEND_ROOT / "app" / "contracts" / "PhishGuardRegistry.json"
    )

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def is_production(self) -> bool:
        return self.environment.lower() == "production"

    @property
    def smtp_configured(self) -> bool:
        return bool(self.smtp_host.strip())


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
