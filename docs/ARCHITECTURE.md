# UPI Guard 2.0 — System Architecture

## 1. Architectural Vision
UPI Guard 2.0 is designed as a **modular, service-oriented monorepo** supporting **Web (React/Vite)**, **Android & iOS (Flutter)**, a **Core Backend API (FastAPI + PostgreSQL/PostGIS)**, and an **isolated AI/ML Intelligence Service (Python + Scikit-learn/XGBoost/Sentence Transformers/Gemini API)**.

The architecture prioritizes:
- **Sub-second counter UX** for small Indian merchants on low-end Android devices and intermittent 4G networks.
- **Geospatial precision with privacy** using PostGIS (`GEOGRAPHY(Point, 4326)`) and blurred/zone-level public alert payloads.
- **Advisory-only AI with human-in-the-loop governance** to eliminate false accusations and comply with Indian digital privacy norms (DPDP Act readiness).
- **Strict service boundaries** so web, mobile, API, and ML teams can evolve and scale independently.

---

## 2. High-Level System Diagram

```mermaid
flowchart TB
    subgraph Clients["Client Applications"]
        WEB["Web App (apps/web)<br/>React + TS + Vite + Tailwind"]
        MOB["Mobile App (apps/mobile)<br/>Flutter + Dart (Android & iOS)"]
    end

    subgraph IdentityAndEdge["Managed Cloud Services"]
        FAUTH["Firebase Authentication<br/>(Phone OTP / Google / Email)"]
        FCM["Firebase Cloud Messaging<br/>(Android / iOS / Web Push)"]
        SUPA["Supabase Storage<br/>(Private Evidence Buckets)"]
    end

    subgraph Backend["Backend Services (Dockerized)"]
        API["Core API (services/api)<br/>FastAPI + Pydantic v2 + Async SQLAlchemy"]
        INTEL["Intelligence Service (services/intelligence)<br/>FastAPI Internal + Gemini + ML Models"]
    end

    subgraph Data["Persistence Layer"]
        PG[("PostgreSQL 16 + PostGIS<br/>Merchants, Incidents, Zones, Audit Logs")]
    end

    subgraph ExternalAI["External AI"]
        GEMINI["Google Gemini API<br/>(Multimodal Screenshot Triage)"]
    end

    WEB -->|HTTPS + Firebase JWT| API
    MOB -->|HTTPS + Firebase JWT| API
    WEB -->|Auth| FAUTH
    MOB -->|Auth| FAUTH
    WEB -->|Signed Upload/Download URL| SUPA
    MOB -->|Signed Upload/Download URL| SUPA

    API -->|Verify JWT| FAUTH
    API -->|Mint Signed URLs| SUPA
    API -->|Send Hyperlocal Alerts| FCM
    FCM -->|Push Notifications| MOB
    FCM -->|Web Push| WEB

    API -->|Async SQL + Spatial Queries| PG
    API -->|Internal HTTPS + Shared Token| INTEL
    INTEL -->|Structured Vision Triage| GEMINI
```

---

## 3. Domain & Service Boundaries

| Module | Owner / Stack | Authoritative Responsibilities | Forbidden Responsibilities |
| :--- | :--- | :--- | :--- |
| **`apps/web`** | React, TypeScript, Vite, Tailwind | Merchant web dashboard, PostGIS-backed fraud map, report wizard, admin review console, EN/TA i18n. | Direct DB access, Gemini API calls, authoritative trust/risk math. |
| **`apps/mobile`** | Flutter, Dart (Android & iOS) | Counter-side reporting, camera capture, offline SQLite/Hive queue, FCM alert reception & audio chimes, UTR format pre-check. | Direct DB access, embedding Firebase Admin or Supabase service-role secrets. |
| **`services/api`** | Python, FastAPI, Pydantic, SQLAlchemy, Alembic | AuthN/AuthZ (Firebase JWT + RBAC), CRUD for merchants/incidents/corroborations/alerts, PostGIS spatial queries, Supabase signed URL minting, FCM dispatch, immutable audit logging. | Heavy ML inference/model loading in API workers, unvalidated client-provided trust scores. |
| **`services/intelligence`** | Python, FastAPI (internal), Gemini API, Scikit-learn, XGBoost, Sentence Transformers | Multimodal screenshot tampering & credential-exposure triage, tabular risk scoring, bilingual semantic duplicate/cluster detection, model versioning. | Direct public internet exposure, mutating primary transactional tables directly. |
| **`infrastructure`** | Docker, Compose, PostGIS, Firebase/Supabase config | Reproducible local stack, container hardening, DB extensions (`postgis`, `pg_trgm`), bucket/retention policies. | Storing plaintext production secrets in Git. |

