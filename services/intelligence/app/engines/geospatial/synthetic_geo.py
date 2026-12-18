"""
SYNTHETIC GEOGRAPHICAL BENCHMARK GENERATOR — NOT REAL FRAUD DATA.

Creates a reproducible multi-zone Chennai synthetic geospatial dataset containing:
  - 3 true spatio-temporal-behavioural clusters (T. Nagar, Pondy Bazaar, Velachery)
  - Geographically close UNRELATED incidents inside T. Nagar (must NOT be linked!)
  - Temporally distant incidents (>96h apart) in T. Nagar (must NOT be linked!)
  - Deliberate same-merchant duplicate submissions (must be deduplicated!)
"""

from datetime import UTC, datetime, timedelta

import numpy as np

from app.engines.geospatial.schemas import GeoEvidenceSummary, GeoIncidentInput


def generate_synthetic_geo_dataset(
    random_seed: int = 42,
) -> tuple[list[GeoIncidentInput], dict[str, int], set[str]]:
    """
    Returns:
      - incidents: list of GeoIncidentInput
      - ground_truth_clusters: mapping incident_id -> true cluster int (-1 = unclustered noise)
      - expected_duplicate_ids: set of incident_ids that are deliberate same-merchant duplicates
    """
    rng = np.random.default_rng(random_seed)
    base_time = datetime(2026, 12, 18, 12, 0, tzinfo=UTC)
    incidents: list[GeoIncidentInput] = []
    ground_truth: dict[str, int] = {}
    expected_duplicates: set[str] = set()

    # Cluster 0: T. Nagar — 5 independent merchants reporting Fake Payment Screenshots within ~450m & 3h
    for i in range(5):
        inc_id = f"SYN-GEO-TN-{i+1}"
        lat = 13.0418 + float(rng.uniform(-0.0022, 0.0022))
        lng = 80.2341 + float(rng.uniform(-0.0022, 0.0022))
        incidents.append(
            GeoIncidentInput(
                incident_id=inc_id,
                approximate_latitude=round(lat, 5),
                approximate_longitude=round(lng, 5),
                zone_code="TN-CHN-TNAGAR",
                timestamp=base_time + timedelta(minutes=int(i * 28)),
                incident_category="fake_payment_screenshot",
                behaviour_features=[
                    "screenshot_presentation_cue",
                    "no_merchant_settlement_signal",
                    "rushed_counter_exit_pattern",
                ],
                evidence_metadata=GeoEvidenceSummary(has_evidence=True, metadata_risk_signal="elevated"),
                merchant_ref=f"MRC-TN-{i+1:02d}",
            )
        )
        ground_truth[inc_id] = 0

    # Deliberate same-merchant duplicate of SYN-GEO-TN-1 (8 minutes later, 40m away)
    dup_id = "SYN-GEO-TN-1-DUP"
    orig = incidents[0]
    incidents.append(
        GeoIncidentInput(
            incident_id=dup_id,
            approximate_latitude=orig.approximate_latitude + 0.0002,
            approximate_longitude=orig.approximate_longitude + 0.0001,
            zone_code="TN-CHN-TNAGAR",
            timestamp=orig.timestamp + timedelta(minutes=8),
            incident_category="fake_payment_screenshot",
            behaviour_features=orig.behaviour_features,
            evidence_metadata=orig.evidence_metadata,
            merchant_ref=orig.merchant_ref,
        )
    )
    expected_duplicates.add(dup_id)

    # Cluster 1: Pondy Bazaar (~1.9km away) — 4 independent merchants reporting Audio Spoof within ~400m & 2h
    for i in range(4):
        inc_id = f"SYN-GEO-PB-{i+1}"
        lat = 13.0585 + float(rng.uniform(-0.0018, 0.0018))
        lng = 80.2465 + float(rng.uniform(-0.0018, 0.0018))
        incidents.append(
            GeoIncidentInput(
                incident_id=inc_id,
                approximate_latitude=round(lat, 5),
                approximate_longitude=round(lng, 5),
                zone_code="TN-CHN-PONDY",
                timestamp=base_time + timedelta(minutes=int(15 + i * 25)),
                incident_category="suspicious_payment_confirmation",
                behaviour_features=[
                    "confirmation_spoof_cue",
                    "no_merchant_settlement_signal",
                    "peak_evening_rush_window",
                ],
                evidence_metadata=GeoEvidenceSummary(has_evidence=False, metadata_risk_signal="none"),
                merchant_ref=f"MRC-PB-{i+1:02d}",
            )
        )
        ground_truth[inc_id] = 1

    # Cluster 2: Velachery (~7km south) — 4 independent merchants reporting QR swap / collect tricks
    for i in range(4):
        inc_id = f"SYN-GEO-VL-{i+1}"
        lat = 12.9785 + float(rng.uniform(-0.0020, 0.0020))
        lng = 80.2205 + float(rng.uniform(-0.0020, 0.0020))
        incidents.append(
            GeoIncidentInput(
                incident_id=inc_id,
                approximate_latitude=round(lat, 5),
                approximate_longitude=round(lng, 5),
                zone_code="TN-CHN-VELACHERY",
                timestamp=base_time + timedelta(minutes=int(i * 35)),
                incident_category="other_suspicious_incidents",
                behaviour_features=[
                    "collect_or_qr_tamper_cue",
                    "elevated_zone_activity_24h",
                ],
                evidence_metadata=GeoEvidenceSummary(has_evidence=True, metadata_risk_signal="low"),
                merchant_ref=f"MRC-VL-{i+1:02d}",
            )
        )
        ground_truth[inc_id] = 2

    # Noise 1: Geographically INSIDE T. Nagar (150m from Cluster 0!) but completely UNRELATED category/behaviour
    noise_close_1 = "SYN-GEO-NOISE-UNRELATED-1"
    incidents.append(
        GeoIncidentInput(
            incident_id=noise_close_1,
            approximate_latitude=13.0420,
            approximate_longitude=80.2345,
            zone_code="TN-CHN-TNAGAR",
            timestamp=base_time + timedelta(minutes=20),
            incident_category="other_suspicious_incidents",
            behaviour_features=["collect_or_qr_tamper_cue"],
            evidence_metadata=GeoEvidenceSummary(has_evidence=False),
            merchant_ref="MRC-TN-90",
        )
    )
    ground_truth[noise_close_1] = -1

    # Noise 2: Geographically INSIDE T. Nagar & same category, but 6 DAYS earlier (outside 72h window!)
    noise_old = "SYN-GEO-NOISE-STALE-1"
    incidents.append(
        GeoIncidentInput(
            incident_id=noise_old,
            approximate_latitude=13.0419,
            approximate_longitude=80.2340,
            zone_code="TN-CHN-TNAGAR",
            timestamp=base_time - timedelta(hours=144),
            incident_category="fake_payment_screenshot",
            behaviour_features=[
                "screenshot_presentation_cue",
                "no_merchant_settlement_signal",
            ],
            evidence_metadata=GeoEvidenceSummary(has_evidence=True),
            merchant_ref="MRC-TN-91",
        )
    )
    ground_truth[noise_old] = -1

    # Noise 3: Isolated distant report in Anna Nagar (~8km north)
    noise_far = "SYN-GEO-NOISE-FAR-1"
    incidents.append(
        GeoIncidentInput(
            incident_id=noise_far,
            approximate_latitude=13.0850,
            approximate_longitude=80.2101,
            zone_code="TN-CHN-ANNANAGAR",
            timestamp=base_time + timedelta(minutes=45),
            incident_category="payment_not_received",
            behaviour_features=["invalid_utr_format_cue"],
            evidence_metadata=GeoEvidenceSummary(has_evidence=False),
            merchant_ref="MRC-AN-01",
        )
    )
    ground_truth[noise_far] = -1

    return incidents, ground_truth, expected_duplicates
