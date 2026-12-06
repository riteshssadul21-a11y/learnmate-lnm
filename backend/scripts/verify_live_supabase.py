"""Live cloud Supabase verification for Phase C (Checks 1-11).

Never prints secrets, tokens, passwords, or service-role keys.
Requires backend/.env to contain SUPABASE_URL, SUPABASE_ANON_KEY (and GEMINI_API_KEY
for live AI chat persistence, plus optional SUPABASE_SERVICE_ROLE_KEY for auto-cleanup).
"""

import sys
import uuid
from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.auth import create_supabase_anon_client, create_supabase_user_client  # noqa: E402
from app.config import get_settings, is_gemini_configured, is_supabase_configured  # noqa: E402
from app.main import app, create_app  # noqa: E402

ALL_TABLES = (
    "profiles",
    "subjects",
    "learning_sessions",
    "conversations",
    "messages",
    "topic_knowledge_profiles",
    "mastered_concepts",
    "knowledge_gaps",
    "verification_evidence",
    "practice_attempts",
    "learning_progress",
    "learning_analytics",
)


def _create_verified_test_user(
    *,
    api_client: TestClient,
    anon_client: Any,
    admin_client: Any | None,
    email: str,
    password: str,
    full_name: str,
    created_user_ids: list[str],
) -> tuple[str, str]:
    """Register + sign in an isolated test user cleanly; use admin confirm only if needed."""
    reg = api_client.post(
        "/api/auth/register",
        json={
            "email": email,
            "password": password,
            "full_name": full_name,
            "branch": "CSE",
            "preferred_language": "en",
        },
    )
    if reg.status_code == 200 and reg.json().get("access_token"):
        uid = reg.json()["user"]["id"]
        created_user_ids.append(uid)
    elif admin_client is not None:
        if reg.status_code == 200 and reg.json().get("user", {}).get("id"):
            uid = reg.json()["user"]["id"]
            admin_client.auth.admin.update_user_by_id(uid, {"email_confirm": True})
        else:
            created = admin_client.auth.admin.create_user(
                {
                    "email": email,
                    "password": password,
                    "email_confirm": True,
                    "user_metadata": {"full_name": full_name, "branch": "CSE"},
                }
            )
            uid = str(created.user.id)
        created_user_ids.append(uid)
    else:
        raise RuntimeError(
            f"Signup did not return access_token (status={reg.status_code}); "
            "either disable email confirmation in Supabase Auth -> Email or set SUPABASE_SERVICE_ROLE_KEY."
        )

    login = api_client.post("/api/auth/login", json={"email": email, "password": password})
    if login.status_code != 200 or not login.json().get("access_token"):
        raise RuntimeError(f"Login failed for temporary user (status={login.status_code}).")
    return uid, login.json()["access_token"]


