import uuid
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import UserContext, require_roles
from app.db.models import (
    AlertStatus,
    CommunityAlert,
    DeliveryChannel,
    DeliveryStatus,
    NotificationLog,
    Shop,
    User,
    UserRole,
)
from app.db.session import get_db
from app.services.audit_service import write_audit_log
from app.services.notification_service import dispatch_alert_notifications

router = APIRouter(prefix="/notifications", tags=["Notifications (FCM)"])


class DispatchAlertRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    notification_type: Literal[
        "nearby_incident_alert",
        "elevated_risk_advisory",
        "verified_incident_notification",
        "alert_update",
        "admin_announcement",
    ] = "nearby_incident_alert"


class DispatchSummaryResponse(BaseModel):
    alert_id: uuid.UUID
    targeted_devices: int
    sent: int
    failed: int
    invalid_tokens_removed: int
    duplicates_skipped: int


class NotificationHistoryItem(BaseModel):
    id: uuid.UUID
    alert_id: uuid.UUID
    title_en: str
    title_ta: str
    zone_code: str
    severity: str
    channel: DeliveryChannel
    status: DeliveryStatus
    sent_at: datetime | None
    created_at: datetime


class NotificationPreferencesResponse(BaseModel):
    alert_radius_m: int
    audio_alerts_enabled: bool
    preferred_language: str


class NotificationPreferencesUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    alert_radius_m: Literal[1000, 2000, 5000] | None = None
    audio_alerts_enabled: bool | None = None
    preferred_language: Literal["en", "ta"] | None = None


class AlertTelemetryResponse(BaseModel):
    alert_id: uuid.UUID
    total_logs: int
    sent: int
    delivered: int
    failed: int
    invalid_tokens: int


@router.post(
    "/dispatch/{alert_id}",
    response_model=DispatchSummaryResponse,
    summary="Dispatch an approved PUBLISHED alert to nearby Android, iOS, and Web Push devices",
)
async def dispatch_published_alert(
    alert_id: uuid.UUID,
    payload: DispatchAlertRequest,
    request: Request,
    current_user: UserContext = Depends(
        require_roles(UserRole.REVIEWER, UserRole.ADMIN, require_mfa=True)
    ),
    db: AsyncSession = Depends(get_db),
) -> DispatchSummaryResponse:
    alert = await db.get(CommunityAlert, alert_id)
    if alert is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alert not found.")
    if alert.status != AlertStatus.PUBLISHED:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Only administrator-approved PUBLISHED alerts can be dispatched.",
        )

    try:
        summary = await dispatch_alert_notifications(
            db,
            alert=alert,
            notification_type=payload.notification_type,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc

    await write_audit_log(
        db,
        request=request,
        actor=current_user,
        action="notification.dispatched",
        resource_type="community_alerts",
        resource_id=alert.id,
        metadata=summary,
    )
    await db.commit()
    return DispatchSummaryResponse(alert_id=alert.id, **summary)


@router.get(
    "/history",
    response_model=list[NotificationHistoryItem],
    summary="List merchant's own notification delivery history",
)
async def list_my_notification_history(
    limit: int = Query(default=30, ge=1, le=100),
    current_user: UserContext = Depends(
        require_roles(UserRole.MERCHANT_OWNER, UserRole.MERCHANT_STAFF)
    ),
    db: AsyncSession = Depends(get_db),
) -> list[NotificationHistoryItem]:
    rows = (
        await db.execute(
            select(NotificationLog, CommunityAlert)
            .join(CommunityAlert, CommunityAlert.id == NotificationLog.alert_id)
            .where(NotificationLog.merchant_id == current_user.merchant_id)
            .order_by(NotificationLog.created_at.desc())
            .limit(limit)
        )
    ).all()
    return [
        NotificationHistoryItem(
            id=log.id,
            alert_id=log.alert_id,
            title_en=alert.title_en,
            title_ta=alert.title_ta,
            zone_code=alert.zone_code,
            severity=alert.severity.value,
            channel=log.channel,
            status=log.status,
            sent_at=log.sent_at,
            created_at=log.created_at,
        )
        for log, alert in rows
    ]


@router.get(
    "/preferences",
    response_model=NotificationPreferencesResponse,
    summary="Read merchant notification preferences",
)
async def get_notification_preferences(
    current_user: UserContext = Depends(
        require_roles(UserRole.MERCHANT_OWNER, UserRole.MERCHANT_STAFF)
    ),
    db: AsyncSession = Depends(get_db),
) -> NotificationPreferencesResponse:
    user = await db.get(User, current_user.user_id)
    shop = (
        await db.execute(
            select(Shop).where(
                Shop.merchant_id == current_user.merchant_id,
                Shop.is_primary.is_(True),
                Shop.deleted_at.is_(None),
            )
        )
    ).scalar_one_or_none()
    if user is None or shop is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Merchant shop not found.")
    return NotificationPreferencesResponse(
        alert_radius_m=shop.alert_radius_m,
        audio_alerts_enabled=shop.audio_alerts_enabled,
        preferred_language=user.preferred_language,
    )


@router.patch(
    "/preferences",
    response_model=NotificationPreferencesResponse,
    summary="Update merchant notification preferences",
)
async def update_notification_preferences(
    payload: NotificationPreferencesUpdateRequest,
    current_user: UserContext = Depends(
        require_roles(UserRole.MERCHANT_OWNER, UserRole.MERCHANT_STAFF)
    ),
    db: AsyncSession = Depends(get_db),
) -> NotificationPreferencesResponse:
    user = await db.get(User, current_user.user_id)
    shop = (
        await db.execute(
            select(Shop).where(
                Shop.merchant_id == current_user.merchant_id,
                Shop.is_primary.is_(True),
                Shop.deleted_at.is_(None),
            )
        )
    ).scalar_one_or_none()
    if user is None or shop is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Merchant shop not found.")

    if payload.alert_radius_m is not None:
        shop.alert_radius_m = payload.alert_radius_m
    if payload.audio_alerts_enabled is not None:
        shop.audio_alerts_enabled = payload.audio_alerts_enabled
    if payload.preferred_language is not None:
        user.preferred_language = payload.preferred_language

    await db.commit()
    return NotificationPreferencesResponse(
        alert_radius_m=shop.alert_radius_m,
        audio_alerts_enabled=shop.audio_alerts_enabled,
        preferred_language=user.preferred_language,
    )


@router.get(
    "/alerts/{alert_id}/telemetry",
    response_model=AlertTelemetryResponse,
    summary="Admin delivery telemetry for a published alert",
)
async def get_alert_telemetry(
    alert_id: uuid.UUID,
    _: UserContext = Depends(require_roles(UserRole.REVIEWER, UserRole.ADMIN, require_mfa=True)),
    db: AsyncSession = Depends(get_db),
) -> AlertTelemetryResponse:
    rows = (
        await db.execute(
            select(NotificationLog.status).where(NotificationLog.alert_id == alert_id)
        )
    ).scalars().all()
    return AlertTelemetryResponse(
        alert_id=alert_id,
        total_logs=len(rows),
        sent=sum(1 for s in rows if s == DeliveryStatus.SENT),
        delivered=sum(1 for s in rows if s == DeliveryStatus.DELIVERED),
        failed=sum(1 for s in rows if s == DeliveryStatus.FAILED),
        invalid_tokens=sum(1 for s in rows if s == DeliveryStatus.INVALID_TOKEN),
    )
