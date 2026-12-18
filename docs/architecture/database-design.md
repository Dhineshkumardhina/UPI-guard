# UPI Guard 2.0 — Database Design (PostgreSQL 16 + PostGIS)

**Version**: 2.0-arch-draft  
**Database Engine**: PostgreSQL 16 + PostGIS 3.4  
**Required Extensions**: `postgis`, `pgcrypto`, `pg_trgm`

---

## 1. Design Conventions

1. **Primary Keys**: `UUID` (`DEFAULT gen_random_uuid()` or application-generated UUIDv7 for time-ordered B-tree locality).
2. **Timestamps**: All tables include `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`. Mutable tables also include `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()` maintained via trigger/ORM.
3. **Soft Deletion**:
   - Applied (`deleted_at TIMESTAMPTZ NULL`) to mutable core entities: `users`, `merchants`, `shops`, `merchant_locations`, `fraud_incidents`, `incident_evidence`.
   - **Never** applied to append-only compliance/telemetry tables: `audit_logs`, `notification_logs`, `verification_reviews`.
   - Unique constraints on soft-deletable tables use partial indexes (`WHERE deleted_at IS NULL`).
4. **Tenant Isolation**:
   - `merchant_id` is the logical tenant key across `shops`, `merchant_locations`, `fraud_incidents`, `incident_evidence`, and `notification_logs`.
   - Enforced at the FastAPI layer **and** via PostgreSQL Row-Level Security (RLS) using session variables `app.current_merchant_id` and `app.current_role`.
5. **Geospatial Types (PostGIS)**:
   - Coordinates use `GEOGRAPHY(Point, 4326)` (WGS84) so `ST_DWithin` and `ST_Distance` operate directly in meters without manual projection math.
   - All `GEOGRAPHY` columns carry `GIST` indexes.
6. **Monetary Precision**: Reported amounts are stored as `BIGINT` in **paise** (`amount_paise`, e.g., ₹250.00 = `25000`) to eliminate floating-point rounding drift.

---

## 2. Entity Relationship Overview

```mermaid
erDiagram
    users ||--o| merchants : "owns (owner_user_id)"
    merchants ||--o{ shops : "operates"
    shops ||--o{ merchant_locations : "located_at"
    incident_categories ||--o{ fraud_incidents : "classifies"
    merchants ||--o{ fraud_incidents : "reports"
    shops ||--o{ fraud_incidents : "occurs_at"
    fraud_incidents ||--o{ incident_evidence : "has"
    fraud_incidents ||--o{ incident_analysis : "analyzed_by"
    fraud_incidents ||--|| report_confidence : "scored_by"
    fraud_incidents ||--o{ verification_reviews : "reviewed_in"
    incident_clusters ||--o{ cluster_members : "groups"
    fraud_incidents ||--o{ cluster_members : "belongs_to"
    incident_clusters ||--o{ community_alerts : "triggers"
    community_alerts ||--o{ notification_logs : "dispatched_via"
    users ||--o{ notification_logs : "receives"
    users ||--o{ audit_logs : "performs"
```

---

## 3. Core PostgreSQL ENUM Types

```sql
CREATE TYPE user_role AS ENUM ('merchant_owner', 'merchant_staff', 'reviewer', 'admin');
CREATE TYPE account_status AS ENUM ('active', 'pending_verification', 'suspended', 'deactivated');
CREATE TYPE trust_standing AS ENUM ('new', 'standard', 'trusted', 'restricted');
CREATE TYPE incident_status AS ENUM (
    'submitted', 'analyzing', 'under_review',
    'verified', 'elevated_risk', 'low_confidence',
    'unsubstantiated', 'flagged', 'archived'
);
CREATE TYPE evidence_status AS ENUM (
    'pending_upload', 'uploaded', 'scanning', 'clean', 'quarantined_pii', 'deleted'
);
CREATE TYPE confidence_band AS ENUM ('low', 'medium', 'high');
CREATE TYPE cluster_status AS ENUM ('active', 'monitoring', 'resolved', 'dismissed');
CREATE TYPE review_decision AS ENUM (
    'verify', 'mark_elevated_risk', 'mark_low_confidence',
    'mark_unsubstantiated', 'flag_abuse', 'request_evidence'
);
CREATE TYPE alert_severity AS ENUM ('advisory', 'elevated', 'severe');
CREATE TYPE alert_status AS ENUM ('draft', 'published', 'expired', 'retracted');
CREATE TYPE delivery_channel AS ENUM ('fcm_android', 'fcm_ios', 'web_push', 'in_app');
CREATE TYPE delivery_status AS ENUM ('queued', 'sent', 'delivered', 'failed', 'invalid_token');
```

