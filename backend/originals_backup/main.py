import os
import re
import json
from dotenv import load_dotenv
from google import genai
from visual_engine import (
    decide_and_generate_visual,
    detect_visual_request,
    format_visual_for_terminal,
)

VALID_STATES = {
    "understood",
    "partially_understood",
    "confused",
    "needs_practice",
    "unknown",
}

VALID_STRATEGIES = {
    "normal_explanation",
    "simplified_explanation",
    "challenging_example",
    "concept_clarification",
    "practice_question",
}

VALID_GAP_TYPES = {
    "missing_prerequisite",
    "misconception",
    "procedural_error",
    "needs_practice",
}

GAP_PRIORITY = {
    "missing_prerequisite": 0,
    "misconception": 1,
    "procedural_error": 2,
    "needs_practice": 3,
}

CONFIDENCE_RANK = {
    "high": 0,
    "medium": 1,
    "low": 2,
}

_PASSIVE_FILLER_WORDS = {
    "ok",
    "okay",
    "k",
    "yes",
    "yeah",
    "yep",
    "yup",
    "sure",
    "got",
    "it",
    "i",
    "understand",
    "understood",
    "see",
    "makes",
    "sense",
    "that",
    "clear",
    "cool",
    "great",
    "good",
    "nice",
    "alright",
    "right",
    "fine",
    "thanks",
    "thank",
    "you",
    "now",
    "oh",
    "ah",
    "really",
    "totally",
    "completely",
    "complete",
    "total",
    "perfect",
    "fully",
    "everything",
    "better",
    "much",
    "so",
    "very",
    "think",
    "mean",
    "what",
    "get",
    "getting",
    "all",
    "this",
}

_EXPLANATORY_CONNECTORS = {
    "because",
    "since",
    "therefore",
    "means",
    "meaning",
    "example",
    "returns",
    "outputs",
    "prints",
    "equals",
    "step",
}


def normalize_label(text):
    """Normalize a topic or concept label for stable dictionary keys."""
    if not isinstance(text, str):
        return ""
    return " ".join(text.strip().lower().split())


def is_valid_concept(concept):
    """Return True if concept is a non-empty, non-placeholder concept label."""
    norm = normalize_label(concept)
    return bool(norm) and norm not in {"none", "null", "n/a", "na", "unknown"}


def is_passive_acknowledgment(text):
    """Return True if the student only claims understanding without supporting evidence."""
    if not isinstance(text, str):
        return True
    cleaned = re.sub(r"[^\w\s]", "", text.lower()).strip()
    if not cleaned:
        return True
    words = cleaned.split()
    if len(words) <= 10 and all(word in _PASSIVE_FILLER_WORDS for word in words):
        return True
    if re.search(
        r"\b(i\s+(?:\w+\s+)?understand|i\s+get\s+it|got\s+it|makes\s+(?:\w+\s+)?sense|i\s+see)\b",
        cleaned,
    ) and not any(conn in words for conn in _EXPLANATORY_CONNECTORS) and not re.search(r"[0-9=+\-*/(){}\[\]<>:]", text):
        return len(words) <= 10
    return False


def _get_or_init_topic_profile(topic_knowledge, topic_key, display_name):
    """Return an existing topic profile or initialize a new structured one."""
    if topic_key not in topic_knowledge:
        topic_knowledge[topic_key] = {
            "display_name": display_name,
            "learning_state": "unknown",
            "mastered_concepts": [],
            "active_gaps": {},
            "resolved_concepts": {},
            "concept_statuses": {},
        }
    return topic_knowledge[topic_key]


