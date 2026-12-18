from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.engines.geospatial.correlator import (
    correlate_incidents,
    haversine_meters,
    snap_privacy_grid,
)
from app.engines.geospatial.evaluation import evaluate_geospatial_clustering
from app.engines.geospatial.schemas import (
    CorrelationConfig,
    CorrelationRequest,
    GeoEvidenceSummary,
    GeoIncidentInput,
)
from app.engines.geospatial.synthetic_geo import generate_synthetic_geo_dataset
from app.main import create_app


def test_haversine_and_privacy_grid_snapping():
    dist = haversine_meters(13.0418, 80.2341, 13.0450, 80.2400)
    assert 650 < dist < 850
    f_lat, f_lng = snap_privacy_grid(13.041823, 80.234157, grid_meters=500.0)
    assert (f_lat, f_lng) != (13.041823, 80.234157)


def test_nearby_unrelated_incidents_are_not_automatically_connected():
    now = datetime(2026, 12, 18, 12, 0, tzinfo=UTC)
    incidents = [
        GeoIncidentInput(
            incident_id="INC-1",
            approximate_latitude=13.0418,
            approximate_longitude=80.2341,
            zone_code="TN-CHN-TNAGAR",
            timestamp=now,
            incident_category="fake_payment_screenshot",
            behaviour_features=["screenshot_presentation_cue"],
            merchant_ref="MRC-1",
        ),
        GeoIncidentInput(
            incident_id="INC-2",
            approximate_latitude=13.0419,  # Only ~15 meters away!
            approximate_longitude=80.2341,
            zone_code="TN-CHN-TNAGAR",
            timestamp=now + timedelta(minutes=5),
            incident_category="other_suspicious_incidents",
            behaviour_features=["collect_or_qr_tamper_cue"],
            merchant_ref="MRC-2",
        ),
    ]
    res = correlate_incidents(CorrelationRequest(incidents=incidents))
    assert len(res.clusters) == 0
    assert set(res.unclustered_incident_ids) == {"INC-1", "INC-2"}


def test_single_merchant_multiple_reports_capped_at_low_confidence():
    now = datetime(2026, 12, 18, 12, 0, tzinfo=UTC)
    # 2 reports from SAME merchant spaced 40 minutes apart (not tight duplicate, still single merchant)
    incidents = [
        GeoIncidentInput(
            incident_id="INC-S1",
            approximate_latitude=13.0418,
            approximate_longitude=80.2341,
            zone_code="TN-CHN-TNAGAR",
            timestamp=now,
            incident_category="fake_payment_screenshot",
            behaviour_features=["screenshot_presentation_cue", "rushed_counter_exit_pattern"],
            evidence_metadata=GeoEvidenceSummary(has_evidence=True),
            merchant_ref="MRC-SAME",
        ),
        GeoIncidentInput(
            incident_id="INC-S2",
            approximate_latitude=13.0418,
            approximate_longitude=80.2341,
            zone_code="TN-CHN-TNAGAR",
            timestamp=now + timedelta(minutes=45),
            incident_category="fake_payment_screenshot",
            behaviour_features=["screenshot_presentation_cue", "rushed_counter_exit_pattern"],
            evidence_metadata=GeoEvidenceSummary(has_evidence=True),
            merchant_ref="MRC-SAME",
        ),
    ]
    res = correlate_incidents(CorrelationRequest(incidents=incidents))
    assert len(res.clusters) == 1
    assert res.clusters[0].independent_merchant_count == 1
    assert res.clusters[0].confidence_level == "low"
    assert res.clusters[0].confidence_score <= 40.0
    assert res.clusters[0].verification_status == "single_merchant_only"


def test_synthetic_geo_clustering_quality_metrics_and_duplicate_prevention():
    report = evaluate_geospatial_clustering(save_report=False)
    assert report["evaluated_on_synthetic_data"] is True
    assert report["clusters_detected"] == 3
    metrics = report["clustering_metrics"]
    assert metrics["adjusted_rand_index"] >= 0.9
    assert metrics["normalized_mutual_information"] >= 0.9
    assert metrics["noise_false_link_rate"] == 0.0
    assert report["duplicate_detection_metrics"]["precision"] == 1.0
    assert report["duplicate_detection_metrics"]["recall"] == 1.0


def test_geospatial_api_returns_visualisation_ready_geojson():
    settings = get_settings()
    app = create_app()
    client = TestClient(app)
    incidents, _, _ = generate_synthetic_geo_dataset(random_seed=42)

    headers = {"X-Internal-Service-Token": settings.intelligence_internal_token}
    res = client.post(
        "/internal/v1/geospatial/correlate",
        headers=headers,
        json={
            "incidents": [inc.model_dump(mode="json") for inc in incidents],
            "config": CorrelationConfig().model_dump(),
        },
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert len(body["clusters"]) == 3
    assert len(body["duplicate_flags"]) == 1
    assert body["geojson"]["type"] == "FeatureCollection"
    assert len(body["geojson"]["features"]) == 3
    assert "does NOT prove" in body["advisory_disclaimer"]
