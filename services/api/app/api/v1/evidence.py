import uuid
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.security import (
    UserContext,
    create_signed_storage_token,
    enforce_admin_mfa_if_privileged,
    get_current_user,
    require_roles,
    validate_evidence_magic_bytes,
)
from app.db.models import EvidenceStatus, FraudIncident, IncidentEvidence, UserRole
from app.db.session import get_db
from app.schemas.schemas import (
    EvidenceCompleteRequest,
    EvidenceUploadUrlRequest,
    EvidenceUploadUrlResponse,
    EvidenceViewUrlResponse,
)
from app.services.audit_service import write_audit_log

router = APIRouter(prefix="/incidents/{incident_id}/evidence", tags=["Evidence Management"])

MIME_TO_EXT = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/webp": "webp",
}


@router.post(
    "/upload-url",
    response_model=EvidenceUploadUrlResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Mint a 5-minute signed upload URL for private evidence storage",
)
async def request_upload_url(
    incident_id: uuid.UUID,
    payload: EvidenceUploadUrlRequest,
    request: Request,
    current_user: UserContext = Depends(require_roles(UserRole.MERCHANT_OWNER, UserRole.MERCHANT_STAFF)),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> EvidenceUploadUrlResponse:
    inc = await db.get(FraudIncident, incident_id)
    if inc is None or inc.deleted_at is not None or inc.merchant_id != current_user.merchant_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")

    existing_count = int(
        (
            await db.execute(
                select(func.count(IncidentEvidence.id)).where(
                    IncidentEvidence.incident_id == inc.id,
                    IncidentEvidence.deleted_at.is_(None),
                )
            )
        ).scalar_one()
    )
    if existing_count >= 5:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Maximum of 5 evidence files allowed per incident.",
        )

    evidence_id = uuid.uuid4()
    ext = MIME_TO_EXT[payload.mime_type]
    object_path = f"{inc.merchant_id}/{inc.id}/{evidence_id}.{ext}"

    evidence = IncidentEvidence(
        id=evidence_id,
        incident_id=inc.id,
        merchant_id=inc.merchant_id,
        storage_bucket=settings.supabase_evidence_bucket,
        object_path=object_path,
        mime_type=payload.mime_type,
        size_bytes=payload.size_bytes,
        sha256_hash=payload.sha256_hash.lower(),
        status=EvidenceStatus.PENDING_UPLOAD,
        retention_expires_at=datetime.now(UTC) + timedelta(days=90),
    )
    db.add(evidence)

    sig, expires_at = create_signed_storage_token(
        object_path=object_path,
        action="PUT",
        ttl_seconds=300,
        secret=settings.evidence_signing_secret,
    )
    base = settings.supabase_url.rstrip("/") if settings.supabase_url else "https://storage.local"
    upload_url = (
        f"{base}/object/upload/sign/{settings.supabase_evidence_bucket}/{object_path}?exp={expires_at}&sig={sig}"
    )

    await write_audit_log(
        db,
        request=request,
        actor=current_user,
        action="evidence.upload_url.issued",
        resource_type="incident_evidence",
        resource_id=evidence_id,
        metadata={"mime_type": payload.mime_type, "size_bytes": payload.size_bytes},
    )
    await db.commit()

    return EvidenceUploadUrlResponse(
        evidence_id=evidence_id,
        object_path=object_path,
        upload_url=upload_url,
        expires_at=expires_at,
        status=evidence.status,
    )


