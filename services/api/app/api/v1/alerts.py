import uuid
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from geoalchemy2.elements import WKTElement
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import UserContext, get_current_user, require_roles
from app.db.models import AlertStatus, CommunityAlert, IncidentCategory, UserRole
from app.db.session import get_db
from app.schemas.schemas import AlertCreateRequest, AlertResponse
from app.services.audit_service import write_audit_log

router = APIRouter(prefix="/alerts", tags=["Community Alerts"])


@router.get(
    "",
    response_model=list[AlertResponse],
    summary="List all alerts (drafts, published, retracted) for admin/reviewer console",
)
async def list_all_alerts(
    _: UserContext = Depends(require_roles(UserRole.REVIEWER, UserRole.ADMIN, require_mfa=True)),
    db: AsyncSession = Depends(get_db),
) -> list[AlertResponse]:
    rows = (
        await db.execute(
            select(CommunityAlert, IncidentCategory.code)
            .join(IncidentCategory, IncidentCategory.id == CommunityAlert.category_id)
            .order_by(CommunityAlert.created_at.desc())
            .limit(50)
        )
    ).all()
    return [
        AlertResponse(
            id=a.id,
            category_code=cat_code,
            title_en=a.title_en,
            title_ta=a.title_ta,
            body_en=a.body_en,
            body_ta=a.body_ta,
            severity=a.severity,
            status=a.status,
            radius_meters=a.radius_meters,
            zone_code=a.zone_code,
            published_at=a.published_at,
            expires_at=a.expires_at,
        )
        for a, cat_code in rows
    ]


