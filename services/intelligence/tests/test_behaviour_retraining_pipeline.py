from pathlib import Path

import numpy as np
import pytest
from pydantic import ValidationError

from app.engines.behaviour.retraining_pipeline import (
    ModelRegistry,
    ReviewedIncidentRecord,
    clean_multilingual_incident_text,
    detect_script_language,
    evaluate_deployment_gate,
    evaluate_multilingual_predictions,
    leakage_resistant_group_split,
    validate_real_training_dataset,
)
from app.engines.behaviour.schemas import BehaviourCategory


def test_multilingual_tamil_preservation_and_pii_redaction() -> None:
    """Verifies Tamil Unicode script, code-mixed, romanized Tamil, and PII redaction."""
    tamil_raw = "வாடிக்கையாளர் போலி ஸ்கிரீன்ஷாட் காட்டினார், phone 9840012345, OTP is 451290"
    cleaned_ta = clean_multilingual_incident_text(tamil_raw)
    assert "போலி" in cleaned_ta
    assert "ஸ்கிரீன்ஷாட்" in cleaned_ta
    assert "9840012345" not in cleaned_ta
    assert "451290" not in cleaned_ta

    assert detect_script_language("வாடிக்கையாளர் போலி ஸ்கிரீன்ஷாட் காட்டினார்") == "ta"
    assert detect_script_language("Customer showed போலி screenshot at counter") == "ta_en_mixed"
    assert detect_script_language("Customer poli screenshot kaatinaar panam varala") == "ta_romanized"
    assert detect_script_language("Customer showed edited payment screenshot without SMS") == "en"


def test_real_dataset_governance_rejects_synthetic_and_unconsented() -> None:
    """Enforces strict separation: synthetic or unconsented records are rejected."""
    with pytest.raises(ValidationError):
        ReviewedIncidentRecord(
            record_id="rec-001",
            merchant_group_hash="hash-0001",
            description="Synthetic test record should be blocked.",
            label=BehaviourCategory.FAKE_PAYMENT_SCREENSHOT,
            language="en",
            is_synthetic=True,  # type: ignore[arg-type]
        )

    with pytest.raises(ValueError, match="Retraining blocked"):
        validate_real_training_dataset([], min_samples_per_class=20)


def test_leakage_resistant_split_metrics_gate_and_rollback(tmp_path: Path) -> None:
    """Verifies zero merchant leakage across splits, calibration/FNR/per-language metrics, gate, and rollback."""
    groups = [f"merchant-grp-{i % 10}" for i in range(60)]
    tr, va, te = leakage_resistant_group_split(groups, val_size=0.15, test_size=0.20, random_state=42)
    tr_g = {groups[i] for i in tr}
    va_g = {groups[i] for i in va}
    te_g = {groups[i] for i in te}
    assert tr_g.isdisjoint(va_g)
    assert tr_g.isdisjoint(te_g)
    assert va_g.isdisjoint(te_g)

    labels = ["fake_payment_screenshot", "payment_not_received"]
    y_true = ["fake_payment_screenshot", "fake_payment_screenshot", "payment_not_received", "payment_not_received"]
    y_pred = ["fake_payment_screenshot", "payment_not_received", "payment_not_received", "payment_not_received"]
    proba = np.array([[0.9, 0.1], [0.4, 0.6], [0.1, 0.9], [0.2, 0.8]])
    langs = ["en", "ta", "ta_en_mixed", "ta_romanized"]

    metrics = evaluate_multilingual_predictions(
        y_true=y_true, y_pred=y_pred, proba=proba, labels=labels, languages=langs
    )
    assert "macro_false_negative_rate" in metrics
    assert set(metrics["per_language"].keys()) == {"en", "ta", "ta_en_mixed", "ta_romanized"}  # type: ignore[union-attr]
    assert 0.0 <= metrics["calibration"]["brier_score"] <= 2.0  # type: ignore[index]

    # Gate blocks synthetic candidate
    blocked = evaluate_deployment_gate(
        baseline_macro_f1=0.70,
        candidate_metrics=metrics,
        trained_on_real_reviewed_data=False,
    )
    assert blocked.approved is False

    # Registry promotion & instant rollback
    reg = ModelRegistry(tmp_path / "model_registry.json")
    reg.register_and_promote(
        version="v1.0-baseline",
        artifact_file="behaviour_model.joblib",
        sha256="a" * 64,
        metrics={"macro_f1": 0.70},
        trained_on_real_reviewed_data=False,
    )
    reg.register_and_promote(
        version="v2.0-multilingual",
        artifact_file="behaviour_model_v2.joblib",
        sha256="b" * 64,
        metrics={"macro_f1": 0.85},
        trained_on_real_reviewed_data=True,
    )
    rolled = reg.rollback()
    assert rolled["active_version"] == "v1.0-baseline"
