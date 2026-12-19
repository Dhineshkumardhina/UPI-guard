# UPI Guard 2.0 — PostgreSQL Audit Log Immutability Report

- **Branch**: `chore/v2-monorepo-foundation`
- **Migration Revision**: `0002_audit_logs_immutability` (revises `0001_initial_schema`)
- **Database Verified**: PostgreSQL 16 + PostGIS 3.4 (`upi-guard-postgis`)

---

## 1. Security Architecture & Role Separation

### Original Gap
Prior to migration `0002_audit_logs_immutability`, only a single superuser/owner role (`upi_guard`) existed in PostgreSQL and owned `public.audit_logs`. Because a table owner can always `TRUNCATE`, `ALTER TABLE`, and `GRANT` privileges back to itself, table-level `REVOKE` cannot meaningfully protect `audit_logs` unless the runtime application connects as a separate, non-owner role.

### Implemented Controls
1. **Strict Role Separation**:
   - **Migration / Owner Role** (`upi_guard` / `POSTGRES_USER` in prod): Owns schema objects and executes Alembic migrations exclusively via the one-shot `migrations` container.
   - **Least-Privilege Runtime Role** (`upi_guard_app` / `POSTGRES_APP_USER` in prod): Created with `LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION`. `NOINHERIT` prevents accidental privilege escalation through inherited group roles.
2. **Table-Level Privilege Lockdown on `public.audit_logs`**:
   - `REVOKE ALL ON TABLE public.audit_logs FROM PUBLIC, upi_guard_app;`
   - `GRANT SELECT, INSERT ON TABLE public.audit_logs TO upi_guard_app;`
   - `REVOKE CREATE ON SCHEMA public FROM PUBLIC, upi_guard_app;`
   - All other operational tables retain `SELECT, INSERT, UPDATE, DELETE` for `upi_guard_app`.
3. **Defense-in-Depth Row-Level Append-Only Trigger**:
   - Trigger `trg_audit_logs_append_only` (`BEFORE UPDATE OR DELETE ON public.audit_logs`) invokes `prevent_audit_logs_mutation()`, raising SQLSTATE `42501` (`audit_logs is append-only; UPDATE/DELETE operations are forbidden`). This blocks accidental row mutation even by the owner role, while non-owners cannot disable or drop the trigger.
4. **Application-Layer Tamper-Evidence**:
   - `services/api/app/services/audit_service.py` continues to scrub forbidden credential keys and persist a canonical SHA-256 `_integrity_sha256` digest in `audit_logs.metadata`.
5. **Production Compose Separation**:
   - `infrastructure/docker/docker-compose.prod.yml` connects `migrations` as `${POSTGRES_USER}` and `api` as `${POSTGRES_APP_USER}` (`upi_guard_app`). Validated via `docker compose ... config --quiet` → **`VALID`**.

---

## 2. Effective Role Permissions & Live SQL Verification Evidence

Captured directly from `upi-guard-postgis` after running `alembic upgrade head` (`0002_audit_logs_immutability (head)`):

```text
                               List of roles
   Role name   |                         Attributes
---------------+------------------------------------------------------------
 upi_guard     | Superuser, Create role, Create DB, Replication, Bypass RLS
 upi_guard_app | No inheritance

 tablename  | tableowner
------------+------------
 audit_logs | upi_guard
(1 row)

    grantee    | privilege_type
---------------+----------------
 upi_guard     | DELETE
 upi_guard     | INSERT
 upi_guard     | REFERENCES
 upi_guard     | SELECT
 upi_guard     | TRIGGER
 upi_guard     | TRUNCATE
 upi_guard     | UPDATE
 upi_guard_app | INSERT
 upi_guard_app | SELECT
(9 rows)

           tgname           | tgenabled
----------------------------+-----------
 trg_audit_logs_append_only | O
(1 row)
```

---

## 3. Automated Test Verification (`test_audit_immutability.py`)

Executed against live PostgreSQL 16 (`ruff check`: `All checks passed!`; `pytest tests/test_audit_immutability.py -v`: **`1 passed in 1.12s`**; full API suite: **`32/32 passed`**):

| Test Case | Role Used | Result |
|---|---|---|
| Confirm runtime role is not table owner (`tableowner != 'upi_guard_app'`) | `upi_guard_app` | **PASS** |
| Application `INSERT` into `audit_logs` succeeds | `upi_guard_app` | **PASS** |
| Authorized reviewer `SELECT` from `audit_logs` succeeds | `upi_guard_app` | **PASS** |
| Application `UPDATE` on `audit_logs` rejected (`InsufficientPrivilege`) | `upi_guard_app` | **PASS** |
| Application `DELETE` on `audit_logs` rejected (`InsufficientPrivilege`) | `upi_guard_app` | **PASS** |
| Application `TRUNCATE audit_logs` rejected (`InsufficientPrivilege`) | `upi_guard_app` | **PASS** |
| Unauthorized `GRANT UPDATE, DELETE, TRUNCATE` grants zero privileges (`has_table_privilege` = `False`) | `upi_guard_app` | **PASS** |
| Unauthorized `ALTER TABLE ... OWNER TO`, `DISABLE TRIGGER`, and `DROP TRIGGER` rejected (`InsufficientPrivilege`) | `upi_guard_app` | **PASS** |
| Legitimate migration DDL (`COMMENT ON TABLE audit_logs`) succeeds while accidental owner `UPDATE`/`DELETE` is blocked by trigger | `upi_guard` | **PASS** |

---

## 4. Migration Rollback Considerations

`0002_audit_logs_immutability.py` `downgrade()` safely drops `trg_audit_logs_append_only` and `prevent_audit_logs_mutation()` **without** dropping the `upi_guard_app` role (dropping a role in production would fail if active sessions or object dependencies exist). Re-granting mutation privileges requires an explicit DBA operation.

---

## 5. Honest Limits of Database-Level Immutability

Database-level role separation and triggers **do NOT protect against**:
1. **PostgreSQL Superusers** (`SUPERUSER` / `rds_superuser`): A superuser can bypass all `REVOKE` rules, disable triggers (`SET session_replication_role = replica` or `ALTER TABLE ... DISABLE TRIGGER`), or alter table ownership.
2. **Infrastructure / Host Administrators**: Anyone with root access to the database host, volume snapshots, or backups can modify PostgreSQL data files directly.

**Production Recommendation**: For regulatory-grade tamper resistance against privileged insiders, stream `audit_logs` asynchronously to an **external append-only WORM sink** (e.g., AWS S3 Object Lock in Compliance Mode or immutable SIEM) in addition to PostgreSQL role separation.
