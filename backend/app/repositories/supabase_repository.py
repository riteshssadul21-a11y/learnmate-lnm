import logging
import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import HTTPException, status

from learnmate_engine.tutor_core import normalize_label

logger = logging.getLogger("learnmate.repository")


class DatabaseOperationError(HTTPException):
    """Raised when a PostgreSQL/Supabase operation fails unexpectedly."""

    def __init__(self, message: str = "Persistent database operation failed.") -> None:
        super().__init__(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"code": "DATABASE_ERROR", "message": message},
        )


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _is_valid_uuid(value: str | None) -> bool:
    if not value:
        return False
    try:
        uuid.UUID(str(value))
        return True
    except (ValueError, TypeError):
        return False


def _infer_subject_key_and_name(topic_display: str) -> tuple[str, str]:
    cleaned = str(topic_display or "").strip() or "general"
    norm = normalize_label(cleaned) or "general"
    return norm, cleaned


def _compute_mastery_score(
    *,
    mastered_count: int,
    active_gap_count: int,
    resolved_gap_count: int,
    learning_state: str,
) -> float:
    total_concepts = mastered_count + active_gap_count
    if total_concepts > 0:
        ratio = mastered_count / total_concepts
        bonus = min(resolved_gap_count * 2.0, 10.0)
        return round(min(100.0, max(0.0, ratio * 90.0 + bonus)), 2)

    state_defaults = {
        "understood": 85.0,
        "needs_practice": 65.0,
        "partially_understood": 50.0,
        "confused": 20.0,
        "unknown": 0.0,
    }
    return state_defaults.get(learning_state, 0.0)


