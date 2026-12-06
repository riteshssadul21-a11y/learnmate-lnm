import json
import os
import re
import tempfile
from datetime import datetime
from pathlib import Path

DEFAULT_VISUAL_MODEL = os.getenv("LEARNMATE_GEMINI_MODEL", "gemini-3.5-flash-lite")
DEFAULT_VISUALS_DIR = Path(
    os.getenv("LEARNMATE_VISUALS_DIR")
    or str(Path(tempfile.gettempdir()) / "learnmate_visuals")
)

VALID_VISUAL_FORMATS = {
    "flowchart",
    "concept_map",
    "execution_trace",
    "table_trace",
}

VALID_MERMAID_DIRECTIVES = (
    "flowchart",
    "graph",
    "sequenceDiagram",
    "stateDiagram-v2",
    "stateDiagram",
    "mindmap",
    "classDiagram",
    "erDiagram",
)

_MERMAID_FORMATS = {"flowchart", "concept_map", "execution_trace"}


def detect_visual_request(question):
    """Detect whether the student explicitly asked for a visual and infer any format hint."""
    if not isinstance(question, str) or not question.strip():
        return False, None

    text = " ".join(question.lower().split())

    table_cues = (
        "trace table",
        "truth table",
        "comparison table",
        "markdown table",
        "dry run table",
        "dry-run table",
        "in a table",
        "as a table",
        "show me a table",
        "make a table",
        "create a table",
        "present this in a table",
    )
    execution_cues = (
        "execution diagram",
        "execution trace",
        "step-by-step diagram",
        "step by step diagram",
        "sequence diagram",
        "state diagram",
        "call stack diagram",
        "trace diagram",
        "step-by-step trace",
        "step by step trace",
    )
    concept_map_cues = (
        "concept map",
        "mind map",
        "mindmap",
        "relationship diagram",
        "hierarchy diagram",
    )
    flowchart_cues = (
        "flowchart",
        "flow chart",
        "control flow diagram",
    )
    general_visual_cues = (
        "diagram",
        "mermaid",
        "visualize",
        "visualise",
        "visually",
        "visual explanation",
        "visual aid",
        "draw a",
        "draw me",
        "draw the",
        "show me a chart",
        "draw a chart",
        "create a chart",
        "show me a graph",
        "make a graph",
    )

    if any(cue in text for cue in flowchart_cues):
        return True, "flowchart"
    if any(cue in text for cue in concept_map_cues):
        return True, "concept_map"
    if any(cue in text for cue in execution_cues):
        return True, "execution_trace"
    if any(cue in text for cue in table_cues):
        return True, "table_trace"
    if any(cue in text for cue in general_visual_cues):
        return True, None

    return False, None


def _strip_code_fences(raw_text):
    """Remove wrapping markdown code fences if present."""
    if not isinstance(raw_text, str):
        return ""
    text = raw_text.strip()
    fence_match = re.match(r"^```[a-zA-Z0-9_-]*\s*\n(.*?)\n```$", text, re.DOTALL)
    if fence_match:
        return fence_match.group(1).strip()
    text = re.sub(r"^```[a-zA-Z0-9_-]*\s*", "", text)
    text = re.sub(r"\s*```$", "", text)
    return text.strip()


def _contains_problematic_emoji(text):
    """Return True if text contains decorative emoji/pictograph codepoints."""
    for ch in text:
        cp = ord(ch)
        if (
            0x1F300 <= cp <= 0x1FAFF
            or 0x2600 <= cp <= 0x26FF
            or 0x2700 <= cp <= 0x27BF
            or cp in (0xFE0F, 0x200D)
        ):
            return True
    return False


def normalize_placeholder_check(text):
    """Return True if text is empty or only placeholder text."""
    stripped = re.sub(r"[\s\-_.:;]+", "", text.lower())
    return stripped in {"", "todo", "na", "none", "placeholder", "tbd"}


