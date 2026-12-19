import logging
from unittest.mock import MagicMock, patch

import pytest
from firebase_admin import auth as fb_auth
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.firebase_auth import (
    FirebaseAuthUnavailableError,
    reset_firebase_app_for_tests,
)
from app.db.models import AccountStatus, Merchant, User, UserRole
from tests.conftest import make_jwt


def _prod_settings(*, project_id: str = "upi-guard-prod-proj", check_revoked: bool = True) -> Settings:
    return Settings(
        app_env="production",
        firebase_project_id=project_id,
        firebase_check_revoked=check_revoked,
        redis_url="redis://localhost:6379/0",
        jwt_dev_secret="prod-strong-secret-placeholder-not-dev-32chars",
        utr_hash_pepper="prod-strong-pepper-placeholder-not-dev-32chars",
        evidence_signing_secret="prod-strong-evidence-secret-not-dev-32chars",
        intelligence_internal_token="prod-strong-internal-token-not-dev-32chars",
    )


async def _seed_merchant_and_admin(db: AsyncSession) -> tuple[User, User]:
    merchant = Merchant(
        business_name="Firebase Verified Mart",
        owner_name="S. Karthik",
        business_category="grocery",
        status=AccountStatus.ACTIVE,
    )
    db.add(merchant)
    await db.flush()

    m_user = User(
        firebase_uid="fb-uid-merchant-001",
        merchant_id=merchant.id,
        role=UserRole.MERCHANT_OWNER,
        full_name="S. Karthik",
        phone_e164="+919840123456",
        status=AccountStatus.ACTIVE,
    )
    a_user = User(
        firebase_uid="fb-uid-admin-001",
        merchant_id=None,
        role=UserRole.ADMIN,
        full_name="A. Kavitha",
        email="kavitha.ops@upiguard.example",
        status=AccountStatus.ACTIVE,
    )
    db.add_all([m_user, a_user])
    await db.commit()
    return m_user, a_user


@pytest.mark.asyncio
async def test_firebase_valid_token_rbac_and_mfa(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    """Tests valid Firebase ID token mapping, MFA claim extraction, and RBAC preservation."""
    reset_firebase_app_for_tests()
    await _seed_merchant_and_admin(db_session)
    prod_cfg = _prod_settings()
    fake_app = MagicMock()
    token_str = "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJmYi11aWQifQ.sigvalue123"

    client._transport.app.dependency_overrides[get_settings] = lambda: prod_cfg
    try:
        with (
            patch("app.core.firebase_auth.get_firebase_app", return_value=fake_app),
            patch("app.core.firebase_auth.firebase_auth.verify_id_token") as mock_verify,
        ):
            # 1. Valid merchant Firebase token -> succeeds on /auth/me, blocked (403) on /admin/incidents
            mock_verify.return_value = {
                "uid": "fb-uid-merchant-001",
                "sub": "fb-uid-merchant-001",
                "aud": "upi-guard-prod-proj",
                "iss": "https://securetoken.google.com/upi-guard-prod-proj",
                "phone_number": "+919840123456",
            }
            r_me = await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token_str}"})
            assert r_me.status_code == 200, r_me.text
            assert r_me.json()["firebase_uid"] == "fb-uid-merchant-001"
            mock_verify.assert_called_with(token_str, app=fake_app, check_revoked=True)

            # Unauthorized role: merchant cannot access admin endpoint -> 403
            r_adm_block = await client.get("/api/v1/admin/incidents", headers={"Authorization": f"Bearer {token_str}"})
            assert r_adm_block.status_code == 403

            # 2. Valid admin Firebase token WITH Firebase second-factor MFA -> 200 on /admin/incidents
            mock_verify.return_value = {
                "uid": "fb-uid-admin-001",
                "aud": "upi-guard-prod-proj",
                "iss": "https://securetoken.google.com/upi-guard-prod-proj",
                "email": "kavitha.ops@upiguard.example",
                "firebase": {"sign_in_second_factor": "phone"},
            }
            r_adm_ok = await client.get("/api/v1/admin/incidents", headers={"Authorization": f"Bearer {token_str}"})
            assert r_adm_ok.status_code == 200

            # 3. Unknown Firebase UID (not provisioned in DB) -> 401
            mock_verify.return_value = {
                "uid": "fb-uid-unknown-999",
                "aud": "upi-guard-prod-proj",
                "iss": "https://securetoken.google.com/upi-guard-prod-proj",
            }
            r_unk = await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token_str}"})
            assert r_unk.status_code == 401

            # 4. Dev-token endpoint strictly disabled (404) in production
            r_dev = await client.post(
                "/api/v1/auth/dev-token",
                json={"subject": "attacker", "role": "admin", "mfa_verified": True},
            )
            assert r_dev.status_code == 404
    finally:
        client._transport.app.dependency_overrides.pop(get_settings, None)


