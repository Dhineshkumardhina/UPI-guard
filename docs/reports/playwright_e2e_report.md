# UPI Guard 2.0 — Playwright End-to-End Test Report

- **Branch**: `chore/v2-monorepo-foundation`
- **Date**: 2026-12-19
- **Execution Target**: **Live Local Stack** (`http://localhost:5173` React Vite → `http://localhost:8000` FastAPI → `http://127.0.0.1:8001` Intelligence → Docker PostgreSQL 16 + PostGIS 3.4 `:5433` + Redis 7 `:6379`).
- **Mocking Policy**: All Merchant, Admin, and Responsive E2E workflows ran against **real live APIs and PostgreSQL** (zero mocked backend responses). Only the dedicated negative resilience test (`API 500 error state`) uses `page.route()` to simulate a backend 500 outage.

---

## 1. Execution Summary (`8 / 8 PASSED` in `29.5s`)

| # | Browser Project | Viewport | Suite | Result | Duration |
|---:|---|---|---|---|---:|
| 1 | `desktop-chromium` | `1440×900` | `e2e/admin.spec.ts` — Role restrictions, MFA login, incident management, investigation & review decision, status update, merchant management, analytics, audit logs | **PASS** | `4.7s` |
| 2 | `desktop-chromium` | `1440×900` | `e2e/merchant.spec.ts` — Registration validation & onboarding, OTP login, dashboard navigation, 5-step fraud reporting + validation + PNG evidence upload, history persistence, alerts, map, profile, settings, unauthorized admin block | **PASS** | `3.8s` |
| 3 | `desktop-chromium` | `1440×900` | `e2e/resilience_and_responsive.spec.ts` — Zero horizontal overflow across Landing, Login, Merchant Dashboard, Empty History, and Admin Overview + zero uncaught page errors | **PASS** | `2.1s` |
| 4 | `desktop-chromium` | `1440×900` | `e2e/resilience_and_responsive.spec.ts` — Negative resilience: simulated API 500 `ErrorState` rendering & session expiration redirect to `/admin/login` | **PASS** | `1.6s` |
| 5 | `mobile-chromium` | `390×844` (touch) | `e2e/admin.spec.ts` — Full Admin workflow on mobile viewport | **PASS** | `3.5s` |
| 6 | `mobile-chromium` | `390×844` (touch) | `e2e/merchant.spec.ts` — Full Merchant workflow on mobile viewport | **PASS** | `3.6s` |
| 7 | `mobile-chromium` | `390×844` (touch) | `e2e/resilience_and_responsive.spec.ts` — Zero horizontal overflow across all key mobile views | **PASS** | `2.0s` |
| 8 | `mobile-chromium` | `390×844` (touch) | `e2e/resilience_and_responsive.spec.ts` — Negative resilience on mobile viewport | **PASS** | `2.6s` |

---

## 2. Real Production Defect Caught & Fixed by Playwright

During the first Playwright run, real browser testing exposed a genuine FastAPI middleware ordering defect in `services/api/app/main.py`:
- **Defect**: `CORSMiddleware` was registered *before* `@app.middleware("http")`, causing early `429 Too Many Requests` responses from the rate-limit middleware to bypass `CORSMiddleware` headers (resulting in a browser CORS network error instead of a structured `429`), and CORS `OPTIONS` preflight requests were consuming API rate-limit quota.
- **Fix**: Moved `app.add_middleware(CORSMiddleware, ...)` to register **after** `@app.middleware("http")` (outermost in Starlette's stack) and excluded `OPTIONS` preflight requests from global rate-limit counting.

---

## 3. Deliverables & CI-Ready Commands

- **Playwright Config**: `apps/web/playwright.config.ts` (`desktop-chromium` + `mobile-chromium`, `screenshot: 'only-on-failure'`, `video: 'retain-on-failure'`, `trace: 'on-first-retry'`, HTML report at `apps/web/playwright-report/index.html`, automatic Vite `webServer`).
- **Reusable Fixtures & Cleanup**: `apps/web/e2e/fixtures.ts` (`resetLocalTestDatabase()`, dedicated test merchant generator `makeTestMerchant()`, `registerMerchantViaUI()`, `loginAdminViaUI()`, `attachBrowserMonitors()` for `pageerror`, `console.error`, and `requestfailed`).
- **Test Suites**:
  - `apps/web/e2e/merchant.spec.ts`
  - `apps/web/e2e/admin.spec.ts`
  - `apps/web/e2e/resilience_and_responsive.spec.ts`
- **CI Commands (`apps/web/package.json`)**:
  ```bash
  cd apps/web
  npm run test:e2e          # Run all Desktop + Mobile Chromium E2E tests
  npm run test:e2e:desktop  # Desktop (1440x900) only
  npm run test:e2e:mobile   # Mobile (390x844) only
  npm run test:e2e:report   # Open generated HTML report
  ```