---

## 4. Data & Geospatial Architecture (PostgreSQL + PostGIS)

### Core Relational & Spatial Entities
1. **`merchants`**: Linked 1:1 to `firebase_uid`; stores shop profile, category, verification badge, trust standing, alert radius (`1 | 2 | 5` km), language preference, anonymous-zone flag, and `shop_location GEOGRAPHY(Point, 4326)` indexed with `GIST`.
2. **`merchant_devices`**: Stores FCM registration tokens, platform (`android | ios | web`), app version, and last-seen timestamp for targeted alert fan-out.
3. **`fraud_incidents`**: Stores incident category, scam technique, reported amount (in paise / integer INR to avoid float drift), sanitized narrative, `incident_location GEOGRAPHY(Point, 4326)` (`GIST` index), `zone_code`, verification status (`under_review | verified | elevated_risk | low_confidence | unsubstantiated | flagged`), and corroboration counter.
4. **`incident_evidence`**: Metadata referencing Supabase Storage object keys (`bucket`, `object_path`, `mime_type`, `sha256_hash`, `size_bytes`, `sensitive_data_flagged`), never raw base64 blobs in Postgres.
5. **`incident_ai_analyses`**: Versioned advisory outputs from `services/intelligence` (`model_name`, `model_version`, `tampering_cues_en`, `tampering_cues_ta`, `sensitive_data_detected`, `confidence_level`, `risk_score`, `cluster_id`).
6. **`incident_corroborations`**: Unique `(incident_id, merchant_id)` records preventing duplicate voting/gaming of trust scores.
7. **`hyperlocal_alerts`**: Broadcast records with `center_point GEOGRAPHY(Point, 4326)`, `radius_meters`, severity, delivery counts, and expiry timestamp.
8. **`audit_logs`**: Append-only moderation & export trail (status transitions, admin actions, police report exports).

### Key PostGIS Query Patterns
- **Nearby Merchant Fan-Out**: `ST_DWithin(m.shop_location, i.incident_location, LEAST(m.alert_radius_m, alert.radius_m))` backed by `GIST` indexes.
- **Spatial-Temporal Duplicate Window**: Candidate retrieval within `500m–2000m` and `24–72h` before passing candidates to `services/intelligence` for semantic similarity scoring.
- **Privacy Fuzzing**: When `share_anonymous_zone = true`, API responses expose only zone centroids or coarse grid cells (e.g., 500m snapped coordinates), never exact shop lat/lng.

---

## 5. AI / ML Intelligence Architecture (`services/intelligence`)

To avoid premature complexity, AI/ML capabilities are introduced in **justified, gated stages**:

1. **Stage A — Multimodal Evidence Triage (Gemini API — Day 1)**:
   - Triggered via `services/api` after an evidence object is uploaded to Supabase Storage.
   - Fetches image via short-lived signed URL (strict size/MIME validation).
   - Enforces structured JSON output: `suggested_incident_type`, `suggested_technique`, `confidence_level`, `tampering_cues` (EN & TA), `sensitive_data_detected` (PIN/OTP/CVV/card), and advisory summary.
   - If `sensitive_data_detected = true`, `services/api` immediately quarantines/flags the image and notifies the merchant to redact/re-upload.
