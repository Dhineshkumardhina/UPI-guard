"""Enforce database-level append-only immutability on audit_logs and least-privilege app role

Revision ID: 0002_audit_logs_immutability
Revises: 0001_initial_schema
Create Date: 2026-12-19 04:00:00
"""

import os
from collections.abc import Sequence

from alembic import op

revision: str = "0002_audit_logs_immutability"
down_revision: str | None = "0001_initial_schema"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _app_role_name() -> str:
    raw = os.environ.get("POSTGRES_APP_USER", "upi_guard_app").strip()
    if not raw.replace("_", "").isalnum():
        raise ValueError("POSTGRES_APP_USER must be alphanumeric/underscore only.")
    return raw


def _app_role_password() -> str:
    # In staging/production, inject POSTGRES_APP_PASSWORD via secret manager.
    return os.environ.get("POSTGRES_APP_PASSWORD", "upi_guard_app_dev_password")


def upgrade() -> None:
    app_role = _app_role_name()
    app_pw = _app_role_password().replace("'", "''")

    # 1. Provision least-privilege non-owner application role (NOINHERIT prevents role-chain escalation)
    op.execute(
        f"""
        DO $$
        BEGIN
            IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '{app_role}') THEN
                CREATE ROLE {app_role}
                    LOGIN
                    NOSUPERUSER
                    NOCREATEDB
                    NOCREATEROLE
                    NOINHERIT
                    NOREPLICATION
                    PASSWORD '{app_pw}';
            ELSE
                ALTER ROLE {app_role}
                    NOSUPERUSER
                    NOCREATEDB
                    NOCREATEROLE
                    NOINHERIT
                    NOREPLICATION;
            END IF;
        END
        $$;
        """
    )

    # 2. Ensure schema & non-audit operational tables are usable by the application role
    op.execute(f"GRANT USAGE ON SCHEMA public TO {app_role};")
    op.execute(f"REVOKE CREATE ON SCHEMA public FROM PUBLIC, {app_role};")
    op.execute(f"GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO {app_role};")
    op.execute(f"GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO {app_role};")

    # 3. Lock down audit_logs: strictly append-only (SELECT + INSERT only; no UPDATE/DELETE/TRUNCATE/ALTER)
    op.execute(f"REVOKE ALL ON TABLE public.audit_logs FROM PUBLIC, {app_role};")
    op.execute(f"GRANT SELECT, INSERT ON TABLE public.audit_logs TO {app_role};")

    # 4. Defense-in-depth BEFORE UPDATE OR DELETE trigger on audit_logs
    op.execute(
        """
        CREATE OR REPLACE FUNCTION public.prevent_audit_logs_mutation()
        RETURNS trigger
        LANGUAGE plpgsql
        AS $$
        BEGIN
            RAISE EXCEPTION 'audit_logs is append-only; % operations are forbidden.', TG_OP
                USING ERRCODE = '42501';
        END;
        $$;
        """
    )
    op.execute(
        """
        DROP TRIGGER IF EXISTS trg_audit_logs_append_only ON public.audit_logs;
        CREATE TRIGGER trg_audit_logs_append_only
            BEFORE UPDATE OR DELETE ON public.audit_logs
            FOR EACH ROW
            EXECUTE FUNCTION public.prevent_audit_logs_mutation();
        """
    )


def downgrade() -> None:
    # Safe rollback: removes trigger & function without dropping active database roles
    # (dropping a role in production could break active connections or object dependencies).
    op.execute("DROP TRIGGER IF EXISTS trg_audit_logs_append_only ON public.audit_logs;")
    op.execute("DROP FUNCTION IF EXISTS public.prevent_audit_logs_mutation();")
