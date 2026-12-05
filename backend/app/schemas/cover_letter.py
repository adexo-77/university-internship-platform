"""Pydantic schemas for the AI cover-letter draft endpoint."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class CoverLetterRequest(BaseModel):
    """Request body for a cover-letter draft. Extra fields are rejected."""

    model_config = ConfigDict(extra="forbid")

    internship_id: int = Field(description="Open internship posting to draft for")


class CoverLetterResponse(BaseModel):
    """Draft cover letter text and its source."""

    text: str | None
    source: Literal["ai", "unavailable"]