class SupabaseLearningRepository:
    """Persistent PostgreSQL repository backed by user-scoped Supabase PostgREST + RLS."""

    def __init__(self, client: Any) -> None:
        self._client = client

    def _run(self, label: str, fn) -> Any:
        try:
            return fn()
        except HTTPException:
            raise
        except Exception as exc:
            logger.error("Supabase query failed during %s: %s", label, type(exc).__name__)
            raise DatabaseOperationError(f"Database operation failed during {label}.") from exc

    def ensure_profile(
        self,
        *,
        student_id: str,
        email: str | None = None,
        preferred_language: str = "en",
    ) -> dict[str, Any]:
        def _op() -> dict[str, Any]:
            existing = (
                self._client.table("profiles")
                .select("id, email, full_name, branch, semester, preferred_language")
                .eq("id", student_id)
                .execute()
            )
            if existing.data:
                return existing.data[0]
            row = {
                "id": student_id,
                "email": email,
                "preferred_language": preferred_language if preferred_language in {"en", "hi", "mr"} else "en",
            }
            inserted = self._client.table("profiles").upsert(row, on_conflict="id").execute()
            return inserted.data[0] if inserted.data else row

        return self._run("ensure_profile", _op)

    def ensure_subject(self, *, student_id: str, topic_display: str) -> dict[str, Any]:
        subject_key, display_name = _infer_subject_key_and_name(topic_display)

        def _op() -> dict[str, Any]:
            res = (
                self._client.table("subjects")
                .upsert(
                    {
                        "student_id": student_id,
                        "subject_key": subject_key,
                        "display_name": display_name,
                        "last_studied_at": _utc_now_iso(),
                    },
                    on_conflict="student_id,subject_key",
                )
                .execute()
            )
            if res.data:
                return res.data[0]
            fetched = (
                self._client.table("subjects")
                .select("*")
                .eq("student_id", student_id)
                .eq("subject_key", subject_key)
                .execute()
            )
            if not fetched.data:
                raise DatabaseOperationError("Could not persist subject record.")
            return fetched.data[0]

        return self._run("ensure_subject", _op)

    def resolve_or_create_session(
        self,
        *,
        student_id: str,
        session_id: str | None = None,
        topic: str | None = None,
        language: str = "en",
    ) -> tuple[dict[str, Any], dict[str, Any]]:
        """Resolve an existing owned session + conversation, or create both persistently."""
        session_ref = (session_id or "default").strip() or "default"

        def _op() -> tuple[dict[str, Any], dict[str, Any]]:
            session_row = None
            if _is_valid_uuid(session_ref):
                res = (
                    self._client.table("learning_sessions")
                    .select("*")
                    .eq("id", session_ref)
                    .eq("student_id", student_id)
                    .execute()
                )
                if res.data:
                    session_row = res.data[0]

            if session_row is None:
                res = (
                    self._client.table("learning_sessions")
                    .select("*")
                    .eq("student_id", student_id)
                    .eq("client_session_key", session_ref)
                    .execute()
                )
                if res.data:
                    session_row = res.data[0]

            if session_row is None:
                subject_id = None
                if topic and topic.strip():
                    subject_row = self.ensure_subject(student_id=student_id, topic_display=topic.strip())
                    subject_id = subject_row["id"]
                insert_payload = {
                    "student_id": student_id,
                    "subject_id": subject_id,
                    "client_session_key": session_ref,
                    "title": f"{topic.strip()} Session" if topic and topic.strip() else "Learning Session",
                    "active_topic": topic.strip() if topic and topic.strip() else None,
                    "language": language if language in {"en", "hi", "mr"} else "en",
                    "status": "active",
                    "last_activity_at": _utc_now_iso(),
                }
                created = self._client.table("learning_sessions").insert(insert_payload).execute()
                if not created.data:
                    raise DatabaseOperationError("Failed to create persistent learning session.")
                session_row = created.data[0]

            conv_res = (
                self._client.table("conversations")
                .select("*")
                .eq("session_id", session_row["id"])
                .eq("student_id", student_id)
                .execute()
            )
            if conv_res.data:
                conv_row = conv_res.data[0]
            else:
                conv_insert = (
                    self._client.table("conversations")
                    .insert(
                        {
                            "student_id": student_id,
                            "session_id": session_row["id"],
                            "topic_key": normalize_label(topic) if topic else None,
                            "title": session_row.get("title") or "Tutor Conversation",
                        }
                    )
                    .execute()
                )
                if not conv_insert.data:
                    raise DatabaseOperationError("Failed to create conversation thread.")
                conv_row = conv_insert.data[0]

            return session_row, conv_row

        return self._run("resolve_or_create_session", _op)

    def load_conversation_history(
        self,
        *,
        student_id: str,
        conversation_id: str,
    ) -> tuple[list[dict[str, Any]], int]:
        def _op() -> tuple[list[dict[str, Any]], int]:
            res = (
                self._client.table("messages")
                .select("id, turn_index, role, content, strategy, learning_state, visual_payload, created_at")
                .eq("conversation_id", conversation_id)
                .eq("student_id", student_id)
                .order("turn_index", desc=False)
                .execute()
            )
            rows = res.data or []
            history = [
                {"role": row["role"], "parts": [{"text": row["content"]}]}
                for row in rows
            ]
            next_turn = (rows[-1]["turn_index"] + 1) if rows else 0
            return history, next_turn

        return self._run("load_conversation_history", _op)

    def load_topic_knowledge(self, *, student_id: str) -> dict[str, Any]:
        """Reconstruct full LearnMate topic_knowledge dict from normalized DB tables."""

        def _op() -> dict[str, Any]:
            profiles_res = (
                self._client.table("topic_knowledge_profiles")
                .select("*")
                .eq("student_id", student_id)
                .execute()
            )
            profile_rows = profiles_res.data or []
            if not profile_rows:
                return {}

            mastered_res = (
                self._client.table("mastered_concepts")
                .select("*")
                .eq("student_id", student_id)
                .execute()
            )
            gaps_res = (
                self._client.table("knowledge_gaps")
                .select("*")
                .eq("student_id", student_id)
                .execute()
            )
            evidence_res = (
                self._client.table("verification_evidence")
                .select("*")
                .eq("student_id", student_id)
                .order("verified_at", desc=False)
                .execute()
            )

            latest_evidence_by_gap: dict[str, dict[str, Any]] = {}
            for ev in evidence_res.data or []:
                latest_evidence_by_gap[ev["gap_id"]] = ev

            topic_knowledge: dict[str, Any] = {}
            id_to_topic_key: dict[str, str] = {}

            for row in profile_rows:
                tkey = row["topic_key"]
                id_to_topic_key[row["id"]] = tkey
                topic_knowledge[tkey] = {
                    "display_name": row.get("display_name") or tkey,
                    "learning_state": row.get("learning_state") or "unknown",
                    "mastered_concepts": [],
                    "active_gaps": {},
                    "resolved_concepts": {},
                    "concept_statuses": {},
                }

            for m in mastered_res.data or []:
                tkey = id_to_topic_key.get(m["topic_profile_id"])
                if not tkey:
                    continue
                profile = topic_knowledge[tkey]
                cname = m["concept_name"]
                ckey = m["concept_key"]
                if cname not in profile["mastered_concepts"]:
                    profile["mastered_concepts"].append(cname)
                profile["concept_statuses"][ckey] = {"concept": cname, "status": "mastered"}

            for g in gaps_res.data or []:
                tkey = id_to_topic_key.get(g["topic_profile_id"])
                if not tkey:
                    continue
                profile = topic_knowledge[tkey]
                ckey = g["concept_key"]
                cname = g["concept_name"]
                if g["status"] == "active":
                    profile["active_gaps"][ckey] = {
                        "concept": cname,
                        "status": "active",
                        "gap_type": g["gap_type"],
                        "evidence": g.get("evidence") or "",
                        "confidence": g.get("confidence") or "medium",
                        "attempts": int(g.get("attempts") or 1),
                        "awaiting_verification": bool(g.get("awaiting_verification", False)),
                    }
                    profile["concept_statuses"][ckey] = {"concept": cname, "status": "active"}
                elif g["status"] == "resolved":
                    ev = latest_evidence_by_gap.get(g["id"])
                    profile["resolved_concepts"][ckey] = {
                        "concept": cname,
                        "status": "resolved",
                        "previous_gap_type": ev["previous_gap_type"] if ev else g["gap_type"],
                        "resolution_evidence": ev["resolution_evidence"] if ev else (g.get("evidence") or ""),
                        "attempts": int(g.get("attempts") or 1),
                    }
                    profile["concept_statuses"][ckey] = {"concept": cname, "status": "resolved"}

            return topic_knowledge

        return self._run("load_topic_knowledge", _op)

    def append_turn_messages(
        self,
        *,
        student_id: str,
        conversation_id: str,
        start_turn_index: int,
        user_text: str,
        model_text: str,
        strategy: str | None,
        learning_state: str | None,
        analysis: dict[str, Any] | None,
        visual_result: dict[str, Any] | None,
    ) -> dict[str, Any]:
        """Persist the student prompt and tutor response messages."""

        def _op() -> dict[str, Any]:
            rows = [
                {
                    "conversation_id": conversation_id,
                    "student_id": student_id,
                    "turn_index": start_turn_index,
                    "role": "user",
                    "content": user_text,
                },
                {
                    "conversation_id": conversation_id,
                    "student_id": student_id,
                    "turn_index": start_turn_index + 1,
                    "role": "model",
                    "content": model_text,
                    "strategy": strategy,
                    "learning_state": learning_state,
                    "analysis_snapshot": analysis,
                    "visual_payload": visual_result,
                },
            ]
            res = self._client.table("messages").insert(rows).execute()
            inserted = res.data or []
            model_msg = next((r for r in inserted if r.get("role") == "model"), inserted[-1] if inserted else {})
            return model_msg

        return self._run("append_turn_messages", _op)

    def sync_topic_knowledge(
        self,
        *,
        student_id: str,
        topic_knowledge: dict[str, Any],
        previous_knowledge: dict[str, Any] | None = None,
        session_id: str | None = None,
        model_message_id: str | None = None,
        analysis: dict[str, Any] | None = None,
        visual_result: dict[str, Any] | None = None,
        event_type: str = "tutor_turn",
    ) -> None:
        """Persist topic profiles, mastered concepts, gaps, evidence, progress, and analytics."""
        prev = previous_knowledge or {}
        now_iso = _utc_now_iso()
        active_topic_key = normalize_label((analysis or {}).get("topic") or "")

        def _op() -> None:
            for topic_key, profile in topic_knowledge.items():
                display_name = profile.get("display_name") or topic_key
                subject_row = self.ensure_subject(student_id=student_id, topic_display=display_name)
                existing_tp_res = (
                    self._client.table("topic_knowledge_profiles")
                    .select("id, total_turns")
                    .eq("student_id", student_id)
                    .eq("topic_key", topic_key)
                    .execute()
                )
                prev_turns = int(existing_tp_res.data[0]["total_turns"]) if existing_tp_res.data else 0
                is_current_topic = (topic_key == active_topic_key) or not active_topic_key
                tp_payload = {
                    "student_id": student_id,
                    "subject_id": subject_row["id"],
                    "topic_key": topic_key,
                    "display_name": display_name,
                    "learning_state": profile.get("learning_state") or "unknown",
                    "last_strategy": (analysis or {}).get("strategy") if is_current_topic else None,
                    "last_reason": (analysis or {}).get("reason") if is_current_topic else None,
                    "total_turns": prev_turns + (1 if is_current_topic else 0),
                    "last_studied_at": now_iso,
                }
                tp_res = (
                    self._client.table("topic_knowledge_profiles")
                    .upsert(tp_payload, on_conflict="student_id,topic_key")
                    .execute()
                )
                if not tp_res.data:
                    raise DatabaseOperationError("Failed to persist topic knowledge profile.")
                topic_profile_id = tp_res.data[0]["id"]

                prev_topic = prev.get(topic_key) or {}
                prev_active_gaps = prev_topic.get("active_gaps") or {}
                prev_resolved = prev_topic.get("resolved_concepts") or {}
                prev_mastered_keys = {normalize_label(c) for c in (prev_topic.get("mastered_concepts") or [])}

                # Sync mastered_concepts (remove regressions back into active gaps)
                active_gap_keys = set((profile.get("active_gaps") or {}).keys())
                for gap_ckey in active_gap_keys:
                    if gap_ckey in prev_mastered_keys:
                        (
                            self._client.table("mastered_concepts")
                            .delete()
                            .eq("topic_profile_id", topic_profile_id)
                            .eq("concept_key", gap_ckey)
                            .execute()
                        )

                resolved_keys = set((profile.get("resolved_concepts") or {}).keys())
                for concept_name in profile.get("mastered_concepts") or []:
                    ckey = normalize_label(concept_name)
                    if not ckey or ckey in active_gap_keys:
                        continue
                    source = "resolved_gap" if ckey in resolved_keys else "demonstrated"
                    self._client.table("mastered_concepts").upsert(
                        {
                            "topic_profile_id": topic_profile_id,
                            "student_id": student_id,
                            "concept_key": ckey,
                            "concept_name": concept_name,
                            "source": source,
                        },
                        on_conflict="topic_profile_id,concept_key",
                    ).execute()
                    if ckey not in prev_mastered_keys:
                        self._client.table("learning_analytics").insert(
                            {
                                "student_id": student_id,
                                "session_id": session_id,
                                "topic_profile_id": topic_profile_id,
                                "event_type": "concept_mastered",
                                "learning_state": profile.get("learning_state"),
                                "strategy": (analysis or {}).get("strategy"),
                                "topic_key": topic_key,
                                "concept_key": ckey,
                                "metadata": {"concept_name": concept_name, "source": source},
                            }
                        ).execute()

                # Upsert active gaps
                for ckey, gap in (profile.get("active_gaps") or {}).items():
                    gap_row = {
                        "topic_profile_id": topic_profile_id,
                        "student_id": student_id,
                        "concept_key": ckey,
                        "concept_name": gap["concept"],
                        "status": "active",
                        "gap_type": gap["gap_type"],
                        "evidence": gap.get("evidence") or "",
                        "confidence": gap.get("confidence") or "medium",
                        "attempts": int(gap.get("attempts") or 1),
                        "awaiting_verification": bool(gap.get("awaiting_verification", False)),
                        "resolved_at": None,
                    }
                    self._client.table("knowledge_gaps").upsert(
                        gap_row,
                        on_conflict="topic_profile_id,concept_key",
                    ).execute()
                    if ckey not in prev_active_gaps:
                        self._client.table("learning_analytics").insert(
                            {
                                "student_id": student_id,
                                "session_id": session_id,
                                "topic_profile_id": topic_profile_id,
                                "event_type": "gap_detected",
                                "learning_state": profile.get("learning_state"),
                                "strategy": (analysis or {}).get("strategy"),
                                "topic_key": topic_key,
                                "concept_key": ckey,
                                "metadata": {
                                    "concept_name": gap["concept"],
                                    "gap_type": gap["gap_type"],
                                    "confidence": gap.get("confidence") or "medium",
                                },
                            }
                        ).execute()

                # Upsert resolved concepts + record verification evidence for newly resolved gaps
                for ckey, item in (profile.get("resolved_concepts") or {}).items():
                    res_payload = {
                        "topic_profile_id": topic_profile_id,
                        "student_id": student_id,
                        "concept_key": ckey,
                        "concept_name": item["concept"],
                        "status": "resolved",
                        "gap_type": item.get("previous_gap_type") or "needs_practice",
                        "evidence": item.get("resolution_evidence") or "",
                        "confidence": "high",
                        "attempts": int(item.get("attempts") or 1),
                        "awaiting_verification": False,
                        "resolved_at": now_iso,
                    }
                    gap_res = self._client.table("knowledge_gaps").upsert(
                        res_payload,
                        on_conflict="topic_profile_id,concept_key",
                    ).execute()
                    gap_id = gap_res.data[0]["id"] if gap_res.data else None
                    if ckey not in prev_resolved and gap_id:
                        self._client.table("verification_evidence").insert(
                            {
                                "gap_id": gap_id,
                                "student_id": student_id,
                                "session_id": session_id,
                                "message_id": model_message_id,
                                "previous_gap_type": item.get("previous_gap_type") or "needs_practice",
                                "resolution_evidence": item.get("resolution_evidence") or "",
                                "verified_by_strategy": (analysis or {}).get("strategy"),
                            }
                        ).execute()
                        self._client.table("learning_analytics").insert(
                            {
                                "student_id": student_id,
                                "session_id": session_id,
                                "topic_profile_id": topic_profile_id,
                                "event_type": "gap_resolved",
                                "learning_state": profile.get("learning_state"),
                                "strategy": (analysis or {}).get("strategy"),
                                "topic_key": topic_key,
                                "concept_key": ckey,
                                "metadata": {
                                    "concept_name": item["concept"],
                                    "previous_gap_type": item.get("previous_gap_type"),
                                },
                            }
                        ).execute()

                # Recompute and persist learning_progress from real tracked counts
                mastered_count = len(profile.get("mastered_concepts") or [])
                active_gap_count = len(profile.get("active_gaps") or {})
                resolved_gap_count = len(profile.get("resolved_concepts") or {})
                mastery_score = _compute_mastery_score(
                    mastered_count=mastered_count,
                    active_gap_count=active_gap_count,
                    resolved_gap_count=resolved_gap_count,
                    learning_state=profile.get("learning_state") or "unknown",
                )
                self._client.table("learning_progress").upsert(
                    {
                        "student_id": student_id,
                        "topic_profile_id": topic_profile_id,
                        "mastery_score": mastery_score,
                        "mastered_count": mastered_count,
                        "active_gap_count": active_gap_count,
                        "resolved_gap_count": resolved_gap_count,
                        "last_session_id": session_id,
                    },
                    on_conflict="student_id,topic_profile_id",
                ).execute()

                # Roll up subject mastery from student's progress
                self._client.table("subjects").update(
                    {"overall_mastery": mastery_score, "last_studied_at": now_iso}
                ).eq("id", subject_row["id"]).eq("student_id", student_id).execute()

                if is_current_topic:
                    self._client.table("learning_analytics").insert(
                        {
                            "student_id": student_id,
                            "session_id": session_id,
                            "topic_profile_id": topic_profile_id,
                            "event_type": event_type,
                            "learning_state": profile.get("learning_state"),
                            "strategy": (analysis or {}).get("strategy"),
                            "topic_key": topic_key,
                            "metadata": {"display_name": display_name},
                        }
                    ).execute()
                    if visual_result and visual_result.get("should_visualize"):
                        self._client.table("learning_analytics").insert(
                            {
                                "student_id": student_id,
                                "session_id": session_id,
                                "topic_profile_id": topic_profile_id,
                                "event_type": "visual_generated",
                                "learning_state": profile.get("learning_state"),
                                "strategy": (analysis or {}).get("strategy"),
                                "topic_key": topic_key,
                                "metadata": {
                                    "visual_format": visual_result.get("visual_format"),
                                    "title": visual_result.get("title"),
                                },
                            }
                        ).execute()

            if session_id:
                session_update: dict[str, Any] = {"last_activity_at": now_iso}
                if analysis and analysis.get("topic") and analysis.get("topic") != "unknown":
                    session_update["active_topic"] = analysis["topic"]
                (
                    self._client.table("learning_sessions")
                    .update(session_update)
                    .eq("id", session_id)
                    .eq("student_id", student_id)
                    .execute()
                )

        self._run("sync_topic_knowledge", _op)

    def list_sessions(self, *, student_id: str, limit: int = 25) -> list[dict[str, Any]]:
        def _op() -> list[dict[str, Any]]:
            res = (
                self._client.table("learning_sessions")
                .select("id, client_session_key, title, active_topic, language, status, started_at, last_activity_at")
                .eq("student_id", student_id)
                .order("last_activity_at", desc=True)
                .limit(limit)
                .execute()
            )
            return res.data or []

        return self._run("list_sessions", _op)

    def get_session_messages(self, *, student_id: str, session_ref: str) -> dict[str, Any]:
        def _op() -> dict[str, Any]:
            session_row = None
            if _is_valid_uuid(session_ref):
                s_res = (
                    self._client.table("learning_sessions")
                    .select("*")
                    .eq("id", session_ref)
                    .eq("student_id", student_id)
                    .execute()
                )
                if s_res.data:
                    session_row = s_res.data[0]
            if session_row is None:
                s_res = (
                    self._client.table("learning_sessions")
                    .select("*")
                    .eq("student_id", student_id)
                    .eq("client_session_key", session_ref)
                    .execute()
                )
                if s_res.data:
                    session_row = s_res.data[0]
            if session_row is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail={"code": "SESSION_NOT_FOUND", "message": "Learning session not found."},
                )

            c_res = (
                self._client.table("conversations")
                .select("id")
                .eq("session_id", session_row["id"])
                .eq("student_id", student_id)
                .execute()
            )
            messages: list[dict[str, Any]] = []
            if c_res.data:
                m_res = (
                    self._client.table("messages")
                    .select("id, turn_index, role, content, strategy, learning_state, visual_payload, created_at")
                    .eq("conversation_id", c_res.data[0]["id"])
                    .eq("student_id", student_id)
                    .order("turn_index", desc=False)
                    .execute()
                )
                messages = m_res.data or []
            return {"session": session_row, "messages": messages}

        return self._run("get_session_messages", _op)

    def record_practice_attempt(
        self,
        *,
        student_id: str,
        topic: str,
        question_prompt: str,
        student_answer: str,
        is_correct: bool | None = None,
        score: float | None = None,
        feedback: str | None = None,
        concept: str | None = None,
        session_ref: str | None = None,
    ) -> dict[str, Any]:
        topic_key = normalize_label(topic) or "general"

        def _op() -> dict[str, Any]:
            session_id = None
            if session_ref:
                session_row, _ = self.resolve_or_create_session(
                    student_id=student_id,
                    session_id=session_ref,
                    topic=topic,
                )
                session_id = session_row["id"]

            tp_res = (
                self._client.table("topic_knowledge_profiles")
                .select("id")
                .eq("student_id", student_id)
                .eq("topic_key", topic_key)
                .execute()
            )
            topic_profile_id = tp_res.data[0]["id"] if tp_res.data else None

            insert_res = (
                self._client.table("practice_attempts")
                .insert(
                    {
                        "student_id": student_id,
                        "topic_profile_id": topic_profile_id,
                        "session_id": session_id,
                        "concept_key": normalize_label(concept) if concept else None,
                        "question_prompt": question_prompt,
                        "student_answer": student_answer,
                        "is_correct": is_correct,
                        "score": score,
                        "feedback": feedback,
                    }
                )
                .execute()
            )
            attempt = insert_res.data[0] if insert_res.data else {}

            self._client.table("learning_analytics").insert(
                {
                    "student_id": student_id,
                    "session_id": session_id,
                    "topic_profile_id": topic_profile_id,
                    "event_type": "practice_attempt",
                    "topic_key": topic_key,
                    "concept_key": normalize_label(concept) if concept else None,
                    "metadata": {"is_correct": is_correct, "score": score},
                }
            ).execute()

            if topic_profile_id:
                attempts_res = (
                    self._client.table("practice_attempts")
                    .select("is_correct")
                    .eq("student_id", student_id)
                    .eq("topic_profile_id", topic_profile_id)
                    .execute()
                )
                graded = [r["is_correct"] for r in (attempts_res.data or []) if r.get("is_correct") is not None]
                if graded:
                    acc = round((sum(1 for g in graded if g) / len(graded)) * 100.0, 2)
                    (
                        self._client.table("learning_progress")
                        .update({"practice_accuracy": acc})
                        .eq("student_id", student_id)
                        .eq("topic_profile_id", topic_profile_id)
                        .execute()
                    )

            return attempt

        return self._run("record_practice_attempt", _op)

    def get_learning_analytics_summary(self, *, student_id: str) -> dict[str, Any]:
        def _op() -> dict[str, Any]:
            subjects = (
                self._client.table("subjects")
                .select("id, subject_key, display_name, overall_mastery, last_studied_at")
                .eq("student_id", student_id)
                .execute()
            ).data or []
            progress = (
                self._client.table("learning_progress")
                .select("*")
                .eq("student_id", student_id)
                .execute()
            ).data or []
            recent_events = (
                self._client.table("learning_analytics")
                .select("id, event_type, learning_state, strategy, topic_key, concept_key, metadata, recorded_at")
                .eq("student_id", student_id)
                .order("recorded_at", desc=True)
                .limit(30)
                .execute()
            ).data or []
            practice = (
                self._client.table("practice_attempts")
                .select("id, topic_profile_id, concept_key, question_prompt, is_correct, score, attempted_at")
                .eq("student_id", student_id)
                .order("attempted_at", desc=True)
                .limit(20)
                .execute()
            ).data or []
            return {
                "student_id": student_id,
                "subjects": subjects,
                "progress": progress,
                "recent_events": recent_events,
                "practice_attempts": practice,
            }

        return self._run("get_learning_analytics_summary", _op)
