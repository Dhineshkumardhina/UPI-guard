import math
import uuid

import numpy as np
from sklearn.cluster import DBSCAN

from app.engines.geospatial.schemas import (
    CorrelatedClusterOutput,
    CorrelationConfig,
    CorrelationRequest,
    CorrelationResponse,
    DuplicateFlag,
    GeographicScope,
    GeoIncidentInput,
    GeoJSONFeature,
    GeoJSONFeatureCollection,
    SimilarityAssessment,
    TemporalRelationship,
)


def haversine_meters(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Great-circle distance in meters on WGS84 mean earth radius."""
    r = 6_371_008.8
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lng2 - lng1)
    a = math.sin(dphi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2.0) ** 2
    return 2.0 * r * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))


def snap_privacy_grid(lat: float, lng: float, grid_meters: float = 500.0) -> tuple[float, float]:
    """Snaps cluster centroids to a coarse privacy grid (~500m) so exact shops are never exposed."""
    lat_step = grid_meters / 111_320.0
    cos_lat = max(math.cos(math.radians(lat)), 0.1)
    lng_step = grid_meters / (111_320.0 * cos_lat)
    return round(round(lat / lat_step) * lat_step, 5), round(round(lng / lng_step) * lng_step, 5)


def compute_incident_similarity(a: GeoIncidentInput, b: GeoIncidentInput) -> float:
    """
    Computes behavioural + categorical + evidence similarity in [0, 1].
    Does NOT use geographic distance so proximity alone can never inflate similarity.
    """
    cat_score = 1.0 if a.incident_category == b.incident_category else 0.0

    set_a = set(a.behaviour_features)
    set_b = set(b.behaviour_features)
    if set_a or set_b:
        beh_jaccard = len(set_a & set_b) / len(set_a | set_b)
    else:
        beh_jaccard = 0.0

    evidence_bonus = 0.0
    if (
        a.evidence_metadata.sha256_hash
        and b.evidence_metadata.sha256_hash
        and a.evidence_metadata.sha256_hash == b.evidence_metadata.sha256_hash
    ):
        evidence_bonus = 1.0
    elif a.utr_hash and b.utr_hash and a.utr_hash == b.utr_hash:
        evidence_bonus = 0.9
    elif (
        a.evidence_metadata.has_evidence
        and b.evidence_metadata.has_evidence
        and a.evidence_metadata.metadata_risk_signal == b.evidence_metadata.metadata_risk_signal
        and a.evidence_metadata.metadata_risk_signal != "none"
    ):
        evidence_bonus = 0.5

    return round(min(1.0, 0.45 * cat_score + 0.40 * beh_jaccard + 0.15 * evidence_bonus), 4)


def detect_same_merchant_duplicates(
    incidents: list[GeoIncidentInput],
    config: CorrelationConfig,
) -> tuple[list[GeoIncidentInput], list[DuplicateFlag]]:
    """
    Identifies likely duplicate reports submitted by the same merchant within a tight
    distance & time window (or identical evidence/UTR hash) so duplicates never inflate
    independent merchant counts.
    """
    ordered = sorted(incidents, key=lambda x: x.timestamp)
    kept: list[GeoIncidentInput] = []
    duplicates: list[DuplicateFlag] = []

    for inc in ordered:
        matched_original: GeoIncidentInput | None = None
        reason = ""
        for prev in kept:
            if prev.merchant_ref != inc.merchant_ref:
                continue
            delta_min = abs((inc.timestamp - prev.timestamp).total_seconds()) / 60.0
            dist_m = haversine_meters(
                prev.approximate_latitude,
                prev.approximate_longitude,
                inc.approximate_latitude,
                inc.approximate_longitude,
            )
            if (
                inc.utr_hash
                and prev.utr_hash
                and inc.utr_hash == prev.utr_hash
                and delta_min <= config.time_window_hours * 60.0
            ):
                matched_original = prev
                reason = "same_merchant_identical_utr_hash"
                break
            if (
                inc.evidence_metadata.sha256_hash
                and prev.evidence_metadata.sha256_hash
                and inc.evidence_metadata.sha256_hash == prev.evidence_metadata.sha256_hash
            ):
                matched_original = prev
                reason = "same_merchant_identical_evidence_hash"
                break
            if (
                prev.incident_category == inc.incident_category
                and delta_min <= config.duplicate_window_minutes
                and dist_m <= config.duplicate_distance_meters
            ):
                matched_original = prev
                reason = "same_merchant_tight_spatiotemporal_duplicate"
                break

        if matched_original is not None:
            duplicates.append(
                DuplicateFlag(
                    duplicate_incident_id=inc.incident_id,
                    original_incident_id=matched_original.incident_id,
                    merchant_ref=inc.merchant_ref,
                    reason=reason,
                )
            )
        else:
            kept.append(inc)

    return kept, duplicates


def build_composite_distance_matrix(
    incidents: list[GeoIncidentInput],
    config: CorrelationConfig,
) -> tuple[np.ndarray, np.ndarray]:
    """
    Constructs:
      1. Composite distance matrix D in [0, 1] for DBSCAN(metric='precomputed').
      2. Pairwise similarity matrix S in [0, 1] for explainability.

    Hard gates:
      - If geographic distance > max_distance_meters -> D = 1.0 (cannot connect)
      - If time delta > time_window_hours -> D = 1.0 (cannot connect)
      - If behavioural/categorical similarity < min_similarity_threshold -> D = 1.0 (cannot connect)
    """
    n = len(incidents)
    dist_mat = np.ones((n, n), dtype=np.float64)
    sim_mat = np.zeros((n, n), dtype=np.float64)
    np.fill_diagonal(dist_mat, 0.0)
    np.fill_diagonal(sim_mat, 1.0)

    for i in range(n):
        for j in range(i + 1, n):
            a, b = incidents[i], incidents[j]
            geo_m = haversine_meters(
                a.approximate_latitude,
                a.approximate_longitude,
                b.approximate_latitude,
                b.approximate_longitude,
            )
            delta_h = abs((a.timestamp - b.timestamp).total_seconds()) / 3600.0
            sim = compute_incident_similarity(a, b)
            sim_mat[i, j] = sim_mat[j, i] = sim

            if (
                geo_m > config.max_distance_meters
                or delta_h > config.time_window_hours
                or sim < config.min_similarity_threshold
            ):
                d = 1.0
            else:
                geo_norm = geo_m / config.max_distance_meters
                time_norm = delta_h / config.time_window_hours
                sim_dist = 1.0 - sim
                d = 0.35 * geo_norm + 0.25 * time_norm + 0.40 * sim_dist
            dist_mat[i, j] = dist_mat[j, i] = round(float(np.clip(d, 0.0, 1.0)), 6)

    return dist_mat, sim_mat


def correlate_incidents(request: CorrelationRequest) -> CorrelationResponse:
    """
    End-to-end Geospatial Fraud Correlation pipeline:
      1. Deduplicate same-merchant duplicate submissions.
      2. Build gated spatio-temporal-behavioural distance matrix.
      3. Run DBSCAN(metric='precomputed').
      4. Compute multi-merchant cluster confidence, explainable narrative, and GeoJSON output.
    """
    cfg = request.config
    deduped, duplicate_flags = detect_same_merchant_duplicates(request.incidents, cfg)

    if len(deduped) < cfg.dbscan_min_samples:
        return CorrelationResponse(
            clusters=[],
            unclustered_incident_ids=[i.incident_id for i in deduped],
            duplicate_flags=duplicate_flags,
            geojson=GeoJSONFeatureCollection(features=[]),
            config_used=cfg,
        )

    dist_mat, sim_mat = build_composite_distance_matrix(deduped, cfg)
    dbscan = DBSCAN(eps=cfg.dbscan_eps, min_samples=cfg.dbscan_min_samples, metric="precomputed")
    labels = dbscan.fit_predict(dist_mat)

    clusters: list[CorrelatedClusterOutput] = []
    geojson_features: list[GeoJSONFeature] = []
    unclustered_ids: list[str] = []

    unique_cluster_labels = sorted(set(int(lbl) for lbl in labels if lbl != -1))
    for idx, lbl in enumerate(labels):
        if int(lbl) == -1:
            unclustered_ids.append(deduped[idx].incident_id)

    for cl_label in unique_cluster_labels:
        member_indices = [i for i, lbl in enumerate(labels) if int(lbl) == cl_label]
        members = [deduped[i] for i in member_indices]
        distinct_merchants = {m.merchant_ref for m in members}
        independent_count = len(distinct_merchants)

        # Privacy-preserving snapped centroid & radius
        mean_lat = float(np.mean([m.approximate_latitude for m in members]))
        mean_lng = float(np.mean([m.approximate_longitude for m in members]))
        f_lat, f_lng = snap_privacy_grid(mean_lat, mean_lng, cfg.privacy_grid_meters)
        max_dist = max(
            haversine_meters(mean_lat, mean_lng, m.approximate_latitude, m.approximate_longitude)
            for m in members
        )
        radius_m = int(max(300, min(int(round(max_dist + 200)), int(cfg.max_distance_meters))))

        # Dominant zone code
        zone_counts: dict[str, int] = {}
        for m in members:
            zone_counts[m.zone_code] = zone_counts.get(m.zone_code, 0) + 1
        primary_zone = max(zone_counts.items(), key=lambda kv: kv[1])[0]

        # Temporal metrics
        timestamps = [m.timestamp for m in members]
        earliest, latest = min(timestamps), max(timestamps)
        span_hours = round(max(0.0, (latest - earliest).total_seconds() / 3600.0), 2)
        velocity = round(len(members) / max(span_hours, 0.5), 2)

        # Pairwise similarity & shared cues
        pair_sims = [
            float(sim_mat[member_indices[a], member_indices[b]])
            for a in range(len(member_indices))
            for b in range(a + 1, len(member_indices))
        ]
        mean_sim = round(float(np.mean(pair_sims)) if pair_sims else 0.0, 4)

        shared_categories = sorted({m.incident_category for m in members})
        feature_freq: dict[str, int] = {}
        for m in members:
            for feat in set(m.behaviour_features):
                feature_freq[feat] = feature_freq.get(feat, 0) + 1
        shared_features = sorted(k for k, v in feature_freq.items() if v >= 2)

        ev_hashes = [m.evidence_metadata.sha256_hash for m in members if m.evidence_metadata.sha256_hash]
        ev_hash_matches = len(ev_hashes) - len(set(ev_hashes))

        # Multi-merchant weighted cluster confidence (0–100)
        # Single-merchant clusters are strictly capped at 40 (low confidence)
        merchant_factor = min(1.0, (independent_count - 1) / 3.0) if independent_count > 1 else 0.1
        time_tightness = max(0.0, 1.0 - (span_hours / cfg.time_window_hours))
        evidence_factor = 1.0 if any(m.evidence_metadata.has_evidence for m in members) else 0.3

        raw_score = (
            45.0 * merchant_factor
            + 30.0 * mean_sim
            + 15.0 * time_tightness
            + 10.0 * evidence_factor
        )
        if independent_count < 2:
            raw_score = min(raw_score, 40.0)
        confidence_score = round(min(100.0, max(0.0, raw_score)), 2)

        if independent_count < 2:
            confidence_level: str = "low"
            verification_status: str = "single_merchant_only"
        elif confidence_score >= 70.0 and independent_count >= 3:
            confidence_level = "high"
            verification_status = "elevated_review_priority"
        elif confidence_score >= 48.0:
            confidence_level = "medium"
            verification_status = "pending_human_review"
        else:
            confidence_level = "low"
            verification_status = "pending_human_review"

        cluster_id = f"cls-{uuid.uuid5(uuid.NAMESPACE_DNS, ','.join(sorted(m.incident_id for m in members))).hex[:10]}"
        explanation = (
            f"{len(members)} reported incidents across {independent_count} independent merchant(s) "
            f"within ~{radius_m} m of {primary_zone} over {span_hours}h "
            f"(mean behavioural similarity {mean_sim:.2f}). "
            f"Shared patterns: {', '.join(shared_features) if shared_features else 'category alignment'}. "
            f"Advisory correlation only; requires human reviewer verification."
        )

        cluster_out = CorrelatedClusterOutput(
            cluster_id=cluster_id,
            related_incident_ids=[m.incident_id for m in members],
            independent_merchant_count=independent_count,
            geographic_scope=GeographicScope(
                zone_code=primary_zone,
                fuzzed_centroid_latitude=f_lat,
                fuzzed_centroid_longitude=f_lng,
                radius_meters=radius_m,
                privacy_grid_meters=int(cfg.privacy_grid_meters),
            ),
            temporal_relationship=TemporalRelationship(
                earliest_timestamp=earliest,
                latest_timestamp=latest,
                span_hours=span_hours,
                velocity_per_hour=velocity,
            ),
            similarity_assessment=SimilarityAssessment(
                mean_pairwise_similarity=mean_sim,
                shared_categories=shared_categories,
                shared_behaviour_features=shared_features,
                evidence_hash_matches=ev_hash_matches,
            ),
            confidence_score=confidence_score,
            confidence_level=confidence_level,  # type: ignore[arg-type]
            explanation=explanation,
            verification_status=verification_status,  # type: ignore[arg-type]
        )
        clusters.append(cluster_out)

        geojson_features.append(
            GeoJSONFeature(
                id=cluster_id,
                geometry={"type": "Point", "coordinates": [f_lng, f_lat]},
                properties={
                    "cluster_id": cluster_id,
                    "zone_code": primary_zone,
                    "radius_meters": radius_m,
                    "incident_count": len(members),
                    "independent_merchant_count": independent_count,
                    "confidence_score": confidence_score,
                    "confidence_level": confidence_level,
                    "verification_status": verification_status,
                    "shared_categories": shared_categories,
                    "span_hours": span_hours,
                    "explanation": explanation,
                },
            )
        )

    clusters.sort(key=lambda c: c.confidence_score, reverse=True)
    return CorrelationResponse(
        clusters=clusters,
        unclustered_incident_ids=unclustered_ids,
        duplicate_flags=duplicate_flags,
        geojson=GeoJSONFeatureCollection(features=geojson_features),
        config_used=cfg,
    )
