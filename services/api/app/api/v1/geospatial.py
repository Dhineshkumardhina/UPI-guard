import math
import uuid
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from geoalchemy2.elements import WKTElement
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import UserContext, fuzz_coordinates, get_current_user, require_roles
from app.db.models import (
    ClusterMember,
    ClusterStatus,
    FraudIncident,
    IncidentCategory,
    IncidentCluster,
    UserRole,
)
from app.db.session import get_db
from app.services.audit_service import write_audit_log

router = APIRouter(prefix="/geo", tags=["Geospatial Correlation & Clusters"])

CORRELATION_DISCLAIMER = (
    "Advisory geospatial correlation for human review only. Nearby incidents are NOT "
    "automatically connected and do NOT prove coordinated criminal activity."
)


class PostGISCorrelateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    center_latitude: float = Field(ge=-90.0, le=90.0)
    center_longitude: float = Field(ge=-180.0, le=180.0)
    max_distance_meters: int = Field(default=1500, ge=250, le=5000)
    time_window_hours: int = Field(default=72, ge=1, le=168)
    min_independent_merchants: int = Field(default=2, ge=1, le=10)


class ClusterStatusUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: ClusterStatus
    rationale: str = Field(min_length=5, max_length=500)


class ClusterFeatureCollectionResponse(BaseModel):
    type: Literal["FeatureCollection"] = "FeatureCollection"
    features: list[dict[str, object]]
    advisory_disclaimer: str = CORRELATION_DISCLAIMER


def _haversine_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6_371_008.8
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = math.radians(lat2 - lat1), math.radians(lng2 - lng1)
    a = math.sin(dp / 2.0) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2.0) ** 2
    return 2.0 * r * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))


def _parse_wkt_point(wkt_text: str) -> tuple[float, float]:
    coords = wkt_text.replace("POINT(", "").replace(")", "").split()
    return float(coords[1]), float(coords[0])  # (lat, lng)


@router.post(
    "/correlate",
    response_model=ClusterFeatureCollectionResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Run PostGIS spatial-temporal correlation and persist incident_clusters",
)
async def run_postgis_correlation(
    payload: PostGISCorrelateRequest,
    request: Request,
    current_user: UserContext = Depends(
        require_roles(UserRole.REVIEWER, UserRole.ADMIN, require_mfa=True)
    ),
    db: AsyncSession = Depends(get_db),
) -> ClusterFeatureCollectionResponse:
    ref_point = func.ST_SetSRID(
        func.ST_MakePoint(payload.center_longitude, payload.center_latitude), 4326
    )
    cutoff = datetime.now(UTC) - timedelta(hours=payload.time_window_hours)
    wkt_expr = func.ST_AsText(FraudIncident.incident_location).label("wkt")

    rows = (
        await db.execute(
            select(FraudIncident, IncidentCategory.code, wkt_expr)
            .join(IncidentCategory, IncidentCategory.id == FraudIncident.category_id)
            .where(
                FraudIncident.deleted_at.is_(None),
                FraudIncident.occurred_at >= cutoff,
                func.ST_DWithin(
                    FraudIncident.incident_location, ref_point, payload.max_distance_meters
                ),
            )
            .order_by(FraudIncident.occurred_at.asc())
        )
    ).all()

    # Group by category (prevents blindly linking unrelated incident categories by proximity alone)
    by_category: dict[uuid.UUID, list[tuple[FraudIncident, str, float, float]]] = {}
    for inc, cat_code, wkt_text in rows:
        lat, lng = _parse_wkt_point(str(wkt_text))
        by_category.setdefault(inc.category_id, []).append((inc, cat_code, lat, lng))

    features: list[dict[str, object]] = []
    for cat_id, group in by_category.items():
        # Deduplicate same-merchant reports within 20 minutes
        deduped: list[tuple[FraudIncident, str, float, float]] = []
        seen_merchant_times: dict[uuid.UUID, list[datetime]] = {}
        for item in group:
            inc = item[0]
            prev_times = seen_merchant_times.get(inc.merchant_id, [])
            if any(abs((inc.occurred_at - t).total_seconds()) <= 1200 for t in prev_times):
                continue
            seen_merchant_times.setdefault(inc.merchant_id, []).append(inc.occurred_at)
            deduped.append(item)

        distinct_merchants = {item[0].merchant_id for item in deduped}
        if len(deduped) < 2 or len(distinct_merchants) < payload.min_independent_merchants:
            continue

        mean_lat = sum(item[2] for item in deduped) / len(deduped)
        mean_lng = sum(item[3] for item in deduped) / len(deduped)
        f_lat, f_lng = fuzz_coordinates(mean_lat, mean_lng, grid_meters=500.0)
        max_r = max(int(_haversine_m(mean_lat, mean_lng, item[2], item[3])) for item in deduped)
        radius_m = max(300, min(max_r + 200, payload.max_distance_meters))

        earliest = min(item[0].occurred_at for item in deduped)
        latest = max(item[0].occurred_at for item in deduped)
        span_h = max(0.5, (latest - earliest).total_seconds() / 3600.0)
        velocity = round(len(deduped) / span_h, 2)
        zone_code = deduped[0][0].zone_code
        cat_code = deduped[0][1]

        cluster = IncidentCluster(
            primary_category_id=cat_id,
            zone_code=zone_code,
            centroid=WKTElement(f"POINT({f_lng} {f_lat})", srid=4326),
            radius_meters=radius_m,
            incident_count=len(deduped),
            distinct_merchants_count=len(distinct_merchants),
            velocity_score=Decimal(str(velocity)),
            status=ClusterStatus.ACTIVE,
            window_start_at=earliest,
            window_end_at=latest,
        )
        db.add(cluster)
        await db.flush()

        for inc, _, lat, lng in deduped:
            dist_m = int(round(_haversine_m(mean_lat, mean_lng, lat, lng)))
            db.add(
                ClusterMember(
                    cluster_id=cluster.id,
                    incident_id=inc.id,
                    similarity_score=Decimal("0.8500"),
                    distance_meters=dist_m,
                    match_reasons=["postgis_st_dwithin", "category_alignment"],
                )
            )

        await write_audit_log(
            db,
            request=request,
            actor=current_user,
            action="cluster.created",
            resource_type="incident_clusters",
            resource_id=cluster.id,
            metadata={
                "zone_code": zone_code,
                "incident_count": len(deduped),
                "distinct_merchants": len(distinct_merchants),
            },
        )

        features.append(
            {
                "type": "Feature",
                "id": str(cluster.id),
                "geometry": {"type": "Point", "coordinates": [f_lng, f_lat]},
                "properties": {
                    "cluster_id": str(cluster.id),
                    "category_code": cat_code,
                    "zone_code": zone_code,
                    "radius_meters": radius_m,
                    "incident_count": len(deduped),
                    "independent_merchant_count": len(distinct_merchants),
                    "velocity_score": velocity,
                    "status": cluster.status.value,
                },
            }
        )

    await db.commit()
    return ClusterFeatureCollectionResponse(features=features)


