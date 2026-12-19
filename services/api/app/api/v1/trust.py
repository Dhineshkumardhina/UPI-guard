import uuid
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import (
    UserContext,
    enforce_admin_mfa_if_privileged,
    get_current_user,
    require_roles,
)
from app.db.models import (
    ConfidenceBand,
    EvidenceStatus,
    FraudIncident,
    IncidentEvidence,
    IncidentStatus,
    Merchant,
    ReportConfidence,
    UserRole,
)
from app.db.session import get_db
from app.services.audit_service import write_audit_log

router = APIRouter(prefix="/trust", tags=["Trust & Verification Engine"])


class PersistedConfidenceResponse(BaseModel):
    incident_id: uuid.UUID
    model_version: str
    confidence_score: float
    confidence_band: ConfidenceBand
    requires_human_review: bool
    incident_status: IncidentStatus
    contributing_factors: dict


@router.post(
    "/incidents/{incident_id}/evaluate",
    response_model=PersistedConfidenceResponse,
    summary="Compute and persist advisory report_confidence (never auto-verifies)",
)
async def evaluate_and_persist_confidence(
    incident_id: uuid.UUID,
    request: Request,
    current_user: UserContext = Depends(
        require_roles(UserRole.REVIEWER, UserRole.ADMIN, require_mfa=True)
    ),
    db: AsyncSession = Depends(get_db),
) -> PersistedConfidenceResponse:
    inc = await db.get(FraudIncident, incident_id)
    if inc is None or inc.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")

    merchant = await db.get(Merchant, inc.merchant_id)
    ev_res = await db.execute(
        select(IncidentEvidence).where(
            IncidentEvidence.incident_id == inc.id,
            IncidentEvidence.deleted_at.is_(None),
        )
    )
    evidences = ev_res.scalars().all()
    has_clean_ev = any(e.status == EvidenceStatus.CLEAN for e in evidences)
    has_quarantined_ev = any(e.status == EvidenceStatus.QUARANTINED_PII for e in evidences)

    # Fair new-merchant baseline: 0 prior reviewed reports -> neutral 50.0 (never treated as untrustworthy)
    if merchant is None or (merchant.verified_reports_count + merchant.false_reports_count) == 0:
        reporter_weight = 50.0
    elif merchant.false_reports_count >= 2:
        reporter_weight = 15.0
    else:
        total = merchant.verified_reports_count + merchant.false_reports_count
        reporter_weight = round(30.0 + 65.0 * (merchant.verified_reports_count / total), 2)

    evidence_weight = 90.0 if has_clean_ev else (10.0 if has_quarantined_ev else 40.0)

    # Count distinct supporting nearby merchants (within 2 km, excluding self)
    nearby_merchants = int(
        (
            await db.execute(
                select(func.count(func.distinct(FraudIncident.merchant_id))).where(
                    FraudIncident.deleted_at.is_(None),
                    FraudIncident.merchant_id != inc.merchant_id,
                    FraudIncident.category_id == inc.category_id,
                    func.ST_DWithin(FraudIncident.incident_location, inc.incident_location, 2000),
                )
            )
        ).scalar_one()
    )
    cluster_weight = round(min(100.0, (nearby_merchants / 3.0) * 100.0), 2)

    score = round(0.30 * reporter_weight + 0.30 * evidence_weight + 0.40 * cluster_weight, 2)
    band = (
        ConfidenceBand.HIGH
        if score >= 70.0
        else ConfidenceBand.MEDIUM
        if score >= 45.0
        else ConfidenceBand.LOW
    )

    factors = {
        "reporter_history_score": reporter_weight,
        "evidence_quality_score": evidence_weight,
        "independent_nearby_merchants": nearby_merchants,
        "cluster_convergence_score": cluster_weight,
        "automated_only": True,
    }

    existing_res = await db.execute(
        select(ReportConfidence).where(ReportConfidence.incident_id == inc.id)
    )
    rc = existing_res.scalar_one_or_none()
    if rc is None:
        rc = ReportConfidence(
            incident_id=inc.id,
            model_version="trust-rules-v1.0",
            confidence_score=Decimal(str(score)),
            confidence_band=band,
            reporter_trust_weight=Decimal(str(reporter_weight)),
            evidence_quality_weight=Decimal(str(evidence_weight)),
            cluster_convergence_weight=Decimal(str(cluster_weight)),
            contributing_factors=factors,
            requires_human_review=True,
        )
        db.add(rc)
    else:
        rc.confidence_score = Decimal(str(score))
        rc.confidence_band = band
        rc.reporter_trust_weight = Decimal(str(reporter_weight))
        rc.evidence_quality_weight = Decimal(str(evidence_weight))
        rc.cluster_convergence_weight = Decimal(str(cluster_weight))
        rc.contributing_factors = factors
        rc.requires_human_review = True

    # Automated confidence NEVER sets inc.status = VERIFIED
    await write_audit_log(
        db,
        request=request,
        actor=current_user,
        action="trust.confidence.evaluated",
        resource_type="report_confidence",
        resource_id=inc.id,
        merchant_id=inc.merchant_id,
        metadata={"confidence_score": score, "band": band.value},
    )
    await db.commit()

    return PersistedConfidenceResponse(
        incident_id=inc.id,
        model_version=rc.model_version,
        confidence_score=float(rc.confidence_score),
        confidence_band=rc.confidence_band,
        requires_human_review=rc.requires_human_review,
        incident_status=inc.status,
        contributing_factors=rc.contributing_factors,
    )


@router.get(
    "/incidents/{incident_id}/confidence",
    response_model=PersistedConfidenceResponse,
    summary="Fetch persisted advisory report_confidence",
)
async def get_incident_confidence(
    incident_id: uuid.UUID,
    current_user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PersistedConfidenceResponse:
    inc = await db.get(FraudIncident, incident_id)
    if inc is None or inc.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")
    enforce_admin_mfa_if_privileged(current_user)
    if current_user.role in (UserRole.MERCHANT_OWNER, UserRole.MERCHANT_STAFF):
        if inc.merchant_id != current_user.merchant_id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    rc_res = await db.execute(
        select(ReportConfidence).where(ReportConfidence.incident_id == inc.id)
    )
    rc = rc_res.scalar_one_or_none()
    if rc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Confidence evaluation not yet generated."
        )
    return PersistedConfidenceResponse(
        incident_id=inc.id,
        model_version=rc.model_version,
        confidence_score=float(rc.confidence_score),
        confidence_band=rc.confidence_band,
        requires_human_review=rc.requires_human_review,
        incident_status=inc.status,
        contributing_factors=rc.contributing_factors,
    )
