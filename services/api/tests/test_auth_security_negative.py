import uuid

import pytest
from httpx import AsyncClient

from tests.conftest import make_jwt
from tests.test_api_integration import _onboard_merchant


@pytest.mark.asyncio
async def test_unauthenticated_and_invalid_tokens_rejected(client: AsyncClient):
    assert (await client.get("/api/v1/auth/me")).status_code == 401

    expired_jwt = make_jwt("fb-expired", expired=True)
    res_exp = await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {expired_jwt}"})
    assert res_exp.status_code == 401

    forged_jwt = make_jwt("fb-forged", secret="wrong-signing-key-not-valid-32-chars")
    res_forged = await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {forged_jwt}"})
    assert res_forged.status_code == 401


@pytest.mark.asyncio
async def test_merchant_cannot_access_admin_endpoints_and_admin_requires_mfa(client: AsyncClient, admin_user):
    admin_obj, _ = admin_user
    m_token, _, _ = await _onboard_merchant(client, "fb-auth-merch-1", "Alpha Grocery", 13.04, 80.23)
    m_headers = {"Authorization": f"Bearer {m_token}"}

    # Merchant trying admin endpoints -> 403 Forbidden
    assert (await client.get("/api/v1/admin/incidents", headers=m_headers)).status_code == 403
    assert (await client.get("/api/v1/admin/audit-logs", headers=m_headers)).status_code == 403

    # Admin token WITHOUT mfa_verified=True -> 403 Forbidden on MFA-gated routes
    admin_no_mfa = make_jwt(admin_obj.firebase_uid, email=admin_obj.email, mfa_verified=False)
    res_no_mfa = await client.get("/api/v1/admin/audit-logs", headers={"Authorization": f"Bearer {admin_no_mfa}"})
    assert res_no_mfa.status_code == 403


@pytest.mark.asyncio
async def test_idor_prevention_across_merchant_tenants(client: AsyncClient):
    token_a, _, shop_a = await _onboard_merchant(client, "fb-idor-a", "Merchant A Shop", 13.0418, 80.2341)
    token_b, _, _ = await _onboard_merchant(client, "fb-idor-b", "Merchant B Shop", 13.0450, 80.2400)
    headers_a = {"Authorization": f"Bearer {token_a}"}
    headers_b = {"Authorization": f"Bearer {token_b}"}

    # Merchant A submits incident
    inc_res = await client.post(
        "/api/v1/incidents",
        headers={**headers_a, "Idempotency-Key": str(uuid.uuid4())},
        json={
            "shop_id": shop_a,
            "category_code": "fake_screenshot",
            "scam_technique": "Edited Screen",
            "occurred_at": "2026-12-18T12:00:00Z",
            "description": "Merchant A private incident narrative for IDOR verification.",
            "latitude": 13.0418,
            "longitude": 80.2341,
            "zone_code": "TN-CHN-TNAGAR",
        },
    )
    assert inc_res.status_code == 201
    inc_a_id = inc_res.json()["id"]

    # Merchant B tries to read Merchant A's incident -> 403
    assert (await client.get(f"/api/v1/incidents/{inc_a_id}", headers=headers_b)).status_code == 403

    # Merchant B tries to report using Merchant A's shop_id -> 403
    spoof_res = await client.post(
        "/api/v1/incidents",
        headers={**headers_b, "Idempotency-Key": str(uuid.uuid4())},
        json={
            "shop_id": shop_a,
            "category_code": "fake_screenshot",
            "scam_technique": "Edited Screen",
            "occurred_at": "2026-12-18T12:05:00Z",
            "description": "Merchant B attempting to spoof Merchant A shop.",
            "latitude": 13.0450,
            "longitude": 80.2400,
            "zone_code": "TN-CHN-PONDY",
        },
    )
    assert spoof_res.status_code == 403

    # Merchant B tries to modify Merchant A's shop -> 404
    patch_res = await client.patch(
        f"/api/v1/merchants/me/shops/{shop_a}",
        headers=headers_b,
        json={"shop_name": "Hijacked Name"},
    )
    assert patch_res.status_code == 404


@pytest.mark.asyncio
async def test_evidence_negative_magic_bytes_and_pii_quarantine_blocks_preview(client: AsyncClient, admin_user):
    _, admin_token = admin_user
    m_token, _, shop_id = await _onboard_merchant(client, "fb-ev-neg", "Evidence Test Shop", 13.0418, 80.2341)
    m_headers = {"Authorization": f"Bearer {m_token}"}

    inc_res = await client.post(
        "/api/v1/incidents",
        headers={**m_headers, "Idempotency-Key": str(uuid.uuid4())},
        json={
            "shop_id": shop_id,
            "category_code": "fake_screenshot",
            "scam_technique": "Edited Screen",
            "occurred_at": "2026-12-18T12:00:00Z",
            "description": "Testing magic-byte validation and PII quarantine block.",
            "latitude": 13.0418,
            "longitude": 80.2341,
            "zone_code": "TN-CHN-TNAGAR",
        },
    )
    inc_id = inc_res.json()["id"]

    # Oversized (>5 MB) rejected with 422
    too_big = await client.post(
        f"/api/v1/incidents/{inc_id}/evidence/upload-url",
        headers=m_headers,
        json={"mime_type": "image/png", "size_bytes": 9_000_000, "sha256_hash": "b" * 64},
    )
    assert too_big.status_code == 422

    # Valid upload slot
    ev_req = await client.post(
        f"/api/v1/incidents/{inc_id}/evidence/upload-url",
        headers=m_headers,
        json={"mime_type": "image/png", "size_bytes": 100_000, "sha256_hash": "b" * 64},
    )
    ev_id = ev_req.json()["evidence_id"]

    # Forged HTML header disguised as PNG -> 400 Bad Request
    bad_magic = await client.post(
        f"/api/v1/incidents/{inc_id}/evidence/{ev_id}/complete",
        headers=m_headers,
        json={"file_header_hex": "3c68746d6c3e", "sensitive_data_detected": False},
    )
    assert bad_magic.status_code == 400

    # Valid PNG header with sensitive OTP detected -> quarantined_pii
    quarantine = await client.post(
        f"/api/v1/incidents/{inc_id}/evidence/{ev_id}/complete",
        headers=m_headers,
        json={"file_header_hex": "89504e470d0a1a0a0000000d", "sensitive_data_detected": True},
    )
    assert quarantine.status_code == 200
    assert quarantine.json()["status"] == "quarantined_pii"

    # Viewing quarantined evidence is strictly blocked (403)
    blocked = await client.get(
        f"/api/v1/incidents/{inc_id}/evidence/{ev_id}/view-url",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert blocked.status_code == 403
