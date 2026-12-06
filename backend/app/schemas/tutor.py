from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator


class ActiveGapSchema(BaseModel):
    concept: str
    status: str = "active"
    gap_type: str
    evidence: str = ""
    confidence: str = "medium"
    attempts: int = 1
    awaiting_verification: bool = False


class ResolvedConceptSchema(BaseModel):
    concept: str
    status: str = "resolved"
    previous_gap_type: str = ""
    resolution_evidence: str = ""


class TopicProfileSummarySchema(BaseModel):
    display_name: str
    learning_state: str
    mastered_concepts: list[str] = Field(default_factory=list)
    active_gaps: list[ActiveGapSchema] = Field(default_factory=list)
    resolved_concepts: list[ResolvedConceptSchema] = Field(default_factory=list)
    concept_statuses: dict[str, Any] = Field(default_factory=dict)


class VisualResultSchema(BaseModel):
    should_visualize: bool = False
    explicit_request: bool = False
    visual_format: str | None = None
    title: str = ""
    reason: str = ""
    mermaid_code: str = ""
    markdown_table: str = ""
    caption: str = ""
    mmd_path: str | None = None


class LearningAnalysisSchema(BaseModel):
    topic: str = "unknown"
    learning_state: str = "unknown"
    mastered_concepts: list[str] = Field(default_factory=list)
    active_gaps: list[dict[str, Any]] = Field(default_factory=list)
    verified_resolved_gaps: list[dict[str, Any]] = Field(default_factory=list)
    strategy: str = "normal_explanation"
    reason: str = ""


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    service: str
    version: str
    environment: str
    modules_operational: bool
    gemini_configured: bool
    supabase_configured: bool
    persistence_mode: Literal["supabase_postgresql", "unconfigured"]
    model: str


class TutorChatRequest(BaseModel):
    student_id: str | None = Field(default=None, max_length=128)
    session_id: str | None = Field(default="default", min_length=1, max_length=128)
    message: str = Field(..., min_length=1, max_length=12000)
    topic: str | None = Field(default=None, max_length=200)
    language: Literal["en", "hi", "mr"] = "en"
    conversation_history: list[dict[str, Any]] | None = None
    topic_knowledge: dict[str, Any] | None = None

    @field_validator("message")
    @classmethod
    def validate_non_whitespace_message(cls, value: str) -> str:
        if not value or not value.strip():
            raise ValueError("message must not be blank or whitespace only.")
        return value.strip()


class TutorChatResponse(BaseModel):
    status: str
    student_id: str
    session_id: str
    strategy: str | None = None
    tutor_response: str = ""
    message: str | None = None
    analysis: LearningAnalysisSchema | None = None
    topic_profile: dict[str, Any] | None = None
    topic_summary: dict[str, TopicProfileSummarySchema] = Field(default_factory=dict)
    primary_gap: dict[str, Any] | None = None
    visual_result: VisualResultSchema | None = None
    explicit_visual: bool = False
    visual_error: str | None = None
    persistence_mode: Literal["supabase_postgresql"] = "supabase_postgresql"
    conversation_history: list[dict[str, Any]] = Field(default_factory=list)


class LearningAnalyzeRequest(BaseModel):
    student_id: str | None = Field(default=None, max_length=128)
    session_id: str | None = Field(default=None, max_length=128)
    conversation_history: list[dict[str, Any]] | None = None
    topic_knowledge: dict[str, Any] | None = None


class LearningAnalyzeResponse(BaseModel):
    status: str
    student_id: str
    session_id: str
    analysis: LearningAnalysisSchema
    topic_summary: dict[str, TopicProfileSummarySchema] = Field(default_factory=dict)
    persistence_mode: Literal["supabase_postgresql"] = "supabase_postgresql"


class LearningProfileResponse(BaseModel):
    student_id: str
    session_id: str
    persistence_mode: Literal["supabase_postgresql"] = "supabase_postgresql"
    persistent_database_connected: bool = True
    note: str
    topics: dict[str, TopicProfileSummarySchema] = Field(default_factory=dict)
    message_count: int = 0


class SessionListResponse(BaseModel):
    student_id: str
    sessions: list[dict[str, Any]] = Field(default_factory=list)


class SessionDetailResponse(BaseModel):
    session: dict[str, Any]
    messages: list[dict[str, Any]] = Field(default_factory=list)


class PracticeAttemptRequest(BaseModel):
    topic: str = Field(..., min_length=1, max_length=200)
    question_prompt: str = Field(..., min_length=1, max_length=4000)
    student_answer: str = Field(default="", max_length=4000)
    is_correct: bool | None = None
    score: float | None = Field(default=None, ge=0, le=100)
    feedback: str | None = Field(default=None, max_length=4000)
    concept: str | None = Field(default=None, max_length=200)
    session_id: str | None = Field(default=None, max_length=128)


class PracticeAttemptResponse(BaseModel):
    status: str
    student_id: str
    attempt: dict[str, Any]


class LearningAnalyticsResponse(BaseModel):
    student_id: str
    subjects: list[dict[str, Any]] = Field(default_factory=list)
    progress: list[dict[str, Any]] = Field(default_factory=list)
    recent_events: list[dict[str, Any]] = Field(default_factory=list)
    practice_attempts: list[dict[str, Any]] = Field(default_factory=list)


class PracticeEvaluateRequest(BaseModel):
    topic: str = Field(..., min_length=1, max_length=200)
    concept: str | None = Field(default=None, max_length=200)
    question_type: Literal["conceptual", "numerical", "mcq", "reasoning", "code"] = "conceptual"
    question_prompt: str = Field(..., min_length=1, max_length=4000)
    student_answer: str = Field(..., min_length=1, max_length=6000)
    expected_answer: str | None = Field(default=None, max_length=4000)
    accepted_alternatives: list[str] = Field(default_factory=list)
    language: Literal["en", "hi", "mr"] = "en"
    session_id: str | None = Field(default=None, max_length=128)


class PracticeEvaluateResponse(BaseModel):
    status: str
    student_id: str
    verdict: Literal["CORRECT", "VALID_ALTERNATIVE", "INCORRECT"]
    evaluation_method: Literal["deterministic", "deterministic_plus_gemini"]
    is_correct: bool
    score: float
    feedback: str
    hint: str = ""
    misconception_detected: str | None = None
    attempt: dict[str, Any] = Field(default_factory=dict)


class VisualStudioRequest(BaseModel):
    topic: str = Field(..., min_length=1, max_length=200)
    prompt: str = Field(..., min_length=1, max_length=4000)
    visual_format: Literal["flowchart", "concept_map", "execution_trace", "table_trace"] | None = None
    session_id: str | None = Field(default=None, max_length=128)


class VisualStudioResponse(BaseModel):
    status: str
    student_id: str
    visual_result: VisualResultSchema
