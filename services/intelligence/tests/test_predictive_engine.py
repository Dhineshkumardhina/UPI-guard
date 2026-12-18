from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.engines.predictive.engine import evaluate_predictive_alerts
from app.engines.predictive.schemas import (
    AlertApprovalStatus,
    ClusterSignalInput,
    HistoricalIncidentInput,
    PredictiveConfig,
    PredictiveEvaluationRequest,
)
from app.main import create_app


def test_sparse_dataset_never_generates_alerts():
    now = datetime(2026, 12, 18, 18, 0, tzinfo=UTC)

    # Empty dataset
    empty_res = evaluate_predictive_alerts(PredictiveEvaluationRequest(reference_time=now, incidents=[]))
    assert len(empty_res.alerts) == 0
    assert empty_res.suppressed_zones[0].reason_code == "insufficient_data_empty_dataset"

    # Only 2 incidents across 2 merchants (below default min_incidents=3, min_merchants=3)
    sparse = [
        HistoricalIncidentInput(
            incident_id=f"SP-{i}",
            zone_code="TN-CHN-TNAGAR",
            approximate_latitude=13.0418,
            approximate_longitude=80.2341,
            timestamp=now - timedelta(hours=i),
            category_code="fake_screenshot",
            scam_technique="Edited UPI Success Screen",
            merchant_ref=f"MRC-{i}",
            outcome="verified",
        )
        for i in range(1, 3)
    ]
    res = evaluate_predictive_alerts(PredictiveEvaluationRequest(reference_time=now, incidents=sparse))
    assert len(res.alerts) == 0
    assert res.suppressed_zones[0].reason_code == "insufficient_data_below_minimum_threshold"


def test_false_spike_single_merchant_burst_is_suppressed():
    now = datetime(2026, 12, 18, 18, 0, tzinfo=UTC)
    # 6 reports in 1 hour all from the SAME merchant -> must be suppressed as false spike
    burst = [
        HistoricalIncidentInput(
            incident_id=f"BURST-{i}",
            zone_code="TN-CHN-PONDY",
            approximate_latitude=13.0585,
            approximate_longitude=80.2465,
            timestamp=now - timedelta(minutes=i * 8),
            category_code="fake_screenshot",
            scam_technique="Edited UPI Success Screen",
            merchant_ref="MRC-SINGLE-FLOODER",
            outcome="under_review",
        )
        for i in range(6)
    ]
    res = evaluate_predictive_alerts(PredictiveEvaluationRequest(reference_time=now, incidents=burst))
    assert len(res.alerts) == 0
    assert res.suppressed_zones[0].reason_code == "false_spike_single_merchant_burst"


def test_misleading_pattern_high_unsubstantiated_rate_is_suppressed():
    now = datetime(2026, 12, 18, 18, 0, tzinfo=UTC)
    # 5 independent merchants, but 4 out of 5 were marked unsubstantiated/flagged by reviewers
    outcomes = ["unsubstantiated", "unsubstantiated", "flagged", "unsubstantiated", "under_review"]
    misleading = [
        HistoricalIncidentInput(
            incident_id=f"MIS-{i}",
            zone_code="TN-CHN-MAMBALAM",
            approximate_latitude=13.0380,
            approximate_longitude=80.2280,
            timestamp=now - timedelta(hours=i),
            category_code="not_received",
            scam_technique="Pending Transaction Claim",
            merchant_ref=f"MRC-M-{i}",
            outcome=outcomes[i],  # type: ignore[arg-type]
        )
        for i in range(5)
    ]
    res = evaluate_predictive_alerts(PredictiveEvaluationRequest(reference_time=now, incidents=misleading))
    assert len(res.alerts) == 0
    assert res.suppressed_zones[0].reason_code == "misleading_pattern_high_unsubstantiated_rate"


def test_emerging_hotspot_separates_signals_and_enforces_admin_approval_for_high_impact():
    now = datetime(2026, 12, 18, 18, 0, tzinfo=UTC)
    incidents: list[HistoricalIncidentInput] = []

    # Low historical baseline: 3 incidents spread over prior 14 days
    for d in (3, 7, 11):
        incidents.append(
            HistoricalIncidentInput(
                incident_id=f"BASE-{d}",
                zone_code="TN-CHN-TNAGAR",
                approximate_latitude=13.0418,
                approximate_longitude=80.2341,
                timestamp=now - timedelta(days=d),
                category_code="fake_screenshot",
                scam_technique="Edited UPI Success Screen",
                merchant_ref=f"MRC-BASE-{d}",
                outcome="verified",
            )
        )

    # Recent 24h surge: 4 independent merchants, 2 verified
    for i in range(4):
        incidents.append(
            HistoricalIncidentInput(
                incident_id=f"REC-{i}",
                zone_code="TN-CHN-TNAGAR",
                approximate_latitude=13.0418 + i * 0.0004,
                approximate_longitude=80.2341 + i * 0.0004,
                timestamp=now - timedelta(hours=i + 1),
                category_code="fake_screenshot",
                scam_technique="Edited UPI Success Screen",
                merchant_ref=f"MRC-TN-{i}",
                outcome="verified" if i < 2 else "under_review",
            )
        )

    # Even if low-impact auto-approve is enabled, high-impact (severe/elevated) MUST require admin approval
    cfg = PredictiveConfig(
        require_admin_approval_for_high_impact=True,
        auto_approve_low_impact_advisory=True,
    )
    res = evaluate_predictive_alerts(
        PredictiveEvaluationRequest(
            reference_time=now,
            incidents=incidents,
            clusters=[
                ClusterSignalInput(
                    cluster_id="cls-tn-01",
                    zone_code="TN-CHN-TNAGAR",
                    independent_merchant_count=4,
                    velocity_per_hour=1.8,
                    radius_meters=1500,
                )
            ],
            config=cfg,
        )
    )
    assert len(res.alerts) == 1
    alert = res.alerts[0]
    assert alert.risk_assessment.severity in ("elevated", "severe")
    assert alert.requires_admin_approval is True
    assert alert.approval_status == AlertApprovalStatus.DRAFT_PENDING_ADMIN_APPROVAL
    assert "Observed 4" in alert.signal_separation.observed_incident_increase
    assert "4 independent merchants" in alert.signal_separation.emerging_suspicious_pattern
    assert "does NOT predict future criminal activity with certainty" in (
        alert.signal_separation.model_generated_risk_advisory
    )


def test_predictive_api_auth_and_response():
    settings = get_settings()
    client = TestClient(create_app())

    assert client.post("/internal/v1/predictive/evaluate", json={}).status_code == 401

    headers = {"X-Internal-Service-Token": settings.intelligence_internal_token}
    res = client.post(
        "/internal/v1/predictive/evaluate",
        headers=headers,
        json={"reference_time": "2026-12-18T18:00:00Z", "incidents": []},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["alerts"] == []
    assert "does NOT predict future criminal activity with certainty" in body["advisory_disclaimer"]
