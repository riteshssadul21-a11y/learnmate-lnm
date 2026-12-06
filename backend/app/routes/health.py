from fastapi import APIRouter

import learnmate_engine
from ..config import get_settings, is_gemini_configured, is_supabase_configured
from ..schemas import HealthResponse

router = APIRouter(tags=["Health"])


@router.get("/health", response_model=HealthResponse)
def get_health() -> HealthResponse:
    settings = get_settings()
    modules_ok = all(
        hasattr(learnmate_engine, symbol)
        for symbol in (
            "process_student_turn",
            "analyze_learning_state",
            "decide_and_generate_visual",
            "summarize_topic_knowledge",
        )
    )
    gemini_ready = is_gemini_configured()
    supabase_ready = is_supabase_configured()
    return HealthResponse(
        status="ok" if modules_ok else "degraded",
        service=settings.app_name,
        version=settings.app_version,
        environment=settings.app_env,
        modules_operational=modules_ok,
        gemini_configured=gemini_ready,
        supabase_configured=supabase_ready,
        persistence_mode="supabase_postgresql" if supabase_ready else "unconfigured",
        model=settings.gemini_model,
    )
