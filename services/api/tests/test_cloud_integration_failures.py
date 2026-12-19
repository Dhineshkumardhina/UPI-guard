import uuid
from unittest.mock import AsyncMock, MagicMock, patch

import httpx
import pytest

from app.core.config import Settings
from app.core.firebase_auth import FirebaseAuthUnavailableError
from app.services.evidence_storage import StorageOperationError, SupabaseEvidenceStorage, build_safe_object_path
from app.services.notification_service import DefaultFCMDispatcher, NotificationPayload


def _prod_storage() -> SupabaseEvidenceStorage:
    cfg = Settings(
        app_env="staging",
        firebase_project_id="staging-proj",
        redis_url="redis://localhost:6379/0",
        supabase_url="https://staging.supabase.test",
        supabase_service_role_key="staging-service-role-key-placeholder",
        jwt_dev_secret="staging-strong-secret-placeholder-32chars",
        utr_hash_pepper="staging-strong-pepper-placeholder-32chars",
        evidence_signing_secret="staging-strong-evidence-secret-32chars",
        intelligence_internal_token="staging-strong-internal-token-32chars",
    )
    return SupabaseEvidenceStorage(settings=cfg)


@pytest.mark.asyncio
async def test_supabase_storage_integration_failure_modes() -> None:
    """
    MOCKED failure-injection verification for Supabase Private Storage:
      - Invalid / expired credentials (401/403)
      - Rate-limit response (429)
      - Provider outage (503)
      - Network failure & timeout (httpx.ConnectError / httpx.TimeoutException)
    """
    storage = _prod_storage()
    obj = build_safe_object_path(uuid.uuid4(), uuid.uuid4(), uuid.uuid4(), "image/png")

    for status_code in (401, 403, 429, 503):
        fake_resp = MagicMock(status_code=status_code)
        fake_client = AsyncMock()
        fake_client.post.return_value = fake_resp
        fake_client.__aenter__.return_value = fake_client
        with patch("app.services.evidence_storage.httpx.AsyncClient", return_value=fake_client):
            with pytest.raises(StorageOperationError, match=f"HTTP {status_code}"):
                await storage.create_signed_upload_url("incident-evidence", obj, ttl_seconds=300)

    for net_exc in (httpx.ConnectError("Network down"), httpx.TimeoutException("Timed out")):
        fake_client = AsyncMock()
        fake_client.post.side_effect = net_exc
        fake_client.__aenter__.return_value = fake_client
        with patch("app.services.evidence_storage.httpx.AsyncClient", return_value=fake_client):
            with pytest.raises(type(net_exc)):
                await storage.create_signed_view_url("incident-evidence", obj, ttl_seconds=120)


def test_fcm_dispatcher_integration_failure_modes() -> None:
    """
    MOCKED failure-injection verification for Firebase Cloud Messaging:
      - Missing/invalid Firebase credentials -> FIREBASE_UNCONFIGURED (non-retryable)
      - UNREGISTERED token -> invalid_token=True (triggers DB deactivation)
      - Provider outage / quota / timeout -> retryable=True
    """
    dispatcher = DefaultFCMDispatcher()
    payload = NotificationPayload(
        title="Staging Test Advisory",
        body="Synthetic alert test.",
        zone_code="TN-CHN-TEST",
        severity="elevated",
        notification_type="elevated_risk_advisory",
        deep_link_route="/alerts",
    )
    staging_cfg = Settings(
        app_env="staging",
        firebase_project_id="staging-proj",
        redis_url="redis://localhost:6379/0",
        jwt_dev_secret="staging-strong-secret-placeholder-32chars",
        utr_hash_pepper="staging-strong-pepper-placeholder-32chars",
        evidence_signing_secret="staging-strong-evidence-secret-32chars",
        intelligence_internal_token="staging-strong-internal-token-32chars",
    )

    with patch("app.core.config.get_settings", return_value=staging_cfg):
        # 1. Invalid / missing Firebase credentials
        with patch("app.core.firebase_auth.get_firebase_app", side_effect=FirebaseAuthUnavailableError("bad creds")):
            res = dispatcher.send_to_token(fcm_token="valid-token-1", platform="android", payload=payload)
            assert res.success is False
            assert res.error_code == "FIREBASE_UNCONFIGURED"
            assert res.retryable is False

        # 2. Expired / unregistered device token
        class UnregisteredError(Exception):
            pass

        with (
            patch("app.core.firebase_auth.get_firebase_app", return_value=MagicMock()),
            patch("firebase_admin.messaging.send", side_effect=UnregisteredError("UNREGISTERED")),
        ):
            res = dispatcher.send_to_token(fcm_token="expired-token-1", platform="ios", payload=payload)
            assert res.success is False
            assert res.invalid_token is True

        # 3. Provider outage / rate limit / timeout -> retryable
        for exc_cls_name in ("UnavailableError", "QuotaExceededError", "TimeoutError"):
            exc_cls = type(exc_cls_name, (Exception,), {})
            with (
                patch("app.core.firebase_auth.get_firebase_app", return_value=MagicMock()),
                patch("firebase_admin.messaging.send", side_effect=exc_cls("transient")),
            ):
                res = dispatcher.send_to_token(fcm_token="valid-token-2", platform="web", payload=payload)
                assert res.success is False
                assert res.retryable is True