---

## 4. Table Definitions (15 Core Tables + 1 Supporting Device Table)

### 4.1 `users`
Maps Firebase Auth identities to platform roles and lifecycle states.

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | **PK**, `DEFAULT gen_random_uuid()` |
| `firebase_uid` | `VARCHAR(128)` | `NOT NULL`, Unique (partial `WHERE deleted_at IS NULL`) |
| `merchant_id` | `UUID` | **FK** → `merchants(id)` (`NULL` for `reviewer`/`admin`, `NOT NULL` for merchant roles via CHECK) |
| `role` | `user_role` | `NOT NULL DEFAULT 'merchant_owner'` |
| `full_name` | `VARCHAR(120)` | `NOT NULL` |
| `phone_e164` | `VARCHAR(20)` | `NULL` (E.164 e.g. `+919876543210`), Unique partial index |
| `email` | `VARCHAR(255)` | `NULL`, Unique partial index (lowercase) |
| `preferred_language` | `VARCHAR(8)` | `NOT NULL DEFAULT 'en'` (`CHECK (preferred_language IN ('en', 'ta'))`) |
| `status` | `account_status` | `NOT NULL DEFAULT 'active'` |
| `last_login_at` | `TIMESTAMPTZ` | `NULL` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `deleted_at` | `TIMESTAMPTZ` | `NULL` (soft delete) |

- **Indexes**: `idx_users_firebase_uid` (unique partial), `idx_users_merchant_id`, `idx_users_role_status (role, status)`.
- **Constraints**: `CHECK ((role IN ('reviewer', 'admin')) OR (merchant_id IS NOT NULL))`.

---

### 4.2 `merchants`
Tenant root representing a registered merchant business entity.

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | **PK**, `DEFAULT gen_random_uuid()` |
| `business_name` | `VARCHAR(160)` | `NOT NULL` |
| `owner_name` | `VARCHAR(120)` | `NOT NULL` |
| `business_category` | `VARCHAR(80)` | `NOT NULL` (e.g., `grocery`, `pharmacy`, `bakery`, `electronics`) |
| `trust_standing` | `trust_standing` | `NOT NULL DEFAULT 'new'` |
| `trust_score` | `NUMERIC(5,2)` | `NOT NULL DEFAULT 50.00 CHECK (trust_score BETWEEN 0 AND 100)` |
| `verified_reports_count` | `INTEGER` | `NOT NULL DEFAULT 0 CHECK (verified_reports_count >= 0)` |
| `false_reports_count` | `INTEGER` | `NOT NULL DEFAULT 0 CHECK (false_reports_count >= 0)` |
| `share_anonymous_zone` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` (location privacy default) |
| `status` | `account_status` | `NOT NULL DEFAULT 'active'` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `deleted_at` | `TIMESTAMPTZ` | `NULL` (soft delete) |

- **Indexes**: `idx_merchants_status_trust (status, trust_standing)`, `idx_merchants_category (business_category)`.
- **Tenant Isolation**: Root tenant entity (`id` = tenant key).

---

### 4.3 `shops`
Physical retail counters belonging to a merchant (supports multi-branch merchants).

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | **PK**, `DEFAULT gen_random_uuid()` |
| `merchant_id` | `UUID` | **FK** → `merchants(id)` `ON DELETE RESTRICT`, `NOT NULL` |
| `shop_name` | `VARCHAR(160)` | `NOT NULL` |
| `address_line` | `VARCHAR(255)` | `NOT NULL` |
| `locality` | `VARCHAR(120)` | `NOT NULL` |
| `city` | `VARCHAR(80)` | `NOT NULL` |
| `district` | `VARCHAR(80)` | `NOT NULL` |
| `state` | `VARCHAR(80)` | `NOT NULL` |
| `pin_code` | `VARCHAR(6)` | `NOT NULL CHECK (pin_code ~ '^[1-9][0-9]{5}$')` |
| `alert_radius_m` | `INTEGER` | `NOT NULL DEFAULT 2000 CHECK (alert_radius_m IN (1000, 2000, 5000))` |
| `audio_alerts_enabled` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` |
| `is_primary` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `deleted_at` | `TIMESTAMPTZ` | `NULL` (soft delete) |

