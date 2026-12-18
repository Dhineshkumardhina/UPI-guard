import uuid

import pytest
from httpx import AsyncClient

from tests.conftest import make_jwt


async def _onboard_merchant(
    client: AsyncClient, uid: str, shop_name: str, lat: float, lng: float
) -> tuple[str, dict, str]:
    token = make_jwt(uid, phone="+919840122419")
    headers = {"Authorization": f"Bearer {token}"}
    res = await client.post(
        "/api/v1/merchants/onboard",
        headers=headers,
        json={
            "full_name": "Murugan Selvam",
            "business_name": shop_name,
            "business_category": "Tea Shop & Snacks",
            "shop_name": shop_name,
            "address_line": "14 Ranganathan Street",
            "locality": "T. Nagar",
            "city": "Chennai",
            "district": "Chennai",
            "state": "Tamil Nadu",
            "pin_code": "600017",
            "latitude": lat,
            "longitude": lng,
            "zone_code": "TN-CHN-TNAGAR",
            "alert_radius_m": 2000,
        },
    )
    assert res.status_code == 201, res.text
    shops_res = await client.get("/api/v1/merchants/me/shops", headers=headers)
    assert shops_res.status_code == 200
    shop_id = shops_res.json()[0]["id"]
    return token, res.json(), shop_id


@pytest.mark.asyncio
async def test_health_endpoint_reports_postgis(client: AsyncClient):
    res = await client.get("/api/v1/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["database"] == "connected"
    assert body["postgis_version"]


@pytest.mark.asyncio
async def test_full_merchant_incident_evidence_postgis_and_admin_flow(client: AsyncClient, admin_user):
    _, admin_token = admin_user
    admin_headers = {"Authorization": f"Bearer {admin_token}"}

    # 1. Merchant Onboarding
    m_token, merchant_data, shop_id = await _onboard_merchant(
        client, "fb-merchant-flow-1", "Sri Murugan Tea & Snacks", 13.0418, 80.2341
    )
    m_headers = {"Authorization": f"Bearer {m_token}"}

    # 2. Auth session & device registration
    sess = await client.post("/api/v1/auth/session", headers=m_headers)
    assert sess.status_code == 200
    assert sess.json()["onboarding_required"] is False

    dev_res = await client.post(
        "/api/v1/auth/devices",
        headers=m_headers,
        json={"fcm_token": "fcm_token_sample_1234567890", "platform": "android", "app_version": "2.0.0"},
    )
    assert dev_res.status_code == 201

    # 3. Idempotent Incident Reporting (with settlement disclaimer & masked UTR)
    idem_key = str(uuid.uuid4())
    inc_payload = {
        "shop_id": shop_id,
        "category_code": "fake_screenshot",
        "scam_technique": "Edited UPI Success Screen",
        "occurred_at": "2026-12-18T12:30:00Z",
        "amount_paise": 24000,
        "utr_reference": "435219876543",
        "description": "Customer showed cropped green confirmation screen; no bank SMS arrived.",
        "latitude": 13.0418,
        "longitude": 80.2341,
        "zone_code": "TN-CHN-TNAGAR",
    }
    inc_res = await client.post(
        "/api/v1/incidents",
        headers={**m_headers, "Idempotency-Key": idem_key},
        json=inc_payload,
    )
    assert inc_res.status_code == 201, inc_res.text
    inc_data = inc_res.json()
    assert inc_data["utr_masked"] == "****6543"
    assert "does NOT verify actual" in inc_data["settlement_disclaimer"]

    # Idempotent replay returns 200 with exact same incident ID
    replay = await client.post(
        "/api/v1/incidents",
        headers={**m_headers, "Idempotency-Key": idem_key},
        json=inc_payload,
    )
    assert replay.status_code == 200
    assert replay.json()["id"] == inc_data["id"]

    # 4. PostGIS Nearby Incidents returns fuzzed location & zero merchant PII
    nearby = await client.get(
        "/api/v1/incidents/nearby",
        params={"latitude": 13.0425, "longitude": 80.2350, "radius_m": 2000},
        headers=m_headers,
    )
    assert nearby.status_code == 200
    items = nearby.json()
    assert len(items) == 1
    assert "merchant_id" not in items[0]
    assert items[0]["distance_meters"] < 300

    # 5. Evidence Signed Upload -> Clean Complete -> Audited View URL
    ev_req = await client.post(
        f"/api/v1/incidents/{inc_data['id']}/evidence/upload-url",
        headers=m_headers,
        json={"mime_type": "image/png", "size_bytes": 124000, "sha256_hash": "a" * 64},
    )
    assert ev_req.status_code == 201
    ev_id = ev_req.json()["evidence_id"]

    ev_comp = await client.post(
        f"/api/v1/incidents/{inc_data['id']}/evidence/{ev_id}/complete",
        headers=m_headers,
        json={"file_header_hex": "89504e470d0a1a0a0000000d", "sensitive_data_detected": False},
    )
    assert ev_comp.status_code == 200
    assert ev_comp.json()["status"] == "clean"

    view_res = await client.get(
        f"/api/v1/incidents/{inc_data['id']}/evidence/{ev_id}/view-url",
        headers=admin_headers,
    )
    assert view_res.status_code == 200
    assert "sig=" in view_res.json()["view_url"]

    # 6. Admin Review -> Verifies Incident -> Writes Audit Log
    rev_res = await client.post(
        f"/api/v1/admin/incidents/{inc_data['id']}/reviews",
        headers=admin_headers,
        json={"decision": "verify", "rationale": "Corroborated tampering cues with 3 nearby shops."},
    )
    assert rev_res.status_code == 201
    assert rev_res.json()["new_status"] == "verified"

    # 7. Admin Alert Draft -> Publish -> PostGIS Nearby Alert Discovery
    draft_res = await client.post(
        "/api/v1/alerts",
        headers=admin_headers,
        json={
            "category_code": "fake_screenshot",
            "title_en": "Fake UPI Screenshot Alert",
            "title_ta": "போலி UPI ஸ்கிரீன்ஷாட் எச்சரிக்கை",
            "body_en": "Multiple merchants near T. Nagar reported edited green payment screens.",
            "body_ta": "தி.நகர் அருகே போலி கட்டண ஸ்கிரீன்ஷாட் புகார்கள் பதிவாகியுள்ளன.",
            "severity": "severe",
            "latitude": 13.0418,
            "longitude": 80.2341,
            "radius_meters": 2000,
            "zone_code": "TN-CHN-TNAGAR",
            "expires_in_hours": 6,
        },
    )
    assert draft_res.status_code == 201
    alert_id = draft_res.json()["id"]

    pub_res = await client.post(f"/api/v1/alerts/{alert_id}/publish", headers=admin_headers)
    assert pub_res.status_code == 200
    assert pub_res.json()["status"] == "published"

    nearby_alerts = await client.get(
        "/api/v1/alerts/nearby",
        params={"latitude": 13.0420, "longitude": 80.2345},
        headers=m_headers,
    )
    assert nearby_alerts.status_code == 200
    assert len(nearby_alerts.json()) == 1

    # 8. Audit Logs & Admin Analytics Overview
    audit_res = await client.get("/api/v1/admin/audit-logs", headers=admin_headers)
    assert audit_res.status_code == 200
    actions = {row["action"] for row in audit_res.json()}
    assert {"incident.created", "incident.status.changed", "alert.published"}.issubset(actions)

    stats = await client.get("/api/v1/admin/analytics/overview", headers=admin_headers)
    assert stats.status_code == 200
    assert stats.json()["verified_incidents"] == 1
    assert stats.json()["published_alerts"] == 1