def summarize_topic_knowledge(topic_knowledge):
    """Build a compact JSON-serializable summary of tracked topic knowledge."""
    summary = {}
    for topic_key, profile in topic_knowledge.items():
        summary[topic_key] = {
            "display_name": profile.get("display_name", topic_key),
            "learning_state": profile.get("learning_state", "unknown"),
            "mastered_concepts": profile.get("mastered_concepts", []),
            "active_gaps": [
                {
                    "concept": gap["concept"],
                    "status": gap.get("status", "active"),
                    "gap_type": gap["gap_type"],
                    "evidence": gap["evidence"],
                    "confidence": gap["confidence"],
                    "attempts": gap["attempts"],
                    "awaiting_verification": gap.get("awaiting_verification", False),
                }
                for gap in profile.get("active_gaps", {}).values()
            ],
            "resolved_concepts": [
                {
                    "concept": item["concept"],
                    "status": item.get("status", "resolved"),
                    "previous_gap_type": item["previous_gap_type"],
                    "resolution_evidence": item["resolution_evidence"],
                }
                for item in profile.get("resolved_concepts", {}).values()
            ],
            "concept_statuses": profile.get("concept_statuses", {}),
        }
    return summary


# Detect student confusion
def detect_confusion(question):

    confusion_words = [
        "i don't understand",
        "i do not understand",
        "i am confused",
        "explain again",
        "explain differently",
        "simpler example"
    ]

    question = question.lower()

    for word in confusion_words:
        if word in question:
            return True

    return False


_POWERSHELL_CMDLET_RE = re.compile(
    r"^(?:get|set|new|remove|copy|move|rename|clear|test|select|out|write|read|start|stop|restart|invoke|import|export|install|uninstall|update|find|format|where|foreach|sort|measure|compare)-[a-z][a-z0-9]*(?:\s|$)",
    re.IGNORECASE,
)
_SHELL_PATH_PREFIX_RE = re.compile(r"^(?:ps\s+[^>]+>\s*|\.\\|\./|[a-zA-Z]:\\)")
_QUESTION_STARTERS = (
    "what ",
    "how ",
    "why ",
    "when ",
    "where ",
    "who ",
    "which ",
    "can ",
    "could ",
    "would ",
    "should ",
    "is ",
    "are ",
    "do ",
    "does ",
    "did ",
    "explain ",
    "define ",
    "describe ",
    "tell ",
    "teach ",
    "help ",
)
_STANDALONE_SHELL_CMDS = {"ls", "dir", "pwd", "cls"}
_GIT_SUBCOMMANDS = {
    "status",
    "diff",
    "add",
    "commit",
    "push",
    "pull",
    "checkout",
    "switch",
    "branch",
    "log",
    "clone",
    "init",
    "reset",
    "stash",
    "merge",
    "rebase",
    "fetch",
    "remote",
}
_PIP_SUBCOMMANDS = {"install", "uninstall", "list", "freeze", "show", "check", "download", "wheel"}


def is_terminal_command(text):
    """Return True if input looks like an accidental shell/PowerShell command, not a learning reply."""
    if not isinstance(text, str):
        return False
    stripped = text.strip()
    if not stripped or "\n" in stripped:
        return False

    lower = stripped.lower()
    if stripped.endswith("?") or lower.startswith(_QUESTION_STARTERS):
        return False

    if _POWERSHELL_CMDLET_RE.match(stripped) or _SHELL_PATH_PREFIX_RE.match(stripped):
        return True

    # Preserve Python/code expressions like assignments or function calls
    if re.match(r"^[a-zA-Z_][a-zA-Z0-9_]*\s*(?:\(|=)", stripped):
        return False

    tokens = stripped.split()
    cmd = tokens[0].lower()
    if len(tokens) == 1:
        return cmd in _STANDALONE_SHELL_CMDS

    arg1 = tokens[1]
    arg1_lower = arg1.lower()

    if cmd in {"ls", "dir"}:
        return arg1.startswith(("-", "/", "\\", ".")) or "*" in arg1 or "/" in arg1 or "\\" in arg1
    if cmd == "cd":
        return len(tokens) == 2 and arg1_lower not in {"is", "are", "was", "means"}
    if cmd in {"mkdir", "rmdir", "rm", "touch"}:
        return len(tokens) >= 2 and not arg1_lower.startswith(("is", "are", "means"))
    if cmd in {"cp", "mv"}:
        return len(tokens) == 3
    if cmd in {"cat", "type"}:
        return len(tokens) == 2 and any(ch in arg1 for ch in (".", "/", "\\", "*"))
    if cmd in {"python", "python3", "py"}:
        return arg1_lower.startswith("-") or arg1_lower.endswith(".py") or "\\" in arg1 or "/" in arg1
    if cmd in {"pip", "pip3"}:
        return arg1_lower in _PIP_SUBCOMMANDS
    if cmd == "git":
        return arg1_lower in _GIT_SUBCOMMANDS
    if cmd == "streamlit":
        return arg1_lower in {"run", "hello", "version", "--version", "config"}
    if cmd == "pytest":
        return arg1.startswith("-") or arg1_lower.endswith(".py") or "/" in arg1 or "\\" in arg1

    return False