- **Indexes**: `idx_shops_merchant_id (merchant_id)`, `idx_shops_district_pin (district, pin_code)`, partial unique `uq_shops_primary_per_merchant (merchant_id) WHERE is_primary = TRUE AND deleted_at IS NULL`.
- **Tenant Isolation**: RLS enforced on `merchant_id`.

---

### 4.4 `merchant_locations`
PostGIS spatial anchor for each shop, separating exact private coordinates from privacy-fuzzed zone coordinates.

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | **PK**, `DEFAULT gen_random_uuid()` |
| `merchant_id` | `UUID` | **FK** → `merchants(id)` `ON DELETE RESTRICT`, `NOT NULL` |
| `shop_id` | `UUID` | **FK** → `shops(id)` `ON DELETE CASCADE`, `NOT NULL` |
| `exact_location` | `GEOGRAPHY(Point, 4326)` | `NOT NULL` (private — never returned to other tenants) |
| `fuzzed_location` | `GEOGRAPHY(Point, 4326)` | `NOT NULL` (snapped to ~500m grid / zone centroid for public maps) |
| `zone_code` | `VARCHAR(32)` | `NOT NULL` (e.g., `TN-CHN-TNAGAR` or H3 resolution-8 cell ID) |
| `accuracy_meters` | `INTEGER` | `NULL CHECK (accuracy_meters >= 0)` |
| `is_current` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `deleted_at` | `TIMESTAMPTZ` | `NULL` (soft delete) |

- **Indexes**:
  - `idx_merchant_locations_exact_gist` (`GIST (exact_location)`)
  - `idx_merchant_locations_fuzzed_gist` (`GIST (fuzzed_location)`)
  - `idx_merchant_locations_zone (zone_code)`
  - Partial unique `uq_merchant_locations_current_shop (shop_id) WHERE is_current = TRUE AND deleted_at IS NULL`
- **Tenant Isolation**: RLS enforced on `merchant_id`.

---

### 4.5 `incident_categories`
Reference taxonomy for UPI scam categories and techniques (admin-managed).

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | **PK**, `DEFAULT gen_random_uuid()` |
| `code` | `VARCHAR(48)` | `NOT NULL UNIQUE` (e.g., `fake_screenshot`, `soundbox_spoof`, `collect_request`, `qr_swap`, `pending_claim`) |
| `name_en` | `VARCHAR(120)` | `NOT NULL` |
| `name_ta` | `VARCHAR(160)` | `NOT NULL` |
| `description_en` | `TEXT` | `NOT NULL` |
| `description_ta` | `TEXT` | `NOT NULL` |
| `default_severity` | `alert_severity` | `NOT NULL DEFAULT 'advisory'` |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

- **Indexes**: `uq_incident_categories_code (code)`, `idx_incident_categories_active (is_active)`.

---

### 4.6 `fraud_incidents`
Authoritative record of reported UPI scam incidents.

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | **PK**, `DEFAULT gen_random_uuid()` |
| `idempotency_key` | `UUID` | `NOT NULL` (client-generated for offline retry safety) |
| `merchant_id` | `UUID` | **FK** → `merchants(id)` `ON DELETE RESTRICT`, `NOT NULL` |
| `shop_id` | `UUID` | **FK** → `shops(id)` `ON DELETE RESTRICT`, `NOT NULL` |
| `reported_by_user_id` | `UUID` | **FK** → `users(id)` `ON DELETE RESTRICT`, `NOT NULL` |
| `category_id` | `UUID` | **FK** → `incident_categories(id)` `ON DELETE RESTRICT`, `NOT NULL` |
| `scam_technique` | `VARCHAR(100)` | `NOT NULL` |
| `occurred_at` | `TIMESTAMPTZ` | `NOT NULL` |
| `amount_paise` | `BIGINT` | `NULL CHECK (amount_paise >= 0 AND amount_paise <= 100000000)` (up to ₹10,00,000) |
| `utr_masked` | `VARCHAR(24)` | `NULL` (e.g., last 4 digits or format-validated masked ref, never raw bank account) |
| `utr_hash` | `CHAR(64)` | `NULL` (HMAC-SHA256 keyed hash of normalized 12-digit UTR for exact duplicate detection without storing raw UTR in plaintext) |
| `description` | `TEXT` | `NOT NULL CHECK (char_length(description) BETWEEN 10 AND 2000)` |
| `incident_location` | `GEOGRAPHY(Point, 4326)` | `NOT NULL` |
| `fuzzed_location` | `GEOGRAPHY(Point, 4326)` | `NOT NULL` (snapped ~500m coordinate for anonymized community map) |
| `zone_code` | `VARCHAR(32)` | `NOT NULL` |
| `status` | `incident_status` | `NOT NULL DEFAULT 'submitted'` |
| `corroboration_count` | `INTEGER` | `NOT NULL DEFAULT 0 CHECK (corroboration_count >= 0)` |
| `reported_offline` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `deleted_at` | `TIMESTAMPTZ` | `NULL` (soft delete) |

