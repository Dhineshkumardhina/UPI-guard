import asyncio
import os
import sys
import time
import uuid
from collections.abc import AsyncGenerator

if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

import jwt
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault(
    "DATABASE_URL",
    "postgresql+psycopg://upi_guard:upi_guard_dev_password@localhost:5433/upi_guard",
)

from app.core.config import get_settings  # noqa: E402
from app.core.rate_limit import rate_limiter  # noqa: E402
from app.db.models import AccountStatus, User, UserRole  # noqa: E402
from app.db.session import dispose_engine, get_session_factory  # noqa: E402
from app.main import create_app  # noqa: E402


def make_jwt(
    sub: str,
    *,
    email: str | None = None,
    phone: str | None = None,
    mfa_verified: bool = False,
    expired: bool = False,
    secret: str | None = None,
) -> str:
    settings = get_settings()
    exp = int(time.time()) + (-60 if expired else 3600)
    payload: dict[str, object] = {
        "sub": sub,
        "exp": exp,
        "mfa_verified": mfa_verified,
    }
    if email:
        payload["email"] = email
    if phone:
        payload["phone_number"] = phone
    return jwt.encode(payload, secret or settings.jwt_dev_secret, algorithm="HS256")


@pytest_asyncio.fixture(scope="function")
async def db_session() -> AsyncGenerator[AsyncSession, None]:
    factory = get_session_factory()
    async with factory() as session:
        yield session
    await dispose_engine()


@pytest_asyncio.fixture(scope="function")
async def clean_db(db_session: AsyncSession) -> AsyncGenerator[AsyncSession, None]:
    """Truncates mutable tables between tests while preserving seeded incident_categories."""
    rate_limiter.reset()
    await db_session.execute(
        text(
            """
            TRUNCATE TABLE
                audit_logs,
                notification_logs,
                community_alerts,
                verification_reviews,
                report_confidence,
                cluster_members,
                incident_clusters,
                incident_analysis,
                incident_evidence,
                fraud_incidents,
                merchant_locations,
                shops,
                user_devices,
                users,
                merchants
            RESTART IDENTITY CASCADE
            """
        )
    )
    await db_session.commit()
    yield db_session


@pytest_asyncio.fixture(scope="function")
async def client(clean_db: AsyncSession) -> AsyncGenerator[AsyncClient, None]:
    app = create_app()
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as ac:
        yield ac


@pytest_asyncio.fixture(scope="function")
async def admin_user(clean_db: AsyncSession) -> tuple[User, str]:
    uid = f"firebase-admin-{uuid.uuid4().hex[:8]}"
    user = User(
        firebase_uid=uid,
        merchant_id=None,
        role=UserRole.ADMIN,
        full_name="A. Kavitha",
        email="kavitha.ops@upiguard.dev",
        preferred_language="en",
        status=AccountStatus.ACTIVE,
    )
    clean_db.add(user)
    await clean_db.commit()
    await clean_db.refresh(user)
    token = make_jwt(uid, email=user.email, mfa_verified=True)
    return user, token
