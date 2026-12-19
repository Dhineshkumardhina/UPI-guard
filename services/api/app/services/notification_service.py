import logging
import re
import time
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Literal, Protocol

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import (
    AccountStatus,
    AlertStatus,
    CommunityAlert,
    DeliveryChannel,
    DeliveryStatus,
    Merchant,
    MerchantLocation,
    NotificationLog,
    Shop,
    User,
    UserDevice,
)

logger = logging.getLogger("upi_guard.notifications")

FORBIDDEN_DATA_KEYS = frozenset(
    {
        "upi_pin",
        "pin",
        "otp",
        "cvv",
        "password",
        "exact_latitude",
        "exact_longitude",
        "exact_location",
        "evidence_url",
        "evidence_signed_url",
        "customer_name",
        "customer_phone",
        "merchant_phone",
    }
)

SENSITIVE_TEXT_PATTERNS = [
    re.compile(r"\b(?:upi\s*pin|pin|otp|cvv|password)\s*(?:is|:|=)?\s*\d{3,8}\b", re.IGNORECASE),
    re.compile(r"(?:\+91[\s-]?)?[6-9]\d{9}\b"),
    re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"),
    re.compile(r"\b[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}\b"),
]


class UnsafeNotificationPayloadError(ValueError):
    """Raised when a notification payload attempts to leak forbidden sensitive fields."""


@dataclass(frozen=True)
class NotificationPayload:
    notification_type: Literal[
        "nearby_incident_alert",
        "elevated_risk_advisory",
        "verified_incident_notification",
        "alert_update",
        "admin_announcement",
    ]
    title: str
    body: str
    zone_code: str
    severity: str
    deep_link_route: str
    alert_id: str | None = None


@dataclass(frozen=True)
class FCMDeliveryResult:
    success: bool
    provider_message_id: str | None = None
    error_code: str | None = None
    retryable: bool = False
    invalid_token: bool = False


class FCMDispatcher(Protocol):
    def send_to_token(
        self,
        *,
        fcm_token: str,
        platform: str,
        payload: NotificationPayload,
    ) -> FCMDeliveryResult: ...


def sanitize_notification_text(text: str) -> str:
    cleaned = text
    for pat in SENSITIVE_TEXT_PATTERNS:
        cleaned = pat.sub("[REDACTED]", cleaned)
    return cleaned.strip()


def build_safe_platform_payload(
    *,
    platform: str,
    payload: NotificationPayload,
    extra_data: dict[str, str] | None = None,
) -> dict[str, object]:
    """
    Validates & constructs an Android / iOS / Web Push FCM message payload.
    Blocks forbidden keys and redacts PII/PIN/OTP patterns.
    """
    if extra_data:
        bad_keys = FORBIDDEN_DATA_KEYS.intersection({k.lower() for k in extra_data.keys()})
        if bad_keys:
            raise UnsafeNotificationPayloadError(
                f"Notification payload contains forbidden sensitive keys: {sorted(bad_keys)}"
            )

    safe_title = sanitize_notification_text(payload.title)[:160]
    safe_body = sanitize_notification_text(payload.body)[:500]
    data_map: dict[str, str] = {
        "type": payload.notification_type,
        "zone_code": payload.zone_code,
        "severity": payload.severity,
        "route": payload.deep_link_route,
    }
    if payload.alert_id:
        data_map["alert_id"] = payload.alert_id
    if extra_data:
        for k, v in extra_data.items():
            data_map[k] = sanitize_notification_text(str(v))

    message: dict[str, object] = {
        "notification": {"title": safe_title, "body": safe_body},
        "data": data_map,
    }
    if platform == "android":
        message["android"] = {
            "priority": "high" if payload.severity in ("elevated", "severe") else "normal",
            "notification": {"channel_id": "upi_guard_high_priority_alerts"},
        }
    elif platform == "ios":
        message["apns"] = {
            "payload": {
                "aps": {
                    "sound": "default",
                    "interruption-level": (
                        "time-sensitive" if payload.severity == "severe" else "active"
                    ),
                }
            }
        }
    elif platform == "web":
        message["webpush"] = {
            "fcm_options": {"link": f"https://upiguard.in{payload.deep_link_route}"}
        }

    return message


