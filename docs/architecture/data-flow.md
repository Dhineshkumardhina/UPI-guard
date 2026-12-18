# UPI Guard 2.0 — End-to-End Data Flows

**Version**: 2.0-arch-draft  
**Scope**: Runtime data flows across `apps/web`, `apps/mobile`, `services/api`, `services/intelligence`, PostgreSQL/PostGIS, Supabase Storage, Firebase Auth, FCM, and Gemini API.

---

## 1. Incident Reporting & Zero-Proxy Evidence Upload Flow

Merchants at a busy shop counter must never be blocked waiting for AI analysis or large file proxying.

```mermaid
sequenceDiagram
    autonumber
    actor Merchant as Merchant (Web / Flutter)
    participant API as Core API (services/api)
    participant PG as PostgreSQL + PostGIS
    participant SUPA as Supabase Storage (Private)
    participant WORKER as Async Worker

    Merchant->>API: POST /api/v1/incidents<br/>(Firebase JWT + Idempotency-Key)
    API->>API: Verify JWT, RBAC, Pydantic validation,<br/>HMAC-SHA256(UTR), snap fuzzed_location
    API->>PG: INSERT fraud_incidents (status='submitted') + RLS check
    PG-->>API: Incident UUID
    API-->>Merchant: 201 Created { incident_id, status: "submitted" }

    opt Screenshot Evidence Attached
        Merchant->>API: POST /api/v1/incidents/{id}/evidence/upload-url<br/>(mime_type, size_bytes, sha256_hash)
        API->>PG: INSERT incident_evidence (status='pending_upload')
        API->>SUPA: Request 5-min signed PUT URL
        SUPA-->>API: Signed PUT URL
        API-->>Merchant: 200 OK { evidence_id, upload_url }
        Merchant->>SUPA: HTTP PUT image binary directly
        SUPA-->>Merchant: 200 OK
        Merchant->>API: POST /api/v1/incidents/{id}/evidence/{eid}/complete
        API->>PG: UPDATE incident_evidence SET status='uploaded'
        API->>WORKER: Enqueue intelligence_pipeline(incident_id, evidence_id)
        API-->>Merchant: 202 Accepted
    end
```

---

## 2. Four-Engine Intelligence Pipeline (Async Orchestration)

Triggered asynchronously after incident creation and/or evidence upload completion.

```mermaid
sequenceDiagram
    autonumber
    participant WORKER as Async Worker (services/api)
    participant PG as PostgreSQL + PostGIS
    participant SUPA as Supabase Storage
    participant INTEL as Intelligence Service (services/intelligence)
    participant GEM as Google Gemini API

    Note over WORKER,GEM: Engine A — Behaviour Intelligence Engine
    WORKER->>SUPA: Mint 2-min internal signed GET URL (if evidence present)
    WORKER->>INTEL: POST /internal/v1/behaviour/analyze (X-Internal-Service-Token)
    INTEL->>SUPA: Fetch image & verify magic bytes
    INTEL->>GEM: Structured multimodal triage (EN + TA cues, PIN/OTP check)
    GEM-->>INTEL: Strict JSON advisory response
    INTEL-->>WORKER: BehaviourAnalysisResult
    WORKER->>PG: INSERT incident_analysis
    alt sensitive_data_detected == true
        WORKER->>PG: UPDATE incident_evidence SET status='quarantined_pii',<br/>retention_expires_at = now() + 24h
        WORKER->>PG: INSERT audit_logs (action='evidence.quarantined_pii')
    else clean
        WORKER->>PG: UPDATE incident_evidence SET status='clean'
    end

    Note over WORKER,INTEL: Engine B — Geospatial Fraud Correlation Engine
    WORKER->>PG: PostGIS ST_DWithin(incident_location, 2000m) + 72h window
    PG-->>WORKER: Spatial-temporal candidate incidents
    WORKER->>INTEL: POST /internal/v1/geospatial/correlate
    INTEL-->>WORKER: Cluster assignment + similarity_score + match_reasons
    WORKER->>PG: UPSERT incident_clusters + INSERT cluster_members

    Note over WORKER,INTEL: Engine C — Trust & Verification Engine
    WORKER->>PG: Fetch reporter trust stats + corroboration count + cluster size
    WORKER->>INTEL: POST /internal/v1/trust/evaluate
    INTEL-->>WORKER: confidence_score, confidence_band, contributing_factors
    WORKER->>PG: UPSERT report_confidence; UPDATE fraud_incidents SET status='under_review'

    Note over WORKER,INTEL: Engine D — Predictive Alert Engine
    WORKER->>INTEL: POST /internal/v1/predictive/evaluate-cluster
    alt Surge Threshold Met
        INTEL-->>WORKER: AlertDraft (severity, radius_m, EN/TA copy)
        WORKER->>PG: INSERT community_alerts (status='draft')
    end
```