- **Indexes**:
  - `uq_fraud_incidents_merchant_idempotency (merchant_id, idempotency_key)` (unique)
  - `idx_fraud_incidents_location_gist` (`GIST (incident_location)`)
  - `idx_fraud_incidents_fuzzed_gist` (`GIST (fuzzed_location)`)
  - `idx_fraud_incidents_zone_occurred (zone_code, occurred_at DESC)`
  - `idx_fraud_incidents_status_created (status, created_at DESC)`
  - `idx_fraud_incidents_utr_hash (utr_hash) WHERE utr_hash IS NOT NULL`
- **Tenant Isolation**: RLS enforced on `merchant_id` for direct writes/reads; cross-tenant read access goes through dedicated sanitized views/queries returning only `fuzzed_location`, `zone_code`, `category_id`, `scam_technique`, `occurred_at`, `status`.

---

### 4.7 `incident_evidence`
Metadata for private evidence files stored in Supabase Storage (never stores raw image bytes).

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | **PK**, `DEFAULT gen_random_uuid()` |
| `incident_id` | `UUID` | **FK** → `fraud_incidents(id)` `ON DELETE CASCADE`, `NOT NULL` |
| `merchant_id` | `UUID` | **FK** → `merchants(id)` `ON DELETE RESTRICT`, `NOT NULL` (denormalized for RLS) |
| `storage_bucket` | `VARCHAR(64)` | `NOT NULL DEFAULT 'incident-evidence'` |
| `object_path` | `VARCHAR(512)` | `NOT NULL UNIQUE` |
| `mime_type` | `VARCHAR(64)` | `NOT NULL CHECK (mime_type IN ('image/png', 'image/jpeg', 'image/webp'))` |
| `size_bytes` | `INTEGER` | `NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 5242880)` (≤5 MB) |
| `sha256_hash` | `CHAR(64)` | `NOT NULL` |
| `status` | `evidence_status` | `NOT NULL DEFAULT 'pending_upload'` |
| `sensitive_data_detected` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` |
| `retention_expires_at` | `TIMESTAMPTZ` | `NOT NULL` (default `now() + interval '90 days'`, or `24 hours` if quarantined) |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `deleted_at` | `TIMESTAMPTZ` | `NULL` (soft delete) |

- **Indexes**: `idx_incident_evidence_incident (incident_id)`, `idx_incident_evidence_sha256 (sha256_hash)` (cross-incident reused fake screenshot detection), `idx_incident_evidence_retention (retention_expires_at) WHERE deleted_at IS NULL`.
- **Tenant Isolation**: RLS enforced on `merchant_id`.

---

### 4.8 `incident_analysis`
Versioned advisory outputs from **Engine A (Behaviour Intelligence Engine)**.

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | **PK**, `DEFAULT gen_random_uuid()` |
| `incident_id` | `UUID` | **FK** → `fraud_incidents(id)` `ON DELETE CASCADE`, `NOT NULL` |
| `evidence_id` | `UUID` | **FK** → `incident_evidence(id)` `ON DELETE SET NULL`, `NULL` |
| `engine_version` | `VARCHAR(32)` | `NOT NULL` (e.g., `behaviour-v1.0.0`) |
| `model_name` | `VARCHAR(64)` | `NOT NULL` (e.g., `gemini-2.5-flash`) |
| `suggested_category_code` | `VARCHAR(48)` | `NULL` |
| `suggested_technique` | `VARCHAR(100)` | `NULL` |
| `advisory_confidence` | `confidence_band` | `NOT NULL` |
| `tampering_cues_en` | `JSONB` | `NOT NULL DEFAULT '[]'::jsonb` |
| `tampering_cues_ta` | `JSONB` | `NOT NULL DEFAULT '[]'::jsonb` |
| `behavioural_signals` | `JSONB` | `NOT NULL DEFAULT '{}'::jsonb` |
| `sensitive_data_detected` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` |
| `sensitive_data_warning_en` | `TEXT` | `NULL` |
| `sensitive_data_warning_ta` | `TEXT` | `NULL` |
| `summary_en` | `TEXT` | `NOT NULL` |
| `summary_ta` | `TEXT` | `NOT NULL` |
| `latency_ms` | `INTEGER` | `NULL CHECK (latency_ms >= 0)` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

