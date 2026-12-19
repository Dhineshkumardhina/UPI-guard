import time
import uuid
from datetime import UTC, datetime

import jwt
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.rate_limit import extract_client_ip, rate_limiter
from app.core.security import TokenClaims, UserContext, get_current_user, get_token_claims
from app.db.models import AccountStatus, Merchant, User, UserDevice, UserRole
from app.db.session import get_db
from app.schemas.schemas import (
    DeviceResponse,
    RegisterDeviceRequest,
    SessionResponse,
    UpdateMeRequest,
    UserMeResponse,
)
from app.services.audit_service import write_audit_log

router = APIRouter(prefix="/auth", tags=["Authentication"])


class DevTokenRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    subject: str = Field(min_length=3, max_length=128)
    role: UserRole = UserRole.MERCHANT_OWNER
    email: str | None = None
    phone: str | None = None
    full_name: str | None = None
    mfa_verified: bool = False


class DevTokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int = 3600


@router.post(
    "/dev-token",
    response_model=DevTokenResponse,
    summary="Issue signed development JWT (strictly disabled in staging/production)",
)
async def issue_dev_token(
    payload: DevTokenRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> DevTokenResponse:
    if settings.app_env not in ("development", "test"):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found.")
    if settings.rate_limit_enabled:
        client_ip = extract_client_ip(request, settings.trusted_proxy_list)
        rate_limiter.check(
            f"auth_dev_token:{client_ip}",
            max_requests=settings.rate_limit_auth_per_minute,
            window_seconds=60,
        )

    # Auto-provision admin/reviewer dev user when requested in local development
    if payload.role in (UserRole.ADMIN, UserRole.REVIEWER):
        existing = (
            await db.execute(select(User).where(User.firebase_uid == payload.subject))
        ).scalar_one_or_none()
        if existing is None:
            db.add(
                User(
                    firebase_uid=payload.subject,
                    merchant_id=None,
                    role=payload.role,
                    full_name=payload.full_name or "A. Kavitha",
                    email=payload.email or "kavitha.ops@upiguard.dev",
                    preferred_language="en",
                    status=AccountStatus.ACTIVE,
                )
            )
            await db.commit()

    token = jwt.encode(
        {
            "sub": payload.subject,
            "email": payload.email,
            "phone_number": payload.phone,
            "mfa_verified": payload.mfa_verified,
            "exp": int(time.time()) + 3600,
        },
        settings.jwt_dev_secret,
        algorithm="HS256",
    )
    return DevTokenResponse(access_token=token)


@router.post("/session", response_model=SessionResponse, summary="Resolve authenticated session")
async def resolve_session(
    request: Request,
    claims: TokenClaims = Depends(get_token_claims),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> SessionResponse:
    if settings.rate_limit_enabled:
        rate_limiter.check(
            f"auth_session:{claims.firebase_uid}",
            max_requests=settings.rate_limit_auth_per_minute,
            window_seconds=60,
        )
    result = await db.execute(select(User).where(User.firebase_uid == claims.firebase_uid, User.deleted_at.is_(None)))
    user = result.scalar_one_or_none()
    if user is None:
        return SessionResponse(authenticated=True, onboarding_required=True)
    if user.status != AccountStatus.ACTIVE:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is suspended.")
    if user.merchant_id is not None:
        merchant = await db.get(Merchant, user.merchant_id)
        if merchant is None or merchant.deleted_at is not None or merchant.status != AccountStatus.ACTIVE:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Merchant account is suspended.")

    user.last_login_at = datetime.now(UTC)
    await db.commit()
    return SessionResponse(
        authenticated=True,
        onboarding_required=False,
        user_id=user.id,
        role=user.role,
        merchant_id=user.merchant_id,
        full_name=user.full_name,
        preferred_language=user.preferred_language,
    )


@router.get("/me", response_model=UserMeResponse, summary="Get current authenticated user")
async def get_me(
    current_user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> UserMeResponse:
    user = await db.get(User, current_user.user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    return UserMeResponse(
        user_id=user.id,
        firebase_uid=user.firebase_uid,
        role=user.role,
        merchant_id=user.merchant_id,
        full_name=user.full_name,
        phone_e164=user.phone_e164,
        email=user.email,
        preferred_language=user.preferred_language,
        status=user.status,
    )


@router.patch("/me", response_model=UserMeResponse, summary="Update current user profile")
async def update_me(
    payload: UpdateMeRequest,
    current_user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> UserMeResponse:
    user = await db.get(User, current_user.user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    if payload.full_name is not None:
        user.full_name = payload.full_name
    if payload.preferred_language is not None:
        user.preferred_language = payload.preferred_language
    await db.commit()
    await db.refresh(user)
    return UserMeResponse(
        user_id=user.id,
        firebase_uid=user.firebase_uid,
        role=user.role,
        merchant_id=user.merchant_id,
        full_name=user.full_name,
        phone_e164=user.phone_e164,
        email=user.email,
        preferred_language=user.preferred_language,
        status=user.status,
    )


@router.post("/devices", response_model=DeviceResponse, status_code=status.HTTP_201_CREATED)
async def register_device(
    payload: RegisterDeviceRequest,
    request: Request,
    current_user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> DeviceResponse:
    if settings.rate_limit_enabled:
        rate_limiter.check(f"device_register:{current_user.user_id}", max_requests=15, window_seconds=3600)

    existing = await db.execute(select(UserDevice).where(UserDevice.fcm_token == payload.fcm_token))
    device = existing.scalar_one_or_none()
    reassigned = False
    if device is not None:
        reassigned = device.user_id != current_user.user_id
        device.user_id = current_user.user_id
        device.merchant_id = current_user.merchant_id
        device.platform = payload.platform
        device.app_version = payload.app_version
        device.is_active = True
        device.last_seen_at = datetime.now(UTC)
    else:
        device = UserDevice(
            user_id=current_user.user_id,
            merchant_id=current_user.merchant_id,
            fcm_token=payload.fcm_token,
            platform=payload.platform,
            app_version=payload.app_version,
            is_active=True,
        )
        db.add(device)
    await db.flush()
    await write_audit_log(
        db,
        request=request,
        actor=current_user,
        action="device.reassigned" if reassigned else "device.registered",
        resource_type="user_devices",
        resource_id=device.id,
        metadata={"platform": str(payload.platform), "reassigned": reassigned},
    )
    await db.commit()
    await db.refresh(device)
    return DeviceResponse(
        id=device.id,
        platform=device.platform,
        app_version=device.app_version,
        is_active=device.is_active,
    )


@router.delete("/devices/{device_id}", status_code=status.HTTP_204_NO_CONTENT)
async def deactivate_device(
    device_id: uuid.UUID,
    current_user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    device = await db.get(UserDevice, device_id)
    if device is None or device.user_id != current_user.user_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found.")
    device.is_active = False
    await db.commit()
