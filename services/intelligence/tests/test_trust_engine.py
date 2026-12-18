from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.engines.trust.evaluator import evaluate_trust
from app.engines.trust.schemas import (
    MerchantHistoryInput,
    RecommendedReviewAction,
    SupportingReportSummary,
    TrustEvaluationRequest,
    TrustVerificationStatus,
)
from app.main import create_app


def test_new_merchant_is_not_treated_as_untrustworthy():
    req = TrustEvaluationRequest(
        incident_id="INC-NEW-1",
        category_code="fake_payment_screenshot",
        description="Customer showed an edited green UPI screenshot for Rs 240; no bank SMS received.",
        has_amount=True,
        has_utr=True,
        utr_valid_format=True,
        has_evidence=True,
        merchant_history=MerchantHistoryInput(
            merchant_ref="MRC-BRAND-NEW",
            account_age_days=0,
            prior_verified_count=0,
            prior_unsubstantiated_count=0,
            prior_flagged_abuse_count=0,
        ),
    )
    res = evaluate_trust(req)
    history_factor = next(
        f for f in res.confidence_assessment.factor_breakdown if f.factor == "merchant_history_fair_baseline"
    )
    assert history_factor.score_0_to_1 == 0.50
    assert res.report_completeness == 100.0
    assert res.confidence_assessment.score >= 65.0
    assert res.verification_status != TrustVerificationStatus.VERIFIED


def test_automated_confidence_never_auto_verifies_even_with_many_reports():
    req = TrustEvaluationRequest(
        incident_id="INC-HIGH-CORR",
        category_code="fake_payment_screenshot",
        description="Customer displayed cropped UPI confirmation screenshot with mismatched digits; no settlement arrived.",
        has_amount=True,
        has_utr=True,
        utr_valid_format=True,
        has_evidence=True,
        merchant_history=MerchantHistoryInput(
            merchant_ref="MRC-VET-1",
            account_age_days=180,
            prior_verified_count=6,
        ),
        supporting_reports=[
            SupportingReportSummary(
                incident_id=f"SUP-{i}",
                merchant_ref=f"MRC-IND-{i}",
                merchant_account_age_days=90,
                minutes_apart=15.0 * i,
                distance_meters=350.0,
                text_similarity=0.55,
            )
            for i in range(1, 5)
        ],
    )
    res = evaluate_trust(req)
    assert res.supporting_incident_count == 4
    assert res.confidence_assessment.band == "high"
    assert res.confidence_assessment.automated_only is True
    # CRITICAL: Automated confidence stays separate from human verification
    assert res.verification_status == TrustVerificationStatus.UNDER_REVIEW
    assert res.recommended_review_action == RecommendedReviewAction.VERIFY_CANDIDATE


def test_adversarial_coordinated_fake_reports_brigading_detected():
    """Adversarial test: 4 brand-new accounts submit near-identical copycat reports within 10 minutes."""
    req = TrustEvaluationRequest(
        incident_id="INC-BRIGADE-0",
        category_code="fake_payment_screenshot",
        description="Rival shop owner cheated customer with fake payment screen today at 6 PM.",
        has_amount=True,
        has_evidence=True,
        evidence_sha256_duplicate_other_merchant=True,
        merchant_history=MerchantHistoryInput(
            merchant_ref="MRC-BRIG-0",
            account_age_days=1,
            reports_submitted_last_1h=6,
        ),
        supporting_reports=[
            SupportingReportSummary(
                incident_id=f"BRIG-{i}",
                merchant_ref=f"MRC-BRIG-{i}",
                merchant_account_age_days=1,
                minutes_apart=4.0,
                distance_meters=80.0,
                text_similarity=0.96,
                same_evidence_hash=True,
            )
            for i in range(1, 5)
        ],
    )
    res = evaluate_trust(req)
    assert "coordinated_brigading_suspected_new_accounts_copycat_burst" in res.risk_factors
    assert "high_velocity_reporting_burst_single_merchant" in res.risk_factors
    assert res.supporting_incident_count == 0
    assert res.confidence_assessment.score < 45.0
    assert res.recommended_review_action == RecommendedReviewAction.FLAG_POTENTIAL_ABUSE
    assert res.verification_status != TrustVerificationStatus.VERIFIED


def test_adversarial_same_merchant_duplicate_submission_does_not_inflate_support():
    req = TrustEvaluationRequest(
        incident_id="INC-DUP-2",
        category_code="fake_payment_screenshot",
        description="Customer showed fake screenshot for Rs 200 at counter.",
        has_amount=True,
        has_evidence=True,
        evidence_sha256_duplicate_same_merchant=True,
        merchant_history=MerchantHistoryInput(merchant_ref="MRC-DUP", account_age_days=40),
        supporting_reports=[
            SupportingReportSummary(
                incident_id="INC-DUP-1",
                merchant_ref="MRC-DUP",  # Same merchant!
                merchant_account_age_days=40,
                minutes_apart=5.0,
                distance_meters=10.0,
                text_similarity=0.98,
                same_evidence_hash=True,
            )
        ],
    )
    res = evaluate_trust(req)
    assert res.duplicate_probability >= 0.90
    assert res.supporting_incident_count == 0
    assert res.recommended_review_action == RecommendedReviewAction.FLAG_POTENTIAL_ABUSE


def test_personal_accusation_and_pii_blocked_from_publication():
    req = TrustEvaluationRequest(
        incident_id="INC-PII-1",
        category_code="suspicious_behaviour",
        description="His name is Rajesh and phone +91 9840122419 is a thief who ran away.",
        merchant_history=MerchantHistoryInput(merchant_ref="MRC-01", account_age_days=60),
    )
    res = evaluate_trust(req)
    assert res.personal_accusation_detected is True
    assert "personal_accusation_or_pii_detected_publish_blocked" in res.risk_factors
    assert "BLOCKED FROM PUBLIC BROADCAST" in res.reviewer_guidance


def test_trust_api_endpoint_auth_and_response():
    settings = get_settings()
    client = TestClient(create_app())

    assert client.post("/internal/v1/trust/evaluate", json={}).status_code == 401

    headers = {"X-Internal-Service-Token": settings.intelligence_internal_token}
    res = client.post(
        "/internal/v1/trust/evaluate",
        headers=headers,
        json={
            "incident_id": "INC-API-1",
            "category_code": "payment_not_received",
            "description": "Buyer left quickly before bank settlement confirmation arrived.",
            "has_amount": True,
            "has_evidence": False,
            "merchant_history": {"merchant_ref": "MRC-NEW", "account_age_days": 2},
        },
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["verification_status"] in {s.value for s in TrustVerificationStatus}
    assert body["verification_status"] != "Verified"
    assert len(body["confidence_assessment"]["factor_breakdown"]) == 5
