import numpy as np
from sklearn.metrics import (
    confusion_matrix,
    precision_recall_fscore_support,
)


def compute_classification_metrics(
    y_true: np.ndarray,
    y_pred: np.ndarray,
    labels: list[str],
) -> dict:
    """
    Computes per-class and macro/weighted Precision, Recall, F1-score,
    Confusion Matrix, and False-Positive Rate (FPR = FP / (FP + TN)).
    """
    cm = confusion_matrix(y_true, y_pred, labels=labels)
    prec, rec, f1, support = precision_recall_fscore_support(y_true, y_pred, labels=labels, average=None, zero_division=0)

    per_class: dict[str, dict[str, float | int]] = {}
    fpr_values: list[float] = []
    total = int(cm.sum())

    for i, label in enumerate(labels):
        tp = int(cm[i, i])
        fp = int(cm[:, i].sum() - tp)
        fn = int(cm[i, :].sum() - tp)
        tn = int(total - tp - fp - fn)
        fpr = float(fp / (fp + tn)) if (fp + tn) > 0 else 0.0
        fpr_values.append(fpr)
        per_class[label] = {
            "precision": round(float(prec[i]), 4),
            "recall": round(float(rec[i]), 4),
            "f1_score": round(float(f1[i]), 4),
            "false_positive_rate": round(fpr, 4),
            "support": int(support[i]),
        }

    macro_p = float(np.mean(prec))
    macro_r = float(np.mean(rec))
    macro_f1 = float(np.mean(f1))
    macro_fpr = float(np.mean(fpr_values))

    weights = support / max(support.sum(), 1)
    weighted_f1 = float(np.sum(f1 * weights))

    return {
        "macro_precision": round(macro_p, 4),
        "macro_recall": round(macro_r, 4),
        "macro_f1": round(macro_f1, 4),
        "weighted_f1": round(weighted_f1, 4),
        "macro_false_positive_rate": round(macro_fpr, 4),
        "per_class": per_class,
        "labels": labels,
        "confusion_matrix": cm.tolist(),
    }
