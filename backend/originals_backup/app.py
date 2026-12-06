import json
import streamlit as st

from main import process_student_turn, summarize_topic_knowledge


def init_session_state():
    """Initialize Streamlit session state containers once per session."""
    if "conversation_history" not in st.session_state:
        st.session_state.conversation_history = []
    if "topic_knowledge" not in st.session_state:
        st.session_state.topic_knowledge = {}
    if "chat_messages" not in st.session_state:
        st.session_state.chat_messages = []
    if "last_analysis" not in st.session_state:
        st.session_state.last_analysis = None


def reset_learning_session():
    """Clear conversation, knowledge profile, and UI chat messages for a fresh session."""
    st.session_state.conversation_history = []
    st.session_state.topic_knowledge = {}
    st.session_state.chat_messages = []
    st.session_state.last_analysis = None


def render_mermaid(mermaid_code, key_suffix="0"):
    """Render a validated Mermaid diagram safely using Streamlit's iframe component."""
    safe_code_json = json.dumps(mermaid_code)
    element_id = f"learnmate-mermaid-{key_suffix}"
    svg_id = f"{element_id}-svg"
    html_snippet = f"""
    <div id="{element_id}" style="background:#ffffff;padding:12px;border-radius:8px;overflow:auto;"></div>
    <script type="module">
      import mermaid from 'https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs';
      mermaid.initialize({{ startOnLoad: false, securityLevel: 'strict', theme: 'default' }});
      const container = document.getElementById({json.dumps(element_id)});
      const code = {safe_code_json};
      try {{
        const {{ svg }} = await mermaid.render({json.dumps(svg_id)}, code);
        container.innerHTML = svg;
      }} catch (err) {{
        container.textContent = 'Mermaid preview unavailable offline. View the Mermaid source below.';
      }}
    </script>
    """
    st.iframe(html_snippet, height=360)


def render_visual_attachment(visual_result, visual_error=None, explicit_visual=False, msg_index=0):
    """Display generated Mermaid diagrams or Markdown tables attached to a tutor response."""
    if visual_error:
        st.warning(f"Visual generation failed: {visual_error}")
        return

    if not visual_result:
        return

    if not visual_result.get("should_visualize"):
        if explicit_visual:
            reason = visual_result.get("reason") or "Unable to generate a valid visual."
            st.info(f"Visual note: {reason}")
        return

    visual_format = visual_result.get("visual_format", "visual")
    title = visual_result.get("title") or "Visual Explanation"
    caption = visual_result.get("caption") or ""

    st.markdown(f"**Visual Aid ({visual_format}): {title}**")
    if caption:
        st.caption(caption)

    mermaid_code = visual_result.get("mermaid_code") or ""
    if mermaid_code:
        render_mermaid(mermaid_code, key_suffix=str(msg_index))
        with st.expander("Mermaid Source & Saved File"):
            st.code(mermaid_code, language="mermaid")
            if visual_result.get("mmd_path"):
                st.caption(f"Saved diagram file: `{visual_result['mmd_path']}`")

    markdown_table = visual_result.get("markdown_table") or ""
    if markdown_table:
        st.markdown(markdown_table)


def render_chat_message(msg, msg_index):
    """Render one stored chat message (and any attached visual or error)."""
    with st.chat_message(msg["role"]):
        if msg.get("error"):
            st.error(msg["error"])
        elif msg.get("content"):
            st.markdown(msg["content"])

        if msg["role"] == "assistant":
            render_visual_attachment(
                visual_result=msg.get("visual_result"),
                visual_error=msg.get("visual_error"),
                explicit_visual=msg.get("explicit_visual", False),
                msg_index=msg_index,
            )