# Select teaching strategy based on student's understanding
def select_teaching_strategy(learning_state, primary_gap=None, explicit_confusion=False):

    if learning_state == "confused" or (
        explicit_confusion and learning_state in {"unknown", "partially_understood"}
    ):
        return "simplified_explanation"

    if primary_gap:
        gap_type = primary_gap.get("gap_type")
        if gap_type == "missing_prerequisite":
            return "simplified_explanation"
        if gap_type == "needs_practice":
            return "practice_question"
        if gap_type in {"misconception", "procedural_error"}:
            return "concept_clarification"

    if learning_state == "understood":
        return "challenging_example"

    elif learning_state == "partially_understood":
        return "concept_clarification"

    elif learning_state == "needs_practice":
        return "practice_question"

    else:
        return "normal_explanation"


def _default_analysis(reason):
    """Return a safe fallback analysis structure."""
    return {
        "topic": "unknown",
        "learning_state": "unknown",
        "mastered_concepts": [],
        "active_gaps": [],
        "verified_resolved_gaps": [],
        "strategy": "normal_explanation",
        "reason": reason,
    }


def _sanitize_analysis(raw_analysis):
    """Validate and normalize raw JSON output from the learning-state analyzer."""
    if not isinstance(raw_analysis, dict):
        return _default_analysis("Non-object JSON response from Gemini.")

    topic = str(raw_analysis.get("topic") or "unknown").strip() or "unknown"
    learning_state = raw_analysis.get("learning_state", "unknown")
    if learning_state not in VALID_STATES:
        learning_state = "unknown"

    strategy = raw_analysis.get("strategy", "normal_explanation")
    if strategy not in VALID_STRATEGIES:
        strategy = "normal_explanation"

    reason = str(raw_analysis.get("reason") or "No reason provided.").strip()

    mastered = []
    seen_mastered = set()
    raw_mastered = raw_analysis.get("mastered_concepts", [])
    if isinstance(raw_mastered, list):
        for item in raw_mastered:
            if isinstance(item, str) and is_valid_concept(item):
                key = normalize_label(item)
                if key not in seen_mastered:
                    seen_mastered.add(key)
                    mastered.append(item.strip())

    active_gaps = []
    seen_active = set()
    raw_active = raw_analysis.get("active_gaps", [])
    if isinstance(raw_active, list):
        for gap in raw_active:
            if not isinstance(gap, dict):
                continue
            concept = str(gap.get("concept") or "").strip()
            if not is_valid_concept(concept):
                continue
            gap_type = str(gap.get("gap_type") or "").strip()
            if gap_type not in VALID_GAP_TYPES:
                gap_type = "misconception"
            evidence = str(gap.get("evidence") or "").strip()
            confidence = str(gap.get("confidence") or "medium").strip().lower()
            if confidence not in CONFIDENCE_RANK:
                confidence = "medium"
            key = normalize_label(concept)
            if key not in seen_active:
                seen_active.add(key)
                active_gaps.append({
                    "concept": concept,
                    "gap_type": gap_type,
                    "evidence": evidence,
                    "confidence": confidence,
                })

    # Backward compatibility if a legacy single "knowledge_gap" string is returned
    legacy_gap = raw_analysis.get("knowledge_gap")
    if not active_gaps and isinstance(legacy_gap, str) and is_valid_concept(legacy_gap):
        active_gaps.append({
            "concept": legacy_gap.strip(),
            "gap_type": "misconception",
            "evidence": reason,
            "confidence": "medium",
        })

    verified_resolved = []
    seen_resolved = set()
    raw_resolved = raw_analysis.get("verified_resolved_gaps", [])
    if isinstance(raw_resolved, list):
        for item in raw_resolved:
            if not isinstance(item, dict):
                continue
            concept = str(item.get("concept") or "").strip()
            evidence = str(item.get("evidence") or "").strip()
            if not is_valid_concept(concept) or len(evidence) < 8:
                continue
            key = normalize_label(concept)
            if key not in seen_resolved:
                seen_resolved.add(key)
                verified_resolved.append({
                    "concept": concept,
                    "evidence": evidence,
                })

    return {
        "topic": topic,
        "learning_state": learning_state,
        "mastered_concepts": mastered,
        "active_gaps": active_gaps,
        "verified_resolved_gaps": verified_resolved,
        "strategy": strategy,
        "reason": reason,
    }