def sanitize_mermaid_code(raw_code):
    """Validate and clean Mermaid diagram code. Returns (cleaned_code, is_valid, error)."""
    cleaned = _strip_code_fences(raw_code)
    if not cleaned:
        return "", False, "Empty Mermaid diagram."

    if _contains_problematic_emoji(cleaned):
        return "", False, "Mermaid diagram contains unsupported decorative emoji characters."

    if re.search(r"<\s*(?:span|div|font|style|script)\b|\bstyle\s*=", cleaned, re.IGNORECASE):
        return "", False, "Mermaid diagram contains unsupported HTML styling."

    lines = [line for line in cleaned.splitlines() if line.strip()]
    if len(lines) < 2:
        return "", False, "Mermaid diagram must contain a directive and at least one body line."

    first_line = lines[0].strip()
    directive_pattern = r"^(?:" + "|".join(re.escape(d) for d in VALID_MERMAID_DIRECTIVES) + r")(?:\s|$|:|-)"
    if not re.match(directive_pattern, first_line):
        return "", False, f"Unsupported or missing Mermaid directive: {first_line!r}"

    body_text = "\n".join(lines[1:])
    if normalize_placeholder_check(body_text):
        return "", False, "Mermaid body contains only placeholder content."

    is_mindmap = first_line.startswith("mindmap")
    has_structure = is_mindmap or any(
        token in body_text
        for token in ("-->", "->", "---", "-.->", "==>", "->>", "-->>", "[", "(", "{", "participant", "state", ":")
    )
    if not has_structure:
        return "", False, "Mermaid diagram lacks valid nodes, edges, or structure."

    pairs = {"(": ")", "[": "]", "{": "}"}
    closing = {")": "(", "]": "[", "}": "{"}
    unquoted_lines = []
    for line in lines:
        in_quotes = False
        escaped = False
        stack = []
        unquoted_chars = []
        for ch in line:
            if escaped:
                escaped = False
                continue
            if ch == "\\":
                escaped = True
                continue
            if ch == '"':
                in_quotes = not in_quotes
                continue
            if in_quotes:
                continue
            unquoted_chars.append(ch)
            if ch in pairs:
                stack.append(ch)
            elif ch in closing:
                if not stack or stack[-1] != closing[ch]:
                    return "", False, f"Unbalanced delimiter {ch!r} in Mermaid line: {line.strip()}"
                stack.pop()
        if in_quotes:
            return "", False, f"Unclosed quote in Mermaid line: {line.strip()}"
        if stack:
            return "", False, f"Unclosed delimiter {stack[-1]!r} in Mermaid line: {line.strip()}"
        unquoted_lines.append("".join(unquoted_chars))

    unquoted_text = "\n".join(unquoted_lines)
    if re.search(r"(?<!:)::(?!:)", unquoted_text):
        return "", False, "Invalid Mermaid class attachment syntax ('::')."

    defined_classes = set(
        re.findall(r"^\s*classDef\s+([A-Za-z0-9_-]+)\b", unquoted_text, re.MULTILINE)
    )
    for match in re.finditer(r":::\s*([A-Za-z0-9_-]*)", unquoted_text):
        cls_name = match.group(1)
        if not cls_name or cls_name not in defined_classes:
            return "", False, f"Undefined or unsupported Mermaid class attachment ':::{cls_name}'."

    for uline in unquoted_lines[1:]:
        cls_stmt = re.match(r"^\s*class\s+.+?\s+([A-Za-z0-9_-]+)\s*;?\s*$", uline)
        if cls_stmt and cls_stmt.group(1) not in defined_classes:
            return "", False, f"Undefined Mermaid class '{cls_stmt.group(1)}' in class statement."
        if re.match(r"^\s*style\s+\S+\s*$", uline):
            return "", False, f"Incomplete Mermaid style statement: {uline.strip()}"

    return "\n".join(lines), True, ""


def sanitize_markdown_table(raw_table):
    """Validate and clean a Markdown table. Returns (cleaned_table, is_valid, error)."""
    cleaned = _strip_code_fences(raw_table)
    if not cleaned:
        return "", False, "Empty Markdown table."

    lines = [line.strip() for line in cleaned.splitlines() if line.strip()]
    if len(lines) < 3:
        return "", False, "Markdown table must have a header, separator, and at least one data row."

    if "|" not in lines[0] or "|" not in lines[1]:
        return "", False, "Markdown table rows must use '|' delimiters."

    if not re.match(r"^\|?[\s:\-|]+\|?$", lines[1]) or "-" not in lines[1]:
        return "", False, "Markdown table is missing a valid separator row."

    if not any("|" in row for row in lines[2:]):
        return "", False, "Markdown table is missing data rows."

    return "\n".join(lines), True, ""


