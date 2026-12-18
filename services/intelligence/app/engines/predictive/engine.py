import uuid
from collections import Counter
from datetime import timedelta

import numpy as np

from app.engines.geospatial.correlator import snap_privacy_grid
from app.engines.predictive.schemas import (
    AlertApprovalStatus,
    AlertGeographicScope,
    HistoricalIncidentInput,
    PredictiveAlertOutput,
    PredictiveEvaluationRequest,
    PredictiveEvaluationResponse,
    RiskAssessment,
    SignalSeparation,
    SuppressedZoneReason,
)


def _choose_radius(max_cluster_radius: int | None, severity: str) -> int:
    if severity == "severe":
        return 5000 if (max_cluster_radius and max_cluster_radius > 2000) else 2000
    if max_cluster_radius and max_cluster_radius <= 1000:
        return 1000
    return 2000


def evaluate_predictive_alerts(req: PredictiveEvaluationRequest) -> PredictiveEvaluationResponse:
    cfg = req.config
    ref_time = req.reference_time
    recent_start = ref_time - timedelta(hours=cfg.recent_window_hours)
    baseline_start = recent_start - timedelta(days=cfg.baseline_window_days)

    if not req.incidents:
        return PredictiveEvaluationResponse(
            alerts=[],
            suppressed_zones=[
                SuppressedZoneReason(
                    zone_code="ALL",
                    category_code="ALL",
                    reason_code="insufficient_data_empty_dataset",
                    detail="No historical incidents provided; alert generation suppressed.",
                )
            ],
            evaluated_zones_count=0,
            config_used=cfg,
        )

    # Partition incidents by (zone_code, category_code)
    grouped: dict[tuple[str, str], list[HistoricalIncidentInput]] = {}
    for inc in req.incidents:
        grouped.setdefault((inc.zone_code, inc.category_code), []).append(inc)

    cluster_by_zone: dict[str, list] = {}
    for cl in req.clusters:
        cluster_by_zone.setdefault(cl.zone_code, []).append(cl)

    alerts: list[PredictiveAlertOutput] = []
    suppressed: list[SuppressedZoneReason] = []

    baseline_windows_count = max(1.0, (cfg.baseline_window_days * 24.0) / cfg.recent_window_hours)

    for (zone_code, category_code), items in sorted(grouped.items()):
        recent = [i for i in items if recent_start <= i.timestamp <= ref_time]
        baseline = [i for i in items if baseline_start <= i.timestamp < recent_start]

        if len(recent) == 0:
            continue

        distinct_merchants = {i.merchant_ref for i in recent}
        unsubstantiated_or_flagged = [
            i for i in recent if i.outcome in ("unsubstantiated", "flagged")
        ]
        verified_recent = [i for i in recent if i.outcome == "verified"]

        # Guard 1: False spike from single-merchant burst
        if len(recent) >= cfg.min_incidents_for_alert and len(distinct_merchants) == 1:
            suppressed.append(
                SuppressedZoneReason(
                    zone_code=zone_code,
                    category_code=category_code,
                    reason_code="false_spike_single_merchant_burst",
                    detail=(
                        f"{len(recent)} reports originated from a single merchant; "
                        f"at least {cfg.min_independent_merchants} independent merchants required."
                    ),
                )
            )
            continue

        # Guard 2: Insufficient data / sparse dataset
        if (
            len(recent) < cfg.min_incidents_for_alert
            or len(distinct_merchants) < cfg.min_independent_merchants
        ):
            suppressed.append(
                SuppressedZoneReason(
                    zone_code=zone_code,
                    category_code=category_code,
                    reason_code="insufficient_data_below_minimum_threshold",
                    detail=(
                        f"Observed {len(recent)} incident(s) across {len(distinct_merchants)} merchant(s); "
                        f"minimum required is {cfg.min_incidents_for_alert} incidents and "
                        f"{cfg.min_independent_merchants} independent merchants."
                    ),
                )
            )
            continue

        # Guard 3: Misleading pattern (high unsubstantiated/flagged rate)
        unsub_ratio = len(unsubstantiated_or_flagged) / len(recent)
        if unsub_ratio > cfg.max_unsubstantiated_ratio:
            suppressed.append(
                SuppressedZoneReason(
                    zone_code=zone_code,
                    category_code=category_code,
                    reason_code="misleading_pattern_high_unsubstantiated_rate",
                    detail=(
                        f"{len(unsubstantiated_or_flagged)}/{len(recent)} recent reports were "
                        f"marked unsubstantiated or flagged ({unsub_ratio:.0%}); alert suppressed."
                    ),
                )
            )
            continue

        # Temporal trend analysis (smoothed baseline avoids divide-by-zero traps)
        baseline_expected = round(len(baseline) / baseline_windows_count, 2)
        smoothed_baseline = max(1.0, baseline_expected)
        surge_ratio = round(len(recent) / smoothed_baseline, 2)

        if surge_ratio < cfg.min_surge_ratio:
            suppressed.append(
                SuppressedZoneReason(
                    zone_code=zone_code,
                    category_code=category_code,
                    reason_code="no_significant_increase_above_baseline",
                    detail=(
                        f"Recent count ({len(recent)}) vs baseline ({baseline_expected}/window) "
                        f"has surge ratio {surge_ratio:.2f} < {cfg.min_surge_ratio:.2f}."
                    ),
                )
            )
            continue

        # Repeated scam technique detection
        tech_counts = Counter(i.scam_technique for i in recent)
        dominant_technique, dominant_count = tech_counts.most_common(1)[0]
        technique_share = dominant_count / len(recent)

        # Cluster velocity boost if Engine B detected a matching zone cluster
        zone_clusters = cluster_by_zone.get(zone_code, [])
        max_velocity = max((c.velocity_per_hour for c in zone_clusters), default=0.0)
        max_radius = max((c.radius_meters for c in zone_clusters), default=None)

        # Alert prioritisation score (0–100)
        merchant_score = min(1.0, len(distinct_merchants) / 5.0)
        surge_score = min(1.0, (surge_ratio - 1.0) / 3.0)
        verified_ratio = len(verified_recent) / len(recent)
        velocity_score = min(1.0, max_velocity / 2.5)

        priority_score = round(
            100.0
            * (
                0.35 * merchant_score
                + 0.25 * surge_score
                + 0.25 * verified_ratio
                + 0.15 * velocity_score
            ),
            2,
        )

        if priority_score >= 70.0 or (len(verified_recent) >= 2 and len(distinct_merchants) >= 4):
            severity: str = "severe"
        elif priority_score >= 45.0 or len(verified_recent) >= 1:
            severity = "elevated"
        else:
            severity = "advisory"

        # High-impact alerts (elevated & severe) ALWAYS require administrator approval when configured
        is_high_impact = severity in ("elevated", "severe")
        requires_approval = (
            True
            if (is_high_impact and cfg.require_admin_approval_for_high_impact)
            else (not cfg.auto_approve_low_impact_advisory)
        )
        approval_status = (
            AlertApprovalStatus.DRAFT_PENDING_ADMIN_APPROVAL
            if requires_approval
            else AlertApprovalStatus.APPROVED_FOR_PUBLISH
        )

        mean_lat = float(np.mean([i.approximate_latitude for i in recent]))
        mean_lng = float(np.mean([i.approximate_longitude for i in recent]))
        f_lat, f_lng = snap_privacy_grid(mean_lat, mean_lng, grid_meters=500.0)
        rec_radius = _choose_radius(max_radius, severity)

        supporting_ids = [i.incident_id for i in recent]
        alert_id = (
            f"adv-{uuid.uuid5(uuid.NAMESPACE_DNS, f'{zone_code}:{category_code}:{len(recent)}').hex[:10]}"
        )

        signal_sep = SignalSeparation(
            observed_incident_increase=(
                f"Observed {len(recent)} reported {category_code} incident(s) in {zone_code} "
                f"over the last {cfg.recent_window_hours}h vs. historical average of "
                f"{baseline_expected:.2f} per window (surge ratio {surge_ratio:.2f}x)."
            ),
            emerging_suspicious_pattern=(
                f"{len(distinct_merchants)} independent merchants reported recurring "
                f"'{dominant_technique}' ({dominant_count}/{len(recent)}, {technique_share:.0%}); "
                f"{len(verified_recent)} human-verified outcome(s)."
            ),
            model_generated_risk_advisory=(
                f"Model-generated {severity.upper()} risk advisory (priority {priority_score:.1f}/100) "
                f"recommending a {rec_radius} m merchant awareness notice around {zone_code}. "
                f"This advisory does NOT predict future criminal activity with certainty."
            ),
        )

        explanation = (
            f"{signal_sep.observed_incident_increase} "
            f"{signal_sep.emerging_suspicious_pattern} "
            f"{signal_sep.model_generated_risk_advisory}"
        )

        alerts.append(
            PredictiveAlertOutput(
                alert_id=alert_id,
                alert_category=category_code,
                dominant_technique=dominant_technique,
                geographic_scope=AlertGeographicScope(
                    zone_code=zone_code,
                    fuzzed_latitude=f_lat,
                    fuzzed_longitude=f_lng,
                    recommended_radius_meters=rec_radius,  # type: ignore[arg-type]
                ),
                supporting_incidents=supporting_ids,
                risk_assessment=RiskAssessment(
                    priority_score=priority_score,
                    severity=severity,  # type: ignore[arg-type]
                    recent_incident_count=len(recent),
                    baseline_expected_count=baseline_expected,
                    surge_ratio=surge_ratio,
                    independent_merchant_count=len(distinct_merchants),
                    verified_outcome_count=len(verified_recent),
                ),
                signal_separation=signal_sep,
                explanation=explanation,
                title_en=f"{zone_code}: Increased {dominant_technique} Reports ({severity.title()} Advisory)",
                title_ta=f"{zone_code}: {dominant_technique} புகார்கள் அதிகரிப்பு (எச்சரிக்கை)",
                recommended_action=(
                    "Submit draft to administrator review queue before publishing hyperlocal FCM notice."
                    if requires_approval
                    else "Publish low-impact advisory to opted-in merchants within radius."
                ),
                approval_status=approval_status,
                requires_admin_approval=requires_approval,
            )
        )

    alerts.sort(key=lambda a: a.risk_assessment.priority_score, reverse=True)
    return PredictiveEvaluationResponse(
        alerts=alerts,
        suppressed_zones=suppressed,
        evaluated_zones_count=len(grouped),
        config_used=cfg,
    )
