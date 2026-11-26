"""Reproducible UCI PhiUSIIL Phishing URL training pipeline (Logistic Regression & Random Forest)."""

from __future__ import annotations

import argparse
import io
import json
import time
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
import requests
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
    roc_curve,
)
from sklearn.model_selection import GroupShuffleSplit
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from ml.feature_extraction import (
    FEATURE_LABELS,
    MODEL_FEATURE_COLUMNS,
    extract_feature_vector,
    extract_registrable_domain,
    extract_url_body,
)

MODEL_VERSION = "2.0.0"
RANDOM_STATE = 42
UCI_PHIUSIIL_ZIP_URL = (
    "https://archive.ics.uci.edu/static/public/967/phiusiil+phishing+url+dataset.zip"
)
DATASET_CITATION = (
    "Prasad, A., & Chandra, S. (2024). PhiUSIIL Phishing URL (Website) [Dataset]. "
    "UCI Machine Learning Repository. https://doi.org/10.24432/C55D0Q (CC BY 4.0)."
)


def ensure_phiusiil_dataset(dataset_path: Path) -> Path:
    dataset_path.parent.mkdir(parents=True, exist_ok=True)
    if dataset_path.exists():
        return dataset_path
    print(f"Downloading UCI PhiUSIIL dataset from {UCI_PHIUSIIL_ZIP_URL} ...")
    res = requests.get(UCI_PHIUSIIL_ZIP_URL, timeout=60)
    res.raise_for_status()
    with zipfile.ZipFile(io.BytesIO(res.content)) as zf:
        csv_name = [n for n in zf.namelist() if n.lower().endswith(".csv")][0]
        with zf.open(csv_name) as src, dataset_path.open("wb") as dst:
            dst.write(src.read())
    return dataset_path


def preprocess_phiusiil(dataset_path: Path, full_mode: bool = False) -> pd.DataFrame:
    df = pd.read_csv(dataset_path, usecols=["URL", "label"]).dropna()
    df["url"] = df["URL"].astype(str).str.strip()
    df = df[df["url"].str.match(r"^https?://[^\s]+$", na=False)].copy()

    # PhiUSIIL raw labels: 1 = Legitimate, 0 = Phishing
    # Normalized target:   0 = Legitimate, 1 = Phishing
    df["target"] = (df["label"].astype(int) == 0).astype(int)

    # Remove conflicting labels for identical URLs and deduplicate
    label_counts = df.groupby("url")["target"].nunique()
    conflicting_urls = set(label_counts[label_counts > 1].index)
    if conflicting_urls:
        df = df[~df["url"].isin(conflicting_urls)]
    df = df.drop_duplicates(subset=["url"]).reset_index(drop=True)

    if not full_mode:
        # Quick balanced mode: 30,000 samples (15k legitimate, 15k phishing)
        per_class = min(15000, int(df["target"].value_counts().min()))
        pos = df[df["target"] == 1].sample(n=per_class, random_state=RANDOM_STATE)
        neg = df[df["target"] == 0].sample(n=per_class, random_state=RANDOM_STATE)
        df = pd.concat([pos, neg], ignore_index=True)
        df = df.sample(frac=1.0, random_state=RANDOM_STATE).reset_index(drop=True)

    df["group_domain"] = df["url"].map(extract_registrable_domain)
    return df[["url", "target", "group_domain"]]


def build_features(urls: list[str]) -> pd.DataFrame:
    rows = [{col: extract_feature_vector(u)[col] for col in MODEL_FEATURE_COLUMNS} for u in urls]
    frame = pd.DataFrame(rows, columns=MODEL_FEATURE_COLUMNS)
    frame["url_body"] = [extract_url_body(u) for u in urls]
    return frame


def _build_preprocessor() -> ColumnTransformer:
    return ColumnTransformer(
        transformers=[
            (
                "tfidf",
                TfidfVectorizer(
                    analyzer="char_wb",
                    ngram_range=(3, 5),
                    max_features=1200,
                    sublinear_tf=True,
                ),
                "url_body",
            ),
            ("lexical", StandardScaler(), MODEL_FEATURE_COLUMNS),
        ],
        sparse_threshold=0.3,
    )