def save_mermaid_diagram(mermaid_code, topic, visual_format, output_dir=DEFAULT_VISUALS_DIR):
    """Save validated Mermaid code as a .mmd file inside output_dir (best-effort in cloud)."""
    try:
        target_dir = Path(output_dir)
        target_dir.mkdir(parents=True, exist_ok=True)

        topic_slug = re.sub(r"[^a-z0-9]+", "_", str(topic or "topic").lower()).strip("_") or "topic"
        format_slug = re.sub(r"[^a-z0-9]+", "_", str(visual_format or "diagram").lower()).strip("_") or "diagram"
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")

        base_name = f"{timestamp}_{topic_slug[:40]}_{format_slug}"
        file_path = target_dir / f"{base_name}.mmd"
        counter = 2
        while file_path.exists():
            file_path = target_dir / f"{base_name}_{counter}.mmd"
            counter += 1

        file_path.write_text(mermaid_code.rstrip() + "\n", encoding="utf-8")
        return str(file_path)
    except OSError:
        return None


def _default_visual_result(reason="", explicit_request=False):
    """Return a structured, UI-agnostic visual result dictionary."""
    return {
        "should_visualize": False,
        "explicit_request": explicit_request,
        "visual_format": None,
        "title": "",
        "reason": reason,
        "mermaid_code": "",
        "markdown_table": "",
        "caption": "",
        "mmd_path": None,
    }


def _format_recent_history(conversation_history, max_turns=6):
    """Extract recent user/model turns concisely for grounded visual generation."""
    recent = conversation_history[-max_turns:] if conversation_history else []
    lines = []
    for msg in recent:
        role = msg.get("role", "user")
        parts = msg.get("parts") or []
        text = ""
        if parts and isinstance(parts[0], dict):
            text = str(parts[0].get("text") or "").strip()
        if text:
            lines.append(f"{role.upper()}: {text}")
    return "\n".join(lines)