def main() -> int:
    if not is_supabase_configured():
        print("BLOCKED: SUPABASE_URL and/or SUPABASE_ANON_KEY are missing in backend/.env.")
        return 1

    settings = get_settings()
    api_client = TestClient(app)
    anon_client = create_supabase_anon_client(settings)
    admin_client = None
    if settings.supabase_service_role_key:
        from supabase import create_client

        admin_client = create_client(settings.supabase_url, settings.supabase_service_role_key)

    created_user_ids: list[str] = []
    tag = uuid.uuid4().hex[:8]
    password = f"VerifyPhaseC!{tag}"

    try:
        # 1 & 2. Connectivity + /api/health
        health = api_client.get("/api/health")
        assert health.status_code == 200, f"/api/health returned {health.status_code}"
        h_body = health.json()
        assert h_body["supabase_configured"] is True
        assert h_body["persistence_mode"] == "supabase_postgresql"
        print("[PASS] Connectivity & /api/health confirmed live Supabase configuration.")

        # 3 & 4 (Anon part). Verify all 12 tables exist & block anon access
        for table in ALL_TABLES:
            try:
                anon_client.table(table).select("*").limit(1).execute()
                raise AssertionError(f"Anon role was able to query table '{table}' — RLS/REVOKE not applied.")
            except AssertionError:
                raise
            except Exception as exc:
                msg = str(exc)
                if "PGRST205" in msg or "does not exist" in msg.lower():
                    raise AssertionError(
                        f"Table '{table}' is missing in Supabase schema (apply migration 001)."
                    ) from exc
        print("[PASS] All 12 tables exist in PostgREST schema and reject anonymous queries.")

        # 5 & 6. Register + Login + Verify JWT against real Supabase Auth
        uid_a, token_a = _create_verified_test_user(
            api_client=api_client,
            anon_client=anon_client,
            admin_client=admin_client,
            email=f"lm.verify.a.{tag}@gmail.com",
            password=password,
            full_name="Verify Student A",
            created_user_ids=created_user_ids,
        )
        uid_b, token_b = _create_verified_test_user(
            api_client=api_client,
            anon_client=anon_client,
            admin_client=admin_client,
            email=f"lm.verify.b.{tag}@gmail.com",
            password=password,
            full_name="Verify Student B",
            created_user_ids=created_user_ids,
        )
        headers_a = {"Authorization": f"Bearer {token_a}"}
        headers_b = {"Authorization": f"Bearer {token_b}"}

        me_a = api_client.get("/api/auth/me", headers=headers_a)
        assert me_a.status_code == 200 and me_a.json()["id"] == uid_a
        print("[PASS] Temporary test user registration, login, and live JWT authentication succeeded.")

        # 4 (Authenticated RLS verification across all 12 tables)
        user_client_a = create_supabase_user_client(token_a, settings)
        user_client_b = create_supabase_user_client(token_b, settings)
        for table in ALL_TABLES:
            res = user_client_a.table(table).select("*").limit(1).execute()
            assert isinstance(res.data, list)
        print("[PASS] Authenticated student queries succeeded across all 12 RLS-protected tables.")

        # 7 & 8. Create persistent learning session, conversation, messages, and topic profile
        session_key = f"cloud-verify-{tag}"
        if not is_gemini_configured():
            raise RuntimeError("GEMINI_API_KEY is required in backend/.env for live tutor persistence check.")

        chat_resp = api_client.post(
            "/api/tutor/chat",
            headers=headers_a,
            json={
                "session_id": session_key,
                "topic": "Binary Search Trees",
                "message": "In a Binary Search Tree, why does inorder traversal produce sorted output?",
            },
        )
        assert chat_resp.status_code == 200, f"/api/tutor/chat failed: {chat_resp.status_code}"
        chat_data = chat_resp.json()
        session_uuid = chat_data["session_id"]
        assert chat_data["student_id"] == uid_a
        assert chat_data["persistence_mode"] == "supabase_postgresql"
        assert len(chat_data["topic_summary"]) >= 1
        print("[PASS] Live tutor chat created persistent session, conversation, messages, and topic profile.")

        # 9. Simulate backend restart with a fresh FastAPI application instance
        restarted_client = TestClient(create_app())
        reloaded_sess = restarted_client.get(f"/api/learning/sessions/{session_uuid}", headers=headers_a)
        assert reloaded_sess.status_code == 200
        assert len(reloaded_sess.json()["messages"]) >= 2

        reloaded_prof = restarted_client.get(
            "/api/learning/profile",
            headers=headers_a,
            params={"session_id": session_uuid},
        )
        assert reloaded_prof.status_code == 200
        assert len(reloaded_prof.json()["topics"]) >= 1
        assert reloaded_prof.json()["message_count"] >= 2
        print("[PASS] Restarted FastAPI app retrieved persisted messages and topic profiles from Supabase.")

        # 10 & 11. Cross-user isolation via FastAPI AND direct PostgREST RLS
        assert restarted_client.get(f"/api/learning/sessions/{session_uuid}", headers=headers_b).status_code == 404
        assert (
            restarted_client.get(
                "/api/learning/profile",
                headers=headers_b,
                params={"student_id": uid_a},
            ).status_code
            == 403
        )
        b_prof = restarted_client.get("/api/learning/profile", headers=headers_b).json()
        assert b_prof["topics"] == {}

        # Direct PostgREST RLS checks (Student B querying/inserting Student A rows)
        assert user_client_b.table("messages").select("*").eq("student_id", uid_a).execute().data == []
        assert (
            user_client_b.table("topic_knowledge_profiles").select("*").eq("student_id", uid_a).execute().data == []
        )
        rls_blocked = False
        try:
            user_client_b.table("learning_sessions").insert(
                {"student_id": uid_a, "title": "Cross-tenant attack"}
            ).execute()
        except Exception:
            rls_blocked = True
        assert rls_blocked, "PostgreSQL RLS failed to block Student B insert for Student A."
        print("[PASS] Cross-user isolation verified via both API and direct PostgreSQL RLS.")

        # Logout test
        assert api_client.post("/api/auth/logout", headers=headers_a).status_code == 200
        assert api_client.post("/api/auth/logout", headers=headers_b).status_code == 200
        print("[PASS] Logout verified cleanly against Supabase Auth.")
        return 0

    finally:
        if admin_client is not None:
            for uid in created_user_ids:
                try:
                    admin_client.auth.admin.delete_user(uid)
                except Exception:
                    pass
            if created_user_ids:
                print(f"[CLEANUP] Removed {len(created_user_ids)} temporary cloud test user(s).")


if __name__ == "__main__":
    raise SystemExit(main())