def update_topic_knowledge(topic_knowledge, analysis, latest_student_text=""):
    """Update topic-wise mastered, active, and resolved concepts safely."""
    topic_display = str(analysis.get("topic") or "unknown").strip() or "unknown"
    topic_key = normalize_label(topic_display) or "unknown"
    profile = _get_or_init_topic_profile(topic_knowledge, topic_key, topic_display)

    if len(topic_display) > len(profile["display_name"]) or profile["display_name"] == "unknown":
        profile["display_name"] = topic_display
    profile["learning_state"] = analysis.get("learning_state", "unknown")

    incoming_active = analysis.get("active_gaps", [])
    incoming_active_keys = {
        normalize_label(gap["concept"])
        for gap in incoming_active
        if is_valid_concept(gap.get("concept", ""))
    }

    # Resolve active gaps ONLY with concrete evidence, never on passive replies or confusion
    can_verify_resolution = (
        not is_passive_acknowledgment(latest_student_text)
        and not detect_confusion(latest_student_text or "")
    )
    if can_verify_resolution:
        for resolved in analysis.get("verified_resolved_gaps", []):
            concept = resolved.get("concept", "")
            evidence = str(resolved.get("evidence") or "").strip()
            ckey = normalize_label(concept)
            if (
                ckey in profile["active_gaps"]
                and ckey not in incoming_active_keys
                and len(evidence) >= 8
                and normalize_label(evidence) not in {"none", "n/a", "unknown"}
            ):
                prior = profile["active_gaps"].pop(ckey)
                profile["resolved_concepts"][ckey] = {
                    "concept": prior["concept"],
                    "status": "resolved",
                    "previous_gap_type": prior["gap_type"],
                    "resolution_evidence": evidence,
                    "attempts": prior["attempts"],
                }
                profile["concept_statuses"][ckey] = {
                    "concept": prior["concept"],
                    "status": "resolved",
                }
                existing_mastered = {normalize_label(c) for c in profile["mastered_concepts"]}
                if ckey not in existing_mastered:
                    profile["mastered_concepts"].append(prior["concept"])

    # Upsert newly detected or still-unresolved active gaps (preserving other active gaps)
    for gap in incoming_active:
        concept = gap["concept"]
        ckey = normalize_label(concept)
        if not ckey:
            continue

        # Reactivate if a previously resolved or mastered concept resurfaces as a gap
        prior_attempts = 0
        if ckey in profile["resolved_concepts"]:
            prior_attempts = profile["resolved_concepts"].pop(ckey).get("attempts", 0)
        profile["mastered_concepts"] = [
            c for c in profile["mastered_concepts"] if normalize_label(c) != ckey
        ]

        if ckey in profile["active_gaps"]:
            existing = profile["active_gaps"][ckey]
            existing["status"] = "active"
            existing["gap_type"] = gap["gap_type"]
            existing["evidence"] = gap["evidence"] or existing["evidence"]
            existing["confidence"] = gap["confidence"]
            existing["attempts"] += 1
            existing["awaiting_verification"] = False
        else:
            profile["active_gaps"][ckey] = {
                "concept": concept,
                "status": "active",
                "gap_type": gap["gap_type"],
                "evidence": gap["evidence"],
                "confidence": gap["confidence"],
                "attempts": prior_attempts + 1,
                "awaiting_verification": False,
            }
        profile["concept_statuses"][ckey] = {
            "concept": profile["active_gaps"][ckey]["concept"],
            "status": "active",
        }

    # Add newly mastered concepts that are not currently active gaps
    existing_mastered = {normalize_label(c) for c in profile["mastered_concepts"]}
    for concept in analysis.get("mastered_concepts", []):
        ckey = normalize_label(concept)
        if ckey and ckey not in profile["active_gaps"] and ckey not in existing_mastered:
            existing_mastered.add(ckey)
            profile["mastered_concepts"].append(concept)
            if ckey not in profile["resolved_concepts"]:
                profile["concept_statuses"][ckey] = {
                    "concept": concept,
                    "status": "mastered",
                }

    return profile


