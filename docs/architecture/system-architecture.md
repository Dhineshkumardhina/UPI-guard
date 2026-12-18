# UPI Guard 2.0 — System Architecture Specification

**Version**: 2.0-arch-draft  
**Status**: Pending Architectural Review  
**Scope**: Complete technical architecture across Web, Mobile (Android/iOS), Core Backend, Intelligence Engines, Database, Authentication, Notifications, and File Storage.

---

## 1. Architectural Overview & Core Principles

UPI Guard 2.0 is a **collaborative hyperlocal fraud intelligence platform** designed for Indian small merchants. It operates as a modular, distributed system with strict separation between:
1. **Client Applications** (`apps/web`, `apps/mobile`) — untrusted edge clients.
2. **Core Transactional & Geospatial API** (`services/api`) — authoritative system of record, access control boundary, and orchestrator.
3. **Fraud Intelligence Service** (`services/intelligence`) — isolated internal AI/ML & correlation engine.
4. **Managed Infrastructure & Persistence** — PostgreSQL + PostGIS, Firebase Authentication, Firebase Cloud Messaging (FCM), and Supabase Storage.

### Non-Negotiable Architectural Principles
- **Advisory AI + Human-in-the-Loop**: Intelligence engines produce explainable scores, tampering cues, and alert drafts. High-impact actions (verified status, severe wide-radius broadcasts, merchant suspension) require human review or strict multi-merchant corroboration thresholds.
- **Zero-Trust Edge**: Clients never access PostgreSQL, `services/intelligence`, Gemini API, or private Supabase Storage buckets directly.
- **Privacy by Default**: Merchant PII and exact shop coordinates are isolated per tenant; community feeds and alerts expose only anonymized, zone-fuzzed geospatial intelligence.
- **Idempotency & Offline Resilience**: All write operations from mobile/web counters (especially incident reporting and evidence registration) require client-generated `Idempotency-Key` headers to survive flaky mobile networks.

---

## 2. High-Level System Topology

```mermaid
flowchart TB
    subgraph Edge["Client Layer (Untrusted Edge)"]
        MW["Merchant Web App<br/>(apps/web — React/TS/Vite/Tailwind)"]
        AD["Admin Dashboard<br/>(apps/web /admin — RBAC-gated)"]
        MF["Merchant Mobile App<br/>(apps/mobile — Flutter Android/iOS)"]
    end

    subgraph CloudEdge["Identity, Push & Object Storage"]
        FA["Firebase Authentication<br/>(Phone OTP, Email/Password, MFA for Admin)"]
        FCM["Firebase Cloud Messaging<br/>(Android Channels, iOS APNs, Web Push)"]
        SS["Supabase Storage<br/>(Private Buckets + Signed URLs)"]
    end

    subgraph Core["Private Backend Network (Docker / Container Runtime)"]
        GW["API Gateway / Reverse Proxy<br/>(TLS, Rate Limiting, Request ID)"]
        API["Core API Service (services/api)<br/>FastAPI + Pydantic v2 + Async SQLAlchemy"]
        WORKER["Background Task Runner<br/>(Async Triage, Correlation & FCM Fan-Out)"]
        INTEL["Intelligence Service (services/intelligence)<br/>Internal FastAPI + 4 Intelligence Engines"]
    end

    subgraph Data["Persistence & External AI"]
        PG[("PostgreSQL 16 + PostGIS<br/>Transactional + Spatial GIST + RLS")]
        REDIS[("Redis (Optional/Phase 2+)<br/>Rate Limit Counters & Task Queue")]
        GEM["Google Gemini API<br/>(Multimodal Screenshot Triage)"]
    end

    MW & AD & MF -->|HTTPS + Firebase ID Token| GW
    MW & AD & MF -->|Auth Flow| FA
    MW & AD & MF -->|Direct PUT/GET via Short-Lived Signed URL| SS

    GW --> API
    API -->|Verify JWT & Claims| FA
    API -->|Mint Signed URLs / Quarantine Objects| SS
    API -->|Async SQL + PostGIS + RLS| PG
    API -->|Rate Limits / Enqueue Jobs| REDIS
    API -->|Internal HTTPS + Service Token| INTEL

    WORKER -->|Consume Jobs| REDIS
    WORKER -->|Invoke Engines| INTEL
    WORKER -->|Persist Results| PG
    WORKER -->|Multicast Push| FCM
    FCM --> MF & MW

    INTEL -->|Structured Vision Triage| GEM
```

---

## 3. Application Architecture

