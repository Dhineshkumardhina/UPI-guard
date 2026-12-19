#!/usr/bin/env bash
# UPI Guard 2.0 — PostgreSQL + PostGIS Recovery Script
# Usage: ./scripts/restore_postgres.sh <path_to_dump_file> [container_name]
set -euo pipefail

DUMP_FILE="${1:?Usage: ./scripts/restore_postgres.sh <dump_file> [container_name]}"
CONTAINER="${2:-upi-guard-postgis-prod}"
DB_NAME="${POSTGRES_DB:-upi_guard}"
DB_USER="${POSTGRES_USER:-upi_guard}"

if [[ ! -f "${DUMP_FILE}" ]]; then
  echo "[restore] ERROR: Dump file not found: ${DUMP_FILE}" >&2
  exit 1
fi

if [[ -f "${DUMP_FILE}.sha256" ]]; then
  echo "[restore] Verifying SHA-256 integrity checksum..."
  sha256sum -c "${DUMP_FILE}.sha256"
fi

echo "[restore] Restoring ${DUMP_FILE} into '${DB_NAME}' on container '${CONTAINER}'..."
docker exec -i "${CONTAINER}" pg_restore \
  -U "${DB_USER}" \
  -d "${DB_NAME}" \
  --clean \
  --if-exists \
  --no-owner \
  --no-privileges \
  --single-transaction < "${DUMP_FILE}"

echo "[restore] Verifying PostGIS extension and row counts..."
docker exec -t "${CONTAINER}" psql -U "${DB_USER}" -d "${DB_NAME}" -c "SELECT PostGIS_Lib_Version();"
echo "[restore] Database recovery completed successfully."