- **Indexes**: `idx_incident_analysis_incident (incident_id, created_at DESC)`, `idx_incident_analysis_sensitive (sensitive_data_detected) WHERE sensitive_data_detected = TRUE`.

---

### 4.9 `incident_clusters`
Spatial-temporal fraud clusters created by **Engine B (Geospatial Fraud Correlation Engine)**.

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | **PK**, `DEFAULT gen_random_uuid()` |
| `primary_category_id` | `UUID` | **FK** → `incident_categories(id)` `ON DELETE RESTRICT`, `NOT NULL` |
| `zone_code` | `VARCHAR(32)` | `NOT NULL` |
| `centroid` | `GEOGRAPHY(Point, 4326)` | `NOT NULL` |
| `radius_meters` | `INTEGER` | `NOT NULL CHECK (radius_meters BETWEEN 250 AND 10000)` |
| `incident_count` | `INTEGER` | `NOT NULL DEFAULT 1 CHECK (incident_count >= 1)` |
| `distinct_merchants_count` | `INTEGER` | `NOT NULL DEFAULT 1 CHECK (distinct_merchants_count >= 1)` |
| `velocity_score` | `NUMERIC(6,2)` | `NOT NULL DEFAULT 0.00` (incidents per hour weighted by recency) |
| `status` | `cluster_status` | `NOT NULL DEFAULT 'active'` |
| `window_start_at` | `TIMESTAMPTZ` | `NOT NULL` |
| `window_end_at` | `TIMESTAMPTZ` | `NOT NULL` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

- **Indexes**: `idx_incident_clusters_centroid_gist` (`GIST (centroid)`), `idx_incident_clusters_status_velocity (status, velocity_score DESC)`, `idx_incident_clusters_zone (zone_code, status)`.

---

### 4.10 `cluster_members`
Many-to-many association between `incident_clusters` and `fraud_incidents` with correlation provenance.

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | **PK**, `DEFAULT gen_random_uuid()` |
| `cluster_id` | `UUID` | **FK** → `incident_clusters(id)` `ON DELETE CASCADE`, `NOT NULL` |
| `incident_id` | `UUID` | **FK** → `fraud_incidents(id)` `ON DELETE CASCADE`, `NOT NULL` |
| `similarity_score` | `NUMERIC(5,4)` | `NOT NULL CHECK (similarity_score BETWEEN 0 AND 1)` |
| `distance_meters` | `INTEGER` | `NOT NULL CHECK (distance_meters >= 0)` |
| `match_reasons` | `JSONB` | `NOT NULL DEFAULT '[]'::jsonb` (e.g., `["spatial_proximity", "same_technique", "utr_hash_match"]`) |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

- **Constraints & Indexes**: `UNIQUE (cluster_id, incident_id)`, `idx_cluster_members_incident (incident_id)`, `idx_cluster_members_cluster (cluster_id)`.

---