2. **Stage B — Explainable Tabular Risk & Trust Scoring (Scikit-learn → XGBoost when justified)**:
   - Start with deterministic rule-based + calibrated Logistic Regression / Random Forest (`scikit-learn`) once labeled moderation outcomes exist.
   - Graduate to **XGBoost** only when dataset size (>5,000 labeled incidents), non-linear feature interactions (time-of-day × zone velocity × corroboration decay × evidence signals), and offline AUC/calibration benchmarks demonstrably outperform simpler models.
3. **Stage C — Semantic Duplicate & Modus-Operandi Clustering (Sentence Transformers when justified)**:
   - Start with PostGIS spatial-temporal windowing + PostgreSQL `pg_trgm` / TF-IDF lexical matching.
   - Introduce multilingual **Sentence Transformers** (e.g., `paraphrase-multilingual-MiniLM-L12-v2` supporting English + Tamil) only when cross-lingual narrative clustering shows measurable precision/recall gains over lexical + spatial matching.

---

## 6. Security, Privacy & Cross-Platform Design

- **Authentication**: Firebase Auth issues short-lived JWTs; `services/api` verifies signature, expiry, and revocation on every protected endpoint. Role claims (`merchant`, `reviewer`, `admin`) are enforced server-side.
- **Media Upload Security**: Clients request a pre-signed upload URL from `services/api` (validating MIME type and max size ≤ 5 MB) and upload directly to a **private** Supabase Storage bucket. No public buckets for evidence.
- **Internal Service Isolation**: `services/intelligence` binds to private internal networking and requires a rotated `X-Internal-Service-Token` (or mTLS in production).
- **Android, iOS & Web Parity**:
  - Single versioned OpenAPI 3.1 contract (`/api/v1`) generates TypeScript types (`apps/web`) and Dart DTOs (`apps/mobile`).
  - FCM payloads carry data-only + localized notification keys so Android notification channels, iOS APNs alerts, and Web Push all render consistently in EN/TA.
  - Offline-first reporting queue on Flutter (and PWA web) uses client-generated `idempotency_key` UUIDs so retries on flaky mobile networks never create duplicate incidents.

---

## 7. Key Technical Risks & Mitigations

| Risk | Severity | Mitigation |
| :--- | :--- | :--- |
| **Sensitive Credential Exposure in Screenshots** (merchants accidentally upload UPI PIN/OTP/bank SMS) | Critical | Mandatory Gemini credential-exposure screen + client-side pre-upload warning + immediate quarantine/deletion workflow for flagged evidence. |
| **False Accusations / Defamation & Coordinated Brigading** | Critical | Strictly advisory labels; zero customer names/phone numbers published in hyperlocal alerts; unique `(incident_id, merchant_id)` corroborations; trust-weighted scoring + human reviewer gate before high-severity broadcasts. |
| **Cold-Start ML Over-Engineering** (XGBoost / Transformers without labeled data) | High | Feature-flagged intelligence pipelines; start with deterministic rules + Gemini triage; require offline benchmark gates before enabling ML models. |
| **Gemini API Latency, Quota Exhaustion, or Hallucinated Output** | High | Decoupled async triage (report submission never blocks on Gemini); strict Pydantic schema validation; circuit breaker with graceful fallback to manual review queue. |
| **Low-Connectivity / Low-End Android Devices in Tier 2/3 India** | High | Client-side image compression before upload, idempotent offline queue in Flutter, lightweight JSON payloads, and localized static strings bundled in app. |
| **PostGIS & FCM Fan-Out Bottlenecks During Scam Waves** | Medium | `GIST` spatial indexes, topic/geohash batching for FCM multicast (500 tokens/batch), and background worker queue (e.g., Celery/ARQ/Redis introduced when traffic warrants). |
| **Data Privacy & DPDP Act Compliance** | High | Data minimization, short-lived signed URLs, configurable evidence retention TTL, explicit consent logs, and zone-level location fuzzing. |
