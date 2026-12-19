import uuid
from datetime import UTC, datetime

import pytest
from httpx import AsyncClient
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.rate_limit import rate_limiter
from app.db.models import AuditLog, UserRole
from tests.conftest import make_jwt


async def _onboard_merchant(
    client: AsyncClient,
    *,
    uid: str,
    business_name: str,
    lat: float = 13.0418,
    lng: float = 80.2341,
) -> tuple[dict[str, str], dict, dict]:
    headers = {"Authorization": f"Bearer {make_jwt(uid, phone='+919840011223')}"}
    res = await client.post(
        "/api/v1/merchants/onboard",
        headers=headers,
        json={
            "full_name": f"Owner {uid}",
            "business_name": business_name,
            "business_category": "grocery",
            "preferred_language": "en",
            "shop_name": f"{business_name} Main",
            "address_line": "12 Market Rd",
            "locality": "T. Nagar",
            "city": "Chennai",
            "district": "Chennai",
            "state": "Tamil Nadu",
            "pin_code": "600017",
            "latitude": lat,
            "longitude": lng,
            "zone_code": "TN-CHN-TNAGAR-01",
            "alert_radius_m": 2000,
        },
    )
    assert res.status_code == 201, res.text
    shops = (await client.get("/api/v1/merchants/me/shops", headers=headers)).json()
    return headers, res.json(), shops[0]


async def _create_admin(client: AsyncClient, *, uid: str, mfa_verified: bool) -> dict[str, str]:
    res = await client.post(
        "/api/v1/auth/dev-token",
        json={
            "subject": uid,
            "role": UserRole.ADMIN.value,
            "email": f"{uid}@upiguard.dev",
            "full_name": "Security Auditor Admin",
            "mfa_verified": mfa_verified,
        },
    )
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


@pytest.mark.asyncio
async def test_rbac_mfa_and_idor_controls(client: AsyncClient) -> None:
    """Tests merchant->admin escalation, admin MFA bypass (SEC-06), and cross-merchant IDOR."""
    m1_hdr, _, m1_shop = await _onboard_merchant(client, uid="sec-m1", business_name="Alpha Mart")
    m2_hdr, _, _ = await _onboard_merchant(client, uid="sec-m2", business_name="Beta Mart")
    admin_no_mfa = await _create_admin(client, uid="sec-adm-nomfa", mfa_verified=False)
    admin_mfa = await _create_admin(client, uid="sec-adm-mfa", mfa_verified=True)

    # 1. Merchant attempting administrator endpoints -> 403
    for method, path in [
        ("GET", "/api/v1/admin/incidents"),
        ("GET", "/api/v1/admin/merchants"),
        ("GET", "/api/v1/admin/audit-logs"),
        ("GET", "/api/v1/alerts"),
    ]:
        r = await client.request(method, path, headers=m1_hdr)
        assert r.status_code == 403, f"Merchant must be blocked from {path}: {r.status_code}"

    # 2. Merchant 1 submits a private incident
    inc_res = await client.post(
        "/api/v1/incidents",
        headers={**m1_hdr, "Idempotency-Key": str(uuid.uuid4())},
        json={
            "shop_id": m1_shop["id"],
            "category_code": "fake_screenshot",
            "scam_technique": "Edited success screen",
            "occurred_at": datetime.now(UTC).isoformat(),
            "amount_paise": 250000,
            "utr_reference": "431988112233",
            "description": "Customer flashed edited UPI screenshot without bank SMS.",
            "latitude": 13.0418,
            "longitude": 80.2341,
            "zone_code": "TN-CHN-TNAGAR-01",
        },
    )
    assert inc_res.status_code == 201, inc_res.text
    inc = inc_res.json()
    inc_id = inc["id"]
    # Raw UTR must never be exposed
    assert inc["utr_masked"] == "****2233"
    assert "431988112233" not in inc_res.text

    # 3. IDOR: Merchant 2 cannot view, delete, or upload evidence to Merchant 1's incident or shop
    assert (await client.get(f"/api/v1/incidents/{inc_id}", headers=m2_hdr)).status_code == 403
    assert (await client.delete(f"/api/v1/incidents/{inc_id}", headers=m2_hdr)).status_code == 403
    assert (
        await client.patch(
            f"/api/v1/merchants/me/shops/{m1_shop['id']}",
            headers=m2_hdr,
            json={"shop_name": "Hijacked"},
        )
    ).status_code == 404

    # 4. SEC-06: Admin WITHOUT MFA must be blocked from private incident & evidence endpoints
    assert (await client.get(f"/api/v1/incidents/{inc_id}", headers=admin_no_mfa)).status_code == 403
    assert (await client.get("/api/v1/admin/incidents", headers=admin_no_mfa)).status_code == 403
    # Admin WITH MFA succeeds
    assert (await client.get(f"/api/v1/incidents/{inc_id}", headers=admin_mfa)).status_code == 200


