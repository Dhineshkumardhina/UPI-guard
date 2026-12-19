"""
Automated, idempotent quarantine expiration cleanup service for UPI Guard 2.0.

Retention & safety rules:
  - Enforces 24-hour expiration strictly for QUARANTINED_PII and INFECTED objects
    whose retention_expires_at <= now.
  - NEVER deletes CLEAN evidence required for legitimate incident records, and
    NEVER deletes non-expired quarantined objects.
  - Verifies actual upstream object deletion (delete_object + object_exists check)
    before marking DB rows DELETED + deleted_at.
  - Idempotent: safe to re-run or retry after transient storage failures.
  - Emits structured execution logs and failure alerts.
"""

import asyncio
import logging
from dataclasses import dataclass
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import EvidenceStatus, IncidentEvidence
from app.services.audit_service import write_audit_log
from app.services.evidence_storage import EvidenceStorageBackend, StorageOperationError, get_evidence_storage

logger = logging.getLogger("upi_guard.jobs.quarantine_cleanup")

ELIGIBLE_PURGE_STATUSES = (EvidenceStatus.QUARANTINED_PII, EvidenceStatus.INFECTED)


@dataclass(frozen=True)
class CleanupRunResult:
    scanned: int
    deleted: int
    failed: int
    already_deleted_skipped: int


async def purge_expired_quarantined_evidence(
    db: AsyncSession,
    *,
    now: datetime | None = None,
    storage: EvidenceStorageBackend | None = None,
    batch_limit: int = 200,
) -> CleanupRunResult:
    cutoff = now or datetime.now(UTC)
    backend = storage or get_evidence_storage()

    stmt = (
        select(IncidentEvidence)
        .where(
            IncidentEvidence.status.in_(ELIGIBLE_PURGE_STATUSES),
            IncidentEvidence.retention_expires_at <= cutoff,
            IncidentEvidence.deleted_at.is_(None),
        )
        .order_by(IncidentEvidence.retention_expires_at.asc())
        .limit(batch_limit)
    )
    rows = (await db.execute(stmt)).scalars().all()

    deleted_count = 0
    failed_count = 0
    skipped_count = 0

    for ev in rows:
        ev_id = ev.id
        ev_bucket = ev.storage_bucket
        ev_path = ev.object_path
        ev_exp_iso = ev.retention_expires_at.isoformat()
        if ev.status == EvidenceStatus.DELETED or ev.deleted_at is not None:
            skipped_count += 1
            continue
        try:
            ok = await backend.delete_object(ev_bucket, ev_path)
            if not ok or await backend.object_exists(ev_bucket, ev_path):
                raise StorageOperationError(f"Storage object still exists after delete: {ev_id}")

            ev.status = EvidenceStatus.DELETED
            ev.deleted_at = cutoff
            await write_audit_log(
                db,
                request=None,
                actor=None,
                action="evidence.quarantine.purged",
                resource_type="incident_evidence",
                resource_id=ev_id,
                merchant_id=ev.merchant_id,
                metadata={"bucket": ev_bucket, "retention_expired_at": ev_exp_iso},
            )
            await db.commit()
            deleted_count += 1
        except Exception as exc:
            await db.rollback()
            failed_count += 1
            logger.error(
                "ALERT: Quarantine evidence deletion failed [evidence_id=%s error_type=%s]",
                ev_id,
                type(exc).__name__,
            )

    logger.info(
        "Quarantine cleanup completed [scanned=%d deleted=%d failed=%d skipped=%d]",
        len(rows),
        deleted_count,
        failed_count,
        skipped_count,
    )
    return CleanupRunResult(
        scanned=len(rows),
        deleted=deleted_count,
        failed=failed_count,
        already_deleted_skipped=skipped_count,
    )


async def _main() -> None:
    from app.db.session import dispose_engine, get_session_factory

    factory = get_session_factory()
    async with factory() as session:
        await purge_expired_quarantined_evidence(session)
    await dispose_engine()


if __name__ == "__main__":
    asyncio.run(_main())
