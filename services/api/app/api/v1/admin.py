import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import UserContext, require_roles
from app.db.models import (
    AccountStatus,
    AlertStatus,
    AuditLog,
    CommunityAlert,
    EvidenceStatus,
    FraudIncident,
    IncidentCategory,
    IncidentEvidence,
    IncidentStatus,
    Merchant,
    ReviewDecision,
    User,
    UserRole,
    VerificationReview,
)
from app.db.session import get_db
from app.schemas.schemas import (
    AdminAnalyticsOverview,
    AuditLogResponse,
    IncidentResponse,
    MerchantResponse,
    MerchantStatusUpdateRequest,
    VerificationReviewRequest,
    VerificationReviewResponse,
)
from app.services.audit_service import write_audit_log

router = APIRouter(prefix="/admin", tags=["Admin Operations & Audit"])

DECISION_TO_STATUS: dict[ReviewDecision, IncidentStatus] = {
    ReviewDecision.VERIFY: IncidentStatus.VERIFIED,
    ReviewDecision.MARK_ELEVATED_RISK: IncidentStatus.ELEVATED_RISK,
    ReviewDecision.MARK_LOW_CONFIDENCE: IncidentStatus.LOW_CONFIDENCE,
    ReviewDecision.MARK_UNSUBSTANTIATED: IncidentStatus.UNSUBSTANTIATED,
    ReviewDecision.FLAG_ABUSE: IncidentStatus.FLAGGED,
    ReviewDecision.REQUEST_EVIDENCE: IncidentStatus.UNDER_REVIEW,
}