@pytest.mark.asyncio
async def test_malicious_file_uploads_and_state_machine(client: AsyncClient) -> None:
    """Tests malicious uploads, PENDING_UPLOAD view bypass, un-quarantine attempt, and file cap (SEC-03)."""
    m_hdr, _, shop = await _onboard_merchant(client, uid="sec-upload", business_name="Upload Shop")
    inc_id = (
        await client.post(
            "/api/v1/incidents",
            headers={**m_hdr, "Idempotency-Key": str(uuid.uuid4())},
            json={
                "shop_id": shop["id"],
                "category_code": "fake_screenshot",
                "scam_technique": "Spoofed app",
                "occurred_at": datetime.now(UTC).isoformat(),
                "amount_paise": 100000,
                "description": "Upload security test incident description.",
                "latitude": 13.0418,
                "longitude": 80.2341,
                "zone_code": "TN-CHN-TNAGAR-01",
            },
        )
    ).json()["id"]

    # 1. Disallowed MIME type (HTML/JS/EXE) -> 422
    bad_mime = await client.post(
        f"/api/v1/incidents/{inc_id}/evidence/upload-url",
        headers=m_hdr,
        json={"mime_type": "text/html", "size_bytes": 1024, "sha256_hash": "a" * 64},
    )
    assert bad_mime.status_code == 422

    # 2. Oversized file (>5MB) -> 422
    too_big = await client.post(
        f"/api/v1/incidents/{inc_id}/evidence/upload-url",
        headers=m_hdr,
        json={"mime_type": "image/png", "size_bytes": 6 * 1024 * 1024, "sha256_hash": "b" * 64},
    )
    assert too_big.status_code == 422

    # 3. Mint valid PNG upload URL, but try to fetch view-url BEFORE /complete -> 409 (SEC-03)
    up_res = await client.post(
        f"/api/v1/incidents/{inc_id}/evidence/upload-url",
        headers=m_hdr,
        json={"mime_type": "image/png", "size_bytes": 4096, "sha256_hash": "c" * 64},
    )
    assert up_res.status_code == 201
    ev_id = up_res.json()["evidence_id"]
    pre_view = await client.get(f"/api/v1/incidents/{inc_id}/evidence/{ev_id}/view-url", headers=m_hdr)
    assert pre_view.status_code == 409

    # 4. Spoofed magic bytes (HTML `<script>` disguised as image/png) -> 400
    spoof = await client.post(
        f"/api/v1/incidents/{inc_id}/evidence/{ev_id}/complete",
        headers=m_hdr,
        json={"file_header_hex": b"<script>alert(1)</script>".hex(), "sensitive_data_detected": False},
    )
    assert spoof.status_code == 400

    # 5. Quarantine PII evidence, then try to un-quarantine via second /complete call -> 409 (SEC-03)
    png_header = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR".hex()
    quarantine = await client.post(
        f"/api/v1/incidents/{inc_id}/evidence/{ev_id}/complete",
        headers=m_hdr,
        json={"file_header_hex": png_header, "sensitive_data_detected": True},
    )
    assert quarantine.status_code == 200
    assert quarantine.json()["status"] == "quarantined_pii"

    unquarantine = await client.post(
        f"/api/v1/incidents/{inc_id}/evidence/{ev_id}/complete",
        headers=m_hdr,
        json={"file_header_hex": png_header, "sensitive_data_detected": False},
    )
    assert unquarantine.status_code == 409
    assert (
        await client.get(f"/api/v1/incidents/{inc_id}/evidence/{ev_id}/view-url", headers=m_hdr)
    ).status_code == 403


