import hashlib
import json
import uuid

from fastapi import Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import UserContext
from app.db.models import AuditLog

FORBIDDEN_AUDIT_KEYS = frozenset(
    {
        "upi_pin",
        "pin",
        "otp",
        "password",
        "token",
        "access_token",
        "fcm_token",
        "authorization",
        "secret",
        "raw_utr",
        "customer_phone",
    }
)


def _sanitize_audit_metadata(metadata: dict | None) -> dict:
    if not metadata:
        return {}
    clean: dict = {}
    for k, v in metadata.items():
        if str(k).lower() in FORBIDDEN_AUDIT_KEYS:
            clean[k] = "[REDACTED]"
        else:
            clean[k] = v
    return clean


async def write_audit_log(
    db: AsyncSession,
    *,
    request: Request | None,
    actor: UserContext | None,
    action: str,
    resource_type: str,
    resource_id: uuid.UUID | None = None,
    merchant_id: uuid.UUID | None = None,
    metadata: dict | None = None,
) -> AuditLog:
    request_id = getattr(request.state, "request_id", str(uuid.uuid4())) if request else str(uuid.uuid4())
    ip_address = request.client.host if (request and request.client) else None
    user_agent = request.headers.get("user-agent", "")[:255] if request else None
    safe_meta = _sanitize_audit_metadata(metadata)
    canonical = json.dumps(
        {
            "actor": str(actor.user_id) if actor else "system",
            "action": action,
            "resource_type": resource_type,
            "resource_id": str(resource_id) if resource_id else None,
            "request_id": request_id,
            "metadata": safe_meta,
        },
        sort_keys=True,
        default=str,
    )
    safe_meta["_integrity_sha256"] = hashlib.sha256(canonical.encode("utf-8")).hexdigest()

    entry = AuditLog(
        actor_user_id=actor.user_id if actor else None,
        actor_role=actor.role.value if actor else "system",
        merchant_id=merchant_id if merchant_id is not None else (actor.merchant_id if actor else None),
        action=action,
        resource_type=resource_type,
        resource_id=resource_id,
        request_id=request_id,
        ip_address=ip_address,
        user_agent=user_agent,
        extra_metadata=safe_meta,
    )
    db.add(entry)
    return entry
