import json
import os
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
import jwt
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.main import app, create_app  # noqa: E402
from tests.fakes_supabase import (  # noqa: E402
    TEST_JWT_SECRET,
    TEST_SUPABASE_ANON_KEY,
    TEST_SUPABASE_URL,
    FakeSupabaseClient,
    InMemoryPostgresWithRLS,
    mint_test_jwt,
)


class PhaseCSupabaseTests(unittest.TestCase):
    def setUp(self):
        self.db = InMemoryPostgresWithRLS()
        self.client = TestClient(app)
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

        self.anon_patch = patch(
            "app.auth.supabase_auth.create_supabase_anon_client",
            side_effect=lambda *_args, **_kw: FakeSupabaseClient(self.db),
        )
        self.auth_user_patch = patch(
            "app.auth.supabase_auth.create_supabase_user_client",
            side_effect=lambda access_token, *_args, **_kw: FakeSupabaseClient(self.db, access_token=access_token),
        )
        self.service_user_patch = patch(
            "app.services.tutor_service.create_supabase_user_client",
            side_effect=lambda access_token, *_args, **_kw: FakeSupabaseClient(self.db, access_token=access_token),
        )
        self.anon_patch.start()
        self.auth_user_patch.start()
        self.service_user_patch.start()

    def tearDown(self):
        self.service_user_patch.stop()
        self.auth_user_patch.stop()
        self.anon_patch.stop()
        self.env_patch.stop()

    def _register_and_headers(self, email: str, full_name: str) -> tuple[str, dict[str, str]]:
        resp = self.client.post(
            "/api/auth/register",
            json={
                "email": email,
                "password": "StrongPassword#123",
                "full_name": full_name,
                "institution": "LNMIIT",
                "branch": "CSE",
                "semester": 4,
                "preferred_language": "en",
            },
        )
        self.assertEqual(resp.status_code, 200, resp.text)
        body = resp.json()
        return body["user"]["id"], {"Authorization": f"Bearer {body['access_token']}"}

    def test_1_database_connection_and_unconfigured_fails_explicitly(self):
        # Missing Supabase config must fail explicitly (no fake fallback)
        with patch.dict(os.environ, {"SUPABASE_URL": "", "SUPABASE_ANON_KEY": ""}):
            health = self.client.get("/api/health").json()
            self.assertFalse(health["supabase_configured"])
            self.assertEqual(health["persistence_mode"], "unconfigured")

            token = mint_test_jwt(user_id="11111111-1111-4111-8111-111111111111")
            resp = self.client.get(
                "/api/learning/profile",
                headers={"Authorization": f"Bearer {token}"},
            )
            self.assertEqual(resp.status_code, 503)
            self.assertEqual(resp.json()["detail"]["code"], "SUPABASE_NOT_CONFIGURED")

        # Valid connection checks clean persistent profile query
        uid, headers = self._register_and_headers("conn@lnmiit.ac.in", "Conn Student")
        prof = self.client.get("/api/learning/profile", headers=headers)
        self.assertEqual(prof.status_code, 200)
        self.assertEqual(prof.json()["student_id"], uid)
        self.assertTrue(prof.json()["persistent_database_connected"])

    def test_2_user_registration_duplicate_and_profile(self):
        uid, headers = self._register_and_headers("aarav@lnmiit.ac.in", "Aarav Sharma")
        me = self.client.get("/api/auth/me", headers=headers)
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.json()["id"], uid)
        self.assertEqual(me.json()["full_name"], "Aarav Sharma")

        dup = self.client.post(
            "/api/auth/register",
            json={"email": "aarav@lnmiit.ac.in", "password": "StrongPassword#123"},
        )
        self.assertEqual(dup.status_code, 409)
        self.assertEqual(dup.json()["detail"]["code"], "USER_ALREADY_EXISTS")

    def test_3_login_and_logout_flow_and_revocation(self):
        self._register_and_headers("diya@lnmiit.ac.in", "Diya Verma")

        bad_login = self.client.post(
            "/api/auth/login",
            json={"email": "diya@lnmiit.ac.in", "password": "WrongPassword!"},
        )
        self.assertEqual(bad_login.status_code, 401)

        good_login = self.client.post(
            "/api/auth/login",
            json={"email": "diya@lnmiit.ac.in", "password": "StrongPassword#123"},
        )
        self.assertEqual(good_login.status_code, 200)
        access_token = good_login.json()["access_token"]
        headers = {"Authorization": f"Bearer {access_token}"}

        def _fake_logout(url, headers=None, timeout=10.0):
            token = headers["Authorization"].split(" ", 1)[1]
            self.db.revoked_tokens.add(token)
            return SimpleNamespace(status_code=204)

        with patch("app.auth.supabase_auth.httpx.post", side_effect=_fake_logout):
            logout_resp = self.client.post("/api/auth/logout", headers=headers)
            self.assertEqual(logout_resp.status_code, 200)
            self.assertEqual(logout_resp.json()["status"], "logged_out")

        # When session server verification is enabled, revoked token must be rejected
        with patch.dict(os.environ, {"SUPABASE_VERIFY_SESSION_WITH_AUTH_SERVER": "true"}):
            after_logout = self.client.get("/api/auth/me", headers=headers)
            self.assertEqual(after_logout.status_code, 401)
            self.assertIn(
                after_logout.json()["detail"]["code"],
                {"SESSION_REVOKED", "SESSION_INVALID"},
            )

    def test_4_jwt_validation_hs256_and_asymmetric_jwks(self):
        uid = "22222222-2222-4222-8222-222222222222"
        expired = mint_test_jwt(user_id=uid, expires_delta_seconds=-60)
        self.assertEqual(
            self.client.get("/api/auth/me", headers={"Authorization": f"Bearer {expired}"}).status_code,
            401,
        )

        tampered = mint_test_jwt(user_id=uid, secret="wrong-secret-01234567890123456789012345")
        self.assertEqual(
            self.client.get("/api/auth/me", headers={"Authorization": f"Bearer {tampered}"}).status_code,
            401,
        )

        wrong_aud = mint_test_jwt(user_id=uid, audience="anon")
        self.assertEqual(
            self.client.get("/api/auth/me", headers={"Authorization": f"Bearer {wrong_aud}"}).status_code,
            401,
        )

        # Verify RS256 JWKS verification path
        private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        public_pem = private_key.public_key().public_bytes(
            serialization.Encoding.PEM,
            serialization.PublicFormat.SubjectPublicKeyInfo,
        )
        private_pem = private_key.private_bytes(
            serialization.Encoding.PEM,
            serialization.PrivateFormat.PKCS8,
            serialization.NoEncryption(),
        )
        rs_token = jwt.encode(
            {
                "sub": uid,
                "email": "jwks@lnmiit.ac.in",
                "role": "authenticated",
                "aud": "authenticated",
                "iss": f"{TEST_SUPABASE_URL}/auth/v1",
                "exp": 4102444800,
            },
            private_pem,
            algorithm="RS256",
            headers={"kid": "test-kid-1"},
        )
        fake_jwk_client = MagicMock()
        fake_jwk_client.get_signing_key_from_jwt.return_value = SimpleNamespace(key=public_pem)
        with patch("app.auth.supabase_auth._get_jwk_client", return_value=fake_jwk_client):
            rs_resp = self.client.get("/api/auth/me", headers={"Authorization": f"Bearer {rs_token}"})
            self.assertEqual(rs_resp.status_code, 200)
            self.assertEqual(rs_resp.json()["id"], uid)

    def test_5_6_7_8_authenticated_persistence_across_restart_and_gap_resolution(self):
        uid, headers = self._register_and_headers("rohan@lnmiit.ac.in", "Rohan Kulkarni")

        mock_gemini = MagicMock()
        # Turn 1: detect active gap on Dynamic Programming
        mock_gemini.models.generate_content.side_effect = [
            SimpleNamespace(
                text=json.dumps({
                    "topic": "Dynamic Programming",
                    "learning_state": "partially_understood",
                    "mastered_concepts": ["overlapping subproblems"],
                    "active_gaps": [
                        {
                            "concept": "memoization base case",
                            "gap_type": "misconception",
                            "evidence": "Forgot to store base case values in dp table",
                            "confidence": "high",
                        }
                    ],
                    "verified_resolved_gaps": [],
                    "strategy": "concept_clarification",
                    "reason": "Student missed memoizing base cases.",
                })
            ),
            SimpleNamespace(text="Before recursing, what should dp[0] and dp[1] return?"),
            SimpleNamespace(text=json.dumps({"should_visualize": False, "reason": "Text enough"})),
        ]

        with patch("learnmate_engine.tutor_core.get_gemini_client", return_value=mock_gemini):
            turn1 = self.client.post(
                "/api/tutor/chat",
                headers=headers,
                json={
                    "session_id": "dp-session-1",
                    "message": "Why does my DP fibonacci throw KeyError?",
                    "topic": "Dynamic Programming",
                },
            )
        self.assertEqual(turn1.status_code, 200)
        session_uuid = turn1.json()["session_id"]

        # Simulate backend restart: create a brand-new FastAPI app + TestClient over same PostgreSQL state
        restarted_client = TestClient(create_app())

        # Turn 2 in a NEW session still retrieves student's prior knowledge profile and verifies gap resolution
        mock_gemini_turn2 = MagicMock()
        mock_gemini_turn2.models.generate_content.side_effect = [
            SimpleNamespace(
                text=json.dumps({
                    "topic": "Dynamic Programming",
                    "learning_state": "understood",
                    "mastered_concepts": ["overlapping subproblems", "memoization base case"],
                    "active_gaps": [],
                    "verified_resolved_gaps": [
                        {
                            "concept": "memoization base case",
                            "evidence": "Student explained returning dp[0]=0 and dp[1]=1 stops recursion before lookup",
                        }
                    ],
                    "strategy": "challenging_example",
                    "reason": "Concrete explanation resolved base case gap.",
                })
            ),
            SimpleNamespace(text="Exact right! Next try counting paths on an m x n grid."),
            SimpleNamespace(text=json.dumps({"should_visualize": False, "reason": "Text enough"})),
        ]

        with patch("learnmate_engine.tutor_core.get_gemini_client", return_value=mock_gemini_turn2):
            turn2 = restarted_client.post(
                "/api/tutor/chat",
                headers=headers,
                json={
                    "session_id": "dp-session-2",
                    "message": "Because returning 0 when n == 0 and 1 when n == 1 prevents out-of-bounds recursion.",
                },
            )
        self.assertEqual(turn2.status_code, 200)
        summary = turn2.json()["topic_summary"]["dynamic programming"]
        self.assertEqual(summary["active_gaps"], [])
        self.assertEqual(len(summary["resolved_concepts"]), 1)
        self.assertEqual(summary["resolved_concepts"][0]["concept"], "memoization base case")
        self.assertIn("stops recursion", summary["resolved_concepts"][0]["resolution_evidence"])

        # Original session conversation survived backend restart cleanly
        sess1_detail = restarted_client.get(f"/api/learning/sessions/{session_uuid}", headers=headers)
        self.assertEqual(sess1_detail.status_code, 200)
        self.assertEqual(len(sess1_detail.json()["messages"]), 2)

        # Practice attempt + analytics persistence check
        prac = restarted_client.post(
            "/api/learning/practice",
            headers=headers,
            json={
                "topic": "Dynamic Programming",
                "concept": "memoization base case",
                "question_prompt": "Write the base cases for climbStairs(n).",
                "student_answer": "if n <= 1: return 1",
                "is_correct": True,
                "score": 100,
                "session_id": session_uuid,
            },
        )
        self.assertEqual(prac.status_code, 200)

        analytics = restarted_client.get("/api/learning/analytics", headers=headers)
        self.assertEqual(analytics.status_code, 200)
        a_body = analytics.json()
        self.assertEqual(a_body["student_id"], uid)
        self.assertGreaterEqual(len(a_body["progress"]), 1)
        self.assertEqual(float(a_body["progress"][0]["practice_accuracy"]), 100.0)
        event_types = {e["event_type"] for e in a_body["recent_events"]}
        self.assertIn("gap_detected", event_types)
        self.assertIn("gap_resolved", event_types)
        self.assertIn("practice_attempt", event_types)

    def test_9_unauthorized_access_blocked(self):
        endpoints = [
            ("GET", "/api/auth/me", None),
            ("POST", "/api/auth/logout", None),
            ("POST", "/api/tutor/chat", {"message": "Hello"}),
            ("POST", "/api/learning/analyze", {"conversation_history": []}),
            ("GET", "/api/learning/profile", None),
            ("GET", "/api/learning/sessions", None),
            ("POST", "/api/learning/practice", {"topic": "OS", "question_prompt": "Q"}),
            ("GET", "/api/learning/analytics", None),
        ]
        for method, path, payload in endpoints:
            resp = self.client.request(method, path, json=payload)
            self.assertEqual(resp.status_code, 401, f"Expected 401 for unauthenticated {method} {path}")

    def test_10_cross_user_data_isolation(self):
        uid_a, headers_a = self._register_and_headers("student.a@lnmiit.ac.in", "Student A")
        uid_b, headers_b = self._register_and_headers("student.b@lnmiit.ac.in", "Student B")

        mock_gemini = MagicMock()
        mock_gemini.models.generate_content.side_effect = [
            SimpleNamespace(
                text=json.dumps({
                    "topic": "Operating Systems",
                    "learning_state": "confused",
                    "mastered_concepts": [],
                    "active_gaps": [
                        {
                            "concept": "deadlock circular wait",
                            "gap_type": "misconception",
                            "evidence": "Confused mutual exclusion with circular wait",
                            "confidence": "high",
                        }
                    ],
                    "verified_resolved_gaps": [],
                    "strategy": "simplified_explanation",
                    "reason": "Clarify Coffman conditions.",
                })
            ),
            SimpleNamespace(text="Let's examine resource allocation cycles."),
            SimpleNamespace(text=json.dumps({"should_visualize": False, "reason": "Text"})),
        ]

        with patch("learnmate_engine.tutor_core.get_gemini_client", return_value=mock_gemini):
            a_chat = self.client.post(
                "/api/tutor/chat",
                headers=headers_a,
                json={"session_id": "a-private", "message": "I keep confusing deadlock conditions"},
            )
        self.assertEqual(a_chat.status_code, 200)
        a_session_id = a_chat.json()["session_id"]

        # Student B cannot impersonate Student A by supplying Student A's student_id
        spoof_resp = self.client.post(
            "/api/tutor/chat",
            headers=headers_b,
            json={"student_id": uid_a, "message": "Read Student A data"},
        )
        self.assertEqual(spoof_resp.status_code, 403)
        self.assertEqual(spoof_resp.json()["detail"]["code"], "STUDENT_IDENTITY_MISMATCH")

        spoof_profile = self.client.get(
            "/api/learning/profile",
            headers=headers_b,
            params={"student_id": uid_a},
        )
        self.assertEqual(spoof_profile.status_code, 403)

        # Student B sees ZERO of Student A's sessions, topics, or analytics
        b_sessions = self.client.get("/api/learning/sessions", headers=headers_b).json()
        self.assertEqual(b_sessions["student_id"], uid_b)
        self.assertEqual(b_sessions["sessions"], [])

        b_read_a_sess = self.client.get(f"/api/learning/sessions/{a_session_id}", headers=headers_b)
        self.assertEqual(b_read_a_sess.status_code, 404)

        b_profile = self.client.get("/api/learning/profile", headers=headers_b).json()
        self.assertEqual(b_profile["topics"], {})

        b_analytics = self.client.get("/api/learning/analytics", headers=headers_b).json()
        self.assertEqual(b_analytics["subjects"], [])
        self.assertEqual(b_analytics["progress"], [])
        self.assertEqual(b_analytics["recent_events"], [])

    def test_11_database_failure_raises_503_never_falls_back_silently(self):
        _, headers = self._register_and_headers("dbfail@lnmiit.ac.in", "DB Fail User")
        self.db.simulate_db_failure = True

        prof_resp = self.client.get("/api/learning/profile", headers=headers)
        self.assertEqual(prof_resp.status_code, 503)
        self.assertEqual(prof_resp.json()["detail"]["code"], "DATABASE_ERROR")

        chat_resp = self.client.post(
            "/api/tutor/chat",
            headers=headers,
            json={"session_id": "s1", "message": "Explain paging"},
        )
        self.assertEqual(chat_resp.status_code, 503)
        self.assertEqual(chat_resp.json()["detail"]["code"], "DATABASE_ERROR")

    def test_12_practice_three_way_evaluation_and_visual_studio(self):
        _, headers = self._register_and_headers("eval3way@lnmiit.ac.in", "Three Way Student")

        # 1. Deterministic numerical match
        det_resp = self.client.post(
            "/api/learning/practice/evaluate",
            headers=headers,
            json={
                "topic": "Algorithms",
                "concept": "Binary Search Comparisons",
                "question_type": "numerical",
                "question_prompt": "Maximum comparisons for binary search on 16 sorted elements?",
                "expected_answer": "5",
                "student_answer": "5",
            },
        )
        self.assertEqual(det_resp.status_code, 200)
        self.assertEqual(det_resp.json()["verdict"], "CORRECT")
        self.assertEqual(det_resp.json()["evaluation_method"], "deterministic")
        self.assertTrue(det_resp.json()["is_correct"])

        # 2. Gemini VALID_ALTERNATIVE evaluation
        mock_gemini = MagicMock()
        mock_gemini.models.generate_content.return_value = SimpleNamespace(
            text=json.dumps({
                "verdict": "VALID_ALTERNATIVE",
                "score": 95,
                "feedback": "Using iterative two-pointer reversal is equally valid and avoids recursion stack overhead.",
                "hint": "",
                "misconception_detected": None,
            })
        )
        with patch("learnmate_engine.tutor_core.get_gemini_client", return_value=mock_gemini):
            alt_resp = self.client.post(
                "/api/learning/practice/evaluate",
                headers=headers,
                json={
                    "topic": "Linked Lists",
                    "concept": "In-Place Reversal",
                    "question_type": "code",
                    "question_prompt": "Reverse a singly linked list cleanly.",
                    "expected_answer": "recursive reversal",
                    "student_answer": "iterative prev/curr/next pointer loop",
                },
            )
        self.assertEqual(alt_resp.status_code, 200)
        self.assertEqual(alt_resp.json()["verdict"], "VALID_ALTERNATIVE")
        self.assertTrue(alt_resp.json()["is_correct"])

        # 3. Visual Studio endpoint calls real visual_engine.decide_and_generate_visual
        mock_visual_gemini = MagicMock()
        mock_visual_gemini.models.generate_content.return_value = SimpleNamespace(
            text=json.dumps({
                "should_visualize": True,
                "reason": "Concept map requested",
                "visual_format": "concept_map",
                "title": "Deadlock Conditions Concept Map",
                "mermaid_code": 'flowchart TD\n    A["Deadlock"] --> B["Mutual Exclusion"]\n    A --> C["Circular Wait"]',
                "markdown_table": "",
                "caption": "Shows Coffman conditions",
            })
        )
        with patch("learnmate_engine.tutor_core.get_gemini_client", return_value=mock_visual_gemini):
            vis_resp = self.client.post(
                "/api/learning/visualize",
                headers=headers,
                json={
                    "topic": "Operating Systems",
                    "prompt": "Draw a concept map of deadlock conditions",
                    "visual_format": "concept_map",
                },
            )
        self.assertEqual(vis_resp.status_code, 200)
        self.assertTrue(vis_resp.json()["visual_result"]["should_visualize"])
        self.assertEqual(vis_resp.json()["visual_result"]["visual_format"], "concept_map")


if __name__ == "__main__":
    unittest.main(verbosity=2)
