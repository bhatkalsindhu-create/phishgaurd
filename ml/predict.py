"""Standalone prediction entrypoint for PhishGuard ML artifacts."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import joblib
import pandas as pd

from ml.feature_extraction import (
    MODEL_FEATURE_COLUMNS,
    extract_feature_vector,
    extract_observed_characteristics,
    extract_url_body,
    normalize_url_string,
)


def predict_url(raw_url: str, model_path: Path | None = None) -> dict:
    resolved = model_path or Path(__file__).resolve().parent / "models" / "active_model.joblib"
    if not resolved.exists():
        raise FileNotFoundError(f"Model artifact not found at {resolved}")

    bundle = joblib.load(resolved)
    normalized = normalize_url_string(raw_url)
    vec = extract_feature_vector(normalized)
    cols = bundle.get("feature_columns", MODEL_FEATURE_COLUMNS)
    row = pd.DataFrame([[vec[c] for c in cols]], columns=cols)
    row["url_body"] = [extract_url_body(normalized)]

    prob = float(bundle["model"].predict_proba(row)[0][1])
    risk_score = int(round(max(0.0, min(1.0, prob)) * 100))
    prediction = "Phishing" if prob >= 0.5 else "Legitimate"
    confidence = round(max(prob, 1.0 - prob), 4)

    return {
        "url": normalized,
        "prediction": prediction,
        "phishingProbability": round(prob, 4),
        "riskScore": risk_score,
        "confidence": confidence,
        "modelName": bundle["model_name"],
        "modelVersion": bundle["model_version"],
        "observedCharacteristics": extract_observed_characteristics(normalized),
    }


if __name__ == "__main__":
    target = sys.argv[1] if len(sys.argv) > 1 else "https://docs.python.org/3/"
    print(json.dumps(predict_url(target), indent=2))