@router.get(
    "/nearby",
    response_model=list[AlertResponse],
    summary="PostGIS ST_DWithin query returning active published alerts near merchant",
)
async def get_nearby_alerts(
    latitude: float = Query(ge=-90.0, le=90.0),
    longitude: float = Query(ge=-180.0, le=180.0),
    _: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[AlertResponse]:
    ref_point = func.ST_SetSRID(func.ST_MakePoint(longitude, latitude), 4326)
    now = datetime.now(UTC)
    stmt = (
        select(CommunityAlert, IncidentCategory.code)
        .join(IncidentCategory, IncidentCategory.id == CommunityAlert.category_id)
        .where(
            CommunityAlert.status == AlertStatus.PUBLISHED,
            CommunityAlert.expires_at > now,
            func.ST_DWithin(CommunityAlert.center_point, ref_point, CommunityAlert.radius_meters),
        )
        .order_by(CommunityAlert.published_at.desc())
        .limit(30)
    )
    rows = (await db.execute(stmt)).all()
    return [
        AlertResponse(
            id=a.id,
            category_code=cat_code,
            title_en=a.title_en,
            title_ta=a.title_ta,
            body_en=a.body_en,
            body_ta=a.body_ta,
            severity=a.severity,
            status=a.status,
            radius_meters=a.radius_meters,
            zone_code=a.zone_code,
            published_at=a.published_at,
            expires_at=a.expires_at,
        )
        for a, cat_code in rows
    ]


@router.post(
    "",
    response_model=AlertResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a community alert draft (reviewer/admin only)",
)
async def create_alert_draft(
    payload: AlertCreateRequest,
    request: Request,
    current_user: UserContext = Depends(require_roles(UserRole.REVIEWER, UserRole.ADMIN, require_mfa=True)),
    db: AsyncSession = Depends(get_db),
) -> AlertResponse:
    cat_res = await db.execute(select(IncidentCategory).where(IncidentCategory.code == payload.category_code))
    category = cat_res.scalar_one_or_none()
    if category is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid category_code.")

    alert = CommunityAlert(
        category_id=category.id,
        created_by_user_id=current_user.user_id,
        title_en=payload.title_en,
        title_ta=payload.title_ta,
        body_en=payload.body_en,
        body_ta=payload.body_ta,
        severity=payload.severity,
        status=AlertStatus.DRAFT,
        center_point=WKTElement(f"POINT({payload.longitude} {payload.latitude})", srid=4326),
        radius_meters=payload.radius_meters,
        zone_code=payload.zone_code,
        expires_at=datetime.now(UTC) + timedelta(hours=payload.expires_in_hours),
    )
    db.add(alert)
    await db.flush()
    await write_audit_log(
        db,
        request=request,
        actor=current_user,
        action="alert.drafted",
        resource_type="community_alerts",
        resource_id=alert.id,
        metadata={"zone_code": payload.zone_code, "severity": payload.severity.value},
    )
    await db.commit()
    await db.refresh(alert)

    return AlertResponse(
        id=alert.id,
        category_code=category.code,
        title_en=alert.title_en,
        title_ta=alert.title_ta,
        body_en=alert.body_en,
        body_ta=alert.body_ta,
        severity=alert.severity,
        status=alert.status,
        radius_meters=alert.radius_meters,
        zone_code=alert.zone_code,
        published_at=alert.published_at,
        expires_at=alert.expires_at,
    )


@router.post("/{alert_id}/publish", response_model=AlertResponse, summary="Publish an alert draft")
async def publish_alert(
    alert_id: uuid.UUID,
    request: Request,
    current_user: UserContext = Depends(require_roles(UserRole.REVIEWER, UserRole.ADMIN, require_mfa=True)),
    db: AsyncSession = Depends(get_db),
) -> AlertResponse:
    res = await db.execute(
        select(CommunityAlert, IncidentCategory.code)
        .join(IncidentCategory, IncidentCategory.id == CommunityAlert.category_id)
        .where(CommunityAlert.id == alert_id)
    )
    row = res.first()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alert not found.")
    alert, cat_code = row

    alert.status = AlertStatus.PUBLISHED
    alert.approved_by_user_id = current_user.user_id
    alert.published_at = datetime.now(UTC)

    await write_audit_log(
        db,
        request=request,
        actor=current_user,
        action="alert.published",
        resource_type="community_alerts",
        resource_id=alert.id,
        metadata={"zone_code": alert.zone_code, "radius_meters": alert.radius_meters},
    )
    await db.commit()
    await db.refresh(alert)

    return AlertResponse(
        id=alert.id,
        category_code=cat_code,
        title_en=alert.title_en,
        title_ta=alert.title_ta,
        body_en=alert.body_en,
        body_ta=alert.body_ta,
        severity=alert.severity,
        status=alert.status,
        radius_meters=alert.radius_meters,
        zone_code=alert.zone_code,
        published_at=alert.published_at,
        expires_at=alert.expires_at,
    )


@router.post("/{alert_id}/retract", response_model=AlertResponse, summary="Retract a published alert")
async def retract_alert(
    alert_id: uuid.UUID,
    request: Request,
    current_user: UserContext = Depends(require_roles(UserRole.REVIEWER, UserRole.ADMIN, require_mfa=True)),
    db: AsyncSession = Depends(get_db),
) -> AlertResponse:
    res = await db.execute(
        select(CommunityAlert, IncidentCategory.code)
        .join(IncidentCategory, IncidentCategory.id == CommunityAlert.category_id)
        .where(CommunityAlert.id == alert_id)
    )
    row = res.first()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alert not found.")
    alert, cat_code = row

    alert.status = AlertStatus.RETRACTED
    await write_audit_log(
        db,
        request=request,
        actor=current_user,
        action="alert.retracted",
        resource_type="community_alerts",
        resource_id=alert.id,
    )
    await db.commit()
    await db.refresh(alert)

    return AlertResponse(
        id=alert.id,
        category_code=cat_code,
        title_en=alert.title_en,
        title_ta=alert.title_ta,
        body_en=alert.body_en,
        body_ta=alert.body_ta,
        severity=alert.severity,
        status=alert.status,
        radius_meters=alert.radius_meters,
        zone_code=alert.zone_code,
        published_at=alert.published_at,
        expires_at=alert.expires_at,
    )
