"""
Clustering Quality Evaluation (Measured Separately from Incident Classification).

Run via:
    python -m app.engines.geospatial.evaluation
"""

import json
from datetime import UTC, datetime
from pathlib import Path

from sklearn.metrics import (
    adjusted_rand_score,
    homogeneity_completeness_v_measure,
    normalized_mutual_info_score,
    silhouette_score,
)

from app.core.config import get_settings
from app.engines.geospatial.correlator import (
    build_composite_distance_matrix,
    correlate_incidents,
    detect_same_merchant_duplicates,
)
from app.engines.geospatial.schemas import CorrelationConfig, CorrelationRequest
from app.engines.geospatial.synthetic_geo import generate_synthetic_geo_dataset


def evaluate_geospatial_clustering(
    config: CorrelationConfig | None = None,
    random_seed: int = 42,
    save_report: bool = True,
) -> dict:
    cfg = config or CorrelationConfig()
    incidents, ground_truth, expected_dups = generate_synthetic_geo_dataset(random_seed=random_seed)

    response = correlate_incidents(CorrelationRequest(incidents=incidents, config=cfg))
    deduped, dup_flags = detect_same_merchant_duplicates(incidents, cfg)

    # Duplicate detection metrics
    detected_dups = {d.duplicate_incident_id for d in dup_flags}
    dup_tp = len(detected_dups & expected_dups)
    dup_precision = round(dup_tp / len(detected_dups), 4) if detected_dups else 1.0
    dup_recall = round(dup_tp / len(expected_dups), 4) if expected_dups else 1.0

    # Map predicted cluster labels onto deduplicated incidents
    pred_map: dict[str, int] = {inc_id: -1 for inc_id in response.unclustered_incident_ids}
    for idx, cl in enumerate(response.clusters):
        for inc_id in cl.related_incident_ids:
            pred_map[inc_id] = idx

    y_true = [ground_truth[inc.incident_id] for inc in deduped]
    y_pred = [pred_map[inc.incident_id] for inc in deduped]

    ari = round(float(adjusted_rand_score(y_true, y_pred)), 4)
    nmi = round(float(normalized_mutual_info_score(y_true, y_pred)), 4)
    homog, comp, v_meas = homogeneity_completeness_v_measure(y_true, y_pred)

    # Silhouette score on precomputed composite distance matrix (only if >= 2 labels present)
    dist_mat, _ = build_composite_distance_matrix(deduped, cfg)
    unique_preds = set(y_pred)
    sil = (
        round(float(silhouette_score(dist_mat, y_pred, metric="precomputed")), 4)
        if len(unique_preds) >= 2 and len(unique_preds) < len(y_pred)
        else 0.0
    )

    # False-Link Rate for noise incidents (how many true noise incidents got wrongly clustered)
    noise_total = sum(1 for t in y_true if t == -1)
    noise_false_links = sum(1 for t, p in zip(y_true, y_pred, strict=True) if t == -1 and p != -1)
    false_link_rate = round(noise_false_links / noise_total, 4) if noise_total > 0 else 0.0

    report = {
        "engine": "geospatial_fraud_correlation_engine",
        "evaluated_at_utc": datetime.now(UTC).isoformat(),
        "evaluated_on_synthetic_data": True,
        "synthetic_data_warning": (
            "Evaluated on synthetic Chennai geospatial benchmark data. "
            "Clustering quality is measured separately from incident classification."
        ),
        "total_input_incidents": len(incidents),
        "deduplicated_incidents": len(deduped),
        "clusters_detected": len(response.clusters),
        "clustering_metrics": {
            "adjusted_rand_index": ari,
            "normalized_mutual_information": nmi,
            "homogeneity": round(float(homog), 4),
            "completeness": round(float(comp), 4),
            "v_measure": round(float(v_meas), 4),
            "silhouette_score": sil,
            "noise_false_link_rate": false_link_rate,
        },
        "duplicate_detection_metrics": {
            "expected_duplicates": len(expected_dups),
            "detected_duplicates": len(detected_dups),
            "precision": dup_precision,
            "recall": dup_recall,
        },
        "config_used": cfg.model_dump(),
    }

    if save_report:
        settings = get_settings()
        out_dir = Path(settings.model_artifact_dir)
        out_dir.mkdir(parents=True, exist_ok=True)
        (out_dir / "geospatial_evaluation_report.json").write_text(
            json.dumps(report, indent=2), encoding="utf-8"
        )

    return report


if __name__ == "__main__":
    print(json.dumps(evaluate_geospatial_clustering(), indent=2))
