"""Integration tests for POST /api/ai/course-qa access, validation, and fallback."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.models.course import Course, CourseStatus
from app.models.enrollment import Enrollment
from app.models.user import User, UserRole
from app.services.ai_provider import AIProvider, AITimeoutError, AIUpstreamError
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
    """Mock provider that records prompts and returns fixed text or raises an error."""

    def __init__(self, text: str = "Course answer.", exc: Exception | None = None) -> None:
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


def _seed_course(
    session: Session,
    status: CourseStatus = CourseStatus.PUBLISHED,
    title: str = "Algorithms",
) -> Course:
    inst = create_test_user(
        db=session,
        email=f"inst_qa_{status.value}_{title[:4]}@example.com",
        role=UserRole.INSTRUCTOR,
    )
    course = Course(
        instructor_id=inst.id,
        title=title,
        description="Graph traversal and sorting.",
        status=status,
    )
    session.add(course)
    session.commit()
    session.refresh(course)
    return course


def _enroll(session: Session, course: Course, student: User) -> None:
    session.add(Enrollment(course_id=course.id, student_id=student.id))
    session.commit()


def _login(client: TestClient, email: str) -> None:
    resp = client.post("/api/auth/login", json={"email": email, "password": "Password123!"})
    assert resp.status_code == 200


def _consent(client: TestClient) -> None:
    assert client.put("/api/ai/consent", json={"consented": True}).status_code == 200


def test_ai_off_returns_unavailable(real_db_client: TestClient, real_db_session: Session) -> None:
    course = _seed_course(real_db_session)
    student = create_test_user(
        db=real_db_session, email="qa_off@example.com", role=UserRole.STUDENT
    )
    _enroll(real_db_session, course, student)
    _login(real_db_client, student.email)

    resp = real_db_client.post(
        "/api/ai/course-qa", json={"course_id": course.id, "question": "What is covered?"}
    )
    assert resp.status_code == 200
    assert resp.json() == {"text": None, "source": "unavailable"}


def test_no_consent_returns_unavailable(
    real_db_client: TestClient, real_db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    _patch_ai(monkeypatch, RecordingProvider())
    course = _seed_course(real_db_session)
    student = create_test_user(
        db=real_db_session, email="qa_noconsent@example.com", role=UserRole.STUDENT
    )
    _enroll(real_db_session, course, student)
    _login(real_db_client, student.email)

    resp = real_db_client.post(
        "/api/ai/course-qa", json={"course_id": course.id, "question": "What is covered?"}
    )
    assert resp.status_code == 200
    assert resp.json() == {"text": None, "source": "unavailable"}


@pytest.mark.parametrize(
    "exc",
    [AITimeoutError("timeout"), AIUpstreamError("server error (500)")],
    ids=["timeout", "5xx"],
)
def test_provider_failure_returns_unavailable(
    real_db_client: TestClient,
    real_db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
    exc: Exception,
) -> None:
    _patch_ai(monkeypatch, RecordingProvider(exc=exc))
    course = _seed_course(real_db_session)
    student = create_test_user(
        db=real_db_session, email="qa_fail@example.com", role=UserRole.STUDENT
    )
    _enroll(real_db_session, course, student)
    _login(real_db_client, student.email)
    _consent(real_db_client)

    resp = real_db_client.post(
        "/api/ai/course-qa", json={"course_id": course.id, "question": "What is covered?"}
    )
    assert resp.status_code == 200
    assert resp.json() == {"text": None, "source": "unavailable"}


def test_empty_provider_text_returns_unavailable(
    real_db_client: TestClient, real_db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    _patch_ai(monkeypatch, RecordingProvider(text="   \n  "))
    course = _seed_course(real_db_session)
    student = create_test_user(
        db=real_db_session, email="qa_empty_ai@example.com", role=UserRole.STUDENT
    )
    _enroll(real_db_session, course, student)
    _login(real_db_client, student.email)
    _consent(real_db_client)

    resp = real_db_client.post(
        "/api/ai/course-qa", json={"course_id": course.id, "question": "What is covered?"}
    )
    assert resp.status_code == 200
    assert resp.json() == {"text": None, "source": "unavailable"}


def test_consent_and_ai_on_returns_ai(
    real_db_client: TestClient, real_db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    _patch_ai(monkeypatch, RecordingProvider(text="It covers graph traversal."))
    course = _seed_course(real_db_session)
    student = create_test_user(db=real_db_session, email="qa_ok@example.com", role=UserRole.STUDENT)
    _enroll(real_db_session, course, student)
    _login(real_db_client, student.email)
    _consent(real_db_client)

    resp = real_db_client.post(
        "/api/ai/course-qa", json={"course_id": course.id, "question": "What is covered?"}
    )
    assert resp.status_code == 200
    assert resp.json() == {"text": "It covers graph traversal.", "source": "ai"}


def test_not_enrolled_draft_and_unknown_return_404(
    real_db_client: TestClient, real_db_session: Session
) -> None:
    pub_course = _seed_course(real_db_session, status=CourseStatus.PUBLISHED, title="PubCourse")
    draft_course = _seed_course(real_db_session, status=CourseStatus.DRAFT, title="DraftCourse")
    student = create_test_user(
        db=real_db_session, email="qa_404@example.com", role=UserRole.STUDENT
    )
    _enroll(real_db_session, draft_course, student)
    _login(real_db_client, student.email)

    for cid in (pub_course.id, draft_course.id, 999999):
        resp = real_db_client.post(
            "/api/ai/course-qa", json={"course_id": cid, "question": "What is covered?"}
        )
        assert resp.status_code == 404


@pytest.mark.parametrize(
    "payload",
    [
        {"course_id": 1, "question": ""},
        {"course_id": 1, "question": "   \t\n  "},
        {"course_id": 1, "question": "\x00\x07\x1b"},
        {"course_id": 1, "question": "A" * 301},
        {"course_id": 1, "question": "Valid?", "extra": "bad"},
    ],
    ids=["empty", "whitespace", "ctrl_only", "too_long", "extra_field"],
)
def test_invalid_bodies_return_422(
    real_db_client: TestClient, real_db_session: Session, payload: dict[str, object]
) -> None:
    student = create_test_user(
        db=real_db_session, email="qa_422@example.com", role=UserRole.STUDENT
    )
    _login(real_db_client, student.email)
    assert real_db_client.post("/api/ai/course-qa", json=payload).status_code == 422


@pytest.mark.parametrize(
    "role",
    [UserRole.INSTRUCTOR, UserRole.ORGANIZATION, UserRole.COORDINATOR, UserRole.ADMIN],
)
def test_non_student_roles_forbidden_and_signed_out_401(
    real_db_client: TestClient, real_db_session: Session, role: UserRole
) -> None:
    real_db_client.cookies.clear()
    assert (
        real_db_client.post(
            "/api/ai/course-qa", json={"course_id": 1, "question": "Hi?"}
        ).status_code
        == 401
    )
    user = create_test_user(db=real_db_session, email=f"qa_{role.value}@example.com", role=role)
    _login(real_db_client, user.email)
    assert (
        real_db_client.post(
            "/api/ai/course-qa", json={"course_id": 1, "question": "Hi?"}
        ).status_code
        == 403
    )