@router.post(
    "/{evidence_id}/complete",
    response_model=EvidenceViewUrlResponse,
    summary="Validate file magic bytes and mark evidence clean or quarantined_pii",
)
async def complete_upload(
    incident_id: uuid.UUID,
    evidence_id: uuid.UUID,
    payload: EvidenceCompleteRequest,
    request: Request,
    current_user: UserContext = Depends(require_roles(UserRole.MERCHANT_OWNER, UserRole.MERCHANT_STAFF)),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> EvidenceViewUrlResponse:
    evidence = await db.get(IncidentEvidence, evidence_id)
    if (
        evidence is None
        or evidence.deleted_at is not None
        or evidence.incident_id != incident_id
        or evidence.merchant_id != current_user.merchant_id
    ):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Evidence not found.")

    if evidence.status != EvidenceStatus.PENDING_UPLOAD:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Evidence upload already finalized with status '{evidence.status.value}'.",
        )

    try:
        header_bytes = bytes.fromhex(payload.file_header_hex)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid hex file header.") from exc

    if not validate_evidence_magic_bytes(evidence.mime_type, header_bytes):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file signature does not match declared MIME type.",
        )

    if payload.sensitive_data_detected:
        evidence.status = EvidenceStatus.QUARANTINED_PII
        evidence.sensitive_data_detected = True
        evidence.retention_expires_at = datetime.now(UTC) + timedelta(hours=24)
        await write_audit_log(
            db,
            request=request,
            actor=current_user,
            action="evidence.quarantined_pii",
            resource_type="incident_evidence",
            resource_id=evidence.id,
            metadata={"reason": "sensitive_credential_detected"},
        )
        await db.commit()
        return EvidenceViewUrlResponse(
            evidence_id=evidence.id,
            view_url="",
            expires_at=0,
            status=evidence.status,
        )

    evidence.status = EvidenceStatus.CLEAN
    sig, expires_at = create_signed_storage_token(
        object_path=evidence.object_path,
        action="GET",
        ttl_seconds=120,
        secret=settings.evidence_signing_secret,
    )
    base = settings.supabase_url.rstrip("/") if settings.supabase_url else "https://storage.local"
    view_url = (
        f"{base}/object/sign/{settings.supabase_evidence_bucket}/{evidence.object_path}?exp={expires_at}&sig={sig}"
    )
    await db.commit()

    return EvidenceViewUrlResponse(
        evidence_id=evidence.id,
        view_url=view_url,
        expires_at=expires_at,
        status=evidence.status,
    )


@router.get(
    "/{evidence_id}/view-url",
    response_model=EvidenceViewUrlResponse,
    summary="Issue 2-minute audited signed GET URL (blocked if quarantined_pii)",
)
async def get_evidence_view_url(
    incident_id: uuid.UUID,
    evidence_id: uuid.UUID,
    request: Request,
    current_user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> EvidenceViewUrlResponse:
    evidence = await db.get(IncidentEvidence, evidence_id)
    if evidence is None or evidence.deleted_at is not None or evidence.incident_id != incident_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Evidence not found.")

    enforce_admin_mfa_if_privileged(current_user)
    if current_user.role in (UserRole.MERCHANT_OWNER, UserRole.MERCHANT_STAFF):
        if evidence.merchant_id != current_user.merchant_id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    if evidence.status == EvidenceStatus.QUARANTINED_PII:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Evidence is quarantined due to sensitive credential exposure (PIN/OTP).",
        )
    if evidence.status != EvidenceStatus.CLEAN:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Evidence has not passed upload validation yet.",
        )

    sig, expires_at = create_signed_storage_token(
        object_path=evidence.object_path,
        action="GET",
        ttl_seconds=120,
        secret=settings.evidence_signing_secret,
    )
    base = settings.supabase_url.rstrip("/") if settings.supabase_url else "https://storage.local"
    view_url = (
        f"{base}/object/sign/{settings.supabase_evidence_bucket}/{evidence.object_path}?exp={expires_at}&sig={sig}"
    )

    await write_audit_log(
        db,
        request=request,
        actor=current_user,
        action="evidence.signed_url.issued",
        resource_type="incident_evidence",
        resource_id=evidence.id,
        merchant_id=evidence.merchant_id,
    )
    await db.commit()

    return EvidenceViewUrlResponse(
        evidence_id=evidence.id,
        view_url=view_url,
        expires_at=expires_at,
        status=evidence.status,
    )
