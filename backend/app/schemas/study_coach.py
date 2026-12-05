"""Pydantic schemas for the AI study coach endpoint."""

from typing import Literal

from pydantic import BaseModel


class StudyCoachResponse(BaseModel):
    """Coach note text and the source that produced it."""

    text: str
    source: Literal["ai", "rule_based"]