### 4.11 `report_confidence`
Explainable confidence evaluation produced by **Engine C (Trust and Verification Engine)**.

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | **PK**, `DEFAULT gen_random_uuid()` |
| `incident_id` | `UUID` | **FK** → `fraud_incidents(id)` `ON DELETE CASCADE`, `NOT NULL UNIQUE` |
| `model_version` | `VARCHAR(32)` | `NOT NULL` (e.g., `trust-rules-v1.0` or `trust-xgb-v2.1`) |
| `confidence_score` | `NUMERIC(5,2)` | `NOT NULL CHECK (confidence_score BETWEEN 0 AND 100)` |
| `confidence_band` | `confidence_band` | `NOT NULL` |
| `reporter_trust_weight` | `NUMERIC(5,2)` | `NOT NULL` |
| `evidence_quality_weight` | `NUMERIC(5,2)` | `NOT NULL` |
| `cluster_convergence_weight` | `NUMERIC(5,2)` | `NOT NULL` |
| `contributing_factors` | `JSONB` | `NOT NULL DEFAULT '{}'::jsonb` (SHAP / rule breakdown for reviewers) |
| `requires_human_review` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` |
| `evaluated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

- **Indexes**: `idx_report_confidence_review_queue (requires_human_review, confidence_score DESC)`.

---

### 4.12 `verification_reviews`
Append-only human moderation decisions by `reviewer` / `admin` users.

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | **PK**, `DEFAULT gen_random_uuid()` |
| `incident_id` | `UUID` | **FK** → `fraud_incidents(id)` `ON DELETE CASCADE`, `NOT NULL` |
| `reviewer_user_id` | `UUID` | **FK** → `users(id)` `ON DELETE RESTRICT`, `NOT NULL` |
| `previous_status` | `incident_status` | `NOT NULL` |
| `new_status` | `incident_status` | `NOT NULL` |
| `decision` | `review_decision` | `NOT NULL` |
| `rationale` | `TEXT` | `NOT NULL CHECK (char_length(rationale) >= 5)` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

- **Indexes**: `idx_verification_reviews_incident (incident_id, created_at DESC)`, `idx_verification_reviews_reviewer (reviewer_user_id, created_at DESC)`.
- **Immutability**: No soft deletes; updates/deletes revoked from application DB role.

---

### 4.13 `community_alerts`
Hyperlocal fraud advisories generated by **Engine D (Predictive Alert Engine)** or published by moderators.

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | **PK**, `DEFAULT gen_random_uuid()` |
| `cluster_id` | `UUID` | **FK** → `incident_clusters(id)` `ON DELETE SET NULL`, `NULL` |
| `category_id` | `UUID` | **FK** → `incident_categories(id)` `ON DELETE RESTRICT`, `NOT NULL` |
| `created_by_user_id` | `UUID` | **FK** → `users(id)` `ON DELETE RESTRICT`, `NULL` (`NULL` when drafted by Predictive Engine) |
| `approved_by_user_id` | `UUID` | **FK** → `users(id)` `ON DELETE RESTRICT`, `NULL` |
| `title_en` | `VARCHAR(160)` | `NOT NULL` |
| `title_ta` | `VARCHAR(200)` | `NOT NULL` |
| `body_en` | `TEXT` | `NOT NULL` |
| `body_ta` | `TEXT` | `NOT NULL` |
| `severity` | `alert_severity` | `NOT NULL` |
| `status` | `alert_status` | `NOT NULL DEFAULT 'draft'` |
| `center_point` | `GEOGRAPHY(Point, 4326)` | `NOT NULL` |
| `radius_meters` | `INTEGER` | `NOT NULL CHECK (radius_meters IN (1000, 2000, 5000))` |
| `zone_code` | `VARCHAR(32)` | `NOT NULL` |
| `published_at` | `TIMESTAMPTZ` | `NULL` |
| `expires_at` | `TIMESTAMPTZ` | `NOT NULL` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

- **Indexes**: `idx_community_alerts_center_gist` (`GIST (center_point)`), `idx_community_alerts_active (status, expires_at DESC) WHERE status = 'published'`, `idx_community_alerts_zone (zone_code, published_at DESC)`.

---

