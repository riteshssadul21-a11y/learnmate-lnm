import copy
import json
from typing import Any

from fastapi import HTTPException, status

from learnmate_engine import (
    analyze_learning_state,
    decide_and_generate_visual,
    process_student_turn,
    summarize_topic_knowledge,
    tutor_core,
    update_topic_knowledge,
)

from ..auth import AuthenticatedUser, create_supabase_user_client
from ..repositories import SupabaseLearningRepository


def _sanitize_error_message(raw_message: str) -> str:
    """Prevent leaking sensitive environment tokens in HTTP responses."""
    if not raw_message:
        return "AI service request failed."
    if "AIza" in raw_message or "eyJ" in raw_message:
        return "Upstream AI provider rejected the request."
    return raw_message


def resolve_verified_student_id(
    current_user: AuthenticatedUser,
    supplied_student_id: str | None = None,
) -> str:
    """Enforce JWT subject identity and reject cross-student impersonation attempts."""
    if supplied_student_id is not None:
        cleaned = supplied_student_id.strip()
        if cleaned and cleaned != "anonymous" and cleaned != current_user.user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "code": "STUDENT_IDENTITY_MISMATCH",
                    "message": "Authenticated student identity does not match requested student_id.",
                },
            )
    return current_user.user_id


def _build_repository(
    current_user: AuthenticatedUser,
    repository: SupabaseLearningRepository | None = None,
) -> SupabaseLearningRepository:
    if repository is not None:
        return repository
    client = create_supabase_user_client(current_user.access_token)
    return SupabaseLearningRepository(client)


def run_chat_turn(
    *,
    current_user: AuthenticatedUser,
    session_id: str | None,
    message: str,
    topic: str | None = None,
    language: str = "en",
    supplied_student_id: str | None = None,
    conversation_history: list[dict[str, Any]] | None = None,
    topic_knowledge: dict[str, Any] | None = None,
    active_client: Any = None,
    repository: SupabaseLearningRepository | None = None,
) -> dict[str, Any]:
    """Execute one tutoring turn with persistent Supabase context + LearnMate AI engine."""
    student_id = resolve_verified_student_id(current_user, supplied_student_id)
    repo = _build_repository(current_user, repository)

    repo.ensure_profile(
        student_id=student_id,
        email=current_user.email,
        preferred_language=language,
    )
    session_row, conv_row = repo.resolve_or_create_session(
        student_id=student_id,
        session_id=session_id,
        topic=topic,
        language=language,
    )

    persisted_history, next_turn_index = repo.load_conversation_history(
        student_id=student_id,
        conversation_id=conv_row["id"],
    )
    history = (
        persisted_history
        if persisted_history
        else copy.deepcopy(conversation_history or [])
    )

    persisted_knowledge = repo.load_topic_knowledge(student_id=student_id)
    if topic_knowledge and not persisted_knowledge:
        knowledge = copy.deepcopy(topic_knowledge)
    else:
        knowledge = persisted_knowledge
    previous_knowledge = copy.deepcopy(knowledge)

    seeded_topic_prefix = False
    if topic and topic.strip() and not history:
        history.append({"role": "user", "parts": [{"text": f"Topic context: {topic.strip()}"}]})
        seeded_topic_prefix = True

    history_len_before = len(history)
    result = process_student_turn(
        question=message,
        conversation_history=history,
        topic_knowledge=knowledge,
        active_client=active_client,
        language=language,
    )

    turn_status = result.get("status")
    if turn_status == "missing_api_key":
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "code": "MISSING_GEMINI_API_KEY",
                "message": "GEMINI_API_KEY is not configured in the server environment.",
            },
        )

    if turn_status == "tutor_error":
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail={
                "code": "GEMINI_UPSTREAM_ERROR",
                "message": _sanitize_error_message(str(result.get("tutor_error") or "")),
            },
        )

    if turn_status == "empty_response":
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail={
                "code": "EMPTY_AI_RESPONSE",
                "message": "The AI tutor returned an empty response. Please retry.",
            },
        )

    if turn_status == "ok":
        stored_user_text = message
        if seeded_topic_prefix and len(history) > history_len_before:
            stored_user_text = f"[Topic: {topic.strip()}]\n{message}"

        model_msg = repo.append_turn_messages(
            student_id=student_id,
            conversation_id=conv_row["id"],
            start_turn_index=next_turn_index,
            user_text=stored_user_text,
            model_text=result.get("tutor_response") or "",
            strategy=result.get("strategy"),
            learning_state=(result.get("analysis") or {}).get("learning_state"),
            analysis=result.get("analysis"),
            visual_result=result.get("visual_result"),
        )
        repo.sync_topic_knowledge(
            student_id=student_id,
            topic_knowledge=knowledge,
            previous_knowledge=previous_knowledge,
            session_id=session_row["id"],
            model_message_id=model_msg.get("id"),
            analysis=result.get("analysis"),
            visual_result=result.get("visual_result"),
            event_type="tutor_turn",
        )

    topic_summary = result.get("topic_summary") or summarize_topic_knowledge(knowledge)
    return {
        "status": turn_status,
        "student_id": student_id,
        "session_id": session_row["id"],
        "strategy": result.get("strategy"),
        "tutor_response": result.get("tutor_response") or "",
        "message": result.get("message"),
        "analysis": result.get("analysis"),
        "topic_profile": result.get("topic_profile"),
        "topic_summary": topic_summary,
        "primary_gap": result.get("primary_gap"),
        "visual_result": result.get("visual_result"),
        "explicit_visual": bool(result.get("explicit_visual", False)),
        "visual_error": result.get("visual_error"),
        "persistence_mode": "supabase_postgresql",
        "conversation_history": history,
    }


