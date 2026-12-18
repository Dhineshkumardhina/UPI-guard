import re

from app.engines.trust.schemas import (
    ConfidenceAssessment,
    ExplainableFactor,
    RecommendedReviewAction,
    TrustEvaluationRequest,
    TrustEvaluationResponse,
    TrustVerificationStatus,
)

PHONE_RE = re.compile(r"(?:\+91[\s-]?)?[6-9]\d{9}\b")
PERSONAL_ACCUSATION_PATTERNS = (
    "thief",
    "criminal",
    "arrest",
    "scammer name is",
    "his name is",
    "her name is",
    "aadhaar",
    "pan card",
)


def _evaluate_completeness(req: TrustEvaluationRequest) -> tuple[float, list[str]]:
    score = 0.0
    missing: list[str] = []

    if len(req.description.strip()) >= 30:
        score += 30.0
    elif len(req.description.strip()) >= 12:
        score += 15.0
        missing.append("more_detailed_description")
    else:
        missing.append("detailed_description")

    if req.has_timestamp:
        score += 15.0
    else:
        missing.append("incident_timestamp")

    if req.has_zone:
        score += 15.0
    else:
        missing.append("approximate_zone")

    if req.has_amount:
        score += 10.0
    else:
        missing.append("reported_amount")

    if req.has_utr and req.utr_valid_format:
        score += 10.0
    elif req.has_utr:
        score += 4.0
        missing.append("valid_12_digit_utr")

    if req.has_evidence and not req.evidence_quarantined_pii:
        score += 20.0
    elif req.evidence_quarantined_pii:
        score += 0.0
        missing.append("redacted_non_pii_evidence")
    else:
        missing.append("optional_screenshot_evidence")

    return round(min(100.0, score), 2), missing


def _evaluate_duplicates(req: TrustEvaluationRequest) -> tuple[float, list[str]]:
    dup_prob = 0.0
    reasons: list[str] = []

    if req.evidence_sha256_duplicate_same_merchant:
        dup_prob = max(dup_prob, 0.95)
        reasons.append("duplicate_evidence_same_merchant")

    same_merchant_reports = [
        s for s in req.supporting_reports if s.merchant_ref == req.merchant_history.merchant_ref
    ]
    for s in same_merchant_reports:
        if s.same_utr_hash or s.same_evidence_hash:
            dup_prob = max(dup_prob, 0.95)
            reasons.append("duplicate_same_merchant_hash_match")
        elif s.minutes_apart <= 20.0 and s.distance_meters <= 150.0:
            dup_prob = max(dup_prob, 0.88)
            reasons.append("duplicate_same_merchant_spatiotemporal")
        elif s.text_similarity >= 0.90 and s.minutes_apart <= 120.0:
            dup_prob = max(dup_prob, 0.82)
            reasons.append("duplicate_same_merchant_near_identical_text")

    if req.evidence_sha256_duplicate_other_merchant:
        dup_prob = max(dup_prob, 0.45)
        reasons.append("evidence_hash_reused_across_merchants_check_coordination")

    return round(min(1.0, dup_prob), 4), sorted(set(reasons))


def _evaluate_consistency(req: TrustEvaluationRequest) -> tuple[float, list[str], bool]:
    text = req.description.lower()
    inconsistencies: list[str] = []
    score = 1.0

    # Contradiction: claims money not received while bank SMS confirmed credit
    if req.bank_sms_received and "no credit" in text:
        score -= 0.45
        inconsistencies.append("contradiction_bank_sms_received_vs_no_credit_claim")

    # Contradiction: claims fake screenshot but no evidence attached
    if "screenshot" in req.category_code and not req.has_evidence:
        score -= 0.15
        inconsistencies.append("screenshot_category_without_attached_evidence")

    # Contradiction: claims soundbox silent while soundbox_triggered=True
    if req.soundbox_triggered and ("soundbox silent" in text or "no soundbox" in text):
        score -= 0.35
        inconsistencies.append("contradiction_soundbox_signal")

    if req.evidence_quarantined_pii:
        score -= 0.20
        inconsistencies.append("evidence_quarantined_due_to_pin_or_otp_exposure")

    # Personal accusation / PII check (must NEVER be auto-published)
    personal_accusation = bool(PHONE_RE.search(req.description)) or any(
        p in text for p in PERSONAL_ACCUSATION_PATTERNS
    )
    if personal_accusation:
        inconsistencies.append("personal_accusation_or_pii_detected_publish_blocked")

    return round(max(0.0, score), 4), inconsistencies, personal_accusation