@router.get(
    "/clusters",
    response_model=ClusterFeatureCollectionResponse,
    summary="Fetch active privacy-fuzzed geospatial clusters as GeoJSON FeatureCollection",
)
async def list_clusters_geojson(
    latitude: float | None = Query(default=None, ge=-90.0, le=90.0),
    longitude: float | None = Query(default=None, ge=-180.0, le=180.0),
    radius_m: int = Query(default=5000, ge=500, le=10000),
    _: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ClusterFeatureCollectionResponse:
    wkt_expr = func.ST_AsText(IncidentCluster.centroid).label("wkt")
    stmt = (
        select(IncidentCluster, IncidentCategory.code, wkt_expr)
        .join(IncidentCategory, IncidentCategory.id == IncidentCluster.primary_category_id)
        .where(IncidentCluster.status.in_([ClusterStatus.ACTIVE, ClusterStatus.MONITORING]))
        .order_by(IncidentCluster.velocity_score.desc())
        .limit(50)
    )
    if latitude is not None and longitude is not None:
        ref_point = func.ST_SetSRID(func.ST_MakePoint(longitude, latitude), 4326)
        stmt = stmt.where(func.ST_DWithin(IncidentCluster.centroid, ref_point, radius_m))

    rows = (await db.execute(stmt)).all()
    features = []
    for cl, cat_code, wkt_text in rows:
        lat, lng = _parse_wkt_point(str(wkt_text))
        features.append(
            {
                "type": "Feature",
                "id": str(cl.id),
                "geometry": {"type": "Point", "coordinates": [lng, lat]},
                "properties": {
                    "cluster_id": str(cl.id),
                    "category_code": cat_code,
                    "zone_code": cl.zone_code,
                    "radius_meters": cl.radius_meters,
                    "incident_count": cl.incident_count,
                    "independent_merchant_count": cl.distinct_merchants_count,
                    "velocity_score": float(cl.velocity_score),
                    "status": cl.status.value,
                },
            }
        )
    return ClusterFeatureCollectionResponse(features=features)


@router.patch("/clusters/{cluster_id}/status", summary="Update incident cluster lifecycle status")
async def update_cluster_status(
    cluster_id: uuid.UUID,
    payload: ClusterStatusUpdateRequest,
    request: Request,
    current_user: UserContext = Depends(
        require_roles(UserRole.REVIEWER, UserRole.ADMIN, require_mfa=True)
    ),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    cluster = await db.get(IncidentCluster, cluster_id)
    if cluster is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cluster not found.")
    cluster.status = payload.status
    await write_audit_log(
        db,
        request=request,
        actor=current_user,
        action="cluster.status.changed",
        resource_type="incident_clusters",
        resource_id=cluster.id,
        metadata={"new_status": payload.status.value, "rationale": payload.rationale},
    )
    await db.commit()
    return {"cluster_id": str(cluster.id), "status": cluster.status.value}
