"""
Secure Supabase Private Storage abstraction for UPI Guard 2.0 incident evidence.

Security controls:
  - Strict UUID-only object paths (<merchant_id>/<incident_id>/<evidence_id>.<ext>)
  - Explicit path-traversal & control-character rejection
  - Real Supabase Storage REST API integration for short-lived signed upload/view URLs
    and verified object deletion (using SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY)
  - Never invents credentials; falls back to HMAC-signed dev URLs ONLY in development/test
"""

import logging
import re
import uuid
from typing import Protocol

import httpx

from app.core.config import Settings, get_settings
from app.core.security import create_signed_storage_token

logger = logging.getLogger("upi_guard.storage.evidence")

MIME_TO_EXT: dict[str, str] = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/webp": "webp",
}

_SAFE_OBJECT_PATH_RE = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/"
    r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/"
    r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:png|jpg|webp)$"
)


class StorageOperationError(RuntimeError):
    """Raised when an upstream private storage operation fails."""


def build_safe_object_path(
    merchant_id: uuid.UUID,
    incident_id: uuid.UUID,
    evidence_id: uuid.UUID,
    mime_type: str,
) -> str:
    ext = MIME_TO_EXT.get(mime_type)
    if not ext:
        raise ValueError(f"Unsupported evidence MIME type: {mime_type}")
    path = f"{merchant_id}/{incident_id}/{evidence_id}.{ext}".lower()
    validate_safe_object_path(path)
    return path


def validate_safe_object_path(object_path: str) -> None:
    """Rejects path traversal ('..', '\\', leading '/', null bytes) and non-UUID object names."""
    if (
        not object_path
        or ".." in object_path
        or "\\" in object_path
        or "\x00" in object_path
        or object_path.startswith("/")
        or not _SAFE_OBJECT_PATH_RE.match(object_path)
    ):
        raise ValueError("Unsafe or invalid evidence object path.")


class EvidenceStorageBackend(Protocol):
    async def create_signed_upload_url(self, bucket: str, object_path: str, ttl_seconds: int) -> tuple[str, int]: ...

    async def create_signed_view_url(self, bucket: str, object_path: str, ttl_seconds: int) -> tuple[str, int]: ...

    async def delete_object(self, bucket: str, object_path: str) -> bool: ...

    async def object_exists(self, bucket: str, object_path: str) -> bool: ...


class SupabaseEvidenceStorage:
    """
    Production-ready Supabase Private Storage REST client with HMAC fallback strictly
    limited to local development/test when SUPABASE_URL is unset.
    """

    def __init__(self, settings: Settings | None = None) -> None:
        self._settings = settings or get_settings()

    def _is_supabase_configured(self) -> bool:
        return bool(self._settings.supabase_url.strip() and self._settings.supabase_service_role_key.strip())

    def _headers(self) -> dict[str, str]:
        key = self._settings.supabase_service_role_key.strip()
        return {
            "Authorization": f"Bearer {key}",
            "apikey": key,
            "Content-Type": "application/json",
        }

    async def create_signed_upload_url(self, bucket: str, object_path: str, ttl_seconds: int = 300) -> tuple[str, int]:
        validate_safe_object_path(object_path)
        if not self._is_supabase_configured():
            if self._settings.app_env in ("staging", "production"):
                raise StorageOperationError("Supabase Storage credentials must be configured in staging/production.")
            sig, exp = create_signed_storage_token(
                object_path=object_path,
                action="PUT",
                ttl_seconds=ttl_seconds,
                secret=self._settings.evidence_signing_secret,
            )
            return f"https://storage.local/object/upload/sign/{bucket}/{object_path}?exp={exp}&sig={sig}", exp

        base = self._settings.supabase_url.rstrip("/")
        url = f"{base}/storage/v1/object/upload/sign/{bucket}/{object_path}"
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(url, headers=self._headers(), json={"expiresIn": ttl_seconds})
        if resp.status_code >= 400:
            logger.error("Supabase signed upload URL failed [status=%d]", resp.status_code)
            raise StorageOperationError(f"Failed to mint signed upload URL (HTTP {resp.status_code}).")
        data = resp.json()
        signed_rel = str(data.get("url") or data.get("signedURL") or "")
        signed_url = signed_rel if signed_rel.startswith("http") else f"{base}/storage/v1{signed_rel}"
        _, exp = create_signed_storage_token(object_path, "PUT", ttl_seconds, self._settings.evidence_signing_secret)
        return signed_url, exp

    async def create_signed_view_url(self, bucket: str, object_path: str, ttl_seconds: int = 120) -> tuple[str, int]:
        validate_safe_object_path(object_path)
        if not self._is_supabase_configured():
            if self._settings.app_env in ("staging", "production"):
                raise StorageOperationError("Supabase Storage credentials must be configured in staging/production.")
            sig, exp = create_signed_storage_token(
                object_path=object_path,
                action="GET",
                ttl_seconds=ttl_seconds,
                secret=self._settings.evidence_signing_secret,
            )
            return f"https://storage.local/object/sign/{bucket}/{object_path}?exp={exp}&sig={sig}", exp

        base = self._settings.supabase_url.rstrip("/")
        url = f"{base}/storage/v1/object/sign/{bucket}/{object_path}"
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(url, headers=self._headers(), json={"expiresIn": ttl_seconds})
        if resp.status_code >= 400:
            logger.error("Supabase signed view URL failed [status=%d]", resp.status_code)
            raise StorageOperationError(f"Failed to mint signed view URL (HTTP {resp.status_code}).")
        data = resp.json()
        signed_rel = str(data.get("signedURL") or data.get("url") or "")
        signed_url = signed_rel if signed_rel.startswith("http") else f"{base}/storage/v1{signed_rel}"
        _, exp = create_signed_storage_token(object_path, "GET", ttl_seconds, self._settings.evidence_signing_secret)
        return signed_url, exp

    async def delete_object(self, bucket: str, object_path: str) -> bool:
        validate_safe_object_path(object_path)
        if not self._is_supabase_configured():
            if self._settings.app_env in ("staging", "production"):
                raise StorageOperationError("Supabase Storage credentials must be configured in staging/production.")
            return True

        base = self._settings.supabase_url.rstrip("/")
        url = f"{base}/storage/v1/object/{bucket}/{object_path}"
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.delete(url, headers=self._headers())
        if resp.status_code in (200, 204, 404):
            return True
        logger.error("Supabase object deletion failed [status=%d]", resp.status_code)
        raise StorageOperationError(f"Failed to delete object (HTTP {resp.status_code}).")

    async def object_exists(self, bucket: str, object_path: str) -> bool:
        validate_safe_object_path(object_path)
        if not self._is_supabase_configured():
            return False
        base = self._settings.supabase_url.rstrip("/")
        url = f"{base}/storage/v1/object/info/authenticated/{bucket}/{object_path}"
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.head(url, headers=self._headers())
        return resp.status_code == 200


_storage_override: EvidenceStorageBackend | None = None


def set_evidence_storage_override(backend: EvidenceStorageBackend | None) -> None:
    global _storage_override
    _storage_override = backend


def get_evidence_storage(settings: Settings | None = None) -> EvidenceStorageBackend:
    if _storage_override is not None:
        return _storage_override
    return SupabaseEvidenceStorage(settings=settings)
