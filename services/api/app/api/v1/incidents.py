import uuid
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, Response, status
from geoalchemy2.elements import WKTElement
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.rate_limit import rate_limiter
from app.core.security import (
    UserContext,
    enforce_admin_mfa_if_privileged,
    fuzz_coordinates,
    get_current_user,
    hash_utr,
    mask_utr,
    require_roles,
)
from app.db.models import FraudIncident, IncidentCategory, IncidentStatus, Shop, UserRole
from app.db.session import get_db
from app.schemas.schemas import (
    IncidentCategoryResponse,
    IncidentCreateRequest,
    IncidentResponse,
    NearbyIncidentItem,
)
from app.services.audit_service import write_audit_log

router = APIRouter(prefix="/incidents", tags=["Incidents & History"])


def _wkt_point(lat: float, lng: float) -> WKTElement:
    return WKTElement(f"POINT({lng} {lat})", srid=4326)


@router.get("/categories", response_model=list[IncidentCategoryResponse])
async def list_categories(
    _: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[IncidentCategoryResponse]:
    res = await db.execute(
        select(IncidentCategory).where(IncidentCategory.is_active.is_(True)).order_by(IncidentCategory.code)
    )
    return [
        IncidentCategoryResponse(
            id=c.id,
            code=c.code,
            name_en=c.name_en,
            name_ta=c.name_ta,
            description_en=c.description_en,
            description_ta=c.description_ta,
            default_severity=c.default_severity,
        )
        for c in res.scalars().all()
    ]


@router.post(
    "",
    response_model=IncidentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Submit an idempotent UPI fraud incident report (advisory only; does not verify bank settlement)",
)
async def create_incident(
    payload: IncidentCreateRequest,
    request: Request,
    response: Response,
    idempotency_key: uuid.UUID = Header(..., alias="Idempotency-Key"),
    current_user: UserContext = Depends(require_roles(UserRole.MERCHANT_OWNER, UserRole.MERCHANT_STAFF)),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> IncidentResponse:
    assert current_user.merchant_id is not None

    # Authenticated per-user rate limit (prevents IP rotation bypass)
    if settings.rate_limit_enabled:
        rate_limiter.check(
            f"incident_create:{current_user.user_id}",
            max_requests=settings.rate_limit_incident_per_hour,
            window_seconds=3600,
        )

    # Idempotency replay check
    existing_res = await db.execute(
        select(FraudIncident, IncidentCategory.code)
        .join(IncidentCategory, IncidentCategory.id == FraudIncident.category_id)
        .where(
            FraudIncident.merchant_id == current_user.merchant_id,
            FraudIncident.idempotency_key == idempotency_key,
            FraudIncident.deleted_at.is_(None),
        )
    )
    existing_row = existing_res.first()
    if existing_row is not None:
        inc, cat_code = existing_row
        response.status_code = status.HTTP_200_OK
        return IncidentResponse(
            id=inc.id,
            merchant_id=inc.merchant_id,
            shop_id=inc.shop_id,
            category_code=cat_code,
            scam_technique=inc.scam_technique,
            occurred_at=inc.occurred_at,
            amount_paise=inc.amount_paise,
            utr_masked=inc.utr_masked,
            description=inc.description,
            zone_code=inc.zone_code,
            status=inc.status,
            corroboration_count=inc.corroboration_count,
            reported_offline=inc.reported_offline,
            created_at=inc.created_at,
        )

    # IDOR check: shop must belong to merchant
    shop = await db.get(Shop, payload.shop_id)
    if shop is None or shop.deleted_at is not None or shop.merchant_id != current_user.merchant_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Shop does not belong to your merchant account.",
        )

    cat_res = await db.execute(
        select(IncidentCategory).where(
            IncidentCategory.code == payload.category_code,
            IncidentCategory.is_active.is_(True),
        )
    )
    category = cat_res.scalar_one_or_none()
    if category is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or inactive incident category_code.",
        )

    utr_masked = mask_utr(payload.utr_reference) if payload.utr_reference else None
    utr_hashed = hash_utr(payload.utr_reference, settings.utr_hash_pepper) if payload.utr_reference else None

    # Duplicate report spam guard (same merchant + same UTR or identical description within 10 minutes)
    spam_cutoff = datetime.now(UTC) - timedelta(minutes=10)
    if utr_hashed is not None:
        dup_utr = (
            await db.execute(
                select(FraudIncident.id).where(
                    FraudIncident.merchant_id == current_user.merchant_id,
                    FraudIncident.utr_hash == utr_hashed,
                    FraudIncident.created_at >= spam_cutoff,
                    FraudIncident.deleted_at.is_(None),
                )
            )
        ).first()
        if dup_utr is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="A report with this UTR reference was already submitted recently.",
            )
    dup_desc = (
        await db.execute(
            select(FraudIncident.id).where(
                FraudIncident.merchant_id == current_user.merchant_id,
                FraudIncident.category_id == category.id,
                FraudIncident.description == payload.description,
                FraudIncident.created_at >= spam_cutoff,
                FraudIncident.deleted_at.is_(None),
            )
        )
    ).first()
    if dup_desc is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Duplicate incident report detected within cooldown window.",
        )

    f_lat, f_lng = fuzz_coordinates(payload.latitude, payload.longitude)

    incident = FraudIncident(
        idempotency_key=idempotency_key,
        merchant_id=current_user.merchant_id,
        shop_id=shop.id,
        reported_by_user_id=current_user.user_id,
        category_id=category.id,
        scam_technique=payload.scam_technique,
        occurred_at=payload.occurred_at,
        amount_paise=payload.amount_paise,
        utr_masked=utr_masked,
        utr_hash=utr_hashed,
        description=payload.description,
        incident_location=_wkt_point(payload.latitude, payload.longitude),
        fuzzed_location=_wkt_point(f_lat, f_lng),
        zone_code=payload.zone_code,
        status=IncidentStatus.UNDER_REVIEW,
        reported_offline=payload.reported_offline,
    )
    db.add(incident)
    await db.flush()

    await write_audit_log(
        db,
        request=request,
        actor=current_user,
        action="incident.created",
        resource_type="fraud_incidents",
        resource_id=incident.id,
        metadata={"category_code": category.code, "zone_code": payload.zone_code},
    )
    await db.commit()
    await db.refresh(incident)

    return IncidentResponse(
        id=incident.id,
        merchant_id=incident.merchant_id,
        shop_id=incident.shop_id,
        category_code=category.code,
        scam_technique=incident.scam_technique,
        occurred_at=incident.occurred_at,
        amount_paise=incident.amount_paise,
        utr_masked=incident.utr_masked,
        description=incident.description,
        zone_code=incident.zone_code,
        status=incident.status,
        corroboration_count=incident.corroboration_count,
        reported_offline=incident.reported_offline,
        created_at=incident.created_at,
    )