def select_primary_gap(topic_profile):
    """Select the highest-priority active gap to address this turn."""
    active_gaps = topic_profile.get("active_gaps", {})
    if not active_gaps:
        return None
    return min(
        active_gaps.values(),
        key=lambda gap: (
            GAP_PRIORITY.get(gap.get("gap_type"), 99),
            CONFIDENCE_RANK.get(gap.get("confidence"), 99),
            -gap.get("attempts", 1),
        ),
    )


def analyze_learning_state(conversation_history, topic_knowledge, active_client=None):

    latest_question = ""
    for msg in reversed(conversation_history):
        if msg.get("role") == "user":
            parts = msg.get("parts") or []
            if parts and isinstance(parts[0], dict):
                latest_question = str(parts[0].get("text") or "")
            break

    explicit_confusion = detect_confusion(latest_question)
    knowledge_snapshot = json.dumps(summarize_topic_knowledge(topic_knowledge), indent=2)

    analysis_prompt = f"""
You are the intelligent learning analyzer for LearnMate AI Tutor.

Analyze the student's complete conversation history together with the student's existing topic knowledge profile.

EXISTING TOPIC KNOWLEDGE PROFILE:
{knowledge_snapshot}

EXPLICIT CONFUSION PHRASE DETECTED IN LATEST MESSAGE: {explicit_confusion}

Your task is to understand:
1. What topic the student is currently learning (reuse an existing topic name from the profile when continuing the same subject).
2. Which specific sub-concepts the student has clearly demonstrated mastery of.
3. Which specific sub-concepts represent active knowledge gaps, and classify each gap into one of the four gap types.
4. Whether any previously active gap in the profile has now been VERIFIED as resolved by the student's actual response.

Return ONLY a valid JSON object with these fields:

{{
    "topic": "current learning topic",
    "learning_state": "understood / partially_understood / confused / needs_practice / unknown",
    "mastered_concepts": ["specific sub-concept demonstrated as understood"],
    "active_gaps": [
        {{
            "concept": "specific sub-concept name (not just the broad topic)",
            "gap_type": "missing_prerequisite / misconception / procedural_error / needs_practice",
            "evidence": "brief quote or evidence from student's conversation",
            "confidence": "high / medium / low"
        }}
    ],
    "verified_resolved_gaps": [
        {{
            "concept": "exact concept name from existing active_gaps that is now resolved",
            "evidence": "concrete evidence from the student's explanation, answer, or code"
        }}
    ],
    "strategy": "normal_explanation / simplified_explanation / challenging_example / concept_clarification / practice_question",
    "reason": "evidence from the student's conversation"
}}

GAP CLASSIFICATION RULES:
- missing_prerequisite: The student lacks a foundational concept required to understand the current topic.
- misconception: The student holds an incorrect mental model or false belief about how the concept works.
- procedural_error: The student understands the general idea but makes mistakes in steps, syntax, ordering, or execution.
- needs_practice: The student understands the explanation but needs guided practice or reinforcement to apply it reliably.

KNOWLEDGE GAP DETECTION RULES:
1. UNKNOWN CONCEPT:
If the student asks about a new concept without showing previous understanding or confusion, return an empty active_gaps list [].
2. SUB-CONCEPT PRECISION:
Always name the specific misunderstood sub-concept (e.g., "recursion base case", "off-by-one loop bounds"), not just the broad topic.
3. MULTIPLE GAPS:
If the student exhibits multiple distinct struggles in one topic, list each sub-concept separately in active_gaps.
4. RESOLUTION VERIFICATION (CRITICAL):
- Only place a gap from EXISTING TOPIC KNOWLEDGE PROFILE -> active_gaps into verified_resolved_gaps if the student's latest response actively demonstrates understanding (correct answer, valid explanation, or corrected solution).
- NEVER mark a gap as resolved based on passive acknowledgments like "ok", "got it", "makes sense", "thanks", "yes", or when the student simply changes the subject.
- If a gap was not tested or not resolved yet, do NOT include it in verified_resolved_gaps.
5. EVIDENCE-BASED:
Never invent student knowledge or misconceptions.

Return valid JSON only.
"""
    gemini_client = active_client if active_client is not None else client
    try:
        response = gemini_client.models.generate_content(
            model="gemini-3.5-flash-lite",
            contents=[
                analysis_prompt,
                *conversation_history
            ],
            config={
                "response_mime_type": "application/json"
            }
        )

        if not response or not response.text:
            return _default_analysis("Empty response from Gemini analyzer.")

        raw_analysis = json.loads(response.text)
        return _sanitize_analysis(raw_analysis)

    except json.JSONDecodeError:
        print("LearnMate: Unable to process the learning analysis.")
        return _default_analysis("Invalid JSON response from Gemini.")
    except Exception as e:
        print("LearnMate: Learning analysis temporarily unavailable:", e)
        return _default_analysis(f"Analyzer error: {e}")


