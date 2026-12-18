from pathlib import Path

from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.engines.behaviour.features import (
    assess_evidence_metadata,
    identify_behaviour_patterns,
)
from app.engines.behaviour.inference import BehaviourIntelligenceEngine
from app.engines.behaviour.preprocessing import clean_incident_text, request_to_dataframe
from app.engines.behaviour.schemas import (
    BehaviourCategory,
    EvidenceMetadataInput,
    IncidentAnalysisRequest,
)
from app.engines.behaviour.synthetic_data import generate_synthetic_dataset
from app.engines.behaviour.training import run_training_experiment
from app.main import create_app


def test_synthetic_dataset_is_explicitly_labelled_and_balanced():
    df = generate_synthetic_dataset(samples_per_class=25, random_seed=42)
    assert len(df) == 25 * len(BehaviourCategory)
    assert bool(df["is_synthetic_dev_data"].all()) is True
    assert set(df["label"].unique()) == {c.value for c in BehaviourCategory}


def test_preprocessing_and_feature_dataframe():
    cleaned = clean_incident_text("  Customer showed ₹240 fake screenshot!!  ")
    assert cleaned == "customer showed rs 240 fake screenshot"

    req = IncidentAnalysisRequest(
        description="Uploaded receipt has photoshop tag and cropped top status bar for Rs 350",
        amount_inr=350.0,
        occurred_hour=19,
        rushed_exit_reported=True,
        evidence_metadata=EvidenceMetadataInput(
            has_evidence=True,
            mime_type="image/png",
            file_size_bytes=92_000,
            image_width=1080,
            image_height=1920,
            exif_software_tag="Adobe Photoshop",
            exif_timestamp_delta_minutes=45,
            status_bar_cropped=True,
        ),
    )
    df = request_to_dataframe(req)
    assert len(df) == 1
    assert int(df.loc[0, "has_editing_software_tag"]) == 1
    assert int(df.loc[0, "exif_timestamp_mismatch"]) == 1
    assert int(df.loc[0, "status_bar_cropped"]) == 1


def test_behaviour_patterns_and_evidence_metadata_assessment():
    req = IncidentAnalysisRequest(
        description="Customer hurried out after playing fake audio speaker beep; mentioned bank OTP is 4412",
        amount_inr=420.0,
        occurred_hour=19,
        rushed_exit_reported=True,
        evidence_metadata=EvidenceMetadataInput(
            has_evidence=True,
            mime_type="image/png",
            file_size_bytes=18_000,
            image_width=900,
            image_height=1000,
            exif_software_tag="PicsArt Editor",
            exif_timestamp_delta_minutes=60,
            status_bar_cropped=True,
        ),
    )
    patterns = identify_behaviour_patterns(req)
    assert "rushed_counter_exit_pattern" in patterns
    assert "confirmation_spoof_cue" in patterns
    assert "peak_evening_rush_window" in patterns

    ev = assess_evidence_metadata(req)
    assert ev.metadata_risk_signal == "elevated"
    assert len(ev.anomalies_detected) >= 3
    assert ev.sensitive_credential_warning is not None


def test_reproducible_training_evaluation_and_persistence(tmp_path: Path):
    report = run_training_experiment(
        artifact_dir=tmp_path,
        samples_per_class=40,
        random_seed=42,
    )
    assert report["trained_on_synthetic_data"] is True
    assert set(report["algorithm_comparison"].keys()) == {
        "logistic_regression",
        "calibrated_linear_svc",
        "random_forest",
    }

    selected = report["selected_metrics"]
    assert 0.0 <= selected["macro_precision"] <= 1.0
    assert 0.0 <= selected["macro_recall"] <= 1.0
    assert 0.0 <= selected["macro_f1"] <= 1.0
    assert 0.0 <= selected["macro_false_positive_rate"] <= 1.0
    assert (tmp_path / "behaviour_model.joblib").exists()
    assert (tmp_path / "evaluation_report.json").exists()

    # Verify reload & explainable inference from persisted joblib artifact
    engine = BehaviourIntelligenceEngine(artifact_path=tmp_path / "behaviour_model.joblib")
    sample = IncidentAnalysisRequest(
        description="Customer displayed cropped green UPI payment success screenshot for Rs 240 with no bank SMS",
        amount_inr=240.0,
        occurred_hour=18,
        rushed_exit_reported=True,
        evidence_metadata=EvidenceMetadataInput(
            has_evidence=True,
            mime_type="image/png",
            file_size_bytes=120_000,
            image_width=1080,
            image_height=1920,
            status_bar_cropped=True,
        ),
    )
    result = engine.analyze(sample)
    assert result.predicted_category in set(BehaviourCategory)
    assert 0.0 <= result.confidence_score <= 100.0
    assert len(result.top_explanations) >= 1
    assert len(result.similar_incidents) == 3
    assert all(m.is_synthetic_reference for m in result.similar_incidents)
    assert "NOT proof of fraud" in result.advisory_disclaimer
    assert result.trained_on_synthetic_data is True


def test_prediction_api_auth_and_endpoints():
    settings = get_settings()
    app = create_app()
    client = TestClient(app)

    # Missing internal token -> 401
    unauth = client.post(
        "/internal/v1/behaviour/analyze",
        json={"description": "Customer showed fake green payment screen at counter."},
    )
    assert unauth.status_code == 401

    headers = {"X-Internal-Service-Token": settings.intelligence_internal_token}

    health = client.get("/internal/v1/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    info = client.get("/internal/v1/behaviour/model-info", headers=headers)
    assert info.status_code == 200
    assert info.json()["trained_on_synthetic_data"] is True

    analyze = client.post(
        "/internal/v1/behaviour/analyze",
        headers=headers,
        json={
            "description": "Caller sent a UPI collect request asking staff to enter UPI PIN to receive Rs 1500 advance",
            "amount_inr": 1500.0,
            "occurred_hour": 14,
        },
    )
    assert analyze.status_code == 200, analyze.text
    body = analyze.json()
    assert body["predicted_category"] == BehaviourCategory.OTHER_SUSPICIOUS_INCIDENTS.value
    assert body["evidence_assessment"]["sensitive_credential_warning"] is not None
    assert "NOT classify any individual as a criminal" in body["advisory_disclaimer"]

    sim = client.post(
        "/internal/v1/behaviour/similarity",
        headers=headers,
        json={
            "incident": {
                "description": "Audio chime played from customer phone speaker mimicking soundbox for Rs 420",
                "amount_inr": 420.0,
            },
            "top_k": 2,
        },
    )
    assert sim.status_code == 200
    assert len(sim.json()) == 2
