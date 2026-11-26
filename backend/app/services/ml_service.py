"""Machine Learning service connecting trained UCI PhiUSIIL artifacts to FastAPI."""

from __future__ import annotations

import json
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

import joblib
import pandas as pd

from backend.app.core.config import get_settings
from backend.app.core.security import sha256_hex
from ml.feature_extraction import (
    MODEL_FEATURE_COLUMNS,
    extract_feature_vector,
    extract_observed_characteristics,
    extract_url_body,
)


def validate_submitted_url(raw_url: str) -> str:
    """Strictly validate user-submitted HTTP/HTTPS URLs without ever fetching them."""
    cleaned = raw_url.strip()
    if not cleaned:
        raise ValueError("URL cannot be empty.")
    if len(cleaned) > 2048:
        raise ValueError("URL exceeds maximum allowed length of 2048 characters.")
    if any(ch.isspace() for ch in cleaned):
        raise ValueError("URL must not contain whitespace or newline characters.")

    if not re.match(r"^[a-zA-Z][a-zA-Z\d+\-.]*://", cleaned):
        raise ValueError("URL must explicitly begin with http:// or https://.")

    parsed = urlparse(cleaned)
    if parsed.scheme.lower() not in {"http", "https"}:
        raise ValueError("Only http:// and https:// URLs are supported.")
    if parsed.username is not None or parsed.password is not None:
        raise ValueError("URLs with embedded credentials (user:pass@) are rejected for security.")
    if not parsed.hostname:
        raise ValueError("URL must contain a valid hostname.")

    host = parsed.hostname.lower()
    if "." not in host and host != "localhost":
        raise ValueError("Hostname must include a valid domain suffix.")

    return cleaned


def redact_url(raw_url: str) -> str:
    parsed = urlparse(raw_url)
    host = (parsed.hostname or "").lower()
    path = parsed.path or ""
    scheme = parsed.scheme.lower().replace("http", "hxxp")
    safe_host = host.replace(".", "[.]")
    suffix = "?[query-redacted]" if parsed.query else ""
    return f"{scheme}://{safe_host}{path}{suffix}"


def classify_risk_level(risk_score: int) -> str:
    """Application-defined display categories (distinct from ML probability threshold)."""
    if risk_score >= 80:
        return "Critical"
    if risk_score >= 60:
        return "High"
    if risk_score >= 30:
        return "Moderate"
    return "Low"


def build_recommendations(prediction: str, features: list[dict[str, Any]]) -> list[str]:
    feat_map = {item["key"]: item for item in features}
    if prediction == "Phishing":
        recs = [
            "Do not visit this link or enter passwords, multi-factor codes, or financial data.",
            "Navigate to the service independently via a trusted bookmark or manually typed official domain.",
            "Record this scan on the Ethereum registry if you need tamper-evident incident documentation.",
        ]
        if feat_map.get("has_ip_address", {}).get("value"):
            recs.append("Avoid web pages served directly from raw IPv4/IPv6 hostnames.")
        if feat_map.get("has_punycode", {}).get("value"):
            recs.append("Inspect internationalized domain labels (xn--) carefully for homograph spoofing.")
        return recs

    return [
        "No strong phishing indicators were flagged by the lexical ML model.",
        "A legitimate prediction does not guarantee a website is safe; verify domain spelling and page context independently.",
        "Keep multi-factor authentication enabled before entering sensitive credentials.",
    ]


class MlInferenceService:
    def __init__(self, ml_dir: str | None = None) -> None:
        self.ml_dir = Path(ml_dir or get_settings().ml_dir)
        self.active_bundle: dict[str, Any] | None = None
        self.metrics_data: dict[str, Any] | None = None
        self.load_error: str | None = None
        self.reload()

    def reload(self) -> None:
        model_path = self.ml_dir / "models" / "active_model.joblib"
        metrics_path = self.ml_dir / "metrics.json"
        try:
            if not model_path.exists():
                raise FileNotFoundError(f"Trained model artifact missing at {model_path}")
            self.active_bundle = joblib.load(model_path)
            if metrics_path.exists():
                self.metrics_data = json.loads(metrics_path.read_text(encoding="utf-8"))
            else:
                self.metrics_data = None
            self.load_error = None
        except Exception as exc:  # noqa: BLE001
            self.active_bundle = None
            self.load_error = str(exc)

    @property
    def is_ready(self) -> bool:
        return self.active_bundle is not None

    @property
    def model_name(self) -> str | None:
        return str(self.active_bundle["model_name"]) if self.active_bundle else None

    @property
    def model_version(self) -> str:
        return str(self.active_bundle.get("model_version", "2.0.0")) if self.active_bundle else "0.0.0"

    @property
    def trained_at(self) -> str | None:
        return self.active_bundle.get("trained_at") if self.active_bundle else None

    @property
    def evaluation_accuracy(self) -> float | None:
        if self.metrics_data and self.metrics_data.get("activeModel"):
            return float(self.metrics_data["activeModel"]["accuracy"])
        return None

    def get_metrics(self) -> dict[str, Any] | None:
        return self.metrics_data

    def analyze_url(self, raw_url: str, *, scan_type: str = "url") -> dict[str, Any]:
        if not self.active_bundle:
            raise RuntimeError(self.load_error or "Trained ML model is unavailable.")

        validated = validate_submitted_url(raw_url)
        parsed = urlparse(validated)
        hostname = (parsed.hostname or "").lower()

        vec = extract_feature_vector(validated)
        cols = self.active_bundle.get("feature_columns", MODEL_FEATURE_COLUMNS)
        frame = pd.DataFrame([[vec[c] for c in cols]], columns=cols)
        frame["url_body"] = [extract_url_body(validated)]

        prob_phishing = float(self.active_bundle["model"].predict_proba(frame)[0][1])
        risk_score = int(round(max(0.0, min(1.0, prob_phishing)) * 100))
        prediction = "Phishing" if prob_phishing >= 0.5 else "Legitimate"
        confidence = round(max(prob_phishing, 1.0 - prob_phishing), 4)
        risk_level = classify_risk_level(risk_score)
        characteristics = extract_observed_characteristics(validated)
        recommendations = build_recommendations(prediction, characteristics)

        return {
            "scanId": f"pg-{uuid.uuid4().hex[:12]}",
            "scanType": scan_type,
            "hostname": hostname,
            "redactedUrl": redact_url(validated),
            "urlHash": sha256_hex(validated),
            "prediction": prediction,
            "phishingProbability": round(prob_phishing, 4),
            "riskScore": risk_score,
            "riskLevel": risk_level,
            "confidence": confidence,
            "modelName": self.model_name,
            "modelVersion": self.model_version,
            "createdAt": datetime.now(timezone.utc),
            "extractedFeatures": characteristics,
            "recommendations": recommendations,
        }
