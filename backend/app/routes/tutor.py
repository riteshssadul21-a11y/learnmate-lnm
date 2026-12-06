from fastapi import APIRouter, Depends

from ..auth import AuthenticatedUser, get_current_user
from ..schemas import TutorChatRequest, TutorChatResponse
from ..services.tutor_service import run_chat_turn

router = APIRouter(prefix="/tutor", tags=["AI Tutor"])


@router.post("/chat", response_model=TutorChatResponse)
def post_tutor_chat(
    payload: TutorChatRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> TutorChatResponse:
    result = run_chat_turn(
        current_user=current_user,
        session_id=payload.session_id,
        message=payload.message,
        topic=payload.topic,
        language=payload.language,
        supplied_student_id=payload.student_id,
        conversation_history=payload.conversation_history,
        topic_knowledge=payload.topic_knowledge,
    )
    return TutorChatResponse(**result)