@router.get("", response_model=list[IncidentResponse], summary="List own merchant incident history")
async def list_my_incidents(
    status_filter: IncidentStatus | None = Query(default=None, alias="status"),
    limit: int = Query(default=20, ge=1, le=100),
    current_user: UserContext = Depends(require_roles(UserRole.MERCHANT_OWNER, UserRole.MERCHANT_STAFF)),
    db: AsyncSession = Depends(get_db),
) -> list[IncidentResponse]:
    stmt = (
        select(FraudIncident, IncidentCategory.code)
        .join(IncidentCategory, IncidentCategory.id == FraudIncident.category_id)
        .where(
            FraudIncident.merchant_id == current_user.merchant_id,
            FraudIncident.deleted_at.is_(None),
        )
        .order_by(FraudIncident.created_at.desc())
        .limit(limit)
    )
    if status_filter is not None:
        stmt = stmt.where(FraudIncident.status == status_filter)

    rows = (await db.execute(stmt)).all()
    return [
        IncidentResponse(
            id=inc.id,
            merchant_id=inc.merchant_id,
            shop_id=inc.shop_id,
            category_code=cat_code,
            scam_technique=inc.scam_technique,
            occurred_at=inc.occurred_at,
            amount_paise=inc.amount_paise,
            utr_masked=inc.utr_masked,
            description=inc.description,
            zone_code=inc.zone_code,
            status=inc.status,
            corroboration_count=inc.corroboration_count,
            reported_offline=inc.reported_offline,
            created_at=inc.created_at,
        )
        for inc, cat_code in rows
    ]


