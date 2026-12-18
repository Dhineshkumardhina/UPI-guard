import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import UserDevice
from app.services.notification_service import (
    FCMDeliveryResult,
    NotificationPayload,
    UnsafeNotificationPayloadError,
    build_safe_platform_payload,
    set_fcm_dispatcher_override,
)
from tests.test_api_integration import _onboard_merchant


def test_notification_payload_safety_blocks_forbidden_fields_and_redacts_pii():
    payload = NotificationPayload(
        notification_type="nearby_incident_alert",
        title="Alert for 9840122419 (OTP is 123456)",
        body="Buyer raju@okaxis showed fake screenshot near T. Nagar.",
        zone_code="TN-CHN-TNAGAR",
        severity="severe",
        deep_link_route="/alerts/alt-1",
        alert_id="alt-1",
    )
    msg = build_safe_platform_payload(platform="android", payload=payload)
    notif = msg["notification"]
    assert isinstance(notif, dict)
    assert "9840122419" not in str(notif["title"])
    assert "123456" not in str(notif["title"])
    assert "raju@okaxis" not in str(notif["body"])

    # Forbidden sensitive keys must raise immediately
    for forbidden_key in ("upi_pin", "otp", "exact_latitude", "evidence_url", "customer_phone"):
        with pytest.raises(UnsafeNotificationPayloadError):
            build_safe_platform_payload(
                platform="ios",
                payload=payload,
                extra_data={forbidden_key: "secret"},
            )


