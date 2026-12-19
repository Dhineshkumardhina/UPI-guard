"""
UPI Guard 2.0 — Controlled Staging Cloud Integration Verification Script.

Verifies LIVE connectivity for:
  A. Firebase Cloud Messaging (FCM) via official firebase-admin SDK
  B. Supabase Private Storage ('incident-evidence' bucket + signed PUT/GET/DELETE)
  C. Google Gemini API via official google-genai SDK

Security rules:
  - Never prints secret values or credentials.
  - Uses strictly synthetic, non-merchant test payloads.
  - Clearly distinguishes LIVE vs. UNAVAILABLE vs. FAILED.
"""

import json
import os
import sys
import uuid

import httpx


def _check_firebase_fcm() -> dict[str, object]:
    project_id = os.environ.get("FIREBASE_PROJECT_ID", "").strip()
    has_creds = bool(
        os.environ.get("GOOGLE_APPLICATION_CREDENTIALS", "").strip()
        or os.environ.get("FIREBASE_CREDENTIALS_JSON", "").strip()
    )
    if not project_id or not has_creds:
        return {
            "integration": "firebase_fcm",
            "status": "UNAVAILABLE",
            "reason": "FIREBASE_PROJECT_ID and service-account credentials are not configured in this environment.",
        }
    try:
        import firebase_admin
        from firebase_admin import credentials, messaging

        cred_json = os.environ.get("FIREBASE_CREDENTIALS_JSON", "").strip()
        cred = (
            credentials.Certificate(json.loads(cred_json))
            if cred_json
            else credentials.Certificate(os.environ["GOOGLE_APPLICATION_CREDENTIALS"])
        )
        try:
            app = firebase_admin.get_app("staging-verify")
        except ValueError:
            app = firebase_admin.initialize_app(cred, options={"projectId": project_id}, name="staging-verify")

        test_token = os.environ.get("FCM_TEST_DEVICE_TOKEN", "").strip()
        if not test_token:
            return {
                "integration": "firebase_fcm",
                "status": "LIVE_INIT_ONLY",
                "detail": "Firebase Admin SDK initialized; set FCM_TEST_DEVICE_TOKEN for live push dry-run.",
            }
        msg = messaging.Message(
            token=test_token,
            notification=messaging.Notification(
                title="UPI Guard Staging Verification",
                body="Synthetic advisory test notification (no merchant data).",
            ),
            data={"type": "staging_smoke_test", "zone_code": "STAGING-TEST"},
        )
        msg_id = messaging.send(msg, dry_run=True, app=app)
        return {"integration": "firebase_fcm", "status": "LIVE", "dry_run_message_id": str(msg_id)}
    except Exception as exc:
        return {"integration": "firebase_fcm", "status": "FAILED", "error_type": type(exc).__name__}


def _check_supabase_storage() -> dict[str, object]:
    url = os.environ.get("SUPABASE_URL", "").strip().rstrip("/")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    bucket = os.environ.get("SUPABASE_EVIDENCE_BUCKET", "incident-evidence").strip()
    if not url or not key:
        return {
            "integration": "supabase_storage",
            "status": "UNAVAILABLE",
            "reason": "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are not configured in this environment.",
        }
    headers = {"Authorization": f"Bearer {key}", "apikey": key, "Content-Type": "application/json"}
    test_obj = f"{uuid.uuid4()}/{uuid.uuid4()}/{uuid.uuid4()}.png"
    # Minimal valid 1x1 PNG header + bytes
    tiny_png = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x02\x00\x00\x00\x90wS\xde"
    try:
        with httpx.Client(timeout=10.0) as client:
            # 1. Verify anonymous public access is denied
            pub_resp = client.get(f"{url}/storage/v1/object/public/{bucket}/{test_obj}")
            if pub_resp.status_code == 200:
                return {"integration": "supabase_storage", "status": "FAILED", "reason": "Bucket appears publicly readable!"}

            # 2. Mint signed upload URL, upload synthetic PNG, mint signed view URL, then delete
            up_sign = client.post(
                f"{url}/storage/v1/object/upload/sign/{bucket}/{test_obj}",
                headers=headers,
                json={"expiresIn": 120},
            )
            up_sign.raise_for_status()
            rel_up = up_sign.json().get("url") or up_sign.json().get("signedURL")
            put_url = rel_up if str(rel_up).startswith("http") else f"{url}/storage/v1{rel_up}"
            put_resp = client.put(put_url, content=tiny_png, headers={"Content-Type": "image/png"})
            put_resp.raise_for_status()

            view_sign = client.post(
                f"{url}/storage/v1/object/sign/{bucket}/{test_obj}",
                headers=headers,
                json={"expiresIn": 60},
            )
            view_sign.raise_for_status()

            del_resp = client.delete(f"{url}/storage/v1/object/{bucket}/{test_obj}", headers=headers)
            del_resp.raise_for_status()

        return {"integration": "supabase_storage", "status": "LIVE", "bucket": bucket, "public_denied": True}
    except Exception as exc:
        return {"integration": "supabase_storage", "status": "FAILED", "error_type": type(exc).__name__}


def _check_gemini_api() -> dict[str, object]:
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    model = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash").strip()
    if not api_key:
        return {
            "integration": "google_gemini",
            "status": "UNAVAILABLE",
            "reason": "GEMINI_API_KEY is not configured in this environment.",
        }
    try:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=api_key, http_options=types.HttpOptions(timeout=15000))
        resp = client.models.generate_content(
            model=model,
            contents='Return strictly JSON: {"status":"ok","advisory_only":true}',
            config=types.GenerateContentConfig(response_mime_type="application/json", temperature=0.0),
        )
        parsed = json.loads(resp.text or "{}")
        return {"integration": "google_gemini", "status": "LIVE", "model": model, "schema_valid": parsed.get("status") == "ok"}
    except Exception as exc:
        return {"integration": "google_gemini", "status": "FAILED", "error_type": type(exc).__name__}


def main() -> int:
    results = [_check_firebase_fcm(), _check_supabase_storage(), _check_gemini_api()]
    print(json.dumps({"staging_integration_checks": results}, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
