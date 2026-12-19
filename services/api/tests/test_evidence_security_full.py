import uuid
from datetime import UTC, datetime, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.db.models import EvidenceStatus, IncidentEvidence, UserRole
from app.services.evidence_storage import (
    StorageOperationError,
    set_evidence_storage_override,
    validate_safe_object_path,
)
from app.services.malware_scanner import (
    EICAR_TEST_SIGNATURE,
    ClamAVScanner,
    MalwareScanResult,
    scan_and_update_evidence,
    set_malware_scanner_override,
)
from app.services.quarantine_cleanup import purge_expired_quarantined_evidence
from tests.conftest import make_jwt


class _InMemoryPrivateStorage:
    """Tracks actual stored/deleted objects for deterministic deletion & retry verification."""

    def __init__(self) -> None:
        self.objects: set[tuple[str, str]] = set()
        self.fail_next_delete_paths: set[str] = set()

    async def create_signed_upload_url(self, bucket: str, object_path: str, ttl_seconds: int) -> tuple[str, int]:
        validate_safe_object_path(object_path)
        self.objects.add((bucket, object_path))
        return f"https://private.supabase.test/upload/{bucket}/{object_path}?ttl={ttl_seconds}", int(
            datetime.now(UTC).timestamp()
        ) + ttl_seconds

    async def create_signed_view_url(self, bucket: str, object_path: str, ttl_seconds: int) -> tuple[str, int]:
        validate_safe_object_path(object_path)
        return f"https://private.supabase.test/view/{bucket}/{object_path}?ttl={ttl_seconds}", int(
            datetime.now(UTC).timestamp()
        ) + ttl_seconds

    async def delete_object(self, bucket: str, object_path: str) -> bool:
        validate_safe_object_path(object_path)
        if object_path in self.fail_next_delete_paths:
            self.fail_next_delete_paths.remove(object_path)
            raise StorageOperationError("Simulated transient Supabase 503 during delete")
        self.objects.discard((bucket, object_path))
        return True

    async def object_exists(self, bucket: str, object_path: str) -> bool:
        return (bucket, object_path) in self.objects


class _EicarAwareScanner:
    async def scan_bytes(self, content: bytes) -> MalwareScanResult:
        if EICAR_TEST_SIGNATURE in content:
            return MalwareScanResult(state="infected", signature="Eicar-Test-Signature")
        return MalwareScanResult(state="clean")


async def _setup_merchant_and_incident(client: AsyncClient, uid: str) -> tuple[dict[str, str], str]:
    hdr = {"Authorization": f"Bearer {make_jwt(uid, phone='+919840554433')}"}
    onb = await client.post(
        "/api/v1/merchants/onboard",
        headers=hdr,
        json={
            "full_name": f"Owner {uid}",
            "business_name": f"Shop {uid}",
            "business_category": "grocery",
            "preferred_language": "en",
            "shop_name": f"Main {uid}",
            "address_line": "10 Market St",
            "locality": "T. Nagar",
            "city": "Chennai",
            "district": "Chennai",
            "state": "Tamil Nadu",
            "pin_code": "600017",
            "latitude": 13.0418,
            "longitude": 80.2341,
            "zone_code": "TN-CHN-TNAGAR-01",
            "alert_radius_m": 2000,
        },
    )
    assert onb.status_code == 201, onb.text
    shop_id = (await client.get("/api/v1/merchants/me/shops", headers=hdr)).json()[0]["id"]
    inc = await client.post(
        "/api/v1/incidents",
        headers={**hdr, "Idempotency-Key": str(uuid.uuid4())},
        json={
            "shop_id": shop_id,
            "category_code": "fake_screenshot",
            "scam_technique": "Edited screen",
            "occurred_at": datetime.now(UTC).isoformat(),
            "amount_paise": 150000,
            "description": "Evidence storage security test incident report.",
            "latitude": 13.0418,
            "longitude": 80.2341,
            "zone_code": "TN-CHN-TNAGAR-01",
        },
    )
    assert inc.status_code == 201, inc.text
    return hdr, inc.json()["id"]


