"""Pydantic schemas for the AI course Q&A endpoint."""

from __future__ import annotations

import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

_WHITESPACE_CTRL_RE = re.compile(r"[\t\r\n]+")
_OTHER_CTRL_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]")


class CourseQaRequest(BaseModel):
    """Request body for asking a question about a course. Extra fields are rejected."""

    model_config = ConfigDict(extra="forbid")

    course_id: int = Field(description="Published course ID the student is enrolled in")
    question: str = Field(description="Student question about the course (1 to 300 characters)")

    @field_validator("question")
    @classmethod
    def sanitize_and_validate_question(cls, value: str) -> str:
        """Remove control characters, strip whitespace, and enforce 1..300 char length."""
        cleaned = _OTHER_CTRL_RE.sub("", value)
        cleaned = _WHITESPACE_CTRL_RE.sub(" ", cleaned).strip()
        if not (1 <= len(cleaned) <= 300):
            raise ValueError("Question must be between 1 and 300 characters.")
        return cleaned


class CourseQaResponse(BaseModel):
    """Course Q&A answer text and its source."""

    text: str | None
    source: Literal["ai", "unavailable"]