def run_learning_analysis(
    *,
    current_user: AuthenticatedUser,
    session_id: str | None = None,
    supplied_student_id: str | None = None,
    conversation_history: list[dict[str, Any]] | None = None,
    topic_knowledge: dict[str, Any] | None = None,
    active_client: Any = None,
    repository: SupabaseLearningRepository | None = None,
) -> dict[str, Any]:
    """Run learnmate_engine.analyze_learning_state over persisted session data and save updates."""
    student_id = resolve_verified_student_id(current_user, supplied_student_id)
    repo = _build_repository(current_user, repository)
    repo.ensure_profile(student_id=student_id, email=current_user.email)

    resolved_session_id: str | None = None
    persisted_history: list[dict[str, Any]] = []
    if session_id:
        session_row, conv_row = repo.resolve_or_create_session(
            student_id=student_id,
            session_id=session_id,
        )
        resolved_session_id = session_row["id"]
        persisted_history, _ = repo.load_conversation_history(
            student_id=student_id,
            conversation_id=conv_row["id"],
        )

    history = (
        persisted_history
        if persisted_history
        else copy.deepcopy(conversation_history or [])
    )
    if not history:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "EMPTY_CONVERSATION",
                "message": "conversation_history is required (or start a persistent chat session first).",
            },
        )

    persisted_knowledge = repo.load_topic_knowledge(student_id=student_id)
    knowledge = persisted_knowledge if persisted_knowledge else copy.deepcopy(topic_knowledge or {})
    previous_knowledge = copy.deepcopy(knowledge)

    try:
        client = active_client if active_client is not None else tutor_core.get_gemini_client()
    except tutor_core.MissingGeminiApiKeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "code": "MISSING_GEMINI_API_KEY",
                "message": "GEMINI_API_KEY is not configured in the server environment.",
            },
        ) from exc

    analysis = analyze_learning_state(history, knowledge, active_client=client)
    latest_text = ""
    for msg in reversed(history):
        if msg.get("role") == "user":
            parts = msg.get("parts") or []
            if parts and isinstance(parts[0], dict):
                latest_text = str(parts[0].get("text") or "")
            break

    update_topic_knowledge(knowledge, analysis, latest_student_text=latest_text)
    repo.sync_topic_knowledge(
        student_id=student_id,
        topic_knowledge=knowledge,
        previous_knowledge=previous_knowledge,
        session_id=resolved_session_id,
        analysis=analysis,
        event_type="analysis_run",
    )

    return {
        "status": "ok",
        "student_id": student_id,
        "session_id": resolved_session_id or (session_id or "default"),
        "analysis": analysis,
        "topic_summary": summarize_topic_knowledge(knowledge),
        "persistence_mode": "supabase_postgresql",
    }