@pytest.mark.asyncio
async def test_firebase_rejected_tokens_and_outage_handling(
    client: AsyncClient, caplog: pytest.LogCaptureFixture
) -> None:
    """Tests invalid sig, expired, revoked, wrong aud, missing/malformed headers, and Firebase outage."""
    reset_firebase_app_for_tests()
    prod_cfg = _prod_settings()
    fake_app = MagicMock()
    secret_token = "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ0ZXN0In0.DO_NOT_LOG_THIS_TOKEN_98765"

    client._transport.app.dependency_overrides[get_settings] = lambda: prod_cfg
    caplog.set_level(logging.WARNING, logger="upi_guard.security.firebase")
    try:
        # 1. Missing token -> 401
        assert (await client.get("/api/v1/auth/me")).status_code == 401

        # 2. Malformed authorization header (wrong scheme / not 3-segment JWT) -> 401
        assert (await client.get("/api/v1/auth/me", headers={"Authorization": "Basic abc123"})).status_code == 401
        assert (await client.get("/api/v1/auth/me", headers={"Authorization": "Bearer not-a-jwt"})).status_code == 401

        with (
            patch("app.core.firebase_auth.get_firebase_app", return_value=fake_app),
            patch("app.core.firebase_auth.firebase_auth.verify_id_token") as mock_verify,
        ):
            hdr = {"Authorization": f"Bearer {secret_token}"}
            # 3. Invalid signature -> 401
            mock_verify.side_effect = fb_auth.InvalidIdTokenError("Invalid signature")
            assert (await client.get("/api/v1/auth/me", headers=hdr)).status_code == 401

            # 4. Expired token -> 401
            mock_verify.side_effect = fb_auth.ExpiredIdTokenError("Token expired", cause=None)
            r_exp = await client.get("/api/v1/auth/me", headers=hdr)
            assert r_exp.status_code == 401
            assert "expired" in r_exp.json()["detail"].lower()

            # 5. Revoked token -> 401
            mock_verify.side_effect = fb_auth.RevokedIdTokenError("Token revoked")
            r_rev = await client.get("/api/v1/auth/me", headers=hdr)
            assert r_rev.status_code == 401
            assert "revoked" in r_rev.json()["detail"].lower()

            # 6. Wrong project audience -> 401
            mock_verify.side_effect = None
            mock_verify.return_value = {
                "uid": "fb-uid-merchant-001",
                "aud": "different-attacker-project",
                "iss": "https://securetoken.google.com/different-attacker-project",
            }
            assert (await client.get("/api/v1/auth/me", headers=hdr)).status_code == 401

            # 7. Google certificate fetch outage -> 503 fail-closed
            mock_verify.side_effect = fb_auth.CertificateFetchError("Network timeout", cause=None)
            assert (await client.get("/api/v1/auth/me", headers=hdr)).status_code == 503

            # 8. Dev HS256 token cannot operate in production -> hits Firebase verify and fails (401)
            mock_verify.side_effect = fb_auth.InvalidIdTokenError("Wrong algorithm HS256")
            dev_hdr = {"Authorization": f"Bearer {make_jwt('fb-uid-admin-001', mfa_verified=True)}"}
            assert (await client.get("/api/v1/auth/me", headers=dev_hdr)).status_code == 401

        # 9. Firebase initialization failure -> 503 fail-closed
        with patch(
            "app.core.firebase_auth.get_firebase_app",
            side_effect=FirebaseAuthUnavailableError("Missing credentials"),
        ):
            r_init = await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {secret_token}"})
            assert r_init.status_code == 503

        # 10. Structured security logs must NEVER contain raw bearer token
        assert "DO_NOT_LOG_THIS_TOKEN_98765" not in caplog.text
    finally:
        client._transport.app.dependency_overrides.pop(get_settings, None)