def _build_visual_prompt(
    question,
    conversation_history,
    topic_profile,
    primary_gap,
    analysis,
    tutor_response,
    explicit_request,
    preferred_format,
    force_retry=False,
):
    """Build the Gemini prompt for deciding and generating topic-grounded visuals."""
    topic = topic_profile.get("display_name") or analysis.get("topic", "unknown")
    learning_state = analysis.get("learning_state", "unknown")
    mastered = topic_profile.get("mastered_concepts", [])
    active_gaps = [
        {
            "concept": gap.get("concept"),
            "gap_type": gap.get("gap_type"),
            "evidence": gap.get("evidence"),
        }
        for gap in topic_profile.get("active_gaps", {}).values()
    ]
    recent_context = _format_recent_history(conversation_history)

    retry_note = ""
    if force_retry:
        retry_note = (
            "\nCRITICAL RETRY NOTICE: The student explicitly requested a visual explanation, "
            "or the previous output had invalid syntax. You MUST set should_visualize=true "
            "and return strictly valid Mermaid syntax (with quoted labels when needed) or a valid Markdown table."
        )

    return f"""
You are the Intelligent Visualization Decision Engine for LearnMate AI Tutor.

CONTEXT:
- Current topic: {topic}
- Student learning state: {learning_state}
- Mastered concepts: {json.dumps(mastered)}
- Active knowledge gaps: {json.dumps(active_gaps)}
- Primary focus gap: {json.dumps(primary_gap) if primary_gap else "null"}
- Explicit student visual request: {explicit_request}
- Preferred format hint: {preferred_format or "auto"}
- Latest student question: {question}

RECENT CONVERSATION:
{recent_context}

LATEST TUTOR EXPLANATION TO ALIGN WITH:
{tutor_response}
{retry_note}

TASK:
Decide whether a visual explanation will meaningfully improve the student's understanding, and if so, generate ONE accurate visual strictly grounded in the concepts, steps, or code in RECENT CONVERSATION and LATEST TUTOR EXPLANATION.

Return ONLY a valid JSON object with these exact keys:
{{
    "should_visualize": true or false,
    "reason": "brief explanation of why visualization helps or is unnecessary",
    "visual_format": "flowchart / concept_map / execution_trace / table_trace",
    "title": "short descriptive title",
    "mermaid_code": "valid Mermaid syntax (empty string if visual_format is table_trace or should_visualize is false)",
    "markdown_table": "valid Markdown table (empty string if not table_trace or should_visualize is false)",
    "caption": "one concise sentence connecting the visual to the current concept or gap"
}}

DECISION RULES:
1. Respect explicit requests: If Explicit student visual request is true, you MUST set "should_visualize": true and honor the preferred format hint if provided.
2. Avoid unnecessary diagrams: If Explicit student visual request is false AND the question is a simple factual/definitional lookup where text is already sufficient (and there is no confusion or multi-step/relational/procedural gap), set "should_visualize": false.
3. Automatic visualization triggers: Set "should_visualize": true when the student is confused, has an active missing_prerequisite, misconception, or procedural_error gap that a visual clarifies, or when the topic involves branching control flow, step-by-step execution, data transformations, or multi-concept relationships.
4. Choose the best format:
   - "flowchart": branching logic, algorithms, loops, decision paths, prerequisite progression (use `flowchart TD` or `flowchart LR`).
   - "concept_map": concept hierarchies, relationships between ideas, mental-model comparisons (use `flowchart LR`, `graph TD`, or `mindmap`).
   - "execution_trace": step-by-step execution flow, call stack, variable/state progression (use `sequenceDiagram` or step-by-step `flowchart TD`).
   - "table_trace": iteration dry-run table, truth table, or side-by-side comparison table (populate `markdown_table` and leave `mermaid_code` as "").
5. Algorithmic flow completeness (for flowchart and execution_trace):
   - When visualizing an algorithm or iterative procedure, show complete, non-infinite control flow:
     a) Initialization of key state, pointers, or variables before the loop.
     b) An explicit loop/base-case termination check before accessing elements, including the failure or empty-range exit outcome.
     c) Core computation step(s) per iteration.
     d) Exact comparison/decision branches and explicit state or pointer updates on every branch.
     e) Valid loop-back paths returning to the termination check (not bypassing it) until the goal succeeds or the termination condition exits.
   - If the diagram depicts binary search specifically, include: initialization of `low` and `high`, checking whether `low > high` with a `Target Not Found` outcome, calculating `mid` (for binary search in Python, always use integer floor division `mid = (low + high) // 2`, never float division `/ 2`), comparing `target` with the middle element, updating `high = mid - 1` when target is smaller and `low = mid + 1` when target is larger, and repeating back to the termination check until found or the search range is empty.
   - Apply only the steps relevant to the actual topic—do not force binary-search steps onto unrelated algorithms.
6. Strict accuracy & Mermaid syntax:
   - Never invent functions, variables, or programming logic unrelated to the topic or tutor explanation.
   - Never output unrelated generic diagrams.
   - Do NOT wrap `mermaid_code` or `markdown_table` in markdown ``` fences.
   - Do NOT use CSS class shorthand (`::class` or `:::class`), `classDef`, `style`, HTML tags, or decorative emojis in Mermaid labels; use clean text or standard mathematical symbols inside double-quoted labels, e.g. `A["low = 0, high = n - 1"] --> B{"low > high?"}`.

Return valid JSON only.
"""


