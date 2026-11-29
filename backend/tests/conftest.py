"""Pytest configuration and fixtures for backend testing."""

import os
import time
import warnings
from collections.abc import Generator
from datetime import UTC, datetime
from pathlib import Path
from unittest.mock import MagicMock

# Filter Starlette's premature deprecation warning suggesting httpx2 (FastAPI uses httpx)
warnings.filterwarnings(
    "ignore",
    message=r".*Using `httpx` with `starlette.testclient` is deprecated.*",
    category=Warning,
)

import pytest
from alembic.config import Config
from fastapi import APIRouter, Depends
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session, sessionmaker

from alembic import command
from app.core.config import settings
from app.core.database import get_db
from app.core.deps import get_now, require_roles
from app.main import app
from app.models.user import User, UserRole

# Isolated AI_* defaults forced for every test regardless of the developer's root .env.
# The global ``settings`` object is built once at import time (config.py) and imported by
# value into ai.py, ai_guard.py and ai_provider.py, so mutating its AI_* fields in place
# covers those already-imported references; setting the process env covers any fresh
# Settings() a test builds. Tests that need AI on keep building their own Settings(...).
_ISOLATED_AI_ENV: dict[str, str] = {
    "AI_ENABLED": "false",
    "AI_PROVIDER": "mock",
    "AI_BASE_URL": "",
    "AI_API_KEY": "",
    "AI_MODEL": "",
    "AI_TIMEOUT_SECONDS": "10",
    "AI_MAX_OUTPUT_TOKENS": "1500",
    "AI_DAILY_LIMIT_PER_USER": "10",
    "AI_DAILY_LIMIT_GLOBAL": "200",
    "AI_CACHE_TTL_SECONDS": "3600",
}

# Typed values applied directly to the already-imported global ``settings`` object.
_ISOLATED_AI_ATTRS: dict[str, object] = {
    "AI_ENABLED": False,
    "AI_PROVIDER": "mock",
    "AI_BASE_URL": None,
    "AI_API_KEY": None,
    "AI_MODEL": None,
    "AI_TIMEOUT_SECONDS": 10,
    "AI_MAX_OUTPUT_TOKENS": 1500,
    "AI_DAILY_LIMIT_PER_USER": 10,
    "AI_DAILY_LIMIT_GLOBAL": 200,
    "AI_CACHE_TTL_SECONDS": 3600,
}

TEST_DB_URL = os.getenv("TEST_DATABASE_URL", settings.TEST_DATABASE_URL)
test_engine = create_engine(TEST_DB_URL, pool_pre_ping=True)
TestingSessionLocal = sessionmaker(
    bind=test_engine, autocommit=False, autoflush=False, expire_on_commit=False
)

# Test-only route to verify role enforcement dependencies
role_test_router = APIRouter(prefix="/api/test-roles", tags=["test"], include_in_schema=False)
require_admin_role = require_roles(UserRole.ADMIN)


@role_test_router.get("/admin-only")
def admin_only_endpoint(
    current_user: User = Depends(require_admin_role),
) -> dict[str, str]:
    return {"message": f"Welcome admin {current_user.full_name}"}


app.include_router(role_test_router, include_in_schema=False)


@pytest.fixture(scope="session", autouse=True)
def run_migrations_on_test_db() -> None:
    """Build the schema by running Alembic migrations once per test session."""
    alembic_ini_path = Path(__file__).resolve().parents[1] / "alembic.ini"
    cfg = Config(str(alembic_ini_path))
    cfg.set_main_option("sqlalchemy.url", TEST_DB_URL)
    command.upgrade(cfg, "head")


@pytest.fixture(autouse=True)
def isolate_ai_settings_from_dotenv(
    monkeypatch: pytest.MonkeyPatch,
) -> Generator[None, None, None]:
    """Force AI_* settings to isolated test defaults regardless of the root .env.

    The global ``settings`` object is constructed once at import time and imported by
    value into ``app.services.ai``, ``app.services.ai_guard`` and
    ``app.services.ai_provider``. Mutating its ``AI_*`` attributes in place therefore
    updates every already-imported reference, while the process-env override guarantees
    any freshly built ``Settings()`` in a test sees the same isolated defaults.
    """
    for name, value in _ISOLATED_AI_ENV.items():
        monkeypatch.setenv(name, value)
    for name, value in _ISOLATED_AI_ATTRS.items():
        setattr(settings, name, value)
    yield
    for name in _ISOLATED_AI_ENV:
        monkeypatch.delenv(name, raising=False)


@pytest.fixture(autouse=True)
def clean_tables_between_tests() -> Generator[None, None, None]:
    """Clean tables between tests to guarantee test isolation."""
    yield
    try:
        with test_engine.connect() as conn, conn.begin():
            conn.execute(
                text(
                    "TRUNCATE TABLE ai_usage_daily, applications, "
                    "internship_postings, submissions, assignments, "
                    "enrollments, courses, student_profiles, "
                    "organization_profiles, sessions, users "
                    "RESTART IDENTITY CASCADE"
                )
            )
    except Exception:
        pass


@pytest.fixture
def real_db_session() -> Generator[Session, None, None]:
    """Provide a real database session to seed or verify database state directly."""
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture
def client() -> Generator[TestClient, None, None]:
    """TestClient fixture configured with test database session."""

    def override_get_db() -> Generator[Session, None, None]:
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.pop(get_db, None)


@pytest.fixture
def real_db_client() -> Generator[TestClient, None, None]:
    """TestClient configured to execute against real database from TEST_DATABASE_URL."""

    def override_get_db() -> Generator[Session, None, None]:
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.pop(get_db, None)


@pytest.fixture
def mock_db_session() -> MagicMock:
    """Mock database session for unit testing health/db error and success paths."""
    mock = MagicMock(spec=Session)
    mock_result = MagicMock()
    mock_result.scalar.return_value = 1
    mock.execute.return_value = mock_result
    return mock


@pytest.fixture
def client_with_mock_db(mock_db_session: MagicMock) -> Generator[TestClient, None, None]:
    """TestClient with database session overridden by mock returning success."""

    def override_get_db() -> Generator[MagicMock, None, None]:
        yield mock_db_session

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture
def client_with_failing_db() -> Generator[TestClient, None, None]:
    """TestClient with database session throwing an OperationalError."""
    mock = MagicMock(spec=Session)
    mock.execute.side_effect = OperationalError("connection refused", {}, None)

    def override_get_db() -> Generator[MagicMock, None, None]:
        yield mock

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture(autouse=True)
def reset_rate_limiter_fixture() -> Generator[None, None, None]:
    """Ensure the in-memory rate limiter is disabled and reset for standard tests."""
    from app.core.rate_limit import rate_limiter

    rate_limiter.reset()
    rate_limiter.enabled = False
    rate_limiter.set_clock(time.time)


FROZEN_TEST_NOW = datetime(2026, 11, 10, 12, 0, 0, tzinfo=UTC)


@pytest.fixture(autouse=True)
def freeze_clock_in_tests() -> Generator[None, None, None]:
    """Provide frozen clock for test isolation and reproducibility."""
    from app.core.clock import reset_clock, set_clock

    set_clock(lambda: FROZEN_TEST_NOW)
    app.dependency_overrides[get_now] = lambda: FROZEN_TEST_NOW
    yield
    reset_clock()
    app.dependency_overrides.pop(get_now, None)