def _evaluate_independent_support_and_abuse(
    req: TrustEvaluationRequest,
) -> tuple[int, float, float, list[str]]:
    """
    Returns:
      - independent_supporting_count (distinct non-self merchants)
      - support_score (0..1)
      - abuse_penalty (0..1, where 0 = no abuse, 1 = severe suspected abuse)
      - risk_factors
    """
    risks: list[str] = []
    self_ref = req.merchant_history.merchant_ref

    distinct_others: dict[str, list] = {}
    for s in req.supporting_reports:
        if s.merchant_ref == self_ref:
            continue
        distinct_others.setdefault(s.merchant_ref, []).append(s)

    independent_count = len(distinct_others)

    # Anti-brigading / coordinated fake report detection:
    # Multiple brand-new accounts (<3 days old) submitting near-identical copy (>=0.88 similarity)
    # within a tight 30-minute burst OR sharing identical evidence hashes across new accounts
    new_copycat_merchants = [
        m_ref
        for m_ref, reps in distinct_others.items()
        if any(
            (r.merchant_account_age_days <= 3 and r.minutes_apart <= 30.0 and r.text_similarity >= 0.88)
            or (r.merchant_account_age_days <= 3 and r.same_evidence_hash)
            for r in reps
        )
    ]

    abuse_penalty = 0.0
    if len(new_copycat_merchants) >= 2:
        abuse_penalty = max(abuse_penalty, 0.85)
        risks.append("coordinated_brigading_suspected_new_accounts_copycat_burst")

    if req.merchant_history.reports_submitted_last_1h >= 5:
        abuse_penalty = max(abuse_penalty, 0.70)
        risks.append("high_velocity_reporting_burst_single_merchant")

    if req.merchant_history.prior_flagged_abuse_count >= 2:
        abuse_penalty = max(abuse_penalty, 0.65)
        risks.append("prior_flagged_abuse_history")

    # Independent support score saturates smoothly; discounted heavily if brigading suspected
    effective_independent = max(0, independent_count - len(new_copycat_merchants))
    support_score = min(1.0, effective_independent / 3.0)
    if abuse_penalty >= 0.65:
        support_score *= 0.2

    return effective_independent, round(support_score, 4), round(abuse_penalty, 4), risks


def _evaluate_merchant_history(req: TrustEvaluationRequest) -> tuple[float, str]:
    """
    Fair historical outcome scoring:
      - A NEW merchant (0 reviewed prior reports) receives a NEUTRAL 0.50 baseline
        and is NEVER penalized as untrustworthy.
    """
    h = req.merchant_history
    total_reviewed = h.prior_verified_count + h.prior_unsubstantiated_count + h.prior_flagged_abuse_count
    if total_reviewed == 0:
        return 0.50, "New merchant with no prior reviewed history — neutral 0.50 baseline applied (fair treatment)."

    if h.prior_flagged_abuse_count >= 2:
        return 0.15, f"Merchant has {h.prior_flagged_abuse_count} prior abuse-flagged reports."

    verified_ratio = h.prior_verified_count / total_reviewed
    # Smoothly map ratio into [0.30, 0.95] so established accurate merchants gain modest trust boost
    score = round(0.30 + 0.65 * verified_ratio, 4)
    return score, f"Historical verified ratio {h.prior_verified_count}/{total_reviewed} prior reviewed reports."