def _compute_eval_bundle(
    name: str,
    model: Pipeline,
    X_split: pd.DataFrame,
    y_split: np.ndarray,
    train_seconds: float,
) -> dict[str, Any]:
    t0 = time.perf_counter()
    y_pred = model.predict(X_split)
    y_prob = model.predict_proba(X_split)[:, 1]
    pred_ms = ((time.perf_counter() - t0) / max(len(X_split), 1)) * 1000.0

    tn, fp, fn, tp = confusion_matrix(y_split, y_pred).ravel()
    fpr_rate = float(fp / max(fp + tn, 1))
    fnr_rate = float(fn / max(fn + tp, 1))

    fpr_curve, tpr_curve, _ = roc_curve(y_split, y_prob)
    # Downsample ROC curve to ~60 points for lightweight JSON storage & chart rendering
    step = max(1, len(fpr_curve) // 60)
    roc_points = [
        {"fpr": round(float(x), 4), "tpr": round(float(y), 4)}
        for x, y in zip(fpr_curve[::step], tpr_curve[::step])
    ]
    if roc_points[-1]["fpr"] != 1.0 or roc_points[-1]["tpr"] != 1.0:
        roc_points.append({"fpr": 1.0, "tpr": 1.0})

    return {
        "modelName": name,
        "accuracy": round(float(accuracy_score(y_split, y_pred)), 4),
        "precision": round(float(precision_score(y_split, y_pred, zero_division=0)), 4),
        "recall": round(float(recall_score(y_split, y_pred, zero_division=0)), 4),
        "f1Score": round(float(f1_score(y_split, y_pred, zero_division=0)), 4),
        "rocAuc": round(float(roc_auc_score(y_split, y_prob)), 4),
        "falsePositiveRate": round(fpr_rate, 4),
        "falseNegativeRate": round(fnr_rate, 4),
        "trainingDurationSeconds": round(train_seconds, 3),
        "predictionLatencyMsPerUrl": round(pred_ms, 4),
        "confusionMatrix": {
            "truePositive": int(tp),
            "falsePositive": int(fp),
            "trueNegative": int(tn),
            "falseNegative": int(fn),
        },
        "rocCurve": roc_points,
    }


def run_training(full_mode: bool = False, ml_root: Path | None = None) -> dict[str, Any]:
    root = ml_root or Path(__file__).resolve().parent
    dataset_path = ensure_phiusiil_dataset(root / "datasets" / "phiusiil_raw.csv")
    models_dir = root / "models"
    experiments_dir = root / "experiments"
    models_dir.mkdir(parents=True, exist_ok=True)
    experiments_dir.mkdir(parents=True, exist_ok=True)

    df = preprocess_phiusiil(dataset_path, full_mode=full_mode)
    X_all = build_features(df["url"].tolist())
    y_all = df["target"].to_numpy()
    groups = df["group_domain"].to_numpy()

    # GroupShuffleSplit: Train+Val (85%) vs Held-out Test (15%)
    gss_outer = GroupShuffleSplit(n_splits=1, test_size=0.15, random_state=RANDOM_STATE)
    train_val_idx, test_idx = next(gss_outer.split(X_all, y_all, groups))

    X_tv, y_tv, groups_tv = (
        X_all.iloc[train_val_idx].reset_index(drop=True),
        y_all[train_val_idx],
        groups[train_val_idx],
    )
    X_test, y_test = X_all.iloc[test_idx].reset_index(drop=True), y_all[test_idx]

    # Inner GroupShuffleSplit: Train (70% overall) vs Validation (15% overall)
    gss_inner = GroupShuffleSplit(n_splits=1, test_size=0.1765, random_state=RANDOM_STATE)
    train_idx, val_idx = next(gss_inner.split(X_tv, y_tv, groups_tv))

    X_train, y_train = X_tv.iloc[train_idx].reset_index(drop=True), y_tv[train_idx]
    X_val, y_val = X_tv.iloc[val_idx].reset_index(drop=True), y_tv[val_idx]

    candidates: dict[str, Pipeline] = {
        "Logistic Regression": Pipeline(
            [
                ("prep", _build_preprocessor()),
                ("clf", LogisticRegression(max_iter=1000, C=1.5, random_state=RANDOM_STATE)),
            ]
        ),
        "Random Forest": Pipeline(
            [
                ("prep", _build_preprocessor()),
                (
                    "clf",
                    RandomForestClassifier(
                        n_estimators=100,
                        max_depth=22,
                        min_samples_leaf=2,
                        random_state=RANDOM_STATE,
                        n_jobs=-1,
                    ),
                ),
            ]
        ),
    }

    trained_models: dict[str, Pipeline] = {}
    val_metrics: list[dict[str, Any]] = []
    test_metrics: list[dict[str, Any]] = []
    train_times: dict[str, float] = {}

    for name, pipe in candidates.items():
        t_start = time.perf_counter()
        pipe.fit(X_train, y_train)
        elapsed = time.perf_counter() - t_start
        train_times[name] = elapsed
        trained_models[name] = pipe

        val_res = _compute_eval_bundle(name, pipe, X_val, y_val, elapsed)
        test_res = _compute_eval_bundle(name, pipe, X_test, y_test, elapsed)
        val_metrics.append(val_res)
        test_metrics.append(test_res)

    # Select winning model strictly by validation F1-score (held-out test remains untouched for selection)
    best_val = max(val_metrics, key=lambda r: (r["f1Score"], r["rocAuc"]))
    active_name = best_val["modelName"]

    for row in test_metrics:
        row["isProduction"] = row["modelName"] == active_name
    for row in val_metrics:
        row["isProduction"] = row["modelName"] == active_name

    active_test = next(m for m in test_metrics if m["modelName"] == active_name)

    # Extract Random Forest global feature importances (Section 16)
    rf_pipe = trained_models["Random Forest"]
    rf_clf = rf_pipe.named_steps["clf"]
    rf_prep: ColumnTransformer = rf_pipe.named_steps["prep"]
    rf_names = rf_prep.get_feature_names_out()
    rf_imp = rf_clf.feature_importances_
    lexical_imp: list[tuple[str, str, float]] = []
    tfidf_imp_total = 0.0
    for fn_name, val in zip(rf_names, rf_imp):
        s_name = str(fn_name)
        if s_name.startswith("lexical__"):
            raw_col = s_name.removeprefix("lexical__")
            lexical_imp.append((raw_col, FEATURE_LABELS.get(raw_col, raw_col), float(val)))
        else:
            tfidf_imp_total += float(val)

    global_importance = [
        ("char_ngrams_tfidf", "URL Character N-Gram Patterns", tfidf_imp_total),
        *lexical_imp,
    ]
    global_importance.sort(key=lambda x: x[2], reverse=True)
    feature_importance_list = [
        {"feature": f, "label": lbl, "importance": round(score, 4)}
        for f, lbl, score in global_importance[:14]
    ]

    trained_at = datetime.now(timezone.utc).isoformat()

    # Save both trained model pipelines plus active model metadata
    for name, pipe in trained_models.items():
        slug = name.lower().replace(" ", "_")
        bundle = {
            "model": pipe,
            "model_name": name,
            "model_version": MODEL_VERSION,
            "feature_columns": MODEL_FEATURE_COLUMNS,
            "trained_at": trained_at,
        }
        joblib.dump(bundle, models_dir / f"{slug}.joblib", compress=3)

    active_bundle = {
        "model": trained_models[active_name],
        "model_name": active_name,
        "model_version": MODEL_VERSION,
        "feature_columns": MODEL_FEATURE_COLUMNS,
        "trained_at": trained_at,
    }
    joblib.dump(active_bundle, models_dir / "active_model.joblib", compress=3)

    metrics_payload: dict[str, Any] = {
        "dataset": {
            "name": "UCI PhiUSIIL Phishing URL Dataset",
            "sourceUrl": "https://archive.ics.uci.edu/dataset/967/phiusiil+phishing+url+dataset",
            "citation": DATASET_CITATION,
            "license": "CC BY 4.0",
            "labelMapping": {
                "rawDataset": {"1": "Legitimate", "0": "Phishing"},
                "normalizedModelTarget": {"0": "Legitimate", "1": "Phishing"},
            },
            "splitStrategy": "Domain-grouped GroupShuffleSplit (70% train / 15% validation / 15% test)",
            "totalSamples": int(len(df)),
            "trainingSamples": int(len(X_train)),
            "validationSamples": int(len(X_val)),
            "testingSamples": int(len(X_test)),
            "legitimateSamples": int((y_all == 0).sum()),
            "phishingSamples": int((y_all == 1).sum()),
            "featureCount": len(MODEL_FEATURE_COLUMNS),
            "phishingRatio": round(float(np.mean(y_all)), 4),
            "mode": "full" if full_mode else "quick_balanced",
        },
        "activeModel": {
            "name": active_name,
            "version": MODEL_VERSION,
            "trainedAt": trained_at,
            "selectionCriterion": "Highest validation F1-score",
            "classificationThreshold": 0.5,
            "accuracy": active_test["accuracy"],
            "precision": active_test["precision"],
            "recall": active_test["recall"],
            "f1Score": active_test["f1Score"],
            "rocAuc": active_test["rocAuc"],
            "trainingDurationSeconds": active_test["trainingDurationSeconds"],
            "predictionLatencyMsPerUrl": active_test["predictionLatencyMsPerUrl"],
        },
        "validationModels": val_metrics,
        "models": test_metrics,
        "confusionMatrix": active_test["confusionMatrix"],
        "featureImportance": feature_importance_list,
        "supportsFeatureImportance": True,
        "featureImportanceNote": (
            "Random Forest global Gini importance across the training corpus; "
            "represents global model behavior, not a causal proof for a single URL."
        ),
    }

    (root / "metrics.json").write_text(json.dumps(metrics_payload, indent=2), encoding="utf-8")
    # Save experiment CSV table as well
    pd.DataFrame(
        [
            {
                "Model": m["modelName"],
                "Split": "Test",
                "Accuracy": m["accuracy"],
                "Precision": m["precision"],
                "Recall": m["recall"],
                "F1_Score": m["f1Score"],
                "ROC_AUC": m["rocAuc"],
                "FPR": m["falsePositiveRate"],
                "FNR": m["falseNegativeRate"],
                "Train_Sec": m["trainingDurationSeconds"],
                "Pred_ms_per_URL": m["predictionLatencyMsPerUrl"],
                "Selected": m["isProduction"],
            }
            for m in test_metrics
        ]
    ).to_csv(experiments_dir / "model_comparison.csv", index=False)

    return metrics_payload


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Train PhishGuard ML models on UCI PhiUSIIL")
    parser.add_argument("--full", action="store_true", help="Train on full deduplicated dataset")
    args = parser.parse_args()
    result = run_training(full_mode=args.full)
    print(json.dumps(result["activeModel"], indent=2))