### 3.1 Merchant Web Application (`apps/web`)
- **Stack**: React 19, TypeScript (strict), Vite, Tailwind CSS, TanStack Query, React Router, MapLibre GL (or Leaflet) for PostGIS GeoJSON layers.
- **Responsibilities**:
  - Merchant onboarding, shop profile & alert radius (`1 km`, `2 km`, `5 km`) configuration.
  - Incident submission wizard with client-side image compression, UTR format pre-check, and direct-to-Supabase signed URL upload.
  - Real-time hyperlocal fraud intelligence map (rendered from anonymized GeoJSON clusters/heatmaps).
  - Incident history, corroboration actions, and EN/TA bilingual UI.
- **State Boundary**: Server state managed exclusively via TanStack Query against `services/api` (`/api/v1`); zero local business logic for trust scores or risk classification.

### 3.2 Merchant Flutter Application (`apps/mobile` — Android & iOS)
- **Stack**: Flutter, Dart (sound null-safety), Riverpod (state management), Dio (HTTP + Firebase token interceptor + retry), Drift/SQLite (offline queue).
- **Platform Capabilities**:
  - **Android**: High-priority FCM notification channels (distinct audio chime for severe counter alerts), scoped storage camera/gallery capture, WorkManager background sync.
  - **iOS**: APNs push entitlement, critical/time-sensitive alert handling, `NSPhotoLibraryUsageDescription` / `NSCameraUsageDescription`, BGTaskScheduler sync.
- **Offline-First Counter Flow**: Reports created while offline are persisted in encrypted local SQLite with a UUIDv4 `idempotency_key` and compressed evidence image path; background sync replays them safely upon connectivity restoration.

### 3.3 Administrator Dashboard (`apps/web` — `/admin/*` RBAC Module)
- **Architectural Placement**: Hosted within `apps/web` as a lazy-loaded, code-split route bundle (`/admin/*`) guarded by server-verified `reviewer` / `admin` role claims (with separate MFA enforcement in Firebase Auth).
  - *Rationale*: Shares the design system, OpenAPI TypeScript SDK, map visualization components, and bilingual tooling without duplicating build/deploy pipelines, while lazy code-splitting ensures admin code is never downloaded by merchant browsers.
- **Capabilities**:
  - Verification review queue prioritized by `report_confidence` and `incident_clusters` velocity.
  - Side-by-side evidence viewer (short-lived signed GET URLs, watermarked/non-cacheable) + AI tampering cues + sensitive-data quarantine controls.
  - Community alert drafting/publishing, merchant trust & suspension management, analytics dashboards, and immutable `audit_logs` search/export.

---

## 4. Backend Architecture (`services/api`)

- **Runtime**: Python 3.12+, FastAPI, Uvicorn/Gunicorn workers, Pydantic v2, SQLAlchemy 2.0 (async) + `asyncpg` + GeoAlchemy2 + Alembic.
- **Layered Modular Monolith Inside `services/api`**:
  1. **API / Transport Layer (`app/api/v1/`)**: Versioned REST routers, Pydantic request/response schemas, dependency-injected AuthN/AuthZ and `TenantContext`, rate-limit decorators.
  2. **Domain Service Layer (`app/services/`)**:
     - `auth_service`: User provisioning, Firebase claim sync, role enforcement.
     - `merchant_service`: Merchant, shop, and PostGIS `merchant_locations` lifecycle.
     - `incident_service`: Idempotent incident intake, state machine transitions, corroboration recording.
     - `evidence_service`: Signed URL minting, SHA-256 verification, PII quarantine & retention cleanup.
     - `correlation_service`: PostGIS spatial-temporal candidate retrieval & cluster persistence.
     - `trust_service`: Orchestrates `report_confidence` updates and `verification_reviews` workflow.
     - `alert_service`: `community_alerts` lifecycle and FCM fan-out orchestration.
     - `analytics_service`: Aggregated district/zone/category metrics (read-only projections).
     - `audit_service`: Append-only `audit_logs` writer (mandatory on all state mutations and sensitive reads).
  3. **Integration Clients (`app/clients/`)**: Typed async `httpx` client for `services/intelligence`, Firebase Admin SDK wrapper, Supabase Storage REST client.
  4. **Persistence Layer (`app/db/`)**: Async SQLAlchemy ORM models, PostGIS spatial queries, PostgreSQL RLS session setter (`SET LOCAL app.current_merchant_id = ...`).
- **Async Job Execution**:
  - Incident submission returns `202 Accepted` / `201 Created` immediately after PostgreSQL commit so the merchant counter is never blocked by Gemini API or ML latency.
  - Post-commit hooks enqueue background jobs (in-process `BackgroundTasks` in early Phase 1 → Redis-backed ARQ/Celery worker in Phase 2+) for: (a) Evidence Triage, (b) Geospatial Correlation, (c) Confidence Scoring, and (d) Predictive Alert Evaluation & FCM Fan-Out.

