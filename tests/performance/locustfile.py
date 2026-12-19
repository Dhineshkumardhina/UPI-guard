"""
UPI Guard 2.0 — Locust Performance & Load Testing Suite (Isolated Test Environment).

Covers all 10 performance scenarios using strictly synthetic accounts and test data:
  1. Merchant login traffic (/auth/dev-token, /auth/session)
  2. Incident report submissions (/incidents)
  3. Nearby alert retrieval (/alerts/nearby — PostGIS ST_DWithin)
  4. Incident history retrieval (/incidents)
  5. Admin dashboard requests (/admin/analytics/overview, /admin/incidents)
  6. Intelligence processing (/incidents/{id}/analyze -> live :8001 Engine A)
  7. Concurrent merchant activity (mixed read/write)
  8. Database connection pressure (asyncpg/psycopg pool under concurrency)
  9. Redis rate limiting under load (atomic Lua sliding window)
 10. Notification history & queue read behaviour (/notifications/history)
"""

import random
import uuid
from datetime import UTC, datetime

from locust import HttpUser, between, task


class MerchantPerfUser(HttpUser):
    weight = 4
    wait_time = between(0.1, 0.4)

    def on_start(self) -> None:
        self.uid = f"perf-merchant-{uuid.uuid4().hex[:10]}"
        self.headers: dict[str, str] = {}
        self.shop_id: str | None = None
        self.last_incident_id: str | None = None

        tok_resp = self.client.post(
            "/api/v1/auth/dev-token",
            json={"subject": self.uid, "role": "merchant_owner", "phone": "+919840000001"},
            name="1_merchant_login_token",
        )
        if tok_resp.status_code != 200:
            return
        token = tok_resp.json()["access_token"]
        self.headers = {"Authorization": f"Bearer {token}"}

        onb = self.client.post(
            "/api/v1/merchants/onboard",
            headers=self.headers,
            json={
                "full_name": f"Perf Owner {self.uid[-4:]}",
                "business_name": f"Perf Shop {self.uid[-4:]}",
                "business_category": "grocery",
                "preferred_language": "en",
                "shop_name": f"Perf Main {self.uid[-4:]}",
                "address_line": "10 Perf Test Rd",
                "locality": "T. Nagar",
                "city": "Chennai",
                "district": "Chennai",
                "state": "Tamil Nadu",
                "pin_code": "600017",
                "latitude": 13.0418 + random.uniform(-0.005, 0.005),
                "longitude": 80.2341 + random.uniform(-0.005, 0.005),
                "zone_code": "TN-CHN-TNAGAR-01",
                "alert_radius_m": 2000,
            },
            name="1_merchant_onboard",
        )
        if onb.status_code in (200, 201):
            shops = self.client.get("/api/v1/merchants/me/shops", headers=self.headers, name="1_merchant_shops")
            if shops.status_code == 200 and shops.json():
                self.shop_id = shops.json()[0]["id"]

    @task(3)
    def resolve_login_session(self) -> None:
        if not self.headers:
            return
        self.client.post("/api/v1/auth/session", headers=self.headers, name="1_merchant_session")

    @task(4)
    def get_nearby_alerts(self) -> None:
        if not self.headers:
            return
        self.client.get(
            "/api/v1/alerts/nearby",
            params={"latitude": 13.0418, "longitude": 80.2341},
            headers=self.headers,
            name="3_nearby_alerts_postgis",
        )

    @task(4)
    def get_incident_history(self) -> None:
        if not self.headers:
            return
        self.client.get("/api/v1/incidents", headers=self.headers, name="4_incident_history")

    @task(2)
    def submit_incident_report(self) -> None:
        if not self.headers or not self.shop_id:
            return
        uniq = uuid.uuid4().hex[:10]
        resp = self.client.post(
            "/api/v1/incidents",
            headers={**self.headers, "Idempotency-Key": str(uuid.uuid4())},
            json={
                "shop_id": self.shop_id,
                "category_code": "fake_screenshot",
                "scam_technique": "Edited UPI Success Screen",
                "occurred_at": datetime.now(UTC).isoformat(),
                "amount_paise": 25000,
                "description": f"PERF TEST {uniq}: Synthetic edited UPI screenshot without bank SMS.",
                "latitude": 13.0418,
                "longitude": 80.2341,
                "zone_code": "TN-CHN-TNAGAR-01",
            },
            name="2_submit_incident",
        )
        if resp.status_code == 201:
            self.last_incident_id = resp.json()["id"]

    @task(1)
    def run_intelligence_analysis(self) -> None:
        if not self.headers or not self.last_incident_id:
            return
        self.client.post(
            f"/api/v1/incidents/{self.last_incident_id}/analyze",
            headers=self.headers,
            name="6_intelligence_analyze",
        )

    @task(2)
    def get_notification_history(self) -> None:
        if not self.headers:
            return
        self.client.get(
            "/api/v1/notifications/history",
            headers=self.headers,
            name="10_notification_history",
        )


class AdminPerfUser(HttpUser):
    weight = 1
    wait_time = between(0.2, 0.5)

    def on_start(self) -> None:
        uid = f"perf-admin-{uuid.uuid4().hex[:8]}"
        tok = self.client.post(
            "/api/v1/auth/dev-token",
            json={
                "subject": uid,
                "role": "admin",
                "email": f"{uid}@upiguard.dev",
                "mfa_verified": True,
            },
            name="5_admin_login",
        )
        self.headers = {"Authorization": f"Bearer {tok.json()['access_token']}"} if tok.status_code == 200 else {}

    @task(3)
    def admin_overview_analytics(self) -> None:
        if not self.headers:
            return
        self.client.get("/api/v1/admin/analytics/overview", headers=self.headers, name="5_admin_analytics")

    @task(2)
    def admin_incidents_list(self) -> None:
        if not self.headers:
            return
        self.client.get("/api/v1/admin/incidents", headers=self.headers, name="5_admin_incidents")