def get_persistent_profile(
    *,
    current_user: AuthenticatedUser,
    session_id: str | None = None,
    supplied_student_id: str | None = None,
    repository: SupabaseLearningRepository | None = None,
) -> dict[str, Any]:
    """Return authenticated student's persisted PostgreSQL topic profile."""
    student_id = resolve_verified_student_id(current_user, supplied_student_id)
    repo = _build_repository(current_user, repository)
    repo.ensure_profile(student_id=student_id, email=current_user.email)

    topic_knowledge = repo.load_topic_knowledge(student_id=student_id)
    summary = summarize_topic_knowledge(topic_knowledge)

    message_count = 0
    resolved_session_id = session_id or "default"
    if session_id:
        sessions = repo.list_sessions(student_id=student_id, limit=50)
        matched = next(
            (s for s in sessions if s["id"] == session_id or s.get("client_session_key") == session_id),
            None,
        )
        if matched:
            resolved_session_id = matched["id"]
            detail = repo.get_session_messages(student_id=student_id, session_ref=matched["id"])
            message_count = len(detail["messages"])

    return {
        "student_id": student_id,
        "session_id": resolved_session_id,
        "persistence_mode": "supabase_postgresql",
        "persistent_database_connected": True,
        "note": "Persistent multi-user Supabase PostgreSQL profile enforced by Row Level Security.",
        "topics": summary,
        "message_count": message_count,
    }


def list_student_sessions(
    *,
    current_user: AuthenticatedUser,
    repository: SupabaseLearningRepository | None = None,
) -> dict[str, Any]:
    student_id = resolve_verified_student_id(current_user)
    repo = _build_repository(current_user, repository)
    sessions = repo.list_sessions(student_id=student_id)
    return {"student_id": student_id, "sessions": sessions}


def get_student_session_detail(
    *,
    current_user: AuthenticatedUser,
    session_ref: str,
    repository: SupabaseLearningRepository | None = None,
) -> dict[str, Any]:
    student_id = resolve_verified_student_id(current_user)
    repo = _build_repository(current_user, repository)
    return repo.get_session_messages(student_id=student_id, session_ref=session_ref)


def submit_practice_attempt(
    *,
    current_user: AuthenticatedUser,
    topic: str,
    question_prompt: str,
    student_answer: str,
    is_correct: bool | None = None,
    score: float | None = None,
    feedback: str | None = None,
    concept: str | None = None,
    session_id: str | None = None,
    repository: SupabaseLearningRepository | None = None,
) -> dict[str, Any]:
    student_id = resolve_verified_student_id(current_user)
    repo = _build_repository(current_user, repository)
    repo.ensure_profile(student_id=student_id, email=current_user.email)
    attempt = repo.record_practice_attempt(
        student_id=student_id,
        topic=topic,
        question_prompt=question_prompt,
        student_answer=student_answer,
        is_correct=is_correct,
        score=score,
        feedback=feedback,
        concept=concept,
        session_ref=session_id,
    )
    return {"status": "recorded", "student_id": student_id, "attempt": attempt}


def get_student_analytics(
    *,
    current_user: AuthenticatedUser,
    repository: SupabaseLearningRepository | None = None,
) -> dict[str, Any]:
    student_id = resolve_verified_student_id(current_user)
    repo = _build_repository(current_user, repository)
    return repo.get_learning_analytics_summary(student_id=student_id)