def test_path_traversal_and_unsafe_object_paths_rejected() -> None:
    """Blocks path traversal, backslashes, null bytes, and non-UUID object names."""
    for bad in (
        "../etc/passwd",
        "merchant/incident/../../secret.png",
        "/leading/slash.png",
        "merchant\\incident\\file.png",
        "merchant/incident/file.png\x00.jpg",
        "not-a-uuid/not-a-uuid/file.png",
    ):
        with pytest.raises(ValueError):
            validate_safe_object_path(bad)


@pytest.mark.asyncio
async def test_evidence_upload_authz_validation_and_async_malware_scanning(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    """
    Tests:
      - Authorized upload & safe UUID naming
      - Unauthorized upload (other merchant + unauthenticated)
      - Oversized file (>5MB) & invalid file (bad MIME + spoofed magic bytes)
      - Pending scan quarantine (blocks download 409)
      - Clean scan -> authorized merchant & MFA admin can view (200); other merchant / no-MFA admin blocked (403)
      - EICAR malicious test signature -> INFECTED (blocks download 403)
      - Failed scan (unreachable ClamAV) -> SCAN_FAILED (never CLEAN, blocks download 403)
    """
    storage = _InMemoryPrivateStorage()
    set_evidence_storage_override(storage)
    set_malware_scanner_override(_EicarAwareScanner())

    async_scan_cfg = Settings(app_env="test", evidence_async_malware_scan=True)
    client._transport.app.dependency_overrides[get_settings] = lambda: async_scan_cfg

    try:
        m1_hdr, inc1_id = await _setup_merchant_and_incident(client, "ev-sec-m1")
        m2_hdr, _ = await _setup_merchant_and_incident(client, "ev-sec-m2")
        r_adm_mfa = await client.post(
            "/api/v1/auth/dev-token",
            json={"subject": "ev-adm-mfa", "role": UserRole.ADMIN.value, "mfa_verified": True},
        )
        adm_mfa = {"Authorization": f"Bearer {r_adm_mfa.json()['access_token']}"}
        r_adm_nomfa = await client.post(
            "/api/v1/auth/dev-token",
            json={"subject": "ev-adm-nomfa", "role": UserRole.ADMIN.value, "mfa_verified": False},
        )
        adm_nomfa = {"Authorization": f"Bearer {r_adm_nomfa.json()['access_token']}"}

        # Unauthorized upload (unauthenticated -> 401; wrong merchant -> 404)
        assert (
            await client.post(
                f"/api/v1/incidents/{inc1_id}/evidence/upload-url",
                json={"mime_type": "image/png", "size_bytes": 1024, "sha256_hash": "a" * 64},
            )
        ).status_code == 401
        assert (
            await client.post(
                f"/api/v1/incidents/{inc1_id}/evidence/upload-url",
                headers=m2_hdr,
                json={"mime_type": "image/png", "size_bytes": 1024, "sha256_hash": "a" * 64},
            )
        ).status_code == 404

        # Oversized (>5MB) and invalid MIME -> 422
        assert (
            await client.post(
                f"/api/v1/incidents/{inc1_id}/evidence/upload-url",
                headers=m1_hdr,
                json={"mime_type": "image/png", "size_bytes": 5 * 1024 * 1024 + 1, "sha256_hash": "a" * 64},
            )
        ).status_code == 422
        assert (
            await client.post(
                f"/api/v1/incidents/{inc1_id}/evidence/upload-url",
                headers=m1_hdr,
                json={"mime_type": "application/x-msdownload", "size_bytes": 1024, "sha256_hash": "a" * 64},
            )
        ).status_code == 422

        png_hex = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR".hex()

        # 1. Authorized upload -> PENDING_SCAN (blocks download 409) -> Clean scan -> 200 view
        up1 = await client.post(
            f"/api/v1/incidents/{inc1_id}/evidence/upload-url",
            headers=m1_hdr,
            json={"mime_type": "image/png", "size_bytes": 2048, "sha256_hash": "1" * 64},
        )
        assert up1.status_code == 201
        ev1_id = up1.json()["evidence_id"]

        # Spoofed magic bytes rejected (400)
        assert (
            await client.post(
                f"/api/v1/incidents/{inc1_id}/evidence/{ev1_id}/complete",
                headers=m1_hdr,
                json={"file_header_hex": b"MZ\x90\x00\x03\x00".hex(), "sensitive_data_detected": False},
            )
        ).status_code == 400

        comp1 = await client.post(
            f"/api/v1/incidents/{inc1_id}/evidence/{ev1_id}/complete",
            headers=m1_hdr,
            json={"file_header_hex": png_hex, "sensitive_data_detected": False},
        )
        assert comp1.status_code == 200
        assert comp1.json()["status"] == "pending_scan"
        assert comp1.json()["view_url"] == ""
        # Unscanned file blocked from viewing (409)
        assert (
            await client.get(f"/api/v1/incidents/{inc1_id}/evidence/{ev1_id}/view-url", headers=m1_hdr)
        ).status_code == 409

        # Run async scan with clean PNG bytes -> CLEAN
        st1 = await scan_and_update_evidence(
            db_session,
            evidence_id=uuid.UUID(ev1_id),
            content_bytes=b"\x89PNG\r\n\x1a\nclean-image-payload",
        )
        assert st1 == EvidenceStatus.CLEAN
        ev1_view = f"/api/v1/incidents/{inc1_id}/evidence/{ev1_id}/view-url"
        assert (await client.get(ev1_view, headers=m1_hdr)).status_code == 200
        assert (await client.get(ev1_view, headers=adm_mfa)).status_code == 200
        # Unauthorized viewing blocked (wrong merchant -> 403, admin without MFA -> 403)
        assert (await client.get(ev1_view, headers=m2_hdr)).status_code == 403
        assert (await client.get(ev1_view, headers=adm_nomfa)).status_code == 403

        # 2. Malicious test file (harmless EICAR test signature) -> INFECTED -> blocked (403)
        ev2_id = (
            await client.post(
                f"/api/v1/incidents/{inc1_id}/evidence/upload-url",
                headers=m1_hdr,
                json={"mime_type": "image/png", "size_bytes": 2048, "sha256_hash": "2" * 64},
            )
        ).json()["evidence_id"]
        await client.post(
            f"/api/v1/incidents/{inc1_id}/evidence/{ev2_id}/complete",
            headers=m1_hdr,
            json={"file_header_hex": png_hex, "sensitive_data_detected": False},
        )
        st2 = await scan_and_update_evidence(
            db_session,
            evidence_id=uuid.UUID(ev2_id),
            content_bytes=b"\x89PNG\r\n\x1a\n" + EICAR_TEST_SIGNATURE,
        )
        assert st2 == EvidenceStatus.INFECTED
        ev2_view = f"/api/v1/incidents/{inc1_id}/evidence/{ev2_id}/view-url"
        assert (await client.get(ev2_view, headers=m1_hdr)).status_code == 403

        # 3. Failed scan (unreachable ClamAV daemon) -> SCAN_FAILED (NEVER CLEAN!) -> blocked (403)
        ev3_id = (
            await client.post(
                f"/api/v1/incidents/{inc1_id}/evidence/upload-url",
                headers=m1_hdr,
                json={"mime_type": "image/png", "size_bytes": 2048, "sha256_hash": "3" * 64},
            )
        ).json()["evidence_id"]
        await client.post(
            f"/api/v1/incidents/{inc1_id}/evidence/{ev3_id}/complete",
            headers=m1_hdr,
            json={"file_header_hex": png_hex, "sensitive_data_detected": False},
        )
        unreachable_clamd = ClamAVScanner(host="127.0.0.1", port=3399, timeout=0.2)
        st3 = await scan_and_update_evidence(
            db_session,
            evidence_id=uuid.UUID(ev3_id),
            content_bytes=b"\x89PNG\r\n\x1a\nvalid-png",
            scanner=unreachable_clamd,
        )
        assert st3 == EvidenceStatus.SCAN_FAILED
        ev3_view = f"/api/v1/incidents/{inc1_id}/evidence/{ev3_id}/view-url"
        assert (await client.get(ev3_view, headers=m1_hdr)).status_code == 403
    finally:
        set_evidence_storage_override(None)
        set_malware_scanner_override(None)
        client._transport.app.dependency_overrides.pop(get_settings, None)


@pytest.mark.asyncio
async def test_quarantine_cleanup_expiration_preservation_and_idempotent_retry(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    """
    Tests:
      - Expired QUARANTINED_PII (>24h) is deleted from storage & marked DELETED
      - Non-expired QUARANTINED_PII (<24h) is preserved
      - Legitimate CLEAN evidence is NEVER deleted even if retention date passed
      - Transient storage failure triggers alert & leaves row intact; retry deletes cleanly; 3rd run is no-op
    """
    storage = _InMemoryPrivateStorage()
    set_evidence_storage_override(storage)
    try:
        m_hdr, inc_id = await _setup_merchant_and_incident(client, "ev-cleanup-m1")
        png_hex = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR".hex()

        async def _create_ev(sha_char: str, pii: bool) -> IncidentEvidence:
            up = await client.post(
                f"/api/v1/incidents/{inc_id}/evidence/upload-url",
                headers=m_hdr,
                json={"mime_type": "image/png", "size_bytes": 1024, "sha256_hash": sha_char * 64},
            )
            ev_id = uuid.UUID(up.json()["evidence_id"])
            await client.post(
                f"/api/v1/incidents/{inc_id}/evidence/{ev_id}/complete",
                headers=m_hdr,
                json={"file_header_hex": png_hex, "sensitive_data_detected": pii},
            )
            ev = await db_session.get(IncidentEvidence, ev_id)
            assert ev is not None
            return ev

        ev_expired = await _create_ev("a", pii=True)
        ev_non_expired = await _create_ev("b", pii=True)
        ev_clean = await _create_ev("c", pii=False)

        now = datetime.now(UTC)
        ev_expired.retention_expires_at = now - timedelta(hours=1)  # Past 24h retention
        ev_non_expired.retention_expires_at = now + timedelta(hours=12)  # Still within 24h
        ev_clean.retention_expires_at = now - timedelta(days=1)  # Clean evidence MUST NOT be purged by quarantine job
        await db_session.commit()

        exp_bucket, exp_path = ev_expired.storage_bucket, ev_expired.object_path
        non_exp_bucket, non_exp_path = ev_non_expired.storage_bucket, ev_non_expired.object_path
        clean_bucket, clean_path = ev_clean.storage_bucket, ev_clean.object_path

        # Simulate transient storage failure on first cleanup attempt
        storage.fail_next_delete_paths.add(exp_path)
        run1 = await purge_expired_quarantined_evidence(db_session, now=now, storage=storage)
        assert run1.scanned == 1
        assert run1.deleted == 0
        assert run1.failed == 1
        assert await storage.object_exists(exp_bucket, exp_path) is True

        # Retry cleanup -> succeeds and actually removes object from storage
        run2 = await purge_expired_quarantined_evidence(db_session, now=now, storage=storage)
        assert run2.scanned == 1
        assert run2.deleted == 1
        assert run2.failed == 0
        assert await storage.object_exists(exp_bucket, exp_path) is False

        await db_session.refresh(ev_expired)
        await db_session.refresh(ev_non_expired)
        await db_session.refresh(ev_clean)
        assert ev_expired.status == EvidenceStatus.DELETED
        assert ev_expired.deleted_at is not None
        assert ev_non_expired.status == EvidenceStatus.QUARANTINED_PII
        assert await storage.object_exists(non_exp_bucket, non_exp_path) is True
        assert ev_clean.status == EvidenceStatus.CLEAN
        assert await storage.object_exists(clean_bucket, clean_path) is True

        # Idempotent 3rd run -> 0 scanned, 0 deleted
        run3 = await purge_expired_quarantined_evidence(db_session, now=now, storage=storage)
        assert run3.scanned == 0 and run3.deleted == 0 and run3.failed == 0
    finally:
        set_evidence_storage_override(None)
