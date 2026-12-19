import asyncio
import uuid
from datetime import UTC, datetime

import pytest
from httpx import AsyncClient

from tests.conftest import make_jwt


@pytest.mark.asyncio
async def test_concurrent_incident_requests_and_error_handling(client: AsyncClient) -> None:
    """QA Backend: tests concurrent idempotent + distinct requests and RFC 7807 error handling."""
    uid = "qa-conc-merchant"
    headers = {"Authorization": f"Bearer {make_jwt(uid, phone='+919840998877')}"}
    onb = await client.post(
        "/api/v1/merchants/onboard",
        headers=headers,
        json={
            "full_name": "QA Concurrency Owner",
            "business_name": "QA Mart",
            "business_category": "grocery",
            "preferred_language": "en",
            "shop_name": "QA Mart Main",
            "address_line": "10 Main St",
            "locality": "Adyar",
            "city": "Chennai",
            "district": "Chennai",
            "state": "Tamil Nadu",
            "pin_code": "600020",
            "latitude": 13.0067,
            "longitude": 80.2573,
            "zone_code": "TN-CHN-ADYAR-01",
            "alert_radius_m": 2000,
        },
    )
    assert onb.status_code == 201, onb.text
    shop_id = (await client.get("/api/v1/merchants/me/shops", headers=headers)).json()[0]["id"]

    # 1. Five concurrent distinct incident submissions -> all succeed cleanly (201), zero 500s
    async def submit_distinct(idx: int):
        return await client.post(
            "/api/v1/incidents",
            headers={**headers, "Idempotency-Key": str(uuid.uuid4())},
            json={
                "shop_id": shop_id,
                "category_code": "fake_screenshot",
                "scam_technique": f"Technique {idx}",
                "occurred_at": datetime.now(UTC).isoformat(),
                "amount_paise": 10000 + idx * 500,
                "utr_reference": f"55443322110{idx}",
                "description": f"Concurrent QA test incident #{idx} with unique narrative.",
                "latitude": 13.0067,
                "longitude": 80.2573,
                "zone_code": "TN-CHN-ADYAR-01",
            },
        )

    results = await asyncio.gather(*(submit_distinct(i) for i in range(5)))
    statuses = [r.status_code for r in results]
    assert all(s == 201 for s in statuses), f"Expected all 201, got {statuses}"
    created_ids = {r.json()["id"] for r in results}
    assert len(created_ids) == 5

    # 2. Idempotency replay returns 200 with identical incident ID
    replay_key = str(uuid.uuid4())
    payload = {
        "shop_id": shop_id,
        "category_code": "fake_screenshot",
        "scam_technique": "Replay test",
        "occurred_at": datetime.now(UTC).isoformat(),
        "amount_paise": 45000,
        "utr_reference": "665544332211",
        "description": "Idempotency replay verification incident.",
        "latitude": 13.0067,
        "longitude": 80.2573,
        "zone_code": "TN-CHN-ADYAR-01",
    }
    first = await client.post("/api/v1/incidents", headers={**headers, "Idempotency-Key": replay_key}, json=payload)
    second = await client.post("/api/v1/incidents", headers={**headers, "Idempotency-Key": replay_key}, json=payload)
    assert first.status_code == 201
    assert second.status_code == 200
    assert first.json()["id"] == second.json()["id"]

    # 3. RFC 7807 error handling: invalid UUID (422), missing resource (404), malformed JSON (422)
    r_bad_uuid = await client.get("/api/v1/incidents/not-a-uuid", headers=headers)
    assert r_bad_uuid.status_code == 422
    assert r_bad_uuid.headers["content-type"].startswith("application/problem+json")
    assert "request_id" in r_bad_uuid.json()

    r_not_found = await client.get(f"/api/v1/incidents/{uuid.uuid4()}", headers=headers)
    assert r_not_found.status_code == 404
    assert r_not_found.headers["content-type"].startswith("application/problem+json")

    r_bad_json = await client.post(
        "/api/v1/incidents",
        headers={**headers, "Idempotency-Key": str(uuid.uuid4()), "Content-Type": "application/json"},
        content=b"{malformed-json",
    )
    assert r_bad_json.status_code == 422
    assert r_bad_json.headers["content-type"].startswith("application/problem+json")