def _try_numeric_equal(student_ans: str, expected_ans: str) -> bool | None:
    try:
        s_val = float(student_ans.strip().replace(",", ""))
        e_val = float(expected_ans.strip().replace(",", ""))
        return abs(s_val - e_val) <= 1e-6
    except ValueError:
        return None


def evaluate_and_record_practice(
    *,
    current_user: AuthenticatedUser,
    topic: str,
    concept: str | None,
    question_type: str,
    question_prompt: str,
    student_answer: str,
    expected_answer: str | None = None,
    accepted_alternatives: list[str] | None = None,
    language: str = "en",
    session_id: str | None = None,
    active_client: Any = None,
    repository: SupabaseLearningRepository | None = None,
) -> dict[str, Any]:
    """Perform deterministic + Gemini 3-way (CORRECT/VALID_ALTERNATIVE/INCORRECT) practice evaluation."""
    student_id = resolve_verified_student_id(current_user)
    repo = _build_repository(current_user, repository)
    repo.ensure_profile(student_id=student_id, email=current_user.email, preferred_language=language)

    norm_student = tutor_core.normalize_label(student_answer)
    norm_expected = tutor_core.normalize_label(expected_answer or "")
    norm_alts = [tutor_core.normalize_label(a) for a in (accepted_alternatives or []) if a and a.strip()]

    verdict: str | None = None
    evaluation_method = "deterministic_plus_gemini"
    score = 0.0
    feedback = ""
    hint = ""
    misconception_detected: str | None = None

    # 1. Deterministic fast-path where answer key or numeric equality is exact
    if expected_answer and question_type in {"mcq", "numerical"}:
        if norm_student == norm_expected or (
            question_type == "numerical" and _try_numeric_equal(student_answer, expected_answer) is True
        ):
            verdict = "CORRECT"
            evaluation_method = "deterministic"
            score = 100.0
            feedback = "Your answer matches the expected solution accurately."
        elif norm_student in norm_alts:
            verdict = "VALID_ALTERNATIVE"
            evaluation_method = "deterministic"
            score = 95.0
            feedback = "Your response represents a valid alternative form."

    # 2. Gemini 3-way reasoning evaluation when deterministic exact match isn't sufficient
    if verdict is None:
        try:
            client = active_client if active_client is not None else tutor_core.get_gemini_client()
        except tutor_core.MissingGeminiApiKeyError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail={
                    "code": "MISSING_GEMINI_API_KEY",
                    "message": "GEMINI_API_KEY is not configured in the server environment.",
                },
            ) from exc

        eval_prompt = f"""
You are a rigorous B.Tech Computer Science academic evaluator grounded in BEA 2026 3-way tutoring diagnostics.
Evaluate the student's attempt strictly using three categories:
- CORRECT: Reasoning and answer align accurately with the target concept.
- VALID_ALTERNATIVE: Reasoning/code/method differs from expected_answer yet is mathematically or algorithmically sound (do NOT mark valid alternatives incorrect).
- INCORRECT: Contains an actual conceptual, procedural, or logical flaw. Give a targeted Socratic hint without giving away the complete final solution.

Language for feedback and hint: {language}
Topic: {topic}
Concept: {concept or topic}
Question Type: {question_type}
Question: {question_prompt}
Reference Answer (if provided): {expected_answer or 'Not constrained; evaluate validity directly'}
Known Valid Alternatives: {json.dumps(accepted_alternatives or [])}
Student Response: {student_answer}

Return ONLY valid JSON:
{{
  "verdict": "CORRECT | VALID_ALTERNATIVE | INCORRECT",
  "score": 0,
  "feedback": "clear constructive reasoning feedback without spoiling full solution when incorrect",
  "hint": "one concise progressive hint if INCORRECT, else empty string",
  "misconception_detected": "short label if INCORRECT else null"
}}
"""
        try:
            raw_resp = client.models.generate_content(
                model=tutor_core.DEFAULT_TUTOR_MODEL,
                contents=[eval_prompt],
                config={"response_mime_type": "application/json"},
            )
            parsed = json.loads(raw_resp.text) if raw_resp and raw_resp.text else {}
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail={
                    "code": "GEMINI_EVALUATION_ERROR",
                    "message": _sanitize_error_message(str(exc)),
                },
            ) from exc

        candidate_verdict = str(parsed.get("verdict") or "INCORRECT").strip().upper()
        if candidate_verdict not in {"CORRECT", "VALID_ALTERNATIVE", "INCORRECT"}:
            candidate_verdict = "INCORRECT"
        verdict = candidate_verdict
        is_ok = verdict in {"CORRECT", "VALID_ALTERNATIVE"}
        raw_score = parsed.get("score")
        if isinstance(raw_score, (int, float)):
            score = float(max(0, min(100, raw_score)))
        else:
            score = 100.0 if verdict == "CORRECT" else 90.0 if verdict == "VALID_ALTERNATIVE" else 25.0
        feedback = str(parsed.get("feedback") or (
            "Sound reasoning." if is_ok else "Re-examine your core assumption and try once more."
        )).strip()
        hint = str(parsed.get("hint") or "").strip() if not is_ok else ""
        misconception_detected = parsed.get("misconception_detected") or None

    is_correct = verdict in {"CORRECT", "VALID_ALTERNATIVE"}
    attempt = repo.record_practice_attempt(
        student_id=student_id,
        topic=topic,
        question_prompt=question_prompt,
        student_answer=student_answer,
        is_correct=is_correct,
        score=score,
        feedback=f"[{verdict}] {feedback}",
        concept=concept,
        session_ref=session_id,
    )
    return {
        "status": "evaluated",
        "student_id": student_id,
        "verdict": verdict,
        "evaluation_method": evaluation_method,
        "is_correct": is_correct,
        "score": score,
        "feedback": feedback,
        "hint": hint,
        "misconception_detected": misconception_detected,
        "attempt": attempt,
    }


