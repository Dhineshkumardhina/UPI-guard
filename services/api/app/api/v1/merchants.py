import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Request, status
from geoalchemy2.elements import WKTElement
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import (
    TokenClaims,
    UserContext,
    fuzz_coordinates,
    get_token_claims,
    require_roles,
)
from app.db.models import Merchant, MerchantLocation, Shop, User, UserRole
from app.db.session import get_db
from app.schemas.schemas import (
    MerchantOnboardRequest,
    MerchantResponse,
    MerchantUpdateRequest,
    ShopCreateRequest,
    ShopResponse,
    ShopUpdateRequest,
)
from app.services.audit_service import write_audit_log

router = APIRouter(prefix="/merchants", tags=["Merchants & Shops"])


def _wkt_point(lat: float, lng: float) -> WKTElement:
    return WKTElement(f"POINT({lng} {lat})", srid=4326)


@router.post(
    "/onboard",
    response_model=MerchantResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Onboard a new merchant, primary shop, and PostGIS location",
)
async def onboard_merchant(
    payload: MerchantOnboardRequest,
    request: Request,
    claims: TokenClaims = Depends(get_token_claims),
    db: AsyncSession = Depends(get_db),
) -> MerchantResponse:
    existing = await db.execute(select(User).where(User.firebase_uid == claims.firebase_uid, User.deleted_at.is_(None)))
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Merchant user is already onboarded.",
        )

    merchant = Merchant(
        business_name=payload.business_name,
        owner_name=payload.full_name,
        business_category=payload.business_category,
    )
    db.add(merchant)
    await db.flush()

    user = User(
        firebase_uid=claims.firebase_uid,
        merchant_id=merchant.id,
        role=UserRole.MERCHANT_OWNER,
        full_name=payload.full_name,
        phone_e164=claims.phone,
        email=claims.email,
        preferred_language=payload.preferred_language,
    )
    db.add(user)

    shop = Shop(
        merchant_id=merchant.id,
        shop_name=payload.shop_name,
        address_line=payload.address_line,
        locality=payload.locality,
        city=payload.city,
        district=payload.district,
        state=payload.state,
        pin_code=payload.pin_code,
        alert_radius_m=payload.alert_radius_m,
        is_primary=True,
    )
    db.add(shop)
    await db.flush()

    f_lat, f_lng = fuzz_coordinates(payload.latitude, payload.longitude)
    loc = MerchantLocation(
        merchant_id=merchant.id,
        shop_id=shop.id,
        exact_location=_wkt_point(payload.latitude, payload.longitude),
        fuzzed_location=_wkt_point(f_lat, f_lng),
        zone_code=payload.zone_code,
        is_current=True,
    )
    db.add(loc)

    await write_audit_log(
        db,
        request=request,
        actor=None,
        action="merchant.onboarded",
        resource_type="merchants",
        resource_id=merchant.id,
        merchant_id=merchant.id,
        metadata={"zone_code": payload.zone_code, "city": payload.city},
    )
    await db.commit()
    await db.refresh(merchant)

    return MerchantResponse(
        id=merchant.id,
        business_name=merchant.business_name,
        owner_name=merchant.owner_name,
        business_category=merchant.business_category,
        trust_standing=merchant.trust_standing,
        trust_score=float(merchant.trust_score),
        verified_reports_count=merchant.verified_reports_count,
        false_reports_count=merchant.false_reports_count,
        share_anonymous_zone=merchant.share_anonymous_zone,
        status=merchant.status,
        created_at=merchant.created_at,
    )


