"""
Multilingual Retraining, Leakage-Resistant Evaluation, and Rollback Registry
for UPI Guard 2.0 — Engine A (Behaviour Intelligence).

Governance rules:
  1. Synthetic development data and human-reviewed real data are strictly separated.
  2. Real-world retraining REQUIRES human_reviewed=True, consent_verified=True,
     anonymized=True, and is_synthetic=False on every record.
  3. Preserves Tamil Unicode script (U+0B80..U+0BFF), English, Tamil-English
     code-mixed text, and romanized Tamil (Tanglish).
  4. Uses merchant-grouped train/validation/test separation to prevent leakage.
  5. Evaluates Precision, Recall, F1, FPR, FNR, Confusion Matrix, per-language
     performance, and probability calibration (Brier score + ECE).
  6. Deployment gate blocks replacing the active model unless real-world data
     and metric improvement thresholds are satisfied; supports instant rollback.
"""

import json
import re
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Literal

import numpy as np
from pydantic import BaseModel, ConfigDict, Field
from sklearn.compose import ColumnTransformer
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics import confusion_matrix, f1_score, precision_score, recall_score
from sklearn.model_selection import GroupShuffleSplit
from sklearn.preprocessing import StandardScaler

from app.ai.sanitizer import redact_sensitive_info
from app.engines.behaviour.features import NUMERIC_FEATURES
from app.engines.behaviour.schemas import BehaviourCategory

# Preserves ASCII alphanumerics + Tamil Unicode block (U+0B80..U+0BFF) + rupee/amount punctuation
MULTILINGUAL_NON_TEXT_RE = re.compile(r"[^\u0B80-\u0BFFa-zA-Z0-9\s₹.,/-]+")
TAMIL_CHAR_RE = re.compile(r"[\u0B80-\u0BFF]")
LATIN_WORD_RE = re.compile(r"[a-zA-Z]{2,}")
WHITESPACE_RE = re.compile(r"\s+")

ROMANIZED_TAMIL_CUES = frozenset(
    {
        "poli",
        "panam",
        "varala",
        "varavillai",
        "kattinaar",
        "kaatinaar",
        "kadai",
        "satham",
        "vangi",
        "anuppinen",
        "emaatram",
    }
)

LanguageCode = Literal["en", "ta", "ta_en_mixed", "ta_romanized"]


def clean_multilingual_incident_text(raw_text: str) -> str:
    """
    Redacts PII and normalizes incident text while preserving native Tamil Unicode
    script (U+0B80..U+0BFF), English, code-mixed Tamil-English, and romanized Tamil.
    """
    redacted, _ = redact_sensitive_info(raw_text)
    text = redacted.strip().lower()
    text = text.replace("rs.", "rs ").replace("₹", "rs ")
    text = MULTILINGUAL_NON_TEXT_RE.sub(" ", text)
    return WHITESPACE_RE.sub(" ", text).strip()


def detect_script_language(text: str) -> LanguageCode:
    has_tamil = bool(TAMIL_CHAR_RE.search(text))
    has_latin = bool(LATIN_WORD_RE.search(text))
    if has_tamil and has_latin:
        return "ta_en_mixed"
    if has_tamil:
        return "ta"
    tokens = set(re.findall(r"[a-z]+", text.lower()))
    if tokens & ROMANIZED_TAMIL_CUES:
        return "ta_romanized"
    return "en"


class ReviewedIncidentRecord(BaseModel):
    """Strict provenance-enforced schema for real human-reviewed retraining data."""

    model_config = ConfigDict(extra="forbid")

    record_id: str = Field(min_length=4, max_length=64)
    merchant_group_hash: str = Field(min_length=8, max_length=64)
    description: str = Field(min_length=10, max_length=2000)
    label: BehaviourCategory
    language: LanguageCode
    is_synthetic: Literal[False] = False
    human_reviewed: Literal[True] = True
    consent_verified: Literal[True] = True
    anonymized: Literal[True] = True


def validate_real_training_dataset(
    records: list[ReviewedIncidentRecord],
    *,
    min_samples_per_class: int = 20,
) -> dict[str, int]:
    """
    Enforces real-world dataset governance before retraining:
      - Rejects empty or synthetic datasets.
      - Requires minimum class balance across all 6 BehaviourCategory labels.
      - Requires at least 3 distinct merchant groups to allow leakage-free splitting.
    """
    if not records:
        raise ValueError("Retraining blocked: no human-reviewed real-world records provided.")
    counts: dict[str, int] = {cat.value: 0 for cat in BehaviourCategory}
    groups: set[str] = set()
    for rec in records:
        counts[rec.label.value] += 1
        groups.add(rec.merchant_group_hash)

    underrepresented = {k: v for k, v in counts.items() if v < min_samples_per_class}
    if underrepresented:
        raise ValueError(
            f"Retraining blocked: insufficient real-world samples per class (<{min_samples_per_class}): {underrepresented}"
        )
    if len(groups) < 3:
        raise ValueError("Retraining blocked: at least 3 distinct merchant groups required for leakage-free splits.")
    return counts