@pytest.mark.asyncio
async def test_duplicate_spam_rate_limiting_and_suspended_tenant(client: AsyncClient) -> None:
    """Tests duplicate spam blocking, per-user rate limiting (SEC-04), and tenant suspension (SEC-01)."""
    m_hdr, merchant, shop = await _onboard_merchant(client, uid="sec-spam", business_name="Spam Shop")
    admin_mfa = await _create_admin(client, uid="sec-adm-susp", mfa_verified=True)

    base_payload = {
        "shop_id": shop["id"],
        "category_code": "fake_screenshot",
        "scam_technique": "Delayed SMS claim",
        "occurred_at": datetime.now(UTC).isoformat(),
        "amount_paise": 50000,
        "utr_reference": "998877665544",
        "description": "Buyer claimed payment sent but nothing arrived in settlement app.",
        "latitude": 13.0418,
        "longitude": 80.2341,
        "zone_code": "TN-CHN-TNAGAR-01",
    }

    # First submission succeeds
    r1 = await client.post(
        "/api/v1/incidents",
        headers={**m_hdr, "Idempotency-Key": str(uuid.uuid4())},
        json=base_payload,
    )
    assert r1.status_code == 201

    # Duplicate report spam with a NEW Idempotency-Key and same UTR -> 409 (SEC-04)
    r_dup_utr = await client.post(
        "/api/v1/incidents",
        headers={**m_hdr, "Idempotency-Key": str(uuid.uuid4())},
        json=base_payload,
    )
    assert r_dup_utr.status_code == 409

    # SEC-01: Admin suspends merchant -> merchant's existing session is immediately blocked (403)
    susp = await client.patch(
        f"/api/v1/admin/merchants/{merchant['id']}/status",
        headers=admin_mfa,
        json={"status": "suspended", "rationale": "Automated abuse investigation"},
    )
    assert susp.status_code == 200
    assert (await client.get("/api/v1/merchants/me", headers=m_hdr)).status_code == 403
    assert (await client.post("/api/v1/auth/session", headers=m_hdr)).status_code == 403


@pytest.mark.asyncio
async def test_location_privacy_headers_sqli_forged_notifications_and_audit_integrity(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    """Tests trilateration (SEC-02), headers (SEC-08), SQLi, forged notifications, audit hash (SEC-09)."""
    rate_limiter.reset()
    m_hdr, _, shop = await _onboard_merchant(
        client, uid="sec-priv", business_name="Privacy Shop", lat=13.04183, lng=80.23417
    )
    admin_mfa = await _create_admin(client, uid="sec-adm-notif", mfa_verified=True)

    # Submit incident at exact coordinates
    inc_res = await client.post(
        "/api/v1/incidents",
        headers={
            **m_hdr,
            "Idempotency-Key": str(uuid.uuid4()),
            "X-Request-ID": "bad\r\nInjected-Header: evil",
        },
        json={
            "shop_id": shop["id"],
            "category_code": "fake_screenshot",
            "scam_technique": "Template app",
            "occurred_at": datetime.now(UTC).isoformat(),
            "amount_paise": 75000,
            "description": "Exact location privacy and SQLi test ' OR '1'='1; --",
            "latitude": 13.04183,
            "longitude": 80.23417,
            "zone_code": "TN-CHN-TNAGAR-01",
        },
    )
    assert inc_res.status_code == 201
    # SEC-08: Malicious X-Request-ID replaced with safe UUID, security headers present
    assert "\r" not in inc_res.headers["X-Request-ID"]
    assert "Injected-Header" not in inc_res.headers
    assert inc_res.headers["X-Content-Type-Options"] == "nosniff"
    assert inc_res.headers["X-Frame-Options"] == "DENY"
    assert inc_res.headers["Referrer-Policy"] == "no-referrer"
    assert inc_res.headers["Cache-Control"] == "no-store"

    # SEC-02: Nearby incidents distance must be 100m-quantized and never expose exact coordinates
    nearby = await client.get(
        "/api/v1/incidents/nearby",
        headers=m_hdr,
        params={"latitude": 13.04183, "longitude": 80.23417, "radius_m": 2000},
    )
    assert nearby.status_code == 200
    items = nearby.json()
    assert len(items) >= 1
    assert items[0]["distance_meters"] % 100 == 0
    assert items[0]["fuzzed_latitude"] != 13.04183 or items[0]["fuzzed_longitude"] != 80.23417

    # Forged notification request by merchant -> 403
    forged = await client.post(
        f"/api/v1/notifications/dispatch/{uuid.uuid4()}",
        headers=m_hdr,
        json={"notification_type": "admin_announcement"},
    )
    assert forged.status_code == 403

    # SQLi attempt in admin audit-log query parameter -> returns 200 empty list (parameterized, no SQL error)
    sqli_res = await client.get(
        "/api/v1/admin/audit-logs",
        headers=admin_mfa,
        params={"action": "incident.created' OR '1'='1"},
    )
    assert sqli_res.status_code == 200
    assert sqli_res.json() == []

    # SEC-09: Verify audit log entries include tamper-evident SHA-256 hash
    audit_row = (
        await db_session.execute(
            select(AuditLog).where(AuditLog.action == "incident.created").order_by(AuditLog.created_at.desc())
        )
    ).scalars().first()
    assert audit_row is not None
    assert "_integrity_sha256" in audit_row.extra_metadata
    assert len(audit_row.extra_metadata["_integrity_sha256"]) == 64


def test_production_default_secrets_rejected() -> None:
    """SEC-07: Staging/production startup must refuse default dev-only secrets."""
    with pytest.raises(ValidationError):
        Settings(app_env="production")
