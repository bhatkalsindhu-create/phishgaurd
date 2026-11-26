"""Generate Matplotlib experiment charts and evaluation summaries from ml/metrics.json."""

from __future__ import annotations

import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np


def generate_experiment_charts(ml_root: Path | None = None) -> list[str]:
    root = ml_root or Path(__file__).resolve().parent
    metrics_path = root / "metrics.json"
    if not metrics_path.exists():
        raise FileNotFoundError("ml/metrics.json not found. Run `python -m ml.train` first.")

    data = json.loads(metrics_path.read_text(encoding="utf-8"))
    exp_dir = root / "experiments"
    exp_dir.mkdir(parents=True, exist_ok=True)
    generated: list[str] = []

    plt.style.use("dark_background")

    # 1. Model Comparison Bar Chart
    models = data["models"]
    names = [m["modelName"] for m in models]
    metric_keys = ["accuracy", "precision", "recall", "f1Score", "rocAuc"]
    metric_labels = ["Accuracy", "Precision", "Recall", "F1-Score", "ROC-AUC"]
    colors = ["#00D9FF", "#8B5CF6", "#22C55E", "#F59E0B", "#38BDF8"]

    fig, ax = plt.subplots(figsize=(9, 5))
    x = np.arange(len(names))
    width = 0.15
    for idx, (key, label, color) in enumerate(zip(metric_keys, metric_labels, colors)):
        vals = [m[key] * 100 for m in models]
        ax.bar(x + (idx - 2) * width, vals, width, label=label, color=color)

    ax.set_ylabel("Score (%)")
    ax.set_title("UCI PhiUSIIL Held-Out Test Performance Comparison")
    ax.set_xticks(x)
    ax.set_xticklabels(names)
    ax.set_ylim(0, 105)
    ax.legend(loc="lower right", frameon=True)
    ax.grid(axis="y", alpha=0.2)
    comp_path = exp_dir / "model_comparison.png"
    fig.tight_layout()
    fig.savefig(comp_path, dpi=140)
    plt.close(fig)
    generated.append(str(comp_path))

    # 2. ROC Curve Comparison
    fig, ax = plt.subplots(figsize=(7, 5))
    for m, col in zip(models, ["#00D9FF", "#8B5CF6"]):
        pts = m["rocCurve"]
        ax.plot(
            [p["fpr"] for p in pts],
            [p["tpr"] for p in pts],
            linewidth=2.2,
            color=col,
            label=f"{m['modelName']} (AUC = {m['rocAuc']:.4f})",
        )
    ax.plot([0, 1], [0, 1], linestyle="--", color="#94A3B8", linewidth=1)
    ax.set_xlabel("False Positive Rate")
    ax.set_ylabel("True Positive Rate")
    ax.set_title("ROC Curve Comparison (Held-Out Test Set)")
    ax.legend(loc="lower right")
    ax.grid(alpha=0.2)
    roc_path = exp_dir / "roc_curves.png"
    fig.tight_layout()
    fig.savefig(roc_path, dpi=140)
    plt.close(fig)
    generated.append(str(roc_path))

    # 3. Confusion Matrices Side-by-Side
    fig, axes = plt.subplots(1, len(models), figsize=(10, 4.2))
    if len(models) == 1:
        axes = [axes]
    for ax_cm, m in zip(axes, models):
        cm = m["confusionMatrix"]
        matrix = np.array(
            [
                [cm["trueNegative"], cm["falsePositive"]],
                [cm["falseNegative"], cm["truePositive"]],
            ]
        )
        im = ax_cm.imshow(matrix, cmap="Blues")
        ax_cm.set_title(m["modelName"])
        ax_cm.set_xticks([0, 1])
        ax_cm.set_yticks([0, 1])
        ax_cm.set_xticklabels(["Pred Legit", "Pred Phish"])
        ax_cm.set_yticklabels(["Actual Legit", "Actual Phish"])
        for i in range(2):
            for j in range(2):
                ax_cm.text(
                    j,
                    i,
                    str(matrix[i, j]),
                    ha="center",
                    va="center",
                    color="#060914" if matrix[i, j] > matrix.max() * 0.5 else "#F8FAFC",
                    fontweight="bold",
                )
        fig.colorbar(im, ax=ax_cm, fraction=0.046, pad=0.04)
    cm_path = exp_dir / "confusion_matrices.png"
    fig.tight_layout()
    fig.savefig(cm_path, dpi=140)
    plt.close(fig)
    generated.append(str(cm_path))

    # 4. Random Forest Global Feature Importance
    fi = data.get("featureImportance", [])
    if fi:
        fig, ax = plt.subplots(figsize=(9, 5.5))
        labels = [item["label"] for item in reversed(fi)]
        scores = [item["importance"] for item in reversed(fi)]
        ax.barh(labels, scores, color="#00D9FF")
        ax.set_xlabel("Relative Gini Importance")
        ax.set_title("Random Forest Global Feature Importance (Top Features)")
        ax.grid(axis="x", alpha=0.2)
        fi_path = exp_dir / "feature_importance.png"
        fig.tight_layout()
        fig.savefig(fi_path, dpi=140)
        plt.close(fig)
        generated.append(str(fi_path))

    return generated


if __name__ == "__main__":
    paths = generate_experiment_charts()
    print("Generated charts:", paths)
