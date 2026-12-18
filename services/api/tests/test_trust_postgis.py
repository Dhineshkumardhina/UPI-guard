import uuid

import pytest
from httpx import AsyncClient

from tests.test_api_integration import _onboard_merchant


@pytest.mark.asyncio
async def test_trust_confidence_persistence_stays_separate_from_human_verification(
    client: AsyncClient, admin_user
):
    _, admin_token = admin_user
    admin_headers = {"Authorization": f"Bearer {admin_token}"}

    m_tok, _, shop_id = await _onboard_merchant(
        client, "fb-trust-1", "New Corner Tea Stall", 13.0418, 80.2341
    )
    m_headers = {"Authorization": f"Bearer {m_tok}"}

    inc_res = await client.post(
        "/api/v1/incidents",
        headers={**m_headers, "Idempotency-Key": str(uuid.uuid4())},
        json={
            "shop_id": shop_id,
            "category_code": "fake_screenshot",
            "scam_technique": "Edited UPI Success Screen",
            "occurred_at": "2026-12-18T12:30:00Z",
            "amount_paise": 24000,
            "description": "Edited screenshot displayed at counter; zero credit in merchant app.",
            "latitude": 13.0418,
            "longitude": 80.2341,
            "zone_code": "TN-CHN-TNAGAR",
        },
    )
    assert inc_res.status_code == 201
    inc_id = inc_res.json()["id"]

    # Automated trust evaluation persists report_confidence & writes audit log,
    # while keeping incident_status = under_review (never auto-verified)
    eval_res = await client.post(
        f"/api/v1/trust/incidents/{inc_id}/evaluate",
        headers=admin_headers,
    )
    assert eval_res.status_code == 200, eval_res.text
    body = eval_res.json()
    assert body["requires_human_review"] is True
    assert body["incident_status"] == "under_review"
    assert body["contributing_factors"]["reporter_history_score"] == 50.0  # Fair new merchant

    # Owning merchant can fetch confidence summary
    get_res = await client.get(
        f"/api/v1/trust/incidents/{inc_id}/confidence",
        headers=m_headers,
    )
    assert get_res.status_code == 200
    assert get_res.json()["confidence_score"] == body["confidence_score"]