def decide_and_generate_visual(
    client,
    question,
    conversation_history,
    topic_profile,
    primary_gap,
    analysis,
    tutor_response,
    explicit_request=None,
    preferred_format=None,
    output_dir=DEFAULT_VISUALS_DIR,
    model=DEFAULT_VISUAL_MODEL,
):
    """Decide whether to visualize and generate/validate/save the visual artifact."""
    if explicit_request is None:
        explicit_request, detected_format = detect_visual_request(question)
        if preferred_format is None:
            preferred_format = detected_format

    topic = topic_profile.get("display_name") or analysis.get("topic", "unknown")
    max_attempts = 2 if explicit_request else 1
    last_reason = "Visualization not needed."

    for attempt in range(max_attempts):
        prompt = _build_visual_prompt(
            question=question,
            conversation_history=conversation_history,
            topic_profile=topic_profile,
            primary_gap=primary_gap,
            analysis=analysis,
            tutor_response=tutor_response,
            explicit_request=explicit_request,
            preferred_format=preferred_format,
            force_retry=(attempt > 0),
        )

        try:
            response = client.models.generate_content(
                model=model,
                contents=[prompt],
                config={"response_mime_type": "application/json"},
            )
            if not response or not response.text:
                last_reason = "Empty response from visual decision engine."
                continue

            payload = json.loads(response.text)
            if not isinstance(payload, dict):
                last_reason = "Gemini returned an invalid response structure (expected a JSON object)."
                continue
        except (json.JSONDecodeError, Exception) as exc:
            last_reason = f"Visual generation error: {exc}"
            continue

        raw_should_visualize = payload.get("should_visualize")
        if not isinstance(raw_should_visualize, bool):
            last_reason = "Invalid 'should_visualize' value in visual response."
            continue
        should_visualize = raw_should_visualize

        raw_reason = payload.get("reason")
        reason = raw_reason.strip() if isinstance(raw_reason, str) and raw_reason.strip() else last_reason

        raw_format = payload.get("visual_format")
        visual_format = raw_format.strip() if isinstance(raw_format, str) else ""

        raw_title = payload.get("title")
        title = raw_title.strip() if isinstance(raw_title, str) and raw_title.strip() else f"{topic} Visual"

        raw_caption = payload.get("caption")
        caption = raw_caption.strip() if isinstance(raw_caption, str) else ""

        raw_mermaid = payload.get("mermaid_code")
        mermaid_code = raw_mermaid if isinstance(raw_mermaid, str) else ""

        raw_table = payload.get("markdown_table")
        markdown_table = raw_table if isinstance(raw_table, str) else ""

        if not should_visualize:
            if explicit_request and attempt + 1 < max_attempts:
                last_reason = reason
                continue
            return _default_visual_result(reason=reason, explicit_request=explicit_request)

        if visual_format not in VALID_VISUAL_FORMATS:
            if preferred_format in VALID_VISUAL_FORMATS:
                visual_format = preferred_format
            else:
                last_reason = f"Invalid visual_format: {raw_format!r}"
                continue

        if visual_format in _MERMAID_FORMATS:
            cleaned_mermaid, is_valid, err = sanitize_mermaid_code(mermaid_code)
            if not is_valid:
                last_reason = f"Invalid Mermaid output rejected: {err}"
                if attempt + 1 < max_attempts:
                    continue
                return _default_visual_result(reason=last_reason, explicit_request=explicit_request)

            mmd_path = save_mermaid_diagram(
                cleaned_mermaid,
                topic=topic,
                visual_format=visual_format,
                output_dir=output_dir,
            )
            return {
                "should_visualize": True,
                "explicit_request": explicit_request,
                "visual_format": visual_format,
                "title": title,
                "reason": reason,
                "mermaid_code": cleaned_mermaid,
                "markdown_table": "",
                "caption": caption,
                "mmd_path": mmd_path,
            }

        # table_trace branch
        cleaned_table, is_valid_table, table_err = sanitize_markdown_table(markdown_table)
        if not is_valid_table:
            last_reason = f"Invalid Markdown table rejected: {table_err}"
            if attempt + 1 < max_attempts:
                continue
            return _default_visual_result(reason=last_reason, explicit_request=explicit_request)

        return {
            "should_visualize": True,
            "explicit_request": explicit_request,
            "visual_format": "table_trace",
            "title": title,
            "reason": reason,
            "mermaid_code": "",
            "markdown_table": cleaned_table,
            "caption": caption,
            "mmd_path": None,
        }

    return _default_visual_result(reason=last_reason, explicit_request=explicit_request)


def format_visual_for_terminal(visual_result):
    """Format a validated visual_result dictionary for terminal display."""
    if not visual_result or not visual_result.get("should_visualize"):
        return ""

    lines = [
        f"\nLearnMate Visual ({visual_result.get('visual_format', 'visual')}): {visual_result.get('title', '')}",
    ]
    if visual_result.get("caption"):
        lines.append(visual_result["caption"])

    if visual_result.get("mermaid_code"):
        lines.append("```mermaid")
        lines.append(visual_result["mermaid_code"])
        lines.append("```")
        if visual_result.get("mmd_path"):
            lines.append(f"Saved Mermaid diagram: {visual_result['mmd_path']}")

    if visual_result.get("markdown_table"):
        lines.append(visual_result["markdown_table"])

    return "\n".join(lines)