# Load API key
load_dotenv()

api_key = os.getenv("GEMINI_API_KEY")

if not api_key:
    raise ValueError("Gemini API key not found in .env file")

# Connect to Gemini
client = genai.Client(api_key=api_key)

# LearnMate's teaching instructions
tutor_instructions = """
You are LearnMate, an intelligent personal tutor
for college students.

YOUR TEACHING RULES:

1. Start from the beginner level.
2. Use simple and clear language.
3. Explain concepts step by step.
4. Use practical, real-world examples.
5. Connect new concepts with previously learned ideas.
6. Do not overwhelm students with too much information.
7. If a student is confused, explain the concept
   using a different example.
8. Give hints when students attempt problems.
9. Ask only ONE understanding-check question at a time.
10. Encourage students to think independently.

IMPORTANT:
Do not immediately give long answers.
Teach the student rather than simply providing information.
"""


def build_adaptive_instruction(strategy, topic_profile, primary_gap, analysis):
    """Build strategy- and knowledge-profile-aware teaching instructions."""
    if strategy == "normal_explanation":

        adaptive_instruction = """
        The student is new to this topic or their understanding
        is not yet established.

        Start from the absolute basics.
        Explain the concept step by step.
        Use a real-world analogy and a practical example.
        Ask one understanding-check question.
        """

    elif strategy == "simplified_explanation":

        adaptive_instruction = """
        The student is confused.

        Identify the concept causing difficulty.
        Explain it using simpler language.
        Break it into smaller steps.
        Use a DIFFERENT real-world analogy.
        Give a complete example.
        Ask one understanding-check question.
        """

    elif strategy == "challenging_example":

        adaptive_instruction = """
        The student understands the basic concept.

        First, briefly explain the key concept.
        Then introduce a challenging practical example.
        Explain the example step by step.
        Show the expected output where applicable.
        Encourage the student to solve a similar problem.
        Do not skip the explanation.
        """

    elif strategy == "concept_clarification":

        adaptive_instruction = """
        The student partially understands the concept.

        Identify what is missing from their understanding.
        Clarify that specific part.
        Use a practical example.
        Ask one understanding-check question.
        """

    elif strategy == "practice_question":

        adaptive_instruction = """
        The student needs more practice.

        Give one practical exercise.
        Provide a small hint.
        Let the student attempt the exercise.
        Do not immediately reveal the complete solution.
        """

    else:
        adaptive_instruction = """
        Explain the concept clearly step by step using a practical example.
        Ask one understanding-check question.
        """

    mastered = topic_profile.get("mastered_concepts", [])
    resolved = [item["concept"] for item in topic_profile.get("resolved_concepts", {}).values()]
    other_active = [
        f"{gap['concept']} ({gap['gap_type']})"
        for key, gap in topic_profile.get("active_gaps", {}).items()
        if not primary_gap or key != normalize_label(primary_gap.get("concept", ""))
    ]
    just_resolved = [item["concept"] for item in analysis.get("verified_resolved_gaps", [])]

    profile_context_lines = []
    if mastered:
        profile_context_lines.append(f"- Mastered concepts: {', '.join(mastered)}")
    if resolved:
        profile_context_lines.append(f"- Previously resolved concepts: {', '.join(resolved)}")
    if just_resolved:
        profile_context_lines.append(f"- Newly verified resolved in this turn: {', '.join(just_resolved)}")
    if other_active:
        profile_context_lines.append(f"- Other active gaps to keep in mind later: {', '.join(other_active)}")

    if profile_context_lines:
        adaptive_instruction += "\n\n        STUDENT KNOWLEDGE PROFILE:\n        " + "\n        ".join(
            profile_context_lines
        ) + "\n        Connect explanations to mastered/resolved concepts where helpful without repeating them unnecessarily."

    if primary_gap:
        gap_type = primary_gap["gap_type"]
        gap_guidance = {
            "missing_prerequisite": (
                "This is a MISSING PREREQUISITE. Teach and solidify this foundational "
                "concept first with a simple analogy before connecting it back to the main topic."
            ),
            "misconception": (
                "This is a MISCONCEPTION. Gently contrast the student's current assumption "
                "with the accurate mental model using a concrete counterexample."
            ),
            "procedural_error": (
                "This is a PROCEDURAL ERROR. Walk through the exact step-by-step execution "
                "or syntax where the mistake occurred and guide the student to fix it."
            ),
            "needs_practice": (
                "This concept NEEDS PRACTICE. Keep explanation brief and give one focused "
                "guided exercise with a small hint targeting this exact sub-concept."
            ),
        }.get(gap_type, "Focus your explanation on this specific sub-concept.")

        adaptive_instruction += f"""

        IMPORTANT KNOWLEDGE GAP:

        The student is struggling with: {primary_gap['concept']}
        Gap classification: {gap_type}
        Observed evidence: {primary_gap.get('evidence') or analysis.get('reason', '')}

        {gap_guidance}
        Focus your explanation on this specific sub-concept.
        Do not unnecessarily repeat the entire topic.
        End with ONE focused understanding-check question specifically testing "{primary_gap['concept']}" so we can verify whether the gap is resolved on the next turn.
        """

    return adaptive_instruction