---

## 5. AI & Intelligence Service Architecture (`services/intelligence`)

`services/intelligence` is a dedicated, **internally networked** Python FastAPI service exposing `/internal/v1/*` endpoints authenticated via `X-Internal-Service-Token` (or mTLS). It houses the **4 Core Intelligence Engines** as independent, versioned Python packages:

### Engine A — Behaviour Intelligence Engine (`engines/behaviour/`)
- **Inputs**: Incident metadata (amount, timestamp, category, UTR pattern, merchant narrative in EN/TA) + optional short-lived signed URL to evidence screenshot.
- **Processing**:
  1. **Multimodal Vision Triage (Gemini API)**: Structured JSON schema extraction yielding `suggested_category`, `scam_technique`, `tampering_cues` (EN & TA), `sensitive_data_detected` (UPI PIN, OTP, CVV, card number), and advisory summary.
  2. **Behavioural Feature Extraction**: Computes deterministic behavioral signals (rushed-exit time window, round-amount anomaly, UTR syntax/prefix validity, repeat technique indicators).
  3. **Semantic Narrative Embedding (Gated — Sentence Transformers)**: When enabled (`ENABLE_EMBEDDING_CLUSTERING=true`), generates normalized multilingual embeddings (`paraphrase-multilingual-MiniLM-L12-v2`) for EN/TA narrative similarity.
- **Outputs**: Written by `services/api` into `incident_analysis`.

### Engine B — Geospatial Fraud Correlation Engine (`engines/geospatial/`)
- **Inputs**: Newly reported incident + PostGIS spatial-temporal candidate set retrieved by `services/api` (incidents within configurable radius `R` e.g. 2 km and window `T` e.g. 72 hours).
- **Processing**:
  1. Evaluates spatial proximity (haversine/PostGIS distance), temporal decay, technique/category match, amount-band similarity, and (when enabled) narrative cosine similarity.
  2. Assigns the incident to an existing `incident_clusters` record or proposes a new cluster with computed centroid, radius, and velocity score.
- **Outputs**: Cluster assignment & similarity weights persisted into `incident_clusters` and `cluster_members`.

### Engine C — Trust and Verification Engine (`engines/trust/`)
- **Inputs**: Incident attributes, `incident_analysis` signals, `cluster_members` convergence count, distinct corroborating merchants, and reporter historical accuracy (verified vs. unsubstantiated ratio).
- **Processing**:
  1. **Phase 2 Baseline**: Transparent, calibrated rule-based + Scikit-learn logistic/tree scorer producing `confidence_score` (0–100), `confidence_band` (`low | medium | high`), and human-readable `contributing_factors` JSON.
  2. **Phase 5 Upgrade (Gated — XGBoost)**: Enabled only when labeled `verification_reviews` exceed statistical threshold (>5,000 labeled outcomes) and offline cross-validation beats baseline calibration (Brier score & PR-AUC).
- **Outputs**: Persisted into `report_confidence`; triggers priority routing into `verification_reviews`.

### Engine D — Predictive Alert Engine (`engines/predictive/`)
- **Inputs**: Active `incident_clusters`, zone-level baseline incident rates, time-of-day/day-of-week patterns, and verified `report_confidence` thresholds.
- **Processing**:
  1. Detects statistically significant local surge anomalies (e.g., ≥3 independent high-confidence reports of the same technique within 2 km in <6 hours).
  2. Computes optimal alert radius (`1 km`, `2 km`, or `5 km`), severity (`advisory | elevated | severe`), and bilingual EN/TA alert copy.
  3. **Governance Gate**:
     - `advisory` / `elevated` alerts can be drafted for 1-click reviewer approval (or auto-published only when corroborated by N≥3 verified merchants, configurable by admin policy).
     - `severe` alerts always require `reviewer`/`admin` sign-off unless an explicit emergency rule is enabled.
- **Outputs**: Creates `community_alerts` drafts/publications and triggers FCM fan-out via `services/api`.

---

## 6. Database Architecture (PostgreSQL 16 + PostGIS)

- **Engine**: PostgreSQL 16 with extensions `postgis`, `pgcrypto` (UUID generation), and `pg_trgm` (trigram text search).
- **Spatial Standard**: All geographic coordinates stored as `GEOGRAPHY(Point, 4326)` (WGS84 meters-accurate ellipsoidal calculations) and `GEOGRAPHY(Polygon, 4326)` for alert zones, indexed with `GIST`.
- **Multi-Tenant Isolation**:
  - Logical tenant boundary = `merchants.id`.
  - Application-enforced `merchant_id` scoping **plus** PostgreSQL Row-Level Security (RLS) defense-in-depth on merchant-owned tables.
