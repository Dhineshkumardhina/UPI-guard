import time

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from app.core.rate_limit import SlidingWindowRateLimiter
from app.core.security import (
    create_signed_storage_token,
    fuzz_coordinates,
    hash_utr,
    mask_utr,
    validate_evidence_magic_bytes,
    verify_signed_storage_token,
)
from app.schemas.schemas import IncidentCreateRequest, MerchantOnboardRequest


def test_utr_hashing_and_masking_never_exposes_plaintext():
    pepper = "test-pepper-value-at-least-32-chars"
    raw = "435219876543"
    hashed_1 = hash_utr(raw, pepper)
    hashed_2 = hash_utr(" 435219876543 ", pepper)
    assert hashed_1 == hashed_2
    assert len(hashed_1) == 64
    assert raw not in hashed_1
    assert mask_utr(raw) == "****6543"


def test_coordinate_fuzzing_generalizes_exact_location():
    exact_lat, exact_lng = 13.041823, 80.234157
    f_lat, f_lng = fuzz_coordinates(exact_lat, exact_lng, grid_meters=500.0)
    assert (f_lat, f_lng) != (exact_lat, exact_lng)
    assert abs(f_lat - exact_lat) < 0.005
    assert abs(f_lng - exact_lng) < 0.005


def test_evidence_magic_byte_validation():
    assert validate_evidence_magic_bytes("image/png", b"\x89PNG\r\n\x1a\n\x00\x00")
    assert validate_evidence_magic_bytes("image/jpeg", b"\xff\xd8\xff\xe0\x00\x10")
    assert validate_evidence_magic_bytes("image/webp", b"RIFF\x24\x00\x00\x00WEBP")
    # Spoofed executable or HTML disguised as PNG must fail
    assert not validate_evidence_magic_bytes("image/png", b"<html><script>alert(1)</script>")
    assert not validate_evidence_magic_bytes("image/jpeg", b"\x89PNG\r\n\x1a\n")
    assert not validate_evidence_magic_bytes("application/pdf", b"%PDF-1.7")


def test_signed_storage_token_verification_and_tamper_rejection():
    secret = "unit-test-signing-secret-32-bytes"
    sig, exp = create_signed_storage_token("m1/i1/e1.png", "GET", 120, secret)
    assert verify_signed_storage_token("m1/i1/e1.png", "GET", exp, sig, secret)
    assert not verify_signed_storage_token("m1/i1/other.png", "GET", exp, sig, secret)
    assert not verify_signed_storage_token("m1/i1/e1.png", "PUT", exp, sig, secret)
    assert not verify_signed_storage_token("m1/i1/e1.png", "GET", int(time.time()) - 5, sig, secret)


def test_sliding_window_rate_limiter_enforces_429():
    limiter = SlidingWindowRateLimiter()
    limiter.check("k1", max_requests=2, window_seconds=60)
    limiter.check("k1", max_requests=2, window_seconds=60)
    with pytest.raises(HTTPException) as exc:
        limiter.check("k1", max_requests=2, window_seconds=60)
    assert exc.value.status_code == 429


def test_strict_pydantic_rejects_extra_fields_and_invalid_pin():
    with pytest.raises(ValidationError):
        MerchantOnboardRequest(
            full_name="Owner",
            business_name="Shop",
            business_category="Grocery",
            shop_name="Shop 1",
            address_line="12 Main Road",
            locality="T. Nagar",
            city="Chennai",
            district="Chennai",
            state="Tamil Nadu",
            pin_code="000000",  # Invalid Indian PIN
            latitude=13.04,
            longitude=80.23,
            zone_code="TN-CHN-01",
            unexpected_admin_flag=True,  # Extra field forbidden
        )

    with pytest.raises(ValidationError):
        IncidentCreateRequest(
            shop_id="00000000-0000-0000-0000-000000000001",
            category_code="fake_screenshot",
            scam_technique="Edited Screen",
            occurred_at="2026-12-18T12:00:00Z",
            utr_reference="SHORT",  # Must be 12 chars
            description="Too short",
            latitude=13.04,
            longitude=80.23,
            zone_code="TN-CHN-01",
        )