@pytest.mark.asyncio
async def test_fcm_targeting_dedup_retry_invalid_token_cleanup_and_history(
    client: AsyncClient, clean_db: AsyncSession, admin_user
):
    _, admin_token = admin_user
    admin_headers = {"Authorization": f"Bearer {admin_token}"}

    # Merchant A inside T. Nagar (targeted); Merchant B ~8 km away in Anna Nagar (NOT targeted)
    tok_a, _, _ = await _onboard_merchant(client, "fb-fcm-a", "T. Nagar Tea", 13.0418, 80.2341)
    tok_b, _, _ = await _onboard_merchant(client, "fb-fcm-b", "Anna Nagar Mart", 13.1100, 80.2100)
    headers_a = {"Authorization": f"Bearer {tok_a}"}
    headers_b = {"Authorization": f"Bearer {tok_b}"}

    # Register 3 devices for Merchant A: Android (transient retry), iOS (invalid token), Web Push (success)
    for token_val, plat in [
        ("fcm_android_retry_token_0001", "android"),
        ("fcm_ios_unregistered_token_0002", "ios"),
        ("fcm_web_valid_token_0003", "web"),
    ]:
        r = await client.post(
            "/api/v1/auth/devices",
            headers=headers_a,
            json={"fcm_token": token_val, "platform": plat, "app_version": "2.0.0"},
        )
        assert r.status_code == 201

    # Register device for distant Merchant B
    await client.post(
        "/api/v1/auth/devices",
        headers=headers_b,
        json={"fcm_token": "fcm_distant_merchant_b_token_0004", "platform": "android"},
    )

    # Admin drafts an alert
    draft_res = await client.post(
        "/api/v1/alerts",
        headers=admin_headers,
        json={
            "category_code": "fake_screenshot",
            "title_en": "T. Nagar Screenshot Alert",
            "title_ta": "தி.நகர் ஸ்கிரீன்ஷாட் எச்சரிக்கை",
            "body_en": "Verify bank SMS before handing goods.",
            "body_ta": "வங்கி SMS சரிபார்க்கவும்.",
            "severity": "severe",
            "latitude": 13.0418,
            "longitude": 80.2341,
            "radius_meters": 2000,
            "zone_code": "TN-CHN-TNAGAR",
            "expires_in_hours": 6,
        },
    )
    alert_id = draft_res.json()["id"]

    # Unapproved DRAFT alert MUST NOT be dispatchable (409)
    unapproved = await client.post(
        f"/api/v1/notifications/dispatch/{alert_id}",
        headers=admin_headers,
        json={"notification_type": "nearby_incident_alert"},
    )
    assert unapproved.status_code == 409

    # Merchant cannot dispatch alerts (403)
    assert (
        await client.post(
            f"/api/v1/notifications/dispatch/{alert_id}",
            headers=headers_a,
            json={"notification_type": "nearby_incident_alert"},
        )
    ).status_code == 403

    # Publish alert
    assert (await client.post(f"/api/v1/alerts/{alert_id}/publish", headers=admin_headers)).status_code == 200

    # Custom test dispatcher simulating: retry-then-succeed, invalid token, and immediate success
    attempts: dict[str, int] = {}

    class SimulatedFCMDispatcher:
        def send_to_token(self, *, fcm_token: str, platform: str, payload: NotificationPayload) -> FCMDeliveryResult:
            attempts[fcm_token] = attempts.get(fcm_token, 0) + 1
            if fcm_token == "fcm_android_retry_token_0001":
                if attempts[fcm_token] == 1:
                    return FCMDeliveryResult(success=False, error_code="UNAVAILABLE", retryable=True)
                return FCMDeliveryResult(success=True, provider_message_id="fcm-msg-retry-ok")
            if fcm_token == "fcm_ios_unregistered_token_0002":
                return FCMDeliveryResult(success=False, error_code="UNREGISTERED", invalid_token=True)
            return FCMDeliveryResult(success=True, provider_message_id="fcm-msg-web-ok")

    set_fcm_dispatcher_override(SimulatedFCMDispatcher())
    try:
        disp = await client.post(
            f"/api/v1/notifications/dispatch/{alert_id}",
            headers=admin_headers,
            json={"notification_type": "nearby_incident_alert"},
        )
        assert disp.status_code == 200, disp.text
        summary = disp.json()
        # Only Merchant A's 3 devices targeted (Merchant B 8 km away excluded!)
        assert summary["targeted_devices"] == 3
        assert summary["sent"] == 2
        assert summary["invalid_tokens_removed"] == 1
        assert summary["duplicates_skipped"] == 0
        assert attempts["fcm_android_retry_token_0001"] == 2

        # Verify invalid iOS token was deactivated in PostgreSQL user_devices
        ios_dev = (
            await clean_db.execute(
                select(UserDevice).where(UserDevice.fcm_token == "fcm_ios_unregistered_token_0002")
            )
        ).scalar_one()
        assert ios_dev.is_active is False

        # Duplicate prevention: re-dispatching skips already-notified devices!
        disp2 = await client.post(
            f"/api/v1/notifications/dispatch/{alert_id}",
            headers=admin_headers,
            json={"notification_type": "nearby_incident_alert"},
        )
        assert disp2.status_code == 200
        assert disp2.json()["sent"] == 0
        assert disp2.json()["duplicates_skipped"] == 2

        # Merchant A sees notification history; Merchant B sees empty history
        hist_a = await client.get("/api/v1/notifications/history", headers=headers_a)
        assert hist_a.status_code == 200
        assert len(hist_a.json()) == 3
        hist_b = await client.get("/api/v1/notifications/history", headers=headers_b)
        assert hist_b.status_code == 200
        assert len(hist_b.json()) == 0

        # Admin telemetry endpoint
        tel = await client.get(f"/api/v1/notifications/alerts/{alert_id}/telemetry", headers=admin_headers)
        assert tel.status_code == 200
        assert tel.json()["sent"] == 2
        assert tel.json()["invalid_tokens"] == 1

        # Merchant notification preferences update
        pref = await client.patch(
            "/api/v1/notifications/preferences",
            headers=headers_a,
            json={"alert_radius_m": 5000, "audio_alerts_enabled": False, "preferred_language": "ta"},
        )
        assert pref.status_code == 200
        assert pref.json()["alert_radius_m"] == 5000
        assert pref.json()["preferred_language"] == "ta"
    finally:
        set_fcm_dispatcher_override(None)
