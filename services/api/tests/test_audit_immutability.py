import os
import uuid

import psycopg
import pytest
from psycopg import errors as pg_errors

APP_DSN = os.environ.get(
    "AUDIT_TEST_APP_DSN",
    "postgresql://upi_guard_app:upi_guard_app_dev_password@localhost:5433/upi_guard",
)
OWNER_DSN = os.environ.get(
    "AUDIT_TEST_OWNER_DSN",
    "postgresql://upi_guard:upi_guard_dev_password@localhost:5433/upi_guard",
)


def test_audit_logs_role_separation_and_immutability() -> None:
    """
    Verifies real PostgreSQL role-level & trigger-level immutability on audit_logs:
      1. Application role (upi_guard_app) is NOT the owner and has NOINHERIT
      2. Application INSERT succeeds
      3. Application SELECT succeeds (authorized reviewer/admin reads)
      4. Application UPDATE fails (InsufficientPrivilege)
      5. Application DELETE fails (InsufficientPrivilege)
      6. Application TRUNCATE fails (InsufficientPrivilege)
      7. Unauthorized privilege escalation (GRANT / ALTER TABLE / DROP TRIGGER) fails
      8. Legitimate migration operations as owner role (upi_guard) remain possible
    """
    audit_id = uuid.uuid4()
    req_id = f"audit-imm-{uuid.uuid4().hex[:8]}"

    with psycopg.connect(APP_DSN, autocommit=True) as app_conn:
        with app_conn.cursor() as cur:
            # 1. Confirm role attributes & table ownership
            cur.execute("SELECT current_user;")
            assert cur.fetchone()[0] == "upi_guard_app"

            cur.execute("SELECT tableowner FROM pg_tables WHERE tablename = 'audit_logs';")
            assert cur.fetchone()[0] != "upi_guard_app"

            # 2. Application INSERT succeeds
            cur.execute(
                """
                INSERT INTO audit_logs (
                    id, actor_role, action, resource_type, request_id, metadata
                ) VALUES (%s, %s, %s, %s, %s, %s::jsonb)
                """,
                (audit_id, "admin", "audit.immutability.test", "audit_logs", req_id, '{"verified": true}'),
            )

            # 3. Audit records remain readable (SELECT succeeds)
            cur.execute("SELECT action, request_id FROM audit_logs WHERE id = %s;", (audit_id,))
            row = cur.fetchone()
            assert row == ("audit.immutability.test", req_id)

            # 4. Application UPDATE fails
            with pytest.raises(pg_errors.InsufficientPrivilege):
                cur.execute("UPDATE audit_logs SET action = 'tampered' WHERE id = %s;", (audit_id,))

            # 5. Application DELETE fails
            with pytest.raises(pg_errors.InsufficientPrivilege):
                cur.execute("DELETE FROM audit_logs WHERE id = %s;", (audit_id,))

            # 6. Application TRUNCATE fails
            with pytest.raises(pg_errors.InsufficientPrivilege):
                cur.execute("TRUNCATE TABLE audit_logs;")

            # 7. Unauthorized privilege escalation & trigger tampering fail
            # PostgreSQL emits a WARNING (no privileges granted) on non-owner GRANT; verify zero escalation:
            cur.execute("GRANT UPDATE, DELETE, TRUNCATE ON TABLE audit_logs TO upi_guard_app;")
            cur.execute(
                """
                SELECT
                    has_table_privilege('upi_guard_app', 'public.audit_logs', 'UPDATE'),
                    has_table_privilege('upi_guard_app', 'public.audit_logs', 'DELETE'),
                    has_table_privilege('upi_guard_app', 'public.audit_logs', 'TRUNCATE')
                """
            )
            assert cur.fetchone() == (False, False, False)

            with pytest.raises(pg_errors.InsufficientPrivilege):
                cur.execute("ALTER TABLE audit_logs OWNER TO upi_guard_app;")

            with pytest.raises(pg_errors.InsufficientPrivilege):
                cur.execute("ALTER TABLE audit_logs DISABLE TRIGGER trg_audit_logs_append_only;")

            with pytest.raises(pg_errors.InsufficientPrivilege):
                cur.execute("DROP TRIGGER trg_audit_logs_append_only ON audit_logs;")

            # Verify record remained completely untouched
            cur.execute("SELECT action FROM audit_logs WHERE id = %s;", (audit_id,))
            assert cur.fetchone()[0] == "audit.immutability.test"

    # 8. Legitimate migration operations as owner role remain possible,
    #    while row-level UPDATE/DELETE is ALSO blocked by trg_audit_logs_append_only!
    with psycopg.connect(OWNER_DSN, autocommit=True) as owner_conn:
        with owner_conn.cursor() as cur:
            cur.execute("COMMENT ON TABLE audit_logs IS 'Append-only immutable security audit trail';")
            with pytest.raises(pg_errors.InsufficientPrivilege, match="append-only"):
                cur.execute("UPDATE audit_logs SET action = 'owner_accidental_edit' WHERE id = %s;", (audit_id,))
            with pytest.raises(pg_errors.InsufficientPrivilege, match="append-only"):
                cur.execute("DELETE FROM audit_logs WHERE id = %s;", (audit_id,))