def evaluate_trust(req: TrustEvaluationRequest) -> TrustEvaluationResponse:
    completeness_pct, missing_items = _evaluate_completeness(req)
    dup_prob, dup_reasons = _evaluate_duplicates(req)
    consistency_score, consistency_flags, personal_accusation = _evaluate_consistency(req)
    effective_support_count, support_score, abuse_penalty, abuse_risks = (
        _evaluate_independent_support_and_abuse(req)
    )
    history_score, history_rationale = _evaluate_merchant_history(req)

    completeness_norm = completeness_pct / 100.0
    non_dup_score = round(1.0 - dup_prob, 4)

    factors = [
        ExplainableFactor(
            factor="report_completeness",
            score_0_to_1=round(completeness_norm, 4),
            weight=0.25,
            weighted_points=round(25.0 * completeness_norm, 2),
            rationale=f"Completeness {completeness_pct:.0f}% (missing: {', '.join(missing_items) or 'none'}).",
        ),
        ExplainableFactor(
            factor="non_duplicate_signal",
            score_0_to_1=non_dup_score,
            weight=0.20,
            weighted_points=round(20.0 * non_dup_score, 2),
            rationale=f"Duplicate probability {dup_prob:.2f}.",
        ),
        ExplainableFactor(
            factor="description_consistency",
            score_0_to_1=consistency_score,
            weight=0.20,
            weighted_points=round(20.0 * consistency_score, 2),
            rationale="Internal consistency across category, signals, and narrative.",
        ),
        ExplainableFactor(
            factor="independent_supporting_reports",
            score_0_to_1=support_score,
            weight=0.20,
            weighted_points=round(20.0 * support_score, 2),
            rationale=f"{effective_support_count} non-flagged independent supporting merchant report(s).",
        ),
        ExplainableFactor(
            factor="merchant_history_fair_baseline",
            score_0_to_1=history_score,
            weight=0.15,
            weighted_points=round(15.0 * history_score, 2),
            rationale=history_rationale,
        ),
    ]

    raw_score = sum(f.weighted_points for f in factors)
    # Apply abuse penalty multiplier when coordinated brigading or spam burst is detected
    final_score = round(max(0.0, min(100.0, raw_score * (1.0 - 0.65 * abuse_penalty))), 2)
    band = "high" if final_score >= 70.0 else "medium" if final_score >= 45.0 else "low"

    all_risk_factors = sorted(set(dup_reasons + consistency_flags + abuse_risks))

    # Determine advisory verification_status & reviewer recommendation.
    # CRITICAL: Automated engine NEVER assigns TrustVerificationStatus.VERIFIED!
    if abuse_penalty >= 0.65 or dup_prob >= 0.85:
        status = TrustVerificationStatus.UNDER_REVIEW
        action = RecommendedReviewAction.FLAG_POTENTIAL_ABUSE
        guidance = (
            "Potential duplicate submission or coordinated brigading detected. "
            "Hold from any community broadcast and inspect in admin moderation queue."
        )
    elif req.evidence_quarantined_pii or completeness_pct < 45.0:
        status = TrustVerificationStatus.REQUIRES_MORE_EVIDENCE
        action = RecommendedReviewAction.REQUEST_MORE_EVIDENCE
        guidance = (
            "Request redacted non-PII screenshot or additional factual counter details "
            "before verification review."
        )
    elif consistency_score < 0.60:
        status = TrustVerificationStatus.UNDER_REVIEW
        action = RecommendedReviewAction.MARK_UNSUBSTANTIATED_CANDIDATE
        guidance = (
            "Narrative contradicts reported settlement/soundbox signals. "
            "Human reviewer should verify with merchant before taking action."
        )
    elif final_score >= 70.0 and effective_support_count >= 2 and not personal_accusation:
        status = TrustVerificationStatus.UNDER_REVIEW
        action = RecommendedReviewAction.VERIFY_CANDIDATE
        guidance = (
            "Strong advisory confidence with independent supporting reports. "
            "Ready for human administrator verification (never auto-verified)."
        )
    else:
        status = TrustVerificationStatus.UNDER_REVIEW
        action = RecommendedReviewAction.MANUAL_TRIAGE
        guidance = (
            "Standard human triage recommended. Remember: automated confidence is advisory only."
        )

    if personal_accusation:
        guidance += " BLOCKED FROM PUBLIC BROADCAST until personal names/phone numbers are redacted."

    return TrustEvaluationResponse(
        incident_id=req.incident_id,
        report_completeness=completeness_pct,
        missing_completeness_items=missing_items,
        duplicate_probability=dup_prob,
        supporting_incident_count=effective_support_count,
        confidence_assessment=ConfidenceAssessment(
            score=final_score,
            band=band,
            factor_breakdown=factors,
        ),
        risk_factors=all_risk_factors,
        personal_accusation_detected=personal_accusation,
        verification_status=status,
        recommended_review_action=action,
        reviewer_guidance=guidance,
    )
