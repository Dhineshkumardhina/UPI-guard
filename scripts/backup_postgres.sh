#!/usr/bin/env bash
# UPI Guard 2.0 — Encrypted-Ready PostgreSQL + PostGIS Logical Backup Script
# Usage: ./scripts/backup_postgres.sh [container_name] [backup_dir]
set -euo pipefail

CONTAINER="${1:-upi-guard-postgis-prod}"
BACKUP_DIR="${2:-./backups/postgres}"
DB_NAME="${POSTGRES_DB:-upi_guard}"
DB_USER="${POSTGRES_USER:-upi_guard}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"

TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "${BACKUP_DIR}"
OUT_FILE="${BACKUP_DIR}/upi_guard_${TIMESTAMP}.dump"

echo "[backup] Dumping PostgreSQL+PostGIS database '${DB_NAME}' from container '${CONTAINER}'..."
docker exec -t "${CONTAINER}" pg_dump -U "${DB_USER}" -d "${DB_NAME}" -Fc --no-owner --no-privileges > "${OUT_FILE}"

sha256sum "${OUT_FILE}" > "${OUT_FILE}.sha256"
echo "[backup] Created ${OUT_FILE} ($(du -h "${OUT_FILE}" | cut -f1)) with SHA-256 checksum."

# Prune local backups older than RETENTION_DAYS (off-site encrypted replication recommended)
find "${BACKUP_DIR}" -type f \( -name "*.dump" -o -name "*.sha256" \) -mtime +"${RETENTION_DAYS}" -delete
echo "[backup] Retention pruning complete (${RETENTION_DAYS} days)."
