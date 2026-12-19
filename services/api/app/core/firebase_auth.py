"""
Official Firebase Admin SDK authentication module for UPI Guard 2.0.

Handles secure, thread-safe initialization of Firebase Admin and ID token
verification (signature, issuer, audience, expiration, and revocation).
Never logs raw bearer tokens, private keys, or credentials.
"""

import json
import logging
import os
import threading
from dataclasses import dataclass

import firebase_admin
from fastapi import HTTPException, status
from firebase_admin import auth as firebase_auth
from firebase_admin import credentials as firebase_credentials

from app.core.config import Settings

logger = logging.getLogger("upi_guard.security.firebase")

_init_lock = threading.Lock()
_firebase_app: firebase_admin.App | None = None


class FirebaseAuthUnavailableError(RuntimeError):
    """Raised when Firebase Admin SDK cannot initialize or reach Google JWKS/Auth."""


@dataclass(frozen=True)
class VerifiedFirebaseIdentity:
    firebase_uid: str
    email: str | None = None
    phone: str | None = None
    mfa_verified: bool = False


def reset_firebase_app_for_tests() -> None:
    """Resets cached Firebase app reference (for isolated unit tests only)."""
    global _firebase_app
    with _init_lock:
        _firebase_app = None


def _build_credentials(settings: Settings) -> firebase_credentials.Base:
    raw_json = settings.firebase_credentials_json.strip()
    if raw_json:
        try:
            cert_dict = json.loads(raw_json)
            if not isinstance(cert_dict, dict):
                raise ValueError("FIREBASE_CREDENTIALS_JSON must decode to a JSON object.")
            return firebase_credentials.Certificate(cert_dict)
        except Exception as exc:
            logger.error("Firebase credentials JSON failed to parse [error_type=%s]", type(exc).__name__)
            raise FirebaseAuthUnavailableError("Invalid Firebase service account configuration.") from exc

    cred_path = os.environ.get("GOOGLE_APPLICATION_CREDENTIALS", "").strip()
    if cred_path:
        if not os.path.isfile(cred_path):
            logger.error("GOOGLE_APPLICATION_CREDENTIALS file does not exist.")
            raise FirebaseAuthUnavailableError("Firebase service account file not found.")
        try:
            return firebase_credentials.Certificate(cred_path)
        except Exception as exc:
            logger.error("Firebase service account file failed to load [error_type=%s]", type(exc).__name__)
            raise FirebaseAuthUnavailableError("Unable to load Firebase service account file.") from exc

    try:
        return firebase_credentials.ApplicationDefault()
    except Exception as exc:
        logger.error("Firebase ApplicationDefault credentials unavailable [error_type=%s]", type(exc).__name__)
        raise FirebaseAuthUnavailableError("Firebase credentials are not configured.") from exc


def get_firebase_app(settings: Settings) -> firebase_admin.App:
    """Lazily initializes and caches the Firebase Admin App instance."""
    global _firebase_app
    if _firebase_app is not None:
        return _firebase_app

    with _init_lock:
        if _firebase_app is not None:
            return _firebase_app

        project_id = settings.firebase_project_id.strip()
        if not project_id:
            logger.error("FIREBASE_PROJECT_ID is not configured.")
            raise FirebaseAuthUnavailableError("Firebase project ID is not configured.")

        try:
            _firebase_app = firebase_admin.get_app()
            return _firebase_app
        except ValueError:
            pass

        cred = _build_credentials(settings)
        try:
            _firebase_app = firebase_admin.initialize_app(
                credential=cred,
                options={"projectId": project_id},
            )
            logger.info("Firebase Admin SDK initialized [project_id=%s]", project_id)
            return _firebase_app
        except Exception as exc:
            logger.error("Firebase Admin SDK initialization failed [error_type=%s]", type(exc).__name__)
            raise FirebaseAuthUnavailableError("Firebase Admin SDK initialization failed.") from exc


def _extract_mfa_status(decoded_claims: dict) -> bool:
    """
    Determines whether the Firebase session completed multi-factor authentication.
    Supports Firebase Auth MFA ('firebase.sign_in_second_factor') and explicit
    admin custom claim ('mfa_verified': True).
    """
    fb_claim = decoded_claims.get("firebase")
    if isinstance(fb_claim, dict) and fb_claim.get("sign_in_second_factor"):
        return True
    return decoded_claims.get("mfa_verified") is True


def verify_firebase_id_token(token: str, settings: Settings) -> VerifiedFirebaseIdentity:
    """
    Verifies a Firebase ID token via the official Firebase Admin SDK:
      - RS256 signature against Google public certificates (JWKS)
      - Expiration (exp) & issued-at (iat)
      - Issuer (iss) and project audience (aud)
      - Token revocation (when settings.firebase_check_revoked is True)
    """
    if not token or token.count(".") != 2:
        logger.warning("Rejected malformed bearer token before Firebase verification.")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Malformed authentication token.",
        )

    try:
        app = get_firebase_app(settings)
    except FirebaseAuthUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication service is temporarily unavailable.",
        ) from exc

    try:
        decoded = firebase_auth.verify_id_token(
            token,
            app=app,
            check_revoked=settings.firebase_check_revoked,
        )
    except firebase_auth.ExpiredIdTokenError as exc:
        logger.warning("Firebase ID token rejected [reason=expired]")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token has expired.",
        ) from exc
    except firebase_auth.RevokedIdTokenError as exc:
        logger.warning("Firebase ID token rejected [reason=revoked]")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token has been revoked.",
        ) from exc
    except firebase_auth.UserDisabledError as exc:
        logger.warning("Firebase ID token rejected [reason=user_disabled]")
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is disabled.",
        ) from exc
    except firebase_auth.CertificateFetchError as exc:
        logger.error("Firebase public certificate fetch failed [reason=outage]")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication service is temporarily unavailable.",
        ) from exc
    except firebase_auth.InvalidIdTokenError as exc:
        logger.warning("Firebase ID token rejected [reason=invalid_token]")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
        ) from exc
    except Exception as exc:
        logger.error("Unexpected Firebase verification outage [error_type=%s]", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication service is temporarily unavailable.",
        ) from exc

    # Defense-in-depth issuer, audience, and UID validation
    expected_project = settings.firebase_project_id.strip()
    token_aud = str(decoded.get("aud") or "")
    token_iss = str(decoded.get("iss") or "")
    expected_iss = f"https://securetoken.google.com/{expected_project}"

    if expected_project and (token_aud != expected_project or token_iss != expected_iss):
        logger.warning(
            "Firebase ID token rejected [reason=audience_or_issuer_mismatch expected_aud=%s]",
            expected_project,
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token audience or issuer is invalid.",
        )

    uid = str(decoded.get("uid") or decoded.get("sub") or "").strip()
    if not uid:
        logger.warning("Firebase ID token rejected [reason=missing_uid]")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token is missing subject identity.",
        )

    return VerifiedFirebaseIdentity(
        firebase_uid=uid,
        email=decoded.get("email"),
        phone=decoded.get("phone_number"),
        mfa_verified=_extract_mfa_status(decoded),
    )