class DefaultFCMDispatcher:
    """
    Official Firebase Admin SDK (firebase_admin.messaging) FCM HTTP v1 dispatcher.
    - In staging/production (or when FIREBASE_PROJECT_ID is configured): sends via
      official firebase_admin.messaging.send() with Android, APNs (iOS), and WebPush configs.
    - In local dev/test without Firebase credentials: returns a clearly labelled local stub ID.
    """

    def send_to_token(
        self,
        *,
        fcm_token: str,
        platform: str,
        payload: NotificationPayload,
    ) -> FCMDeliveryResult:
        safe_msg = build_safe_platform_payload(platform=platform, payload=payload)
        if fcm_token.startswith("invalid_"):
            return FCMDeliveryResult(
                success=False, error_code="UNREGISTERED", invalid_token=True, retryable=False
            )

        from app.core.config import get_settings
        from app.core.firebase_auth import FirebaseAuthUnavailableError, get_firebase_app

        settings = get_settings()
        if settings.app_env in ("staging", "production") or settings.firebase_project_id.strip():
            try:
                from firebase_admin import messaging

                app = get_firebase_app(settings)
                notif_dict = safe_msg["notification"]
                data_dict = safe_msg["data"]
                fb_msg = messaging.Message(
                    token=fcm_token,
                    notification=messaging.Notification(
                        title=str(notif_dict["title"]),  # type: ignore[index]
                        body=str(notif_dict["body"]),  # type: ignore[index]
                    ),
                    data=dict(data_dict),  # type: ignore[arg-type]
                    android=messaging.AndroidConfig(
                        priority="high" if payload.severity in ("elevated", "severe") else "normal",
                        notification=messaging.AndroidNotification(
                            channel_id="upi_guard_high_priority_alerts",
                        ),
                    )
                    if platform == "android"
                    else None,
                    apns=messaging.APNSConfig(
                        payload=messaging.APNSPayload(
                            aps=messaging.Aps(sound="default"),
                        )
                    )
                    if platform == "ios"
                    else None,
                    webpush=messaging.WebpushConfig(
                        fcm_options=messaging.WebpushFCMOptions(
                            link=f"https://upiguard.in{payload.deep_link_route}",
                        )
                    )
                    if platform == "web"
                    else None,
                )
                msg_id = messaging.send(fb_msg, app=app)
                return FCMDeliveryResult(success=True, provider_message_id=str(msg_id))
            except FirebaseAuthUnavailableError:
                return FCMDeliveryResult(
                    success=False, error_code="FIREBASE_UNCONFIGURED", invalid_token=False, retryable=False
                )
            except Exception as exc:
                cls_name = type(exc).__name__
                if cls_name == "UnregisteredError" or "UNREGISTERED" in str(exc).upper():
                    return FCMDeliveryResult(
                        success=False, error_code="UNREGISTERED", invalid_token=True, retryable=False
                    )
                retryable = cls_name in ("UnavailableError", "QuotaExceededError", "TimeoutError")
                return FCMDeliveryResult(
                    success=False, error_code=cls_name, invalid_token=False, retryable=retryable
                )

        # Local dev/test mode without Firebase credentials
        return FCMDeliveryResult(
            success=True,
            provider_message_id=f"fcm-local-dev-{uuid.uuid4().hex[:12]}",
        )


_dispatcher_override: FCMDispatcher | None = None


def set_fcm_dispatcher_override(dispatcher: FCMDispatcher | None) -> None:
    global _dispatcher_override
    _dispatcher_override = dispatcher


def get_fcm_dispatcher() -> FCMDispatcher:
    return _dispatcher_override or DefaultFCMDispatcher()


def _platform_to_channel(platform: str) -> DeliveryChannel:
    if platform == "ios":
        return DeliveryChannel.FCM_IOS
    if platform == "web":
        return DeliveryChannel.WEB_PUSH
    return DeliveryChannel.FCM_ANDROID