@router.get("/me", response_model=MerchantResponse, summary="Get current merchant profile")
async def get_my_merchant(
    current_user: UserContext = Depends(require_roles(UserRole.MERCHANT_OWNER, UserRole.MERCHANT_STAFF)),
    db: AsyncSession = Depends(get_db),
) -> MerchantResponse:
    merchant = await db.get(Merchant, current_user.merchant_id)
    if merchant is None or merchant.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Merchant not found.")
    return MerchantResponse(
        id=merchant.id,
        business_name=merchant.business_name,
        owner_name=merchant.owner_name,
        business_category=merchant.business_category,
        trust_standing=merchant.trust_standing,
        trust_score=float(merchant.trust_score),
        verified_reports_count=merchant.verified_reports_count,
        false_reports_count=merchant.false_reports_count,
        share_anonymous_zone=merchant.share_anonymous_zone,
        status=merchant.status,
        created_at=merchant.created_at,
    )


@router.patch("/me", response_model=MerchantResponse, summary="Update merchant profile")
async def update_my_merchant(
    payload: MerchantUpdateRequest,
    current_user: UserContext = Depends(require_roles(UserRole.MERCHANT_OWNER)),
    db: AsyncSession = Depends(get_db),
) -> MerchantResponse:
    merchant = await db.get(Merchant, current_user.merchant_id)
    if merchant is None or merchant.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Merchant not found.")
    if payload.business_name is not None:
        merchant.business_name = payload.business_name
    if payload.business_category is not None:
        merchant.business_category = payload.business_category
    if payload.share_anonymous_zone is not None:
        merchant.share_anonymous_zone = payload.share_anonymous_zone
    await db.commit()
    await db.refresh(merchant)
    return MerchantResponse(
        id=merchant.id,
        business_name=merchant.business_name,
        owner_name=merchant.owner_name,
        business_category=merchant.business_category,
        trust_standing=merchant.trust_standing,
        trust_score=float(merchant.trust_score),
        verified_reports_count=merchant.verified_reports_count,
        false_reports_count=merchant.false_reports_count,
        share_anonymous_zone=merchant.share_anonymous_zone,
        status=merchant.status,
        created_at=merchant.created_at,
    )


@router.get("/me/shops", response_model=list[ShopResponse], summary="List merchant shops")
async def list_my_shops(
    current_user: UserContext = Depends(require_roles(UserRole.MERCHANT_OWNER, UserRole.MERCHANT_STAFF)),
    db: AsyncSession = Depends(get_db),
) -> list[ShopResponse]:
    result = await db.execute(
        select(Shop, MerchantLocation.zone_code)
        .outerjoin(
            MerchantLocation,
            (MerchantLocation.shop_id == Shop.id)
            & (MerchantLocation.is_current.is_(True))
            & (MerchantLocation.deleted_at.is_(None)),
        )
        .where(Shop.merchant_id == current_user.merchant_id, Shop.deleted_at.is_(None))
        .order_by(Shop.created_at.asc())
    )
    return [
        ShopResponse(
            id=shop.id,
            merchant_id=shop.merchant_id,
            shop_name=shop.shop_name,
            address_line=shop.address_line,
            locality=shop.locality,
            city=shop.city,
            district=shop.district,
            state=shop.state,
            pin_code=shop.pin_code,
            alert_radius_m=shop.alert_radius_m,
            audio_alerts_enabled=shop.audio_alerts_enabled,
            is_primary=shop.is_primary,
            zone_code=zone_code,
        )
        for shop, zone_code in result.all()
    ]


