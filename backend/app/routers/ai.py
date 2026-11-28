"""AI status, consent, and study coach endpoints for authenticated users."""

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user, require_roles
from app.models.user import User, UserRole
from app.schemas.ai import AiConsentRequest, AiStatusResponse
from app.schemas.cover_letter import CoverLetterRequest, CoverLetterResponse
from app.schemas.study_coach import StudyCoachResponse
from app.services.ai import get_ai_status, update_ai_consent
from app.services.cover_letter import get_cover_letter
from app.services.study_coach import get_study_coach

router = APIRouter(prefix="/api/ai", tags=["ai"])
require_student = require_roles(UserRole.STUDENT)


@router.get("/status", response_model=AiStatusResponse, status_code=status.HTTP_200_OK)
def read_ai_status(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AiStatusResponse:
    """Return AI availability, user consent status, and remaining daily quota."""
    return get_ai_status(db, current_user)


@router.put("/consent", response_model=AiStatusResponse, status_code=status.HTTP_200_OK)
def set_ai_consent(
    payload: AiConsentRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AiStatusResponse:
    """Accept or withdraw AI assistance consent for the signed-in user."""
    return update_ai_consent(db, current_user, payload.consented)


@router.post(
    "/study-coach",
    response_model=StudyCoachResponse,
    status_code=status.HTTP_200_OK,
    summary="Get an AI coach note for the signed-in student's study plan",
)
def post_study_coach(
    current_user: User = Depends(require_student),
    db: Session = Depends(get_db),
) -> StudyCoachResponse:
    """Return a guarded AI coach note, or the rule-based summary when AI is unavailable."""
    return get_study_coach(db, current_user)


@router.post(
    "/cover-letter",
    response_model=CoverLetterResponse,
    status_code=status.HTTP_200_OK,
    summary="Draft a cover letter with AI for an open internship",
)
def post_cover_letter(
    payload: CoverLetterRequest,
    current_user: User = Depends(require_student),
    db: Session = Depends(get_db),
) -> CoverLetterResponse:
    """Return an AI cover-letter draft for an open posting, or an unavailable result."""
    return get_cover_letter(db, current_user, payload.internship_id)