### 4.14 `notification_logs`
Append-only delivery telemetry for hyperlocal alerts dispatched via FCM / Web Push.

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | **PK**, `DEFAULT gen_random_uuid()` |
| `alert_id` | `UUID` | **FK** → `community_alerts(id)` `ON DELETE RESTRICT`, `NOT NULL` |
| `merchant_id` | `UUID` | **FK** → `merchants(id)` `ON DELETE RESTRICT`, `NOT NULL` |
| `user_id` | `UUID` | **FK** → `users(id)` `ON DELETE RESTRICT`, `NOT NULL` |
| `device_id` | `UUID` | **FK** → `user_devices(id)` `ON DELETE SET NULL`, `NULL` |
| `channel` | `delivery_channel` | `NOT NULL` |
| `status` | `delivery_status` | `NOT NULL DEFAULT 'queued'` |
| `provider_message_id` | `VARCHAR(255)` | `NULL` (FCM message ID) |
| `error_code` | `VARCHAR(64)` | `NULL` |
| `sent_at` | `TIMESTAMPTZ` | `NULL` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

- **Indexes**: `idx_notification_logs_alert_status (alert_id, status)`, `idx_notification_logs_merchant_created (merchant_id, created_at DESC)`, `uq_notification_logs_alert_device (alert_id, device_id) WHERE device_id IS NOT NULL` (prevents duplicate alert delivery).
- **Tenant Isolation**: RLS enforced on `merchant_id` for merchant notification history views.

---

### 4.15 `audit_logs`
Tamper-evident, append-only security and compliance audit trail.

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | **PK**, `DEFAULT gen_random_uuid()` |
| `actor_user_id` | `UUID` | **FK** → `users(id)` `ON DELETE RESTRICT`, `NULL` (`NULL` for system/scheduled jobs) |
| `actor_role` | `VARCHAR(32)` | `NOT NULL` |
| `merchant_id` | `UUID` | **FK** → `merchants(id)` `ON DELETE RESTRICT`, `NULL` |
| `action` | `VARCHAR(80)` | `NOT NULL` (e.g., `evidence.signed_url.issued`, `incident.status.changed`, `alert.published`, `merchant.suspended`) |
| `resource_type` | `VARCHAR(64)` | `NOT NULL` |
| `resource_id` | `UUID` | `NULL` |
| `request_id` | `UUID` | `NOT NULL` (correlates with `X-Request-ID`) |
| `ip_address` | `INET` | `NULL` |
| `user_agent` | `VARCHAR(255)` | `NULL` |
| `metadata` | `JSONB` | `NOT NULL DEFAULT '{}'::jsonb` (sanitized diff; never stores tokens/PINs/OTPs) |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

- **Indexes**: `idx_audit_logs_created (created_at DESC)`, `idx_audit_logs_resource (resource_type, resource_id, created_at DESC)`, `idx_audit_logs_actor (actor_user_id, created_at DESC)`, `idx_audit_logs_action (action, created_at DESC)`.
- **Immutability**: `REVOKE UPDATE, DELETE ON audit_logs FROM upi_guard_app;`. Partitioned monthly by `created_at` once row volume exceeds 10M.

---

### 4.16 Supporting Operational Table: `user_devices`
Required by Notification Architecture to map active FCM tokens per user/platform without polluting `users`.

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | **PK**, `DEFAULT gen_random_uuid()` |
| `user_id` | `UUID` | **FK** → `users(id)` `ON DELETE CASCADE`, `NOT NULL` |
| `merchant_id` | `UUID` | **FK** → `merchants(id)` `ON DELETE CASCADE`, `NULL` |
| `fcm_token` | `VARCHAR(512)` | `NOT NULL UNIQUE` |
| `platform` | `VARCHAR(16)` | `NOT NULL CHECK (platform IN ('android', 'ios', 'web'))` |
| `app_version` | `VARCHAR(32)` | `NULL` |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` |
| `last_seen_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` |

---

## 5. Row-Level Security (RLS) Policy Pattern

Applied to `shops`, `merchant_locations`, `fraud_incidents`, `incident_evidence`, and `notification_logs`:

```sql
ALTER TABLE fraud_incidents ENABLE ROW LEVEL SECURITY;

CREATE POLICY merchant_tenant_isolation ON fraud_incidents
USING (
    current_setting('app.current_role', true) IN ('reviewer', 'admin', 'system')
    OR merchant_id = NULLIF(current_setting('app.current_merchant_id', true), '')::uuid
);
```

Every FastAPI database transaction sets `SET LOCAL app.current_role = :role;` and `SET LOCAL app.current_merchant_id = :merchant_id;` before executing queries.