@router.post(
    "/me/shops",
    response_model=ShopResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Add a branch shop with PostGIS location",
)
async def create_shop(
    payload: ShopCreateRequest,
    current_user: UserContext = Depends(require_roles(UserRole.MERCHANT_OWNER)),
    db: AsyncSession = Depends(get_db),
) -> ShopResponse:
    assert current_user.merchant_id is not None
    shop = Shop(
        merchant_id=current_user.merchant_id,
        shop_name=payload.shop_name,
        address_line=payload.address_line,
        locality=payload.locality,
        city=payload.city,
        district=payload.district,
        state=payload.state,
        pin_code=payload.pin_code,
        alert_radius_m=payload.alert_radius_m,
        audio_alerts_enabled=payload.audio_alerts_enabled,
        is_primary=False,
    )
    db.add(shop)
    await db.flush()

    f_lat, f_lng = fuzz_coordinates(payload.latitude, payload.longitude)
    loc = MerchantLocation(
        merchant_id=current_user.merchant_id,
        shop_id=shop.id,
        exact_location=_wkt_point(payload.latitude, payload.longitude),
        fuzzed_location=_wkt_point(f_lat, f_lng),
        zone_code=payload.zone_code,
        is_current=True,
    )
    db.add(loc)
    await db.commit()
    await db.refresh(shop)

    return ShopResponse(
        id=shop.id,
        merchant_id=shop.merchant_id,
        shop_name=shop.shop_name,
        address_line=shop.address_line,
        locality=shop.locality,
        city=shop.city,
        district=shop.district,
        state=shop.state,
        pin_code=shop.pin_code,
        alert_radius_m=shop.alert_radius_m,
        audio_alerts_enabled=shop.audio_alerts_enabled,
        is_primary=shop.is_primary,
        zone_code=payload.zone_code,
    )


@router.patch("/me/shops/{shop_id}", response_model=ShopResponse, summary="Update a shop")
async def update_shop(
    shop_id: uuid.UUID,
    payload: ShopUpdateRequest,
    current_user: UserContext = Depends(require_roles(UserRole.MERCHANT_OWNER)),
    db: AsyncSession = Depends(get_db),
) -> ShopResponse:
    shop = await db.get(Shop, shop_id)
    # IDOR prevention: verify shop belongs to current merchant tenant
    if shop is None or shop.deleted_at is not None or shop.merchant_id != current_user.merchant_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Shop not found.")

    if payload.shop_name is not None:
        shop.shop_name = payload.shop_name
    if payload.alert_radius_m is not None:
        shop.alert_radius_m = payload.alert_radius_m
    if payload.audio_alerts_enabled is not None:
        shop.audio_alerts_enabled = payload.audio_alerts_enabled

    zone_code_out: str | None = payload.zone_code
    if payload.latitude is not None and payload.longitude is not None:
        loc_res = await db.execute(
            select(MerchantLocation).where(
                MerchantLocation.shop_id == shop.id,
                MerchantLocation.is_current.is_(True),
                MerchantLocation.deleted_at.is_(None),
            )
        )
        loc = loc_res.scalar_one_or_none()
        f_lat, f_lng = fuzz_coordinates(payload.latitude, payload.longitude)
        if loc is not None:
            loc.exact_location = _wkt_point(payload.latitude, payload.longitude)
            loc.fuzzed_location = _wkt_point(f_lat, f_lng)
            if payload.zone_code:
                loc.zone_code = payload.zone_code
            zone_code_out = loc.zone_code

    await db.commit()
    await db.refresh(shop)
    return ShopResponse(
        id=shop.id,
        merchant_id=shop.merchant_id,
        shop_name=shop.shop_name,
        address_line=shop.address_line,
        locality=shop.locality,
        city=shop.city,
        district=shop.district,
        state=shop.state,
        pin_code=shop.pin_code,
        alert_radius_m=shop.alert_radius_m,
        audio_alerts_enabled=shop.audio_alerts_enabled,
        is_primary=shop.is_primary,
        zone_code=zone_code_out,
    )


@router.delete("/me/shops/{shop_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_shop(
    shop_id: uuid.UUID,
    current_user: UserContext = Depends(require_roles(UserRole.MERCHANT_OWNER)),
    db: AsyncSession = Depends(get_db),
) -> None:
    shop = await db.get(Shop, shop_id)
    if shop is None or shop.deleted_at is not None or shop.merchant_id != current_user.merchant_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Shop not found.")
    if shop.is_primary:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete primary shop.",
        )
    shop.deleted_at = datetime.now(UTC)
    await db.commit()