@router.get("/incidents", response_model=list[IncidentResponse])
async def list_all_incidents(
    status_filter: IncidentStatus | None = Query(default=None, alias="status"),
    limit: int = Query(default=50, ge=1, le=100),
    _: UserContext = Depends(require_roles(UserRole.REVIEWER, UserRole.ADMIN, require_mfa=True)),
    db: AsyncSession = Depends(get_db),
) -> list[IncidentResponse]:
    stmt = (
        select(FraudIncident, IncidentCategory.code)
        .join(IncidentCategory, IncidentCategory.id == FraudIncident.category_id)
        .where(FraudIncident.deleted_at.is_(None))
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


@router.post(
    "/incidents/{incident_id}/reviews",
    response_model=VerificationReviewResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Submit human verification review decision (immutable + audited)",
)
async def submit_verification_review(
    incident_id: uuid.UUID,
    payload: VerificationReviewRequest,
    request: Request,
    current_user: UserContext = Depends(require_roles(UserRole.REVIEWER, UserRole.ADMIN, require_mfa=True)),
    db: AsyncSession = Depends(get_db),
) -> VerificationReviewResponse:
    inc = await db.get(FraudIncident, incident_id)
    if inc is None or inc.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")

    prev_status = inc.status
    new_status = DECISION_TO_STATUS[payload.decision]
    inc.status = new_status

    review = VerificationReview(
        incident_id=inc.id,
        reviewer_user_id=current_user.user_id,
        previous_status=prev_status,
        new_status=new_status,
        decision=payload.decision,
        rationale=payload.rationale,
    )
    db.add(review)

    merchant = await db.get(Merchant, inc.merchant_id)
    if merchant is not None:
        if new_status == IncidentStatus.VERIFIED:
            merchant.verified_reports_count += 1
        elif new_status == IncidentStatus.FLAGGED:
            merchant.false_reports_count += 1

    await write_audit_log(
        db,
        request=request,
        actor=current_user,
        action="incident.status.changed",
        resource_type="fraud_incidents",
        resource_id=inc.id,
        merchant_id=inc.merchant_id,
        metadata={
            "previous_status": prev_status.value,
            "new_status": new_status.value,
            "decision": payload.decision.value,
        },
    )
    await db.commit()
    await db.refresh(review)

    return VerificationReviewResponse(
        id=review.id,
        incident_id=review.incident_id,
        previous_status=review.previous_status,
        new_status=review.new_status,
        decision=review.decision,
        rationale=review.rationale,
        created_at=review.created_at,
    )


@router.get("/merchants", response_model=list[MerchantResponse])
async def list_merchants(
    limit: int = Query(default=50, ge=1, le=100),
    _: UserContext = Depends(require_roles(UserRole.REVIEWER, UserRole.ADMIN, require_mfa=True)),
    db: AsyncSession = Depends(get_db),
) -> list[MerchantResponse]:
    res = await db.execute(
        select(Merchant).where(Merchant.deleted_at.is_(None)).order_by(Merchant.created_at.desc()).limit(limit)
    )
    return [
        MerchantResponse(
            id=m.id,
            business_name=m.business_name,
            owner_name=m.owner_name,
            business_category=m.business_category,
            trust_standing=m.trust_standing,
            trust_score=float(m.trust_score),
            verified_reports_count=m.verified_reports_count,
            false_reports_count=m.false_reports_count,
            share_anonymous_zone=m.share_anonymous_zone,
            status=m.status,
            created_at=m.created_at,
        )
        for m in res.scalars().all()
    ]


@router.patch("/merchants/{merchant_id}/status", response_model=MerchantResponse)
async def update_merchant_status(
    merchant_id: uuid.UUID,
    payload: MerchantStatusUpdateRequest,
    request: Request,
    current_user: UserContext = Depends(require_roles(UserRole.ADMIN, require_mfa=True)),
    db: AsyncSession = Depends(get_db),
) -> MerchantResponse:
    merchant = await db.get(Merchant, merchant_id)
    if merchant is None or merchant.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Merchant not found.")

    new_status = AccountStatus.SUSPENDED if payload.status == "suspended" else AccountStatus.ACTIVE
    merchant.status = new_status
    # Cascade suspension/reactivation to all user accounts under this merchant tenant
    await db.execute(
        update(User)
        .where(User.merchant_id == merchant.id, User.deleted_at.is_(None))
        .values(status=new_status)
    )
    await write_audit_log(
        db,
        request=request,
        actor=current_user,
        action=f"merchant.{payload.status}",
        resource_type="merchants",
        resource_id=merchant.id,
        merchant_id=merchant.id,
        metadata={"rationale": payload.rationale},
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


@router.get("/audit-logs", response_model=list[AuditLogResponse])
async def list_audit_logs(
    action: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    _: UserContext = Depends(require_roles(UserRole.ADMIN, require_mfa=True)),
    db: AsyncSession = Depends(get_db),
) -> list[AuditLogResponse]:
    stmt = select(AuditLog).order_by(AuditLog.created_at.desc()).limit(limit)
    if action:
        stmt = stmt.where(AuditLog.action == action)
    rows = (await db.execute(stmt)).scalars().all()
    return [
        AuditLogResponse(
            id=r.id,
            actor_user_id=r.actor_user_id,
            actor_role=r.actor_role,
            merchant_id=r.merchant_id,
            action=r.action,
            resource_type=r.resource_type,
            resource_id=r.resource_id,
            request_id=r.request_id,
            extra_metadata=r.extra_metadata,
            created_at=r.created_at,
        )
        for r in rows
    ]


@router.get("/analytics/overview", response_model=AdminAnalyticsOverview)
async def get_admin_analytics_overview(
    _: UserContext = Depends(require_roles(UserRole.REVIEWER, UserRole.ADMIN, require_mfa=True)),
    db: AsyncSession = Depends(get_db),
) -> AdminAnalyticsOverview:
    total_merchants = int(
        (await db.execute(select(func.count(Merchant.id)).where(Merchant.deleted_at.is_(None)))).scalar_one()
    )
    total_incidents = int(
        (await db.execute(select(func.count(FraudIncident.id)).where(FraudIncident.deleted_at.is_(None)))).scalar_one()
    )
    awaiting_review = int(
        (
            await db.execute(
                select(func.count(FraudIncident.id)).where(
                    FraudIncident.deleted_at.is_(None),
                    FraudIncident.status == IncidentStatus.UNDER_REVIEW,
                )
            )
        ).scalar_one()
    )
    verified_incidents = int(
        (
            await db.execute(
                select(func.count(FraudIncident.id)).where(
                    FraudIncident.deleted_at.is_(None),
                    FraudIncident.status == IncidentStatus.VERIFIED,
                )
            )
        ).scalar_one()
    )
    published_alerts = int(
        (
            await db.execute(
                select(func.count(CommunityAlert.id)).where(CommunityAlert.status == AlertStatus.PUBLISHED)
            )
        ).scalar_one()
    )
    quarantined_evidence = int(
        (
            await db.execute(
                select(func.count(IncidentEvidence.id)).where(
                    IncidentEvidence.deleted_at.is_(None),
                    IncidentEvidence.status == EvidenceStatus.QUARANTINED_PII,
                )
            )
        ).scalar_one()
    )
    return AdminAnalyticsOverview(
        total_merchants=total_merchants,
        total_incidents=total_incidents,
        awaiting_review=awaiting_review,
        verified_incidents=verified_incidents,
        published_alerts=published_alerts,
        quarantined_evidence=quarantined_evidence,
    )
