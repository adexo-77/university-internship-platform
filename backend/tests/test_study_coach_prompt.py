"""Prompt-content and truncation tests for the study coach system prompt."""

from __future__ import annotations

from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.clock import get_now
from app.core.config import Settings
from app.models.assignment import Assignment
from app.models.course import Course, CourseStatus
from app.models.enrollment import Enrollment
from app.models.user import User, UserRole
from app.services.ai_provider import AIProvider
from app.services.study_coach import MAX_COACH_LEN, SYSTEM_PROMPT
from tests.factories import create_test_user

AI_ON_CFG = Settings(  # type: ignore[call-arg]
    AI_ENABLED=True,
    AI_PROVIDER="mock",
    AI_DAILY_LIMIT_PER_USER=10,
    AI_DAILY_LIMIT_GLOBAL=200,
    AI_CACHE_TTL_SECONDS=0,
    AI_MAX_OUTPUT_TOKENS=400,
)


class RecordingProvider:
    """Mock provider that records prompts and returns fixed text."""

    def __init__(self, text: str = "A friendly note.") -> None:
        self.calls: list[tuple[str, str, int]] = []
        self._text = text

    def complete(self, system: str, user: str, max_tokens: int) -> str:
        self.calls.append((system, user, max_tokens))
        return self._text


def _patch_ai(monkeypatch: pytest.MonkeyPatch, provider: AIProvider) -> None:
    monkeypatch.setattr("app.services.ai_guard.settings", AI_ON_CFG)
    monkeypatch.setattr("app.services.ai_guard.get_ai_provider", lambda _cfg=None: provider)


def _student(client: TestClient, session: Session, email: str) -> User:
    user = create_test_user(db=session, email=email, role=UserRole.STUDENT)
    client.post("/api/auth/login", json={"email": email, "password": "Password123!"})
    return user


def _consent(client: TestClient) -> None:
    assert client.put("/api/ai/consent", json={"consented": True}).status_code == 200


def _seed_assignments(session: Session, student: User) -> None:
    instructor = create_test_user(
        db=session, email="scp_inst@example.com", role=UserRole.INSTRUCTOR
    )
    course = Course(instructor_id=instructor.id, title="Algorithms", status=CourseStatus.PUBLISHED)
    session.add(course)
    session.commit()
    now = get_now()
    session.add_all(
        [
            Assignment(
                course_id=course.id,
                title="Overdue Task",
                description="x",
                due_at=now - timedelta(days=1),
                max_points=30,
            ),
            Assignment(
                course_id=course.id,
                title="Upcoming Task",
                description="x",
                due_at=now + timedelta(days=2),
                max_points=30,
            ),
            Enrollment(student_id=student.id, course_id=course.id),
        ]
    )
    session.commit()


def test_system_prompt_contains_new_rules() -> None:
    lowered = SYSTEM_PROMPT.lower()
    assert "2 to 3" in lowered
    assert "under 60 words" in lowered
    assert "no lists" in lowered
    assert "no schedule" in lowered
    assert "no day names" in lowered
    assert "no invented numbers" in lowered
    assert "never contradict" in lowered


def test_prompt_contains_overdue_upcoming_and_minutes(
    real_db_client: TestClient, real_db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    provider = RecordingProvider()
    _patch_ai(monkeypatch, provider)
    student = _student(real_db_client, real_db_session, "scp_facts@example.com")
    _seed_assignments(real_db_session, student)
    _consent(real_db_client)
    real_db_client.post("/api/ai/study-coach")
    _system, user_prompt, _tokens = provider.calls[0]
    assert "Overdue: 1." in user_prompt
    assert "Upcoming: 1." in user_prompt
    assert "Total planned minutes:" in user_prompt


def test_output_longer_than_limit_is_truncated(
    real_db_client: TestClient, real_db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    _patch_ai(monkeypatch, RecordingProvider(text="y" * 500))
    _student(real_db_client, real_db_session, "scp_trunc@example.com")
    _consent(real_db_client)
    resp = real_db_client.post("/api/ai/study-coach")
    assert resp.status_code == 200
    body = resp.json()
    assert body["source"] == "ai"
    assert len(body["text"]) == MAX_COACH_LEN
