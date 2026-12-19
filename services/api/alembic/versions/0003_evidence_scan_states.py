"""Add pending_scan, infected, and scan_failed states to evidence_status enum

Revision ID: 0003_evidence_scan_states
Revises: 0002_audit_logs_immutability
Create Date: 2026-12-19 04:05:00
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0003_evidence_scan_states"
down_revision: str | None = "0002_audit_logs_immutability"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute("ALTER TYPE evidence_status ADD VALUE IF NOT EXISTS 'pending_scan';")
    op.execute("ALTER TYPE evidence_status ADD VALUE IF NOT EXISTS 'infected';")
    op.execute("ALTER TYPE evidence_status ADD VALUE IF NOT EXISTS 'scan_failed';")


def downgrade() -> None:
    # PostgreSQL does not support dropping individual enum values safely in place;
    # retain values so historical evidence audit rows remain readable.
    pass