def render_sidebar(profile_container):
    """Render session controls and the live Feature 1 topic knowledge profile."""
    with profile_container:
        st.subheader("Learning Profile")
        last_analysis = st.session_state.last_analysis
        if last_analysis:
            st.caption(
                f"State: `{last_analysis.get('learning_state', 'unknown')}` | "
                f"Strategy: `{last_analysis.get('strategy', 'normal_explanation')}`"
            )

        summary = summarize_topic_knowledge(st.session_state.topic_knowledge)
        if not summary:
            st.info("Ask a question to start building your topic-wise knowledge profile.")
            return

        for topic_data in summary.values():
            with st.expander(
                f"{topic_data['display_name']} ({topic_data['learning_state']})",
                expanded=True,
            ):
                mastered = topic_data.get("mastered_concepts", [])
                active_gaps = topic_data.get("active_gaps", [])
                resolved = topic_data.get("resolved_concepts", [])

                st.markdown("**Active Knowledge Gaps**")
                if active_gaps:
                    for gap in active_gaps:
                        st.markdown(
                            f"- **{gap['concept']}** (`{gap['gap_type']}`, attempts: {gap['attempts']})"
                        )
                        if gap.get("evidence"):
                            st.caption(f"Evidence: {gap['evidence']}")
                else:
                    st.caption("None currently active.")

                st.markdown("**Resolved Concepts**")
                if resolved:
                    for item in resolved:
                        st.markdown(f"- ~~{item['concept']}~~ → resolved")
                        if item.get("resolution_evidence"):
                            st.caption(f"Verified: {item['resolution_evidence']}")
                else:
                    st.caption("None yet.")

                st.markdown("**Mastered Concepts**")
                if mastered:
                    st.markdown(", ".join(f"`{c}`" for c in mastered))
                else:
                    st.caption("None yet.")


def main():
    st.set_page_config(
        page_title="LearnMate AI Tutor",
        page_icon="🎓",
        layout="wide",
    )
    init_session_state()

    with st.sidebar:
        st.title("🎓 LearnMate AI Tutor")
        st.caption("Adaptive tutoring with knowledge-gap detection & visual learning.")
        if st.button("New Learning Session", use_container_width=True):
            reset_learning_session()
            st.rerun()
        st.divider()
        sidebar_profile_slot = st.empty()

    st.title("LearnMate AI Tutor")
    st.caption(
        "Ask a concept question, attempt practice problems, or ask for a flowchart, concept map, trace diagram, or table."
    )

    # Render existing conversation first
    for idx, msg in enumerate(st.session_state.chat_messages):
        render_chat_message(msg, idx)

    prompt = st.chat_input("Ask a question or answer LearnMate's understanding check...")
    if prompt is not None and prompt.strip():
        clean_prompt = prompt.strip()

        with st.spinner("Analyzing your understanding and preparing a response..."):
            result = process_student_turn(
                clean_prompt,
                st.session_state.conversation_history,
                st.session_state.topic_knowledge,
            )

        status = result["status"]
        if status == "terminal_command":
            st.warning(result["message"])
        else:
            st.session_state.last_analysis = result.get("analysis")

            user_msg = {"role": "user", "content": clean_prompt}
            st.session_state.chat_messages.append(user_msg)
            render_chat_message(user_msg, len(st.session_state.chat_messages) - 1)

            if status == "empty_response":
                assistant_msg = {
                    "role": "assistant",
                    "content": "",
                    "error": "LearnMate couldn't generate a response. Please try asking again.",
                }
            elif status == "tutor_error":
                assistant_msg = {
                    "role": "assistant",
                    "content": "",
                    "error": (
                        "LearnMate temporarily couldn't generate a response. "
                        f"Technical error: {result.get('tutor_error')}"
                    ),
                }
            else:
                assistant_msg = {
                    "role": "assistant",
                    "content": result["tutor_response"],
                    "visual_result": result.get("visual_result"),
                    "visual_error": result.get("visual_error"),
                    "explicit_visual": result.get("explicit_visual", False),
                    "strategy": result.get("strategy"),
                }

            st.session_state.chat_messages.append(assistant_msg)
            render_chat_message(assistant_msg, len(st.session_state.chat_messages) - 1)

    with sidebar_profile_slot.container():
        render_sidebar(st.container())


if __name__ == "__main__":
    main()
