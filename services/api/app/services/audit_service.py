import uuid

from fastapi import Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import UserContext
from app.db.models import AuditLog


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
        extra_metadata=metadata or {},
    )
    db.add(entry)
    return entry