---

## 3. Human Verification & Hyperlocal FCM Alert Fan-Out

```mermaid
sequenceDiagram
    autonumber
    actor Reviewer as Reviewer / Admin (Web /admin)
    participant API as Core API (services/api)
    participant PG as PostgreSQL + PostGIS
    participant WORKER as Async Worker
    participant FCM as Firebase Cloud Messaging
    actor Nearby as Nearby Merchants (Flutter / Web)

    Reviewer->>API: GET /api/v1/trust/review-queue
    API->>PG: Query under_review incidents joined with report_confidence
    API-->>Reviewer: Prioritized queue

    Reviewer->>API: GET /api/v1/incidents/{id}/evidence/{eid}/view-url
    API->>PG: INSERT audit_logs (action='evidence.signed_url.issued')
    API-->>Reviewer: 2-min signed GET URL (blocked if quarantined_pii)

    Reviewer->>API: POST /api/v1/trust/incidents/{id}/reviews (decision='verify')
    API->>PG: INSERT verification_reviews + UPDATE fraud_incidents (status='verified')<br/>+ UPDATE merchants trust stats + INSERT audit_logs

    Reviewer->>API: POST /api/v1/alerts/{alert_id}/publish
    API->>PG: UPDATE community_alerts SET status='published', published_at=now()<br/>+ INSERT audit_logs
    API->>WORKER: Enqueue alert_fanout(alert_id)
    API-->>Reviewer: 200 OK

    WORKER->>PG: PostGIS ST_DWithin(ml.exact_location, alert.center_point,<br/>LEAST(s.alert_radius_m, alert.radius_m)) JOIN user_devices
    PG-->>WORKER: Eligible active FCM tokens + preferred_language
    loop Batches of <= 500 tokens
        WORKER->>FCM: Send localized multicast push (EN / TA)
        FCM-->>WORKER: Per-token message IDs / error codes
        WORKER->>PG: INSERT notification_logs (status, provider_message_id)
        opt Invalid / Unregistered Token
            WORKER->>PG: UPDATE user_devices SET is_active=false
        end
    end
    FCM-->>Nearby: High-priority counter alert notification + chime
```

---

## 4. Offline-First Mobile Reporting & Idempotent Sync Flow

```mermaid
sequenceDiagram
    autonumber
    actor Merchant as Merchant (Flutter Mobile)
    participant SQLite as Local Drift/SQLite Queue
    participant Sync as Background Sync Worker
    participant API as Core API (services/api)
    participant PG as PostgreSQL

    Merchant->>SQLite: Submit report while offline<br/>(generates UUIDv4 idempotency_key + compresses photo)
    SQLite-->>Merchant: Saved locally ("Queued — will sync automatically")

    Note over Sync,API: Connectivity restored (WorkManager / BGTaskScheduler)
    Sync->>API: POST /api/v1/incidents (Idempotency-Key: <uuid>)
    alt First Attempt Succeeds
        API->>PG: INSERT fraud_incidents (UNIQUE merchant_id, idempotency_key)
        API-->>Sync: 201 Created { incident_id }
    else Network Drops After Commit -> Retry
        Sync->>API: POST /api/v1/incidents (same Idempotency-Key)
        API->>PG: Unique key lookup returns existing incident
        API-->>Sync: 200 OK { incident_id } (zero duplicate created)
    end
    Sync->>API: Request signed upload URL -> PUT image -> Complete
    Sync->>SQLite: Mark queued item synced & clean local temp image
```

---

## 5. Cross-Tenant Privacy Boundary Summary

| Data Flow | Coordinates Exposed | Merchant Identity Exposed | Evidence URL Exposed |
| :--- | :--- | :--- | :--- |
| Own merchant incident detail | `exact_location` (own shop) | Own merchant only | Short-lived signed GET (if clean) |
| Nearby merchant feed / map | `fuzzed_location` (~500m snapped) + `zone_code` | **None** | **None** |
| Published `community_alerts` | Cluster centroid + `radius_meters` + `zone_code` | **None** | **None** |
| Reviewer / Admin moderation | `exact_location` + `zone_code` | Visible for trust review (audited) | 2-min signed GET (audited; blocked if `quarantined_pii`) |
| District analytics | Aggregated `district` / `zone_code` (k ≥ 5) | **None** | **None** |
