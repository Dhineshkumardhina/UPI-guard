"""
Live Full-Stack Cross-Service Integration Test Suite for UPI Guard 2.0.

Exercises live HTTP traffic across:
  - services/api (http://127.0.0.1:8000)
  - services/intelligence (http://127.0.0.1:8001)
  - PostgreSQL 16 + PostGIS 3.4 (localhost:5433)

Verifies BOTH API responses AND direct PostgreSQL table persistence
across positive and negative end-to-end scenarios.
"""

import uuid
from datetime import UTC, datetime, timedelta

import httpx
import psycopg

API_URL = "http://127.0.0.1:8000/api/v1"
INTEL_URL = "http://127.0.0.1:8001/internal/v1"
INTEL_TOKEN = "dev-only-internal-service-token-change-in-prod"
DB_DSN = "postgresql://upi_guard:upi_guard_dev_password@localhost:5433/upi_guard"


def _reset_database() -> None:
    with psycopg.connect(DB_DSN, autocommit=True) as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                TRUNCATE TABLE
                    audit_logs, notification_logs, community_alerts,
                    verification_reviews, report_confidence, cluster_members,
                    incident_clusters, incident_analysis, incident_evidence,
                    fraud_incidents, merchant_locations, shops,
                    user_devices, users, merchants
                RESTART IDENTITY CASCADE
                """
            )


def _count_rows(table: str) -> int:
    with psycopg.connect(DB_DSN) as conn:
        with conn.cursor() as cur:
            cur.execute(f"SELECT COUNT(*) FROM {table}")  # noqa: S608
            return int(cur.fetchone()[0])


def test_full_stack_merchant_to_admin_to_merchant_alert_with_db_verification():
    _reset_database()

    with httpx.Client(timeout=15.0) as client:
        # 1. Readiness across both live services + PostGIS
        h_api = client.get(f"{API_URL}/health")
        assert h_api.status_code == 200, h_api.text
        assert h_api.json()["database"] == "connected"

        h_intel = client.get(f"{INTEL_URL}/health")
        assert h_intel.status_code == 200, h_intel.text
        assert h_intel.json()["status"] == "ok"

        # 2. Register & Onboard 2 Independent Merchants (T. Nagar)
        merchants = []
        for idx, (phone, name, lat, lng) in enumerate(
            [
                ("+919840100001", "Sri Murugan Tea & Snacks", 13.0418, 80.2341),
                ("+919840100002", "Lakshmi Super Mart", 13.0430, 80.2352),
            ],
            start=1,
        ):
            tok_res = client.post(
                f"{API_URL}/auth/dev-token",
                json={"subject": f"merchant:{phone}", "role": "merchant_owner", "phone": phone},
            )
            assert tok_res.status_code == 200
            token = tok_res.json()["access_token"]
            headers = {"Authorization": f"Bearer {token}"}

            onb = client.post(
                f"{API_URL}/merchants/onboard",
                headers=headers,
                json={
                    "full_name": f"Owner {idx}",
                    "business_name": name,
                    "business_category": "Retail",
                    "shop_name": name,
                    "address_line": f"{idx}0 Ranganathan St",
                    "locality": "T. Nagar",
                    "city": "Chennai",
                    "district": "Chennai",
                    "state": "Tamil Nadu",
                    "pin_code": "600017",
                    "latitude": lat,
                    "longitude": lng,
                    "zone_code": "TN-CHN-TNAGAR",
                    "alert_radius_m": 2000,
                },
            )
            assert onb.status_code == 201, onb.text
            shop_id = client.get(f"{API_URL}/merchants/me/shops", headers=headers).json()[0]["id"]
            merchants.append((headers, shop_id, lat, lng))

        assert _count_rows("merchants") == 2
        assert _count_rows("shops") == 2
        assert _count_rows("merchant_locations") == 2

        # 3. Both Merchants Submit Idempotent Incidents + Merchant 2 Registers FCM Device
        incident_ids = []
        now_iso = datetime.now(UTC).isoformat()
        for idx, (headers, shop_id, lat, lng) in enumerate(merchants, start=1):
            inc = client.post(
                f"{API_URL}/incidents",
                headers={**headers, "Idempotency-Key": str(uuid.uuid4())},
                json={
                    "shop_id": shop_id,
                    "category_code": "fake_screenshot",
                    "scam_technique": "Edited UPI Success Screen",
                    "occurred_at": now_iso,
                    "amount_paise": 24000,
                    "utr_reference": f"43521987654{idx}",
                    "description": "Customer showed cropped green UPI success screenshot with no bank SMS.",
                    "latitude": lat,
                    "longitude": lng,
                    "zone_code": "TN-CHN-TNAGAR",
                },
            )
            assert inc.status_code == 201, inc.text
            incident_ids.append(inc.json()["id"])

        dev_res = client.post(
            f"{API_URL}/auth/devices",
            headers=merchants[1][0],
            json={
                "fcm_token": "e2e-live-fcm-token-merchant-2-android-device-001",
                "platform": "android",
                "app_version": "2.0.0",
            },
        )
        assert dev_res.status_code == 201, dev_res.text
        assert _count_rows("user_devices") == 1
        assert _count_rows("fraud_incidents") == 2

        # 4. Merchant 1 Uploads Evidence (Magic-Byte Validated)
        m1_headers = merchants[0][0]
        m2_headers = merchants[1][0]
        inc1_id = incident_ids[0]

        up = client.post(
            f"{API_URL}/incidents/{inc1_id}/evidence/upload-url",
            headers=m1_headers,
            json={"mime_type": "image/png", "size_bytes": 95000, "sha256_hash": "c" * 64},
        )
        assert up.status_code == 201
        ev_id = up.json()["evidence_id"]

        comp = client.post(
            f"{API_URL}/incidents/{inc1_id}/evidence/{ev_id}/complete",
            headers=m1_headers,
            json={"file_header_hex": "89504e470d0a1a0a0000000d", "sensitive_data_detected": False},
        )
        assert comp.status_code == 200
        assert comp.json()["status"] == "clean"
        assert _count_rows("incident_evidence") == 1

        # 5. Live Cross-Service Engine A Behaviour Analysis -> Persisted in PostgreSQL incident_analysis
        ana = client.post(f"{API_URL}/incidents/{inc1_id}/analyze", headers=m1_headers)
        assert ana.status_code == 200, ana.text
        assert ana.json()["intelligence"]["predicted_category"] == "fake_payment_screenshot"
        assert _count_rows("incident_analysis") == 1

        # 6. Admin Login (MFA-Verified) + Negative RBAC/IDOR Verification
        assert client.get(f"{API_URL}/admin/incidents", headers=m1_headers).status_code == 403
        assert client.get(f"{API_URL}/incidents/{inc1_id}", headers=m2_headers).status_code == 403

        adm_tok = client.post(
            f"{API_URL}/auth/dev-token",
            json={
                "subject": "admin:kavitha.ops@upiguard.dev",
                "role": "admin",
                "email": "kavitha.ops@upiguard.dev",
                "mfa_verified": True,
            },
        ).json()["access_token"]
        adm_headers = {"Authorization": f"Bearer {adm_tok}"}

        # 7. Admin PostGIS Geospatial Correlation -> Persisted in incident_clusters & cluster_members
        corr = client.post(
            f"{API_URL}/geo/correlate",
            headers=adm_headers,
            json={
                "center_latitude": 13.0420,
                "center_longitude": 80.2345,
                "max_distance_meters": 1500,
                "time_window_hours": 72,
                "min_independent_merchants": 2,
            },
        )
        assert corr.status_code == 201, corr.text
        assert len(corr.json()["features"]) == 1
        assert _count_rows("incident_clusters") == 1
        assert _count_rows("cluster_members") == 2

        # 8. Admin Trust Evaluation -> Persisted in report_confidence (stays under_review!)
        tr = client.post(f"{API_URL}/trust/incidents/{inc1_id}/evaluate", headers=adm_headers)
        assert tr.status_code == 200
        assert tr.json()["incident_status"] == "under_review"
        assert _count_rows("report_confidence") == 1

        # 9. Admin Human Verification Review -> Persisted in verification_reviews & audit_logs
        rev = client.post(
            f"{API_URL}/admin/incidents/{inc1_id}/reviews",
            headers=adm_headers,
            json={"decision": "verify", "rationale": "Verified across 2 independent T. Nagar shops."},
        )
        assert rev.status_code == 201
        assert rev.json()["new_status"] == "verified"
        assert _count_rows("verification_reviews") == 1

        # 9b. Predictive Alert Engine (Engine D) evaluates live zone trend & generates advisory
        now_dt = datetime.now(UTC)
        pred_payload = {
            "reference_time": now_dt.isoformat(),
            "config": {"recent_window_hours": 24, "baseline_window_days": 7},
            "incidents": [
                {
                    "incident_id": f"e2e-inc-{i}",
                    "merchant_ref": f"e2e-merchant-{i}",
                    "category_code": "fake_payment_screenshot",
                    "scam_technique": "Edited UPI Success Screen",
                    "zone_code": "TN-CHN-TNAGAR",
                    "approximate_latitude": 13.042,
                    "approximate_longitude": 80.235,
                    "timestamp": (now_dt - timedelta(hours=1 + i)).isoformat(),
                    "outcome": "verified" if i == 1 else "under_review",
                }
                for i in range(1, 5)
            ],
            "clusters": [
                {
                    "cluster_id": corr.json()["features"][0]["id"],
                    "zone_code": "TN-CHN-TNAGAR",
                    "independent_merchant_count": 4,
                    "velocity_per_hour": 1.5,
                    "radius_meters": 2000,
                }
            ],
        }
        pred_res = client.post(
            f"{INTEL_URL}/predictive/evaluate",
            headers={"X-Internal-Service-Token": INTEL_TOKEN},
            json=pred_payload,
        )
        assert pred_res.status_code == 200, pred_res.text
        assert len(pred_res.json()["alerts"]) >= 1

        # 10. Admin Drafts, Publishes & Dispatches Community Alert -> Received by Merchant 2!
        draft = client.post(
            f"{API_URL}/alerts",
            headers=adm_headers,
            json={
                "category_code": "fake_screenshot",
                "title_en": "T. Nagar Fake Screenshot Alert",
                "title_ta": "தி.நகர் போலி ஸ்கிரீன்ஷாட் எச்சரிக்கை",
                "body_en": "Multiple nearby merchants reported edited UPI screenshots. Confirm bank SMS.",
                "body_ta": "அருகிலுள்ள கடைகளில் போலி ஸ்கிரீன்ஷாட் புகார்கள். வங்கி SMS சரிபார்க்கவும்.",
                "severity": "severe",
                "latitude": 13.0418,
                "longitude": 80.2341,
                "radius_meters": 2000,
                "zone_code": "TN-CHN-TNAGAR",
                "expires_in_hours": 6,
            },
        )
        assert draft.status_code == 201
        alert_id = draft.json()["id"]

        pub = client.post(f"{API_URL}/alerts/{alert_id}/publish", headers=adm_headers)
        assert pub.status_code == 200
        assert _count_rows("community_alerts") == 1

        # Dispatch FCM notification to nearby Merchant 2 and verify notification_logs + history
        disp = client.post(
            f"{API_URL}/notifications/dispatch/{alert_id}",
            headers=adm_headers,
            json={"notification_type": "elevated_risk_advisory"},
        )
        assert disp.status_code == 200, disp.text
        assert disp.json()["targeted_devices"] == 1
        assert _count_rows("notification_logs") == 1

        m2_hist = client.get(f"{API_URL}/notifications/history", headers=m2_headers)
        assert m2_hist.status_code == 200
        assert len(m2_hist.json()) == 1
        assert m2_hist.json()[0]["title_en"] == "T. Nagar Fake Screenshot Alert"

        # Merchant 2 receives the published hyperlocal alert via PostGIS ST_DWithin
        m2_alerts = client.get(
            f"{API_URL}/alerts/nearby",
            params={"latitude": 13.0430, "longitude": 80.2352},
            headers=m2_headers,
        )
        assert m2_alerts.status_code == 200
        assert len(m2_alerts.json()) == 1
        assert m2_alerts.json()[0]["title_en"] == "T. Nagar Fake Screenshot Alert"

        # Verify immutable audit_logs recorded all critical actions
        assert _count_rows("audit_logs") >= 8