def build_multilingual_feature_extractor() -> ColumnTransformer:
    """
    Lightweight multilingual feature extractor (no heavy multi-GB LLM required):
      1. Unicode word TF-IDF supporting English + Tamil script + romanized Tamil.
      2. Character n-gram TF-IDF (3-5 chars) capturing Tamil agglutinative morphology
         and code-mixed spelling variants.
      3. Standardized behavioral + evidence metadata numeric signals.
    """
    return ColumnTransformer(
        transformers=[
            (
                "word_tfidf",
                TfidfVectorizer(
                    ngram_range=(1, 2),
                    max_features=1200,
                    min_df=2,
                    sublinear_tf=True,
                    token_pattern=r"(?u)\b[\w\u0B80-\u0BFF]{2,}\b",
                ),
                "clean_text",
            ),
            (
                "char_tfidf",
                TfidfVectorizer(
                    analyzer="char_wb",
                    ngram_range=(3, 5),
                    max_features=1500,
                    min_df=2,
                    sublinear_tf=True,
                ),
                "clean_text",
            ),
            ("num_signals", StandardScaler(), NUMERIC_FEATURES),
        ],
        remainder="drop",
        sparse_threshold=0.3,
    )


def leakage_resistant_group_split(
    groups: list[str],
    *,
    val_size: float = 0.15,
    test_size: float = 0.20,
    random_state: int = 42,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Splits indices into train/val/test with ZERO merchant-group overlap across splits."""
    indices = np.arange(len(groups))
    groups_arr = np.asarray(groups)

    gss_test = GroupShuffleSplit(n_splits=1, test_size=test_size, random_state=random_state)
    train_val_rel, test_idx = next(gss_test.split(indices, groups=groups_arr))

    rel_val = val_size / (1.0 - test_size)
    gss_val = GroupShuffleSplit(n_splits=1, test_size=rel_val, random_state=random_state + 1)
    train_rel, val_rel = next(gss_val.split(train_val_rel, groups=groups_arr[train_val_rel]))

    train_idx = train_val_rel[train_rel]
    val_idx = train_val_rel[val_rel]
    return train_idx, val_idx, test_idx


def compute_calibration_metrics(
    y_true_idx: np.ndarray,
    proba: np.ndarray,
    n_bins: int = 10,
) -> dict[str, float]:
    """Computes multi-class Brier score and Expected Calibration Error (ECE)."""
    n_samples, n_classes = proba.shape
    one_hot = np.zeros((n_samples, n_classes), dtype=float)
    one_hot[np.arange(n_samples), y_true_idx] = 1.0
    brier = float(np.mean(np.sum((proba - one_hot) ** 2, axis=1)))

    confidences = np.max(proba, axis=1)
    predictions = np.argmax(proba, axis=1)
    accuracies = (predictions == y_true_idx).astype(float)

    ece = 0.0
    bin_edges = np.linspace(0.0, 1.0, n_bins + 1)
    for i in range(n_bins):
        mask = (confidences > bin_edges[i]) & (confidences <= bin_edges[i + 1])
        if np.any(mask):
            ece += float(np.mean(mask)) * abs(float(np.mean(accuracies[mask])) - float(np.mean(confidences[mask])))
    return {"brier_score": round(brier, 4), "ece": round(ece, 4)}


def evaluate_multilingual_predictions(
    *,
    y_true: list[str],
    y_pred: list[str],
    proba: np.ndarray,
    labels: list[str],
    languages: list[str],
) -> dict[str, object]:
    """Full audit evaluation: Precision, Recall, F1, FPR, FNR, Confusion Matrix, per-language, calibration."""
    cm = confusion_matrix(y_true, y_pred, labels=labels)
    total = int(cm.sum())
    fprs: list[float] = []
    fnrs: list[float] = []
    for idx in range(len(labels)):
        tp = int(cm[idx, idx])
        fp = int(cm[:, idx].sum() - tp)
        fn = int(cm[idx, :].sum() - tp)
        tn = int(total - tp - fp - fn)
        fprs.append(fp / (fp + tn) if (fp + tn) > 0 else 0.0)
        fnrs.append(fn / (fn + tp) if (fn + tp) > 0 else 0.0)

    label_to_idx = {lbl: i for i, lbl in enumerate(labels)}
    y_true_idx = np.asarray([label_to_idx[y] for y in y_true], dtype=int)
    cal = compute_calibration_metrics(y_true_idx, proba)

    per_language: dict[str, dict[str, float | int]] = {}
    for lang in sorted(set(languages)):
        idxs = [i for i, lg in enumerate(languages) if lg == lang]
        yt_l = [y_true[i] for i in idxs]
        yp_l = [y_pred[i] for i in idxs]
        per_language[lang] = {
            "support": len(idxs),
            "macro_f1": round(float(f1_score(yt_l, yp_l, average="macro", zero_division=0)), 4),
            "accuracy": round(sum(1 for a, b in zip(yt_l, yp_l, strict=True) if a == b) / len(idxs), 4),
        }

    return {
        "macro_precision": round(float(precision_score(y_true, y_pred, labels=labels, average="macro", zero_division=0)), 4),
        "macro_recall": round(float(recall_score(y_true, y_pred, labels=labels, average="macro", zero_division=0)), 4),
        "macro_f1": round(float(f1_score(y_true, y_pred, labels=labels, average="macro", zero_division=0)), 4),
        "macro_false_positive_rate": round(float(np.mean(fprs)), 4),
        "macro_false_negative_rate": round(float(np.mean(fnrs)), 4),
        "confusion_matrix": cm.tolist(),
        "per_language": per_language,
        "calibration": cal,
    }


@dataclass(frozen=True)
class DeploymentGateResult:
    approved: bool
    reasons: list[str]


def evaluate_deployment_gate(
    *,
    baseline_macro_f1: float,
    candidate_metrics: dict[str, object],
    trained_on_real_reviewed_data: bool,
    min_f1_improvement: float = 0.01,
    max_macro_fpr: float = 0.05,
    max_macro_fnr: float = 0.15,
    max_ece: float = 0.12,
) -> DeploymentGateResult:
    """Blocks model promotion unless real-world data and all quality/calibration gates pass."""
    reasons: list[str] = []
    if not trained_on_real_reviewed_data:
        reasons.append("Candidate was NOT trained on real human-reviewed merchant data.")
    cand_f1 = float(candidate_metrics["macro_f1"])  # type: ignore[arg-type]
    cand_fpr = float(candidate_metrics["macro_false_positive_rate"])  # type: ignore[arg-type]
    cand_fnr = float(candidate_metrics["macro_false_negative_rate"])  # type: ignore[arg-type]
    cand_ece = float(candidate_metrics["calibration"]["ece"])  # type: ignore[index]

    if cand_f1 < baseline_macro_f1 + min_f1_improvement:
        reasons.append(f"Macro-F1 ({cand_f1}) did not improve over baseline ({baseline_macro_f1}) by >= {min_f1_improvement}.")
    if cand_fpr > max_macro_fpr:
        reasons.append(f"Macro-FPR ({cand_fpr}) exceeds max threshold ({max_macro_fpr}).")
    if cand_fnr > max_macro_fnr:
        reasons.append(f"Macro-FNR ({cand_fnr}) exceeds max threshold ({max_macro_fnr}).")
    if cand_ece > max_ece:
        reasons.append(f"Calibration ECE ({cand_ece}) exceeds max threshold ({max_ece}).")
    return DeploymentGateResult(approved=len(reasons) == 0, reasons=reasons)


class ModelRegistry:
    """Versioned artifact metadata store supporting safe promotion and instant rollback."""

    def __init__(self, registry_path: Path) -> None:
        self._path = registry_path

    def load(self) -> dict[str, object]:
        if not self._path.exists():
            return {"active_version": None, "previous_version": None, "versions": {}}
        return json.loads(self._path.read_text(encoding="utf-8"))

    def register_and_promote(
        self,
        *,
        version: str,
        artifact_file: str,
        sha256: str,
        metrics: dict[str, object],
        trained_on_real_reviewed_data: bool,
    ) -> dict[str, object]:
        data = self.load()
        versions: dict[str, object] = dict(data.get("versions", {}))  # type: ignore[arg-type]
        versions[version] = {
            "artifact_file": artifact_file,
            "sha256": sha256,
            "trained_on_real_reviewed_data": trained_on_real_reviewed_data,
            "metrics": metrics,
            "registered_at_utc": datetime.now(UTC).isoformat(),
        }
        prev = data.get("active_version")
        updated = {
            "active_version": version,
            "previous_version": prev,
            "versions": versions,
        }
        self._path.write_text(json.dumps(updated, indent=2), encoding="utf-8")
        return updated

    def rollback(self) -> dict[str, object]:
        data = self.load()
        prev = data.get("previous_version")
        if not prev:
            raise ValueError("No previous model version available for rollback.")
        data["active_version"], data["previous_version"] = prev, data.get("active_version")
        self._path.write_text(json.dumps(data, indent=2), encoding="utf-8")
        return data
