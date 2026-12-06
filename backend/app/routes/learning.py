from fastapi import APIRouter, Depends, Query

from ..auth import AuthenticatedUser, get_current_user
from ..schemas import (
    LearningAnalyticsResponse,
    LearningAnalyzeRequest,
    LearningAnalyzeResponse,
    LearningProfileResponse,
    PracticeAttemptRequest,
    PracticeAttemptResponse,
    PracticeEvaluateRequest,
    PracticeEvaluateResponse,
    SessionDetailResponse,
    SessionListResponse,
    VisualStudioRequest,
    VisualStudioResponse,
)
from ..services.tutor_service import (
    evaluate_and_record_practice,
    generate_visual_studio_artifact,
    get_persistent_profile,
    get_student_analytics,
    get_student_session_detail,
    list_student_sessions,
    run_learning_analysis,
    submit_practice_attempt,
)

router = APIRouter(prefix="/learning", tags=["Learning Intelligence"])


@router.post("/analyze", response_model=LearningAnalyzeResponse)
def post_learning_analyze(
    payload: LearningAnalyzeRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> LearningAnalyzeResponse:
    result = run_learning_analysis(
        current_user=current_user,
        session_id=payload.session_id,
        supplied_student_id=payload.student_id,
        conversation_history=payload.conversation_history,
        topic_knowledge=payload.topic_knowledge,
    )
    return LearningAnalyzeResponse(**result)


@router.get("/profile", response_model=LearningProfileResponse)
def get_learning_profile(
    student_id: str | None = Query(default=None, max_length=128),
    session_id: str | None = Query(default="default", min_length=1, max_length=128),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> LearningProfileResponse:
    result = get_persistent_profile(
        current_user=current_user,
        session_id=session_id,
        supplied_student_id=student_id,
    )
    return LearningProfileResponse(**result)


@router.get("/sessions", response_model=SessionListResponse)
def get_sessions(
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> SessionListResponse:
    result = list_student_sessions(current_user=current_user)
    return SessionListResponse(**result)


@router.get("/sessions/{session_ref}", response_model=SessionDetailResponse)
def get_session_detail(
    session_ref: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> SessionDetailResponse:
    result = get_student_session_detail(current_user=current_user, session_ref=session_ref)
    return SessionDetailResponse(**result)


@router.post("/practice", response_model=PracticeAttemptResponse)
def post_practice_attempt(
    payload: PracticeAttemptRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> PracticeAttemptResponse:
    result = submit_practice_attempt(
        current_user=current_user,
        topic=payload.topic,
        question_prompt=payload.question_prompt,
        student_answer=payload.student_answer,
        is_correct=payload.is_correct,
        score=payload.score,
        feedback=payload.feedback,
        concept=payload.concept,
        session_id=payload.session_id,
    )
    return PracticeAttemptResponse(**result)


@router.get("/analytics", response_model=LearningAnalyticsResponse)
def get_analytics(
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> LearningAnalyticsResponse:
    result = get_student_analytics(current_user=current_user)
    return LearningAnalyticsResponse(**result)


@router.post("/practice/evaluate", response_model=PracticeEvaluateResponse)
def post_practice_evaluate(
    payload: PracticeEvaluateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> PracticeEvaluateResponse:
    result = evaluate_and_record_practice(
        current_user=current_user,
        topic=payload.topic,
        concept=payload.concept,
        question_type=payload.question_type,
        question_prompt=payload.question_prompt,
        student_answer=payload.student_answer,
        expected_answer=payload.expected_answer,
        accepted_alternatives=payload.accepted_alternatives,
        language=payload.language,
        session_id=payload.session_id,
    )
    return PracticeEvaluateResponse(**result)


@router.post("/visualize", response_model=VisualStudioResponse)
def post_learning_visualize(
    payload: VisualStudioRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> VisualStudioResponse:
    result = generate_visual_studio_artifact(
        current_user=current_user,
        topic=payload.topic,
        prompt=payload.prompt,
        visual_format=payload.visual_format,
        session_id=payload.session_id,
    )
    return VisualStudioResponse(**result)