- **Lifecycle & Auditability**:
  - Soft deletes (`deleted_at TIMESTAMPTZ`) on mutable domain entities (`users`, `merchants`, `shops`, `merchant_locations`, `fraud_incidents`, `incident_evidence`).
  - Strictly append-only (`NO UPDATE`, `NO DELETE` grants for app role) on `audit_logs` and `notification_logs`.
- Full schema specification in [database-design.md](./database-design.md).

---

## 7. Authentication & Authorization Architecture

- **Identity Provider**: Firebase Authentication.
  - Merchants: Phone OTP (primary for Indian small merchants) or Google Sign-In.
  - Reviewers / Admins: Email + Password with mandatory TOTP/SMS MFA.
- **Token Flow**:
  1. Client authenticates with Firebase Auth and obtains a short-lived Firebase ID Token (JWT, 1-hour TTL).
  2. Client sends `Authorization: Bearer <id_token>` on every API request.
  3. `services/api` verifies signature, issuer, audience, expiry, and revocation (`check_revoked=True` on sensitive admin endpoints) via Firebase Admin SDK.
  4. `services/api` resolves `firebase_uid` → `users` row (cached briefly in memory/Redis with invalidation on role/status change) and binds `UserContext(user_id, role, merchant_id, shop_ids)` to the request.
- **Authorization**: Server-side RBAC + resource ownership + PostgreSQL RLS. Custom Firebase claims are treated as convenience hints for UI routing only; **PostgreSQL `users.role` and `users.status` are authoritative**.

---

## 8. Notification Architecture (FCM + Web Push)

- **Device Registration**: Flutter (Android/iOS) and Web PWA register FCM tokens via `POST /api/v1/auth/devices` stored in `user_devices` (mapped to `user_id`, `merchant_id`, `platform`, `locale`, `is_active`).
- **Hyperlocal Fan-Out Flow**:
  1. A `community_alerts` record transitions to `published`.
  2. `services/api` executes a PostGIS query joining `merchant_locations` (`ST_DWithin(ml.location, alert.center_point, LEAST(ml.alert_radius_m, alert.radius_m))`) with active `user_devices` respecting each merchant's notification preferences.
  3. Background worker batches tokens into FCM multicast chunks (≤500 tokens/call) with localized EN/TA payloads and Android channel ID / iOS APNs sound metadata.
  4. Per-recipient delivery status (`queued | sent | delivered | failed | invalid_token`) is written to `notification_logs`. Invalid/unregistered FCM tokens are automatically deactivated.
- **Fallback**: In-app polling/SSE feed (`GET /api/v1/alerts/nearby`) ensures merchants who denied push permissions still see active alerts when opening the app.

---

## 9. File Storage Architecture (Supabase Storage)

- **Bucket Topology**:
  - `incident-evidence` (**Private** bucket): Stores uploaded UPI payment screenshots and counter photos. Path convention: `{merchant_id}/{incident_id}/{evidence_id}.{ext}`.
  - `compliance-exports` (**Private** bucket, short TTL): Stores generated police/cybercrime summary PDFs.
- **Zero-Proxy Upload Pattern**:
  1. Client requests upload slot via `POST /api/v1/incidents/{incident_id}/evidence/upload-url` specifying `mime_type` (`image/png | image/jpeg | image/webp`), `size_bytes` (≤ 5 MB), and `sha256_hash`.
  2. `services/api` validates ownership, quota, and MIME type, inserts an `incident_evidence` row (`status='pending_upload'`), and returns a **5-minute signed PUT URL** from Supabase Storage.
  3. Client uploads binary directly to Supabase Storage (avoiding large binary buffering in FastAPI).
  4. Client calls `POST /api/v1/incidents/{incident_id}/evidence/{evidence_id}/complete`; `services/api` verifies object existence/size and enqueues Engine A (Behaviour Intelligence) triage.
- **Secure Viewing & Quarantine**:
  - Reviewers and owning merchants receive **2-minute signed GET URLs** (every issuance logged in `audit_logs`).
  - If Engine A flags `sensitive_data_detected = true` (UPI PIN/OTP/CVV visible), `services/api` marks `incident_evidence.status = 'quarantined_pii'`, blocks reviewer preview by default, and notifies the merchant to redact and re-upload (or auto-purges after 24 hours).