def generate_visual_studio_artifact(
    *,
    current_user: AuthenticatedUser,
    topic: str,
    prompt: str,
    visual_format: str | None = None,
    session_id: str | None = None,
    active_client: Any = None,
    repository: SupabaseLearningRepository | None = None,
) -> dict[str, Any]:
    """Generate a live Mermaid diagram or trace table via learnmate_engine.visual_engine."""
    student_id = resolve_verified_student_id(current_user)
    repo = _build_repository(current_user, repository)
    repo.ensure_profile(student_id=student_id, email=current_user.email)

    try:
        client = active_client if active_client is not None else tutor_core.get_gemini_client()
    except tutor_core.MissingGeminiApiKeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "code": "MISSING_GEMINI_API_KEY",
                "message": "GEMINI_API_KEY is not configured in the server environment.",
            },
        ) from exc

    knowledge = repo.load_topic_knowledge(student_id=student_id)
    tkey = tutor_core.normalize_label(topic) or "general"
    topic_profile = knowledge.get(tkey) or {
        "display_name": topic,
        "learning_state": "unknown",
        "mastered_concepts": [],
        "active_gaps": {},
        "resolved_concepts": {},
    }
    primary_gap = tutor_core.select_primary_gap(topic_profile)

    try:
        visual_result = decide_and_generate_visual(
            client=client,
            question=prompt,
            conversation_history=[{"role": "user", "parts": [{"text": f"Topic: {topic}. {prompt}"}]}],
            topic_profile=topic_profile,
            primary_gap=primary_gap,
            analysis={"topic": topic, "learning_state": topic_profile.get("learning_state", "unknown")},
            tutor_response="",
            explicit_request=True,
            preferred_format=visual_format,
            model=tutor_core.DEFAULT_TUTOR_MODEL,
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail={
                "code": "VISUAL_GENERATION_ERROR",
                "message": _sanitize_error_message(str(exc)),
            },
        ) from exc

    return {
        "status": "ok",
        "student_id": student_id,
        "visual_result": visual_result,
    }
