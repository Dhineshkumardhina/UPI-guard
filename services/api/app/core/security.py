import hashlib
import hmac
import math
import time
import uuid
from dataclasses import dataclass

import jwt
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.firebase_auth import verify_firebase_id_token
from app.db.models import AccountStatus, Merchant, User, UserRole
from app.db.session import get_db

bearer_scheme = HTTPBearer(auto_error=False)

ALLOWED_EVIDENCE_MIMES = {
    "image/png": b"\x89PNG\r\n\x1a\n",
    "image/jpeg": b"\xff\xd8\xff",
    "image/webp": b"RIFF",
}


@dataclass(frozen=True)
class TokenClaims:
    firebase_uid: str
    email: str | None = None
    phone: str | None = None
    mfa_verified: bool = False


@dataclass(frozen=True)
class UserContext:
    user_id: uuid.UUID
    firebase_uid: str
    role: UserRole
    merchant_id: uuid.UUID | None
    full_name: str
    email: str | None
    mfa_verified: bool


def hash_utr(utr_raw: str, pepper: str) -> str:
    normalized = utr_raw.strip().upper()
    return hmac.new(pepper.encode("utf-8"), normalized.encode("utf-8"), hashlib.sha256).hexdigest()


def mask_utr(utr_raw: str) -> str:
    normalized = utr_raw.strip().upper()
    if len(normalized) <= 4:
        return "****"
    return f"****{normalized[-4:]}"


def fuzz_coordinates(latitude: float, longitude: float, grid_meters: float = 500.0) -> tuple[float, float]:
    """
    Snaps coordinates to an approximate ~500 m grid so public/community feeds
    never expose exact merchant shop locations.
    """
    lat_step = grid_meters / 111_320.0
    cos_lat = max(math.cos(math.radians(latitude)), 0.1)
    lng_step = grid_meters / (111_320.0 * cos_lat)
    fuzzed_lat = round(round(latitude / lat_step) * lat_step, 5)
    fuzzed_lng = round(round(longitude / lng_step) * lng_step, 5)
    return fuzzed_lat, fuzzed_lng


def validate_evidence_magic_bytes(mime_type: str, header_bytes: bytes) -> bool:
    expected = ALLOWED_EVIDENCE_MIMES.get(mime_type)
    if not expected:
        return False
    if mime_type == "image/webp":
        return len(header_bytes) >= 12 and header_bytes[:4] == b"RIFF" and header_bytes[8:12] == b"WEBP"
    return header_bytes.startswith(expected)


def create_signed_storage_token(
    object_path: str,
    action: str,
    ttl_seconds: int,
    secret: str,
) -> tuple[str, int]:
    expires_at = int(time.time()) + ttl_seconds
    payload = f"{action}:{object_path}:{expires_at}".encode()
    sig = hmac.new(secret.encode("utf-8"), payload, hashlib.sha256).hexdigest()
    return sig, expires_at


def verify_signed_storage_token(
    object_path: str,
    action: str,
    expires_at: int,
    signature: str,
    secret: str,
) -> bool:
    if int(time.time()) > expires_at:
        return False
    payload = f"{action}:{object_path}:{expires_at}".encode()
    expected = hmac.new(secret.encode("utf-8"), payload, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)


def decode_bearer_token(token: str, settings: Settings) -> TokenClaims:
    """
    Verifies signed bearer JWTs.
    - In staging/production: strictly enforces official Firebase Admin SDK verification
      (RS256 signature, issuer, audience, expiration, and revocation). Dev HS256 auth
      can NEVER operate in staging or production.
    - In development/test: verifies HS256 dev tokens signed with JWT_DEV_SECRET.
    """
    if settings.app_env not in ("development", "test"):
        verified = verify_firebase_id_token(token, settings)
        return TokenClaims(
            firebase_uid=verified.firebase_uid,
            email=verified.email,
            phone=verified.phone,
            mfa_verified=verified.mfa_verified,
        )

    try:
        decoded = jwt.decode(
            token,
            settings.jwt_dev_secret,
            algorithms=["HS256"],
            options={"require": ["sub", "exp"]},
        )
        return TokenClaims(
            firebase_uid=str(decoded["sub"]),
            email=decoded.get("email"),
            phone=decoded.get("phone_number"),
            mfa_verified=bool(decoded.get("mfa_verified", False)),
        )
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token has expired.",
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
        ) from exc


async def get_token_claims(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    settings: Settings = Depends(get_settings),
) -> TokenClaims:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Bearer authentication token.",
        )
    return decode_bearer_token(credentials.credentials, settings)


async def get_current_user(
    request: Request,
    claims: TokenClaims = Depends(get_token_claims),
    db: AsyncSession = Depends(get_db),
) -> UserContext:
    result = await db.execute(select(User).where(User.firebase_uid == claims.firebase_uid, User.deleted_at.is_(None)))
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User profile not provisioned. Call /api/v1/auth/session or /api/v1/merchants/onboard.",
        )
    if user.status != AccountStatus.ACTIVE:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is suspended or inactive.",
        )
    if user.merchant_id is not None:
        merchant = await db.get(Merchant, user.merchant_id)
        if merchant is None or merchant.deleted_at is not None or merchant.status != AccountStatus.ACTIVE:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Merchant account is suspended or inactive.",
            )

    ctx = UserContext(
        user_id=user.id,
        firebase_uid=user.firebase_uid,
        role=user.role,
        merchant_id=user.merchant_id,
        full_name=user.full_name,
        email=user.email,
        mfa_verified=claims.mfa_verified,
    )
    request.state.user_context = ctx
    return ctx


def enforce_admin_mfa_if_privileged(user: UserContext) -> None:
    """Ensures REVIEWER/ADMIN users always present MFA on shared sensitive endpoints."""
    if user.role in (UserRole.REVIEWER, UserRole.ADMIN) and not user.mfa_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Multi-factor authentication is required for privileged access.",
        )


def require_roles(*allowed_roles: UserRole, require_mfa: bool = False):
    async def _dependency(user: UserContext = Depends(get_current_user)) -> UserContext:
        if user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions for this resource.",
            )
        if require_mfa and not user.mfa_verified:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Multi-factor authentication is required for this operation.",
            )
        return user

    return _dependency