@router.get(
    "/nearby",
    response_model=list[NearbyIncidentItem],
    summary="PostGIS ST_DWithin query returning privacy-fuzzed nearby incidents",
)
async def get_nearby_incidents(
    latitude: float = Query(ge=-90.0, le=90.0),
    longitude: float = Query(ge=-180.0, le=180.0),
    radius_m: int = Query(default=2000, ge=500, le=5000),
    _: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[NearbyIncidentItem]:
    ref_point = func.ST_SetSRID(func.ST_MakePoint(longitude, latitude), 4326)
    # Privacy protection: compute distance & proximity strictly on fuzzed_location
    # and quantize distance to 100 m buckets so exact coordinates cannot be trilaterated.
    distance_expr = func.ST_Distance(FraudIncident.fuzzed_location, ref_point).label("distance_m")
    fuzzed_geom = func.ST_AsText(FraudIncident.fuzzed_location).label("fuzzed_wkt")

    stmt = (
        select(FraudIncident, IncidentCategory.code, distance_expr, fuzzed_geom)
        .join(IncidentCategory, IncidentCategory.id == FraudIncident.category_id)
        .where(
            FraudIncident.deleted_at.is_(None),
            func.ST_DWithin(FraudIncident.fuzzed_location, ref_point, radius_m),
        )
        .order_by(distance_expr.asc())
        .limit(50)
    )
    rows = (await db.execute(stmt)).all()
    items: list[NearbyIncidentItem] = []
    for inc, cat_code, dist_m, wkt_text in rows:
        # Parse "POINT(lng lat)"
        coords = str(wkt_text).replace("POINT(", "").replace(")", "").split()
        f_lng, f_lat = float(coords[0]), float(coords[1])
        quantized_dist = max(100, int(round(float(dist_m) / 100.0)) * 100)
        items.append(
            NearbyIncidentItem(
                id=inc.id,
                category_code=cat_code,
                scam_technique=inc.scam_technique,
                occurred_at=inc.occurred_at,
                zone_code=inc.zone_code,
                distance_meters=quantized_dist,
                fuzzed_latitude=f_lat,
                fuzzed_longitude=f_lng,
                status=inc.status,
                corroboration_count=inc.corroboration_count,
            )
        )
    return items


@router.get("/{incident_id}", response_model=IncidentResponse, summary="Get single incident detail")
async def get_incident_detail(
    incident_id: uuid.UUID,
    current_user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> IncidentResponse:
    res = await db.execute(
        select(FraudIncident, IncidentCategory.code)
        .join(IncidentCategory, IncidentCategory.id == FraudIncident.category_id)
        .where(FraudIncident.id == incident_id, FraudIncident.deleted_at.is_(None))
    )
    row = res.first()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")
    inc, cat_code = row

    # IDOR & MFA enforcement: merchants can only view their own incidents; reviewers/admins require MFA
    enforce_admin_mfa_if_privileged(current_user)
    if current_user.role in (UserRole.MERCHANT_OWNER, UserRole.MERCHANT_STAFF):
        if inc.merchant_id != current_user.merchant_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied to another merchant's incident.",
            )

    return IncidentResponse(
        id=inc.id,
        merchant_id=inc.merchant_id,
        shop_id=inc.shop_id,
        category_code=cat_code,
        scam_technique=inc.scam_technique,
        occurred_at=inc.occurred_at,
        amount_paise=inc.amount_paise,
        utr_masked=inc.utr_masked,
        description=inc.description,
        zone_code=inc.zone_code,
        status=inc.status,
        corroboration_count=inc.corroboration_count,
        reported_offline=inc.reported_offline,
        created_at=inc.created_at,
    )


@router.delete("/{incident_id}", status_code=status.HTTP_204_NO_CONTENT)
async def soft_delete_incident(
    incident_id: uuid.UUID,
    request: Request,
    current_user: UserContext = Depends(require_roles(UserRole.MERCHANT_OWNER, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> None:
    enforce_admin_mfa_if_privileged(current_user)
    inc = await db.get(FraudIncident, incident_id)
    if inc is None or inc.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")
    if current_user.role == UserRole.MERCHANT_OWNER and inc.merchant_id != current_user.merchant_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    inc.deleted_at = datetime.now(UTC)
    await write_audit_log(
        db,
        request=request,
        actor=current_user,
        action="incident.soft_deleted",
        resource_type="fraud_incidents",
        resource_id=inc.id,
        merchant_id=inc.merchant_id,
    )
    await db.commit()


@router.post(
    "/{incident_id}/analyze",
    summary="Invoke Engine A (Behaviour Intelligence) and persist incident_analysis in PostgreSQL",
)
async def analyze_incident_via_intelligence(
    incident_id: uuid.UUID,
    request: Request,
    current_user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    from app.clients.intelligence_client import IntelligenceClient, IntelligenceServiceError
    from app.db.models import ConfidenceBand, IncidentAnalysis

    enforce_admin_mfa_if_privileged(current_user)
    inc = await db.get(FraudIncident, incident_id)
    if inc is None or inc.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")
    if current_user.role in (UserRole.MERCHANT_OWNER, UserRole.MERCHANT_STAFF):
        if inc.merchant_id != current_user.merchant_id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    client = IntelligenceClient()
    try:
        intel = await client.analyze_behaviour(
            {
                "incident_id": str(inc.id),
                "description": inc.description,
                "amount_inr": (inc.amount_paise / 100.0) if inc.amount_paise else None,
                "occurred_hour": inc.occurred_at.hour,
                "has_utr": inc.utr_masked is not None,
                "utr_valid_format": inc.utr_masked is not None,
            }
        )
    except IntelligenceServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc

    analysis = IncidentAnalysis(
        incident_id=inc.id,
        engine_version=str(intel.get("model_version", "behaviour-v1"))[:32],
        model_name="behaviour-engine-a",
        suggested_category_code=str(intel.get("predicted_category")),
        suggested_technique=str(intel.get("predicted_category_label")),
        advisory_confidence=ConfidenceBand(str(intel.get("confidence_band", "medium"))),
        tampering_cues_en=list(intel.get("behaviour_patterns", [])),
        tampering_cues_ta=[],
        behavioural_signals={
            "confidence_score": intel.get("confidence_score"),
            "top_explanations": intel.get("top_explanations", []),
        },
        sensitive_data_detected=bool(
            (intel.get("evidence_assessment") or {}).get("sensitive_credential_warning")
        ),
        sensitive_data_warning_en=(intel.get("evidence_assessment") or {}).get(
            "sensitive_credential_warning"
        ),
        summary_en=str(intel.get("advisory_disclaimer", "Advisory analysis completed.")),
        summary_ta="ஆலோசனை பகுப்பாய்வு முடிந்தது.",
    )
    db.add(analysis)
    await write_audit_log(
        db,
        request=request,
        actor=current_user,
        action="incident.analyzed",
        resource_type="incident_analysis",
        resource_id=inc.id,
        merchant_id=inc.merchant_id,
        metadata={"predicted_category": intel.get("predicted_category")},
    )
    await db.commit()
    return {"analysis_id": str(analysis.id), "incident_id": str(inc.id), "intelligence": intel}
