import json
import os
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.main import app  # noqa: E402
from tests.fakes_supabase import (  # noqa: E402
    TEST_JWT_SECRET,
    TEST_SUPABASE_ANON_KEY,
    TEST_SUPABASE_URL,
    FakeSupabaseClient,
    InMemoryPostgresWithRLS,
    mint_test_jwt,
)


class PhaseBFastAPIRegressionTests(unittest.TestCase):
    def setUp(self):
        self.db = InMemoryPostgresWithRLS()
        self.client = TestClient(app)
        self.student_id = "11111111-1111-4111-8111-111111111111"
        self.token = mint_test_jwt(user_id=self.student_id, email="phaseb@example.com")
        self.auth_headers = {"Authorization": f"Bearer {self.token}"}
        self.env_patch = patch.dict(
            os.environ,
            {
                "SUPABASE_URL": TEST_SUPABASE_URL,
                "SUPABASE_ANON_KEY": TEST_SUPABASE_ANON_KEY,
                "SUPABASE_JWT_SECRET": TEST_JWT_SECRET,
                "SUPABASE_VERIFY_SESSION_WITH_AUTH_SERVER": "false",
            },
        )
        self.env_patch.start()
        self.user_client_patch = patch(
            "app.services.tutor_service.create_supabase_user_client",
            side_effect=lambda access_token, *_args, **_kw: FakeSupabaseClient(self.db, access_token=access_token),
        )
        self.auth_user_client_patch = patch(
            "app.auth.supabase_auth.create_supabase_user_client",
            side_effect=lambda access_token, *_args, **_kw: FakeSupabaseClient(self.db, access_token=access_token),
        )
        self.user_client_patch.start()
        self.auth_user_client_patch.start()

    def tearDown(self):
        self.auth_user_client_patch.stop()
        self.user_client_patch.stop()
        self.env_patch.stop()

    def test_startup_and_health_endpoint(self):
        prev_gem = os.environ.pop("GEMINI_API_KEY", None)
        try:
            resp = self.client.get("/api/health")
            self.assertEqual(resp.status_code, 200)
            body = resp.json()
            self.assertEqual(body["status"], "ok")
            self.assertTrue(body["modules_operational"])
            self.assertFalse(body["gemini_configured"])
            self.assertTrue(body["supabase_configured"])
            self.assertEqual(body["persistence_mode"], "supabase_postgresql")
            self.assertNotIn("GEMINI_API_KEY", json.dumps(body))
        finally:
            if prev_gem is not None:
                os.environ["GEMINI_API_KEY"] = prev_gem

    def test_invalid_tutor_chat_requests(self):
        resp_empty = self.client.post(
            "/api/tutor/chat",
            headers=self.auth_headers,
            json={"session_id": "s-1", "message": "   "},
        )
        self.assertEqual(resp_empty.status_code, 422)

        resp_lang = self.client.post(
            "/api/tutor/chat",
            headers=self.auth_headers,
            json={"session_id": "s-1", "message": "Hello", "language": "fr"},
        )
        self.assertEqual(resp_lang.status_code, 422)

    def test_missing_gemini_api_key_returns_503(self):
        prev = os.environ.pop("GEMINI_API_KEY", None)
        try:
            resp = self.client.post(
                "/api/tutor/chat",
                headers=self.auth_headers,
                json={
                    "session_id": "s-missing-key",
                    "message": "Explain binary search",
                },
            )
            self.assertEqual(resp.status_code, 503)
            detail = resp.json()["detail"]
            self.assertEqual(detail["code"], "MISSING_GEMINI_API_KEY")
            self.assertNotIn("AIza", json.dumps(detail))
        finally:
            if prev is not None:
                os.environ["GEMINI_API_KEY"] = prev

    def test_tutor_chat_integrates_learnmate_engine_with_mocked_gemini(self):
        mock_gemini = MagicMock()
        mock_gemini.models.generate_content.side_effect = [
            SimpleNamespace(
                text=json.dumps({
                    "topic": "Binary Search",
                    "learning_state": "partially_understood",
                    "mastered_concepts": ["sorted array precondition"],
                    "active_gaps": [
                        {
                            "concept": "inclusive loop condition low <= high",
                            "gap_type": "misconception",
                            "evidence": "student used low < high",
                            "confidence": "high",
                        }
                    ],
                    "verified_resolved_gaps": [],
                    "strategy": "concept_clarification",
                    "reason": "Student used strict inequality for inclusive bounds.",
                })
            ),
            SimpleNamespace(
                text="When `low == high`, one candidate element remains. What happens if your loop uses `low < high`?"
            ),
            SimpleNamespace(
                text=json.dumps({
                    "should_visualize": True,
                    "reason": "Flowchart clarifies loop termination.",
                    "visual_format": "flowchart",
                    "title": "Binary Search Termination Check",
                    "mermaid_code": 'flowchart TD\n    A["low = 0, high = n - 1"] --> B{"low <= high?"}\n    B -->|Yes| C["Check mid"]',
                    "markdown_table": "",
                    "caption": "Shows inclusive loop boundary.",
                })
            ),
        ]

        with patch("learnmate_engine.tutor_core.get_gemini_client", return_value=mock_gemini):
            resp = self.client.post(
                "/api/tutor/chat",
                headers=self.auth_headers,
                json={
                    "session_id": "sess-1",
                    "message": "Draw a flowchart for binary search, why does low < high fail?",
                    "topic": "Binary Search",
                    "language": "en",
                },
            )

        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data["status"], "ok")
        self.assertEqual(data["student_id"], self.student_id)
        self.assertEqual(data["strategy"], "concept_clarification")
        self.assertIn("low == high", data["tutor_response"])
        self.assertTrue(data["visual_result"]["should_visualize"])
        self.assertEqual(data["visual_result"]["visual_format"], "flowchart")
        self.assertIn("binary search", data["topic_summary"])
        self.assertEqual(data["persistence_mode"], "supabase_postgresql")

        profile_resp = self.client.get(
            "/api/learning/profile",
            headers=self.auth_headers,
            params={"session_id": "sess-1"},
        )
        self.assertEqual(profile_resp.status_code, 200)
        profile_data = profile_resp.json()
        self.assertTrue(profile_data["persistent_database_connected"])
        self.assertIn("binary search", profile_data["topics"])
        self.assertGreaterEqual(profile_data["message_count"], 2)

    def test_gemini_api_failure_returns_502_safely(self):
        mock_gemini = MagicMock()
        mock_gemini.models.generate_content.side_effect = RuntimeError("Upstream 429 quota exceeded")

        with patch("learnmate_engine.tutor_core.get_gemini_client", return_value=mock_gemini):
            resp = self.client.post(
                "/api/tutor/chat",
                headers=self.auth_headers,
                json={
                    "session_id": "sess-err",
                    "message": "Explain recursion base case",
                },
            )

        self.assertEqual(resp.status_code, 502)
        detail = resp.json()["detail"]
        self.assertEqual(detail["code"], "GEMINI_UPSTREAM_ERROR")
        self.assertIn("429", detail["message"])

    def test_learning_analyze_and_empty_profile(self):
        empty_prof = self.client.get(
            "/api/learning/profile",
            headers=self.auth_headers,
            params={"session_id": "new-session"},
        )
        self.assertEqual(empty_prof.status_code, 200)
        self.assertEqual(empty_prof.json()["topics"], {})
        self.assertEqual(empty_prof.json()["message_count"], 0)
        self.assertTrue(empty_prof.json()["persistent_database_connected"])

        mock_gemini = MagicMock()
        mock_gemini.models.generate_content.return_value = SimpleNamespace(
            text=json.dumps({
                "topic": "Recursion",
                "learning_state": "confused",
                "mastered_concepts": [],
                "active_gaps": [
                    {
                        "concept": "base case termination",
                        "gap_type": "missing_prerequisite",
                        "evidence": "Student asked why recursion loops forever",
                        "confidence": "high",
                    }
                ],
                "verified_resolved_gaps": [],
                "strategy": "simplified_explanation",
                "reason": "Missing base case concept.",
            })
        )

        with patch("learnmate_engine.tutor_core.get_gemini_client", return_value=mock_gemini):
            resp = self.client.post(
                "/api/learning/analyze",
                headers=self.auth_headers,
                json={
                    "session_id": "sess-a",
                    "conversation_history": [
                        {"role": "user", "parts": [{"text": "Why does my recursive function never stop?"}]}
                    ],
                },
            )

        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data["analysis"]["topic"], "Recursion")
        self.assertEqual(data["analysis"]["learning_state"], "confused")
        self.assertIn("recursion", data["topic_summary"])

    def test_cors_headers_allow_learnmate_frontend(self):
        resp = self.client.options(
            "/api/health",
            headers={
                "Origin": "https://learnmate-lnm.vercel.app",
                "Access-Control-Request-Method": "GET",
            },
        )
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(
            resp.headers.get("access-control-allow-origin"),
            "https://learnmate-lnm.vercel.app",
        )


if __name__ == "__main__":
    unittest.main(verbosity=2)
