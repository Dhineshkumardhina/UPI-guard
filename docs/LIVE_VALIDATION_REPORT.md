# UPI Guard 2.0 — Live Local Stack & Browser Validation Report

- **Branch**: `chore/v2-monorepo-foundation`
- **Validation Date**: 2026-12-19
- **Demo Readiness Verdict**: **BLOCKED (Not Certified Demo-Ready Until Real-Browser Walkthrough Completes)** — All 4 local stack services started and verified healthy against real PostgreSQL 16 + PostGIS 3.4, **but** the live Chrome browser walkthrough (Merchant, Admin, and Responsive viewports) was **BLOCKED** because Chrome remote debugging (`DevToolsActivePort`) is not enabled on this Windows host.

---

## 1. Local Services Started & Health Verification (Step 2)

| Service | Endpoint / Container | Status | Verified Evidence |
|---|---|---|---|
| **PostgreSQL 16 + PostGIS 3.4** | `upi-guard-postgis` (`localhost:5433`) | **PASS** | `Up (healthy)`, `PostGIS 3.4.3`, all 16 application tables + `alembic_version` verified via `psql` |
| **Database Migrations (Alembic)** | `services/api` | **PASS** | `alembic upgrade head` & `alembic current` → `0001_initial_schema (head)` |
| **FastAPI Core API** | `http://127.0.0.1:8000/api/v1/health` | **PASS** | `200 OK` — `{"status":"ok","service":"UPI Guard 2.0 Core API","version":"2.0.0","database":"connected","postgis_version":"3.4.3"}` |
| **Intelligence Service (Engines A–D + AI)** | `http://127.0.0.1:8001/internal/v1/health` | **PASS** | `200 OK` — `{"status":"ok","service":"UPI Guard 2.0 Intelligence Service","model_version":"behaviour-v1.0.0-synthetic-baseline","trained_on_synthetic_data":true}` |
| **React Vite Frontend** | `http://localhost:5173` (`127.0.0.1:5173`) | **PASS** | `VITE v6.4.6 ready in 3617 ms`, HTTP `200 OK` serving Vite HTML + React Refresh bundle |
| **Backend ↔ DB & Intelligence** | Live PostgreSQL + `:8000` ↔ `:8001` | **PASS** | Verified directly via `psql` across 16 populated tables (`merchants=2`, `shops=2`, `fraud_incidents=2`, `incident_evidence=1`, `incident_analysis=1`, `incident_clusters=1`, `report_confidence=1`, `verification_reviews=1`, `community_alerts=1`, `notification_logs=1`, `audit_logs=13`) |

---

## 2. Real-Browser Walkthrough Classification (Steps 3 & 4)

| Workflow Area | Item | Classification | Evidence / Blocker Details |
|---|---|---|---|
| **Merchant Workflow (Browser)** | 1. Open app, 2. Register, 3. Login, 4. Dashboard, 5. Fraud Reporting, 6. Submit Test Incident, 7. Persistence, 8. Intelligence Processing, 9. Nearby Alerts, 10. Incident History, 11. Map | **BLOCKED** | `chrome_devtools` MCP could not connect to Google Chrome (`Could not find DevToolsActivePort for chrome at C:\Users\Dhina\AppData\Local\Google\Chrome\User Data\DevToolsActivePort`). |
| **Admin Workflow (Browser)** | 1. Open Admin Dashboard, 2. Auth & Role Restrictions, 3. Incident Management, 4. Inspect Incidents, 5. Review Actions, 6. Status Updates, 7. Audit Trail, 8. Analytics | **BLOCKED** | Same Chrome remote debugging blocker (`DevToolsActivePort` missing). |
| **Responsive Validation (Browser)** | Desktop (`1440x900`), Tablet (`768x1024`), Mobile (`390x844`) — Nav, Forms, Tables, Modals, Maps, Overflow | **BLOCKED** | Same Chrome remote debugging blocker (`DevToolsActivePort` missing). |
| **Browser Screenshots** | Visual evidence captures | **NOT TESTED** | Zero screenshots captured due to Chrome DevTools connection failure. |

---

## 3. Security & Configuration Observations (Read-Only)

- **CORS Origin Alignment**: `services/api/app/core/config.py` restricts `cors_origins` to `http://localhost:5173`. Always access the frontend at `http://localhost:5173` (not `http://127.0.0.1:5173`) so browser CORS preflight matches the allow-list without weakening security settings.
- **No Secrets Exposed**: All startup and verification logs were inspected; zero credentials, tokens, or secrets were printed.

---

## 4. Exact Commands Used

```powershell
# 1. Inspect branch & Docker status
git branch --show-current
docker compose -f infrastructure/docker/docker-compose.yml up -d postgres

# 2. Start Intelligence Service (:8001)
cd services/intelligence; .\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8001

# 3. Start Core FastAPI Service (:8000)
cd services/api; .\.venv\Scripts\python.exe run_server.py

# 4. Start React Vite Frontend (:5173)
cd apps/web; npm run dev -- --host 127.0.0.1 --port 5173

# 5. Verify migrations, health endpoints, and PostGIS persistence
cd services/api; .\.venv\Scripts\alembic.exe upgrade head; .\.venv\Scripts\alembic.exe current
Invoke-RestMethod http://127.0.0.1:8000/api/v1/health
Invoke-RestMethod http://127.0.0.1:8001/internal/v1/health
docker exec upi-guard-postgis psql -U upi_guard -d upi_guard -c "SELECT table_name, ... FROM information_schema.tables ..."
```

---

## 5. Recommended Next Actions

1. **Enable Chrome Remote Debugging** on this Windows machine:
   - Open Google Chrome → navigate to `chrome://inspect/#remote-debugging` and enable remote debugging (ensuring `C:\Users\Dhina\AppData\Local\Google\Chrome\User Data\DevToolsActivePort` is created).
2. **Resume the Browser Walkthrough**: All 4 local services (`http://localhost:5173`, `:8000`, `:8001`, PostGIS `:5433`) are currently running and ready. Once remote debugging is enabled, tell me to resume the browser walkthrough and I will execute all Merchant, Admin, and Responsive viewport tests with real screenshots.