def process_student_turn(question, conversation_history, topic_knowledge, active_client=None):
    """Run one student turn through Feature 1 and Feature 2 without terminal I/O."""
    if not isinstance(question, str) or not question.strip():
        return {"status": "empty"}

    if is_terminal_command(question):
        return {
            "status": "terminal_command",
            "message": (
                "That looks like a terminal command rather than a learning response. "
                "Type 'exit' to return to your shell, or enter your question/answer."
            ),
        }

    gemini_client = active_client if active_client is not None else client

    # Save student's message
    conversation_history.append({
        "role": "user",
        "parts": [{"text": question}]
    })

    explicit_confusion = detect_confusion(question)

    # Analyze the student's learning state
    analysis = analyze_learning_state(
        conversation_history,
        topic_knowledge,
        active_client=gemini_client,
    )

    # Update structured topic-wise knowledge profile
    topic_profile = update_topic_knowledge(
        topic_knowledge,
        analysis,
        latest_student_text=question,
    )
    primary_gap = select_primary_gap(topic_profile)

    # Get the student's learning state
    learning_state = analysis["learning_state"]

    # Select teaching strategy using our Python function
    strategy = select_teaching_strategy(
        learning_state,
        primary_gap=primary_gap,
        explicit_confusion=explicit_confusion,
    )

    # Update the analysis dictionary
    analysis["strategy"] = strategy

    # Create adaptive teaching instructions
    adaptive_instruction = build_adaptive_instruction(
        strategy,
        topic_profile,
        primary_gap,
        analysis,
    )

    # Generate adaptive response
    try:
        response = gemini_client.models.generate_content(
            model="gemini-3.5-flash-lite",
            contents=[
                *conversation_history,
                {
                    "role": "user",
                    "parts": [{
                        "text": tutor_instructions + adaptive_instruction
                    }]
                }
            ]
        )

        if not response.text:
            return {
                "status": "empty_response",
                "analysis": analysis,
                "topic_profile": topic_profile,
                "primary_gap": primary_gap,
                "strategy": strategy,
                "tutor_response": "",
                "visual_result": None,
                "explicit_visual": False,
                "visual_error": None,
                "tutor_error": None,
            }

        if primary_gap is not None:
            primary_gap["awaiting_verification"] = True

        conversation_history.append({
            "role": "model",
            "parts": [{"text": response.text}]
        })

        visual_result = None
        explicit_visual = False
        visual_error = None
        try:
            explicit_visual, preferred_visual_format = detect_visual_request(question)
            visual_result = decide_and_generate_visual(
                client=gemini_client,
                question=question,
                conversation_history=conversation_history,
                topic_profile=topic_profile,
                primary_gap=primary_gap,
                analysis=analysis,
                tutor_response=response.text,
                explicit_request=explicit_visual,
                preferred_format=preferred_visual_format,
            )
        except Exception as visual_err:
            visual_error = str(visual_err)

        return {
            "status": "ok",
            "analysis": analysis,
            "topic_profile": topic_profile,
            "primary_gap": primary_gap,
            "strategy": strategy,
            "tutor_response": response.text,
            "visual_result": visual_result,
            "explicit_visual": explicit_visual,
            "visual_error": visual_error,
            "tutor_error": None,
        }

    except Exception as e:
        return {
            "status": "tutor_error",
            "analysis": analysis,
            "topic_profile": topic_profile,
            "primary_gap": primary_gap,
            "strategy": strategy,
            "tutor_response": "",
            "visual_result": None,
            "explicit_visual": False,
            "visual_error": None,
            "tutor_error": str(e),
        }


