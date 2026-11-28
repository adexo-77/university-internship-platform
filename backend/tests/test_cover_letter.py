"""Integration tests for POST /api/ai/cover-letter with mock provider and frozen clock."""

from __future__ import annotations

from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.clock import get_now
from app.core.config import Settings
from app.models.internship import Internship, InternshipStatus, InternshipWorkMode
from app.models.student_profile import StudentProfile
from app.models.user import User, UserRole
from app.services.ai_provider import AIProvider
from tests.factories import create_test_organization, create_test_user

AI_ON_CFG = Settings(  # type: ignore[call-arg]
    AI_ENABLED=True,
    AI_PROVIDER="mock",
    AI_DAILY_LIMIT_PER_USER=10,
    AI_DAILY_LIMIT_GLOBAL=200,
    AI_CACHE_TTL_SECONDS=0,
    AI_MAX_OUTPUT_TOKENS=400,
)


class RecordingProvider:
    """Mock provider that records prompts and returns fixed text or raises an error."""

    def __init__(self, text: str = "A draft.", exc: Exception | None = None) -> None:
        self.calls: list[tuple[str, str, int]] = []
        self._text = text
        self._exc = exc

    def complete(self, system: str, user: str, max_tokens: int) -> str:
        self.calls.append((system, user, max_tokens))
        if self._exc is not None:
            raise self._exc
        return self._text


def _patch_ai(monkeypatch: pytest.MonkeyPatch, provider: AIProvider) -> None:
    monkeypatch.setattr("app.services.ai_guard.settings", AI_ON_CFG)
    monkeypatch.setattr("app.services.ai_guard.get_ai_provider", lambda _cfg=None: provider)


def _posting(
    session: Session,
    status: InternshipStatus = InternshipStatus.OPEN,
    title: str = "Backend Intern",
    requirements: str = "Python FastAPI",
) -> Internship:
    org, _ = create_test_organization(session, email=f"org_{status.value}_{title[:4]}@example.com")
    posting = Internship(
        organization_id=org.id,
        title=title,
        description="Build things.",
        requirements=requirements,
        location="Remote",
        work_mode=InternshipWorkMode.REMOTE,
        status=status,
        application_deadline=get_now() + timedelta(days=14),
    )
    session.add(posting)
    session.commit()
    session.refresh(posting)
    return posting


def _student(
    session: Session,
    email: str,
    full_name: str = "Test User",
    bio: str | None = None,
    skills: list[str] | None = None,
    university: str = "State University",
) -> User:
    user = create_test_user(db=session, email=email, role=UserRole.STUDENT, full_name=full_name)
    session.add(
        StudentProfile(
            user_id=user.id,
            university=university,
            department="Computer Science",
            year_of_study=2,
            bio=bio,
            skills=skills or [],
        )
    )
    session.commit()
    return user


def _login(client: TestClient, email: str) -> None:
    client.post("/api/auth/login", json={"email": email, "password": "Password123!"})


def _consent(client: TestClient) -> None:
    assert client.put("/api/ai/consent", json={"consented": True}).status_code == 200


def test_ai_off_returns_unavailable(real_db_client: TestClient, real_db_session: Session) -> None:
    posting = _posting(real_db_session)
    _student(real_db_session, "cl_off@example.com")
    _login(real_db_client, "cl_off@example.com")
    resp = real_db_client.post("/api/ai/cover-letter", json={"internship_id": posting.id})
    assert resp.status_code == 200
    assert resp.json() == {"text": None, "source": "unavailable"}


def test_no_consent_returns_unavailable(
    real_db_client: TestClient, real_db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    _patch_ai(monkeypatch, RecordingProvider())
    posting = _posting(real_db_session)
    _student(real_db_session, "cl_noconsent@example.com")
    _login(real_db_client, "cl_noconsent@example.com")
    resp = real_db_client.post("/api/ai/cover-letter", json={"internship_id": posting.id})
    assert resp.json()["source"] == "unavailable"


def test_empty_text_returns_unavailable(
    real_db_client: TestClient, real_db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    _patch_ai(monkeypatch, RecordingProvider(text="   "))
    posting = _posting(real_db_session)
    _student(real_db_session, "cl_empty@example.com")
    _login(real_db_client, "cl_empty@example.com")
    _consent(real_db_client)
    resp = real_db_client.post("/api/ai/cover-letter", json={"internship_id": posting.id})
    assert resp.json()["source"] == "unavailable"


def test_consent_and_ai_on_returns_ai(
    real_db_client: TestClient, real_db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    _patch_ai(monkeypatch, RecordingProvider(text="I am excited."))
    posting = _posting(real_db_session)
    _student(real_db_session, "cl_on@example.com")
    _login(real_db_client, "cl_on@example.com")
    _consent(real_db_client)
    resp = real_db_client.post("/api/ai/cover-letter", json={"internship_id": posting.id})
    assert resp.json() == {"text": "I am excited.", "source": "ai"}


def test_unknown_and_non_open_return_404(
    real_db_client: TestClient, real_db_session: Session
) -> None:
    closed = _posting(real_db_session, status=InternshipStatus.CLOSED)
    _student(real_db_session, "cl_404@example.com")
    _login(real_db_client, "cl_404@example.com")
    assert (
        real_db_client.post("/api/ai/cover-letter", json={"internship_id": 999999}).status_code
        == 404
    )
    assert (
        real_db_client.post("/api/ai/cover-letter", json={"internship_id": closed.id}).status_code
        == 404
    )


def test_extra_fields_rejected(real_db_client: TestClient, real_db_session: Session) -> None:
    posting = _posting(real_db_session)
    _student(real_db_session, "cl_extra@example.com")
    _login(real_db_client, "cl_extra@example.com")
    resp = real_db_client.post(
        "/api/ai/cover-letter", json={"internship_id": posting.id, "unexpected": "x"}
    )
    assert resp.status_code == 422


def test_signed_out_returns_401(real_db_client: TestClient) -> None:
    real_db_client.cookies.clear()
    resp = real_db_client.post("/api/ai/cover-letter", json={"internship_id": 1})
    assert resp.status_code == 401