async def dispatch_alert_notifications(
    db: AsyncSession,
    *,
    alert: CommunityAlert,
    notification_type: Literal[
        "nearby_incident_alert",
        "elevated_risk_advisory",
        "verified_incident_notification",
        "alert_update",
        "admin_announcement",
    ] = "nearby_incident_alert",
    max_retries: int = 2,
) -> dict[str, int]:
    """
    Geospatially targets eligible merchant devices via PostGIS ST_DWithin,
    deduplicates per (alert_id, device_id), retries transient failures,
    deactivates invalid tokens, and records every outcome in notification_logs.
    """
    if alert.status != AlertStatus.PUBLISHED:
        raise ValueError("Only administrator-approved PUBLISHED alerts may be dispatched.")
    if alert.expires_at <= datetime.now(UTC):
        raise ValueError("Cannot dispatch an expired alert.")

    dispatcher = get_fcm_dispatcher()

    # PostGIS targeting: active merchants/shops within LEAST(shop.alert_radius_m, alert.radius_meters)
    effective_radius = func.least(Shop.alert_radius_m, alert.radius_meters)
    stmt = (
        select(UserDevice, User.preferred_language, Shop.merchant_id)
        .join(User, User.id == UserDevice.user_id)
        .join(Merchant, Merchant.id == User.merchant_id)
        .join(Shop, Shop.merchant_id == Merchant.id)
        .join(MerchantLocation, MerchantLocation.shop_id == Shop.id)
        .where(
            UserDevice.is_active.is_(True),
            User.deleted_at.is_(None),
            User.status == AccountStatus.ACTIVE,
            Merchant.deleted_at.is_(None),
            Merchant.status == AccountStatus.ACTIVE,
            Shop.deleted_at.is_(None),
            MerchantLocation.deleted_at.is_(None),
            MerchantLocation.is_current.is_(True),
            func.ST_DWithin(MerchantLocation.exact_location, alert.center_point, effective_radius),
        )
    )
    rows = (await db.execute(stmt)).all()

    # Deduplicate devices that match multiple shops under the same merchant
    seen_device_ids: set[uuid.UUID] = set()
    targets: list[tuple[UserDevice, str, uuid.UUID]] = []
    for device, lang, merchant_id in rows:
        if device.id not in seen_device_ids:
            seen_device_ids.add(device.id)
            targets.append((device, lang, merchant_id))

    sent_count = 0
    failed_count = 0
    invalid_token_count = 0
    duplicates_skipped = 0

    for device, lang, merchant_id in targets:
        # Duplicate prevention against persisted notification_logs
        already_sent = (
            await db.execute(
                select(NotificationLog.id).where(
                    NotificationLog.alert_id == alert.id,
                    NotificationLog.device_id == device.id,
                    NotificationLog.status.in_(
                        [DeliveryStatus.QUEUED, DeliveryStatus.SENT, DeliveryStatus.DELIVERED]
                    ),
                )
            )
        ).scalar_one_or_none()
        if already_sent is not None:
            duplicates_skipped += 1
            continue

        title = alert.title_ta if lang == "ta" else alert.title_en
        body = alert.body_ta if lang == "ta" else alert.body_en
        payload = NotificationPayload(
            notification_type=notification_type,
            title=title,
            body=body,
            zone_code=alert.zone_code,
            severity=alert.severity.value,
            deep_link_route=f"/alerts/{alert.id}",
            alert_id=str(alert.id),
        )

        # Validate payload safety before attempting send
        build_safe_platform_payload(platform=device.platform, payload=payload)

        result = FCMDeliveryResult(success=False, error_code="UNKNOWN")
        for attempt in range(1, max_retries + 2):
            result = dispatcher.send_to_token(
                fcm_token=device.fcm_token,
                platform=device.platform,
                payload=payload,
            )
            if result.success or not result.retryable:
                break
            if attempt <= max_retries:
                time.sleep(0.05 * attempt)

        if result.success:
            status_val = DeliveryStatus.SENT
            sent_count += 1
        elif result.invalid_token:
            status_val = DeliveryStatus.INVALID_TOKEN
            device.is_active = False
            invalid_token_count += 1
        else:
            status_val = DeliveryStatus.FAILED
            failed_count += 1

        db.add(
            NotificationLog(
                alert_id=alert.id,
                merchant_id=merchant_id,
                user_id=device.user_id,
                device_id=device.id,
                channel=_platform_to_channel(device.platform),
                status=status_val,
                provider_message_id=result.provider_message_id,
                error_code=result.error_code,
                sent_at=datetime.now(UTC) if result.success else None,
            )
        )

    await db.flush()
    return {
        "targeted_devices": len(targets),
        "sent": sent_count,
        "failed": failed_count,
        "invalid_tokens_removed": invalid_token_count,
        "duplicates_skipped": duplicates_skipped,
    }