def main():
    # Store conversation history and structured topic knowledge
    conversation_history = []
    topic_knowledge = {}

    # Start the conversation
    while True:

        question = input("\nStudent: ")

        # Exit condition
        if question.lower() == "exit":
            print("LearnMate: Goodbye!")
            break

        result = process_student_turn(question, conversation_history, topic_knowledge)
        status = result["status"]

        if status == "empty":
            continue

        if status == "terminal_command":
            print(f"LearnMate: {result['message']}")
            continue

        analysis = result["analysis"]
        topic_profile = result["topic_profile"]

        print("\nLearnMate Analysis:", analysis)
        print(
            "Topic Profile Summary:",
            {
                "topic": topic_profile["display_name"],
                "mastered": topic_profile["mastered_concepts"],
                "active_gaps": list(topic_profile["active_gaps"].keys()),
                "resolved": list(topic_profile["resolved_concepts"].keys()),
            },
        )

        if status == "empty_response":
            print("LearnMate: I couldn't generate a response. Please try again.")
            continue

        if status == "tutor_error":
            print("\nLearnMate temporarily couldn't generate a response.")
            print("Please try asking your question again.")
            print("Technical error:", result["tutor_error"])
            continue

        print("\nLearnMate AI Tutor:\n")
        print(result["tutor_response"])

        if result["visual_error"]:
            print("\nLearnMate couldn't generate a visual explanation for this response.")
            print("Visual error:", result["visual_error"])
        elif result["visual_result"] and result["visual_result"].get("should_visualize"):
            print(format_visual_for_terminal(result["visual_result"]))
        elif result["explicit_visual"]:
            reason = (result["visual_result"] or {}).get("reason", "Unable to generate a valid visual.")
            print(f"\nLearnMate Visual: {reason}")


if __name__ == "__main__":
    main()
