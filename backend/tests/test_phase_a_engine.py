import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from learnmate_engine import (  # noqa: E402
    MissingGeminiApiKeyError,
    decide_and_generate_visual,
    detect_confusion,
    detect_visual_request,
    get_gemini_client,
    is_passive_acknowledgment,
    is_terminal_command,
    process_student_turn,
    sanitize_markdown_table,
    sanitize_mermaid_code,
    select_primary_gap,
    select_teaching_strategy,
    summarize_topic_knowledge,
    update_topic_knowledge,
)


class PhaseAEngineTests(unittest.TestCase):
    def test_lazy_client_does_not_crash_on_import_without_key(self):
        prev = os.environ.pop("GEMINI_API_KEY", None)
        try:
            with self.assertRaises(MissingGeminiApiKeyError):
                get_gemini_client()
        finally:
            if prev is not None:
                os.environ["GEMINI_API_KEY"] = prev

    def test_passive_acknowledgment_and_confusion(self):
        self.assertTrue(is_passive_acknowledgment("ok"))
        self.assertTrue(is_passive_acknowledgment("Got it, makes sense!"))
        self.assertFalse(
            is_passive_acknowledgment("Because binary search checks mid and sets high = mid - 1")
        )
        self.assertTrue(detect_confusion("I am confused, explain again please"))
        self.assertFalse(detect_confusion("Why does binary search use mid?"))

    def test_terminal_command_filter_preserves_questions_and_code(self):
        self.assertTrue(is_terminal_command("git status"))
        self.assertTrue(is_terminal_command("pip install fastapi"))
        self.assertTrue(is_terminal_command("Get-ChildItem"))
        self.assertFalse(is_terminal_command("what is git status?"))
        self.assertFalse(is_terminal_command("arr = [1, 2, 3]"))
        self.assertFalse(is_terminal_command("how does binary search work?"))

    def test_strategy_selection_and_gap_priority(self):
        self.assertEqual(select_teaching_strategy("confused"), "simplified_explanation")
        self.assertEqual(
            select_teaching_strategy("partially_understood", {"gap_type": "missing_prerequisite"}),
            "simplified_explanation",
        )
        self.assertEqual(
            select_teaching_strategy("partially_understood", {"gap_type": "misconception"}),
            "concept_clarification",
        )
        self.assertEqual(
            select_teaching_strategy("needs_practice", {"gap_type": "needs_practice"}),
            "practice_question",
        )
        self.assertEqual(select_teaching_strategy("understood"), "challenging_example")

        profile = {
            "active_gaps": {
                "loop syntax": {"concept": "loop syntax", "gap_type": "procedural_error", "confidence": "high", "attempts": 3},
                "arrays": {"concept": "arrays", "gap_type": "missing_prerequisite", "confidence": "medium", "attempts": 1},
            }
        }
        primary = select_primary_gap(profile)
        self.assertEqual(primary["concept"], "arrays")

    def test_verified_resolution_blocks_passive_replies_and_allows_concrete_evidence(self):
        tk = {}
        gap_analysis = {
            "topic": "Binary Search",
            "learning_state": "partially_understood",
            "mastered_concepts": [],
            "active_gaps": [
                {
                    "concept": "loop condition low <= high",
                    "gap_type": "misconception",
                    "evidence": "used low < high",
                    "confidence": "high",
                }
            ],
            "verified_resolved_gaps": [],
        }
        update_topic_knowledge(tk, gap_analysis, latest_student_text="I used while (low < high)")
        self.assertIn("loop condition low <= high", tk["binary search"]["active_gaps"])

        # Passive reply must NOT resolve active gap even if analyzer suggests it
        false_resolve = {
            "topic": "Binary Search",
            "learning_state": "understood",
            "mastered_concepts": [],
            "active_gaps": [],
            "verified_resolved_gaps": [
                {"concept": "loop condition low <= high", "evidence": "Student said ok"}
            ],
        }
        update_topic_knowledge(tk, false_resolve, latest_student_text="ok got it")
        self.assertIn("loop condition low <= high", tk["binary search"]["active_gaps"])

        # Concrete explanation DOES resolve active gap
        real_resolve = {
            "topic": "Binary Search",
            "learning_state": "understood",
            "mastered_concepts": [],
            "active_gaps": [],
            "verified_resolved_gaps": [
                {
                    "concept": "loop condition low <= high",
                    "evidence": "Explained that low == high must still check the last element",
                }
            ],
        }
        update_topic_knowledge(
            tk,
            real_resolve,
            latest_student_text="Because when low == high one element remains so we need low <= high",
        )
        summary = summarize_topic_knowledge(tk)
        self.assertEqual(len(summary["binary search"]["active_gaps"]), 0)
        self.assertEqual(summary["binary search"]["resolved_concepts"][0]["concept"], "loop condition low <= high")

    def test_visual_sanitization_and_detection(self):
        explicit, fmt = detect_visual_request("Draw a flowchart for binary search")
        self.assertTrue(explicit)
        self.assertEqual(fmt, "flowchart")

        valid_mmd = 'flowchart TD\n    A["low = 0, high = n - 1"] --> B{"low <= high?"}'
        cleaned, ok, err = sanitize_mermaid_code(valid_mmd)
        self.assertTrue(ok, err)
        self.assertIn("flowchart TD", cleaned)

        _, ok_bad, _ = sanitize_mermaid_code('flowchart TD\n    A["bad"]:::missingClass --> B["end"]')
        self.assertFalse(ok_bad)

        table_ok, is_valid, err_t = sanitize_markdown_table("| Step | Mid |\n|---|---|\n| 1 | 2 |")
        self.assertTrue(is_valid, err_t)
        self.assertIn("| Step | Mid |", table_ok)

    def test_process_student_turn_and_visual_with_mocked_gemini_sdk(self):
        mock_client = MagicMock()
        mock_client.models.generate_content.side_effect = [
            SimpleNamespace(
                text=json.dumps({
                    "topic": "Binary Search",
                    "learning_state": "partially_understood",
                    "mastered_concepts": ["sorted input requirement"],
                    "active_gaps": [
                        {
                            "concept": "loop boundary low <= high",
                            "gap_type": "misconception",
                            "evidence": "used low < high",
                            "confidence": "high",
                        }
                    ],
                    "verified_resolved_gaps": [],
                    "strategy": "concept_clarification",
                    "reason": "Student used strict inequality on inclusive bounds.",
                })
            ),
            SimpleNamespace(
                text="Good start! When `low == high`, one element remains. What happens if your loop checks `low < high`?"
            ),
            SimpleNamespace(
                text=json.dumps({
                    "should_visualize": True,
                    "reason": "Flowchart clarifies loop termination.",
                    "visual_format": "flowchart",
                    "title": "Binary Search Loop Condition",
                    "mermaid_code": 'flowchart TD\n    A["low = 0, high = n - 1"] --> B{"low <= high?"}\n    B -->|Yes| C["Check mid"]\n    B -->|No| D["Return -1"]',
                    "markdown_table": "",
                    "caption": "Includes the low == high boundary check.",
                })
            ),
        ]

        history = []
        tk = {}
        result = process_student_turn(
            "Draw a flowchart for binary search, why does low < high fail?",
            history,
            tk,
            active_client=mock_client,
        )
        self.assertEqual(result["status"], "ok")
        self.assertEqual(result["strategy"], "concept_clarification")
        self.assertTrue(result["visual_result"]["should_visualize"])
        self.assertEqual(result["visual_result"]["visual_format"], "flowchart")
        self.assertIn("Binary Search", result["topic_summary"]["binary search"]["display_name"])

        # Also test standalone decide_and_generate_visual writing to temp dir
        tmp_dir = Path(tempfile.mkdtemp())
        vis = decide_and_generate_visual(
            client=mock_client,
            question="Show a table trace",
            conversation_history=history,
            topic_profile=result["topic_profile"],
            primary_gap=result["primary_gap"],
            analysis=result["analysis"],
            tutor_response=result["tutor_response"],
            output_dir=tmp_dir,
        )
        self.assertFalse(vis["should_visualize"])  # side_effect exhausted -> clean fallback, no crash


if __name__ == "__main__":
    unittest.main(verbosity=2)
