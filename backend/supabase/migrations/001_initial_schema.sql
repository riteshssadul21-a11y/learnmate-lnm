-- LearnMate (LNM) Phase C Migration 001: Normalized Learning & Analytics Schema
-- Run in Supabase SQL Editor or via Supabase CLI migrations in order.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Automatic updated_at timestamp maintenance
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

-- 1. Student user profiles (1:1 with auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT,
    full_name TEXT NOT NULL DEFAULT '',
    institution TEXT NOT NULL DEFAULT '',
    branch TEXT NOT NULL DEFAULT 'CSE',
    semester INTEGER CHECK (semester IS NULL OR (semester BETWEEN 1 AND 8)),
    preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'hi', 'mr')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Subject-wise learning profiles
CREATE TABLE IF NOT EXISTS public.subjects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    subject_key TEXT NOT NULL,
    display_name TEXT NOT NULL,
    overall_mastery NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (overall_mastery BETWEEN 0 AND 100),
    sessions_count INTEGER NOT NULL DEFAULT 0 CHECK (sessions_count >= 0),
    last_studied_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_subjects_student_key UNIQUE (student_id, subject_key)
);

-- 3. Learning sessions
CREATE TABLE IF NOT EXISTS public.learning_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
    client_session_key TEXT,
    title TEXT NOT NULL DEFAULT 'Learning Session',
    active_topic TEXT,
    language TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'hi', 'mr')),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'archived')),
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_activity_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    ended_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_learning_sessions_client_key UNIQUE (student_id, client_session_key)
);

-- 4. Conversations (1:1 per learning session)
CREATE TABLE IF NOT EXISTS public.conversations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    session_id UUID NOT NULL UNIQUE REFERENCES public.learning_sessions(id) ON DELETE CASCADE,
    topic_key TEXT,
    title TEXT NOT NULL DEFAULT 'Tutor Conversation',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Ordered conversation messages (Gemini context + strategy + visuals)
CREATE TABLE IF NOT EXISTS public.messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    turn_index INTEGER NOT NULL CHECK (turn_index >= 0),
    role TEXT NOT NULL CHECK (role IN ('user', 'model', 'system')),
    content TEXT NOT NULL,
    strategy TEXT CHECK (
        strategy IS NULL OR strategy IN (
            'normal_explanation',
            'simplified_explanation',
            'challenging_example',
            'concept_clarification',
            'practice_question'
        )
    ),
    learning_state TEXT CHECK (
        learning_state IS NULL OR learning_state IN (
            'understood',
            'partially_understood',
            'confused',
            'needs_practice',
            'unknown'
        )
    ),
    analysis_snapshot JSONB,
    visual_payload JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_messages_conversation_turn UNIQUE (conversation_id, turn_index)
);

-- 6. Persistent topic-wise knowledge profiles (cross-session per student)
CREATE TABLE IF NOT EXISTS public.topic_knowledge_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
    topic_key TEXT NOT NULL,
    display_name TEXT NOT NULL,
    learning_state TEXT NOT NULL DEFAULT 'unknown' CHECK (
        learning_state IN (
            'understood',
            'partially_understood',
            'confused',
            'needs_practice',
            'unknown'
        )
    ),
    last_strategy TEXT CHECK (
        last_strategy IS NULL OR last_strategy IN (
            'normal_explanation',
            'simplified_explanation',
            'challenging_example',
            'concept_clarification',
            'practice_question'
        )
    ),
    last_reason TEXT,
    total_turns INTEGER NOT NULL DEFAULT 0 CHECK (total_turns >= 0),
    last_studied_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_topic_profiles_student_topic UNIQUE (student_id, topic_key)
);

-- 7. Mastered concepts per topic profile
CREATE TABLE IF NOT EXISTS public.mastered_concepts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    topic_profile_id UUID NOT NULL REFERENCES public.topic_knowledge_profiles(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    concept_key TEXT NOT NULL,
    concept_name TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'demonstrated' CHECK (source IN ('demonstrated', 'resolved_gap')),
    mastered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_mastered_concepts_topic_key UNIQUE (topic_profile_id, concept_key)
);

-- 8. Active and resolved knowledge gaps per topic profile
CREATE TABLE IF NOT EXISTS public.knowledge_gaps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    topic_profile_id UUID NOT NULL REFERENCES public.topic_knowledge_profiles(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    concept_key TEXT NOT NULL,
    concept_name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'resolved')),
    gap_type TEXT NOT NULL CHECK (
        gap_type IN (
            'missing_prerequisite',
            'misconception',
            'procedural_error',
            'needs_practice'
        )
    ),
    evidence TEXT NOT NULL DEFAULT '',
    confidence TEXT NOT NULL DEFAULT 'medium' CHECK (confidence IN ('high', 'medium', 'low')),
    attempts INTEGER NOT NULL DEFAULT 1 CHECK (attempts >= 1),
    awaiting_verification BOOLEAN NOT NULL DEFAULT false,
    detected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_knowledge_gaps_topic_concept UNIQUE (topic_profile_id, concept_key)
);

-- 9. Audit trail of verified gap resolution evidence
CREATE TABLE IF NOT EXISTS public.verification_evidence (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    gap_id UUID NOT NULL REFERENCES public.knowledge_gaps(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    session_id UUID REFERENCES public.learning_sessions(id) ON DELETE SET NULL,
    message_id UUID REFERENCES public.messages(id) ON DELETE SET NULL,
    previous_gap_type TEXT NOT NULL CHECK (
        previous_gap_type IN (
            'missing_prerequisite',
            'misconception',
            'procedural_error',
            'needs_practice'
        )
    ),
    resolution_evidence TEXT NOT NULL,
    verified_by_strategy TEXT,
    verified_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 10. Practice attempts
CREATE TABLE IF NOT EXISTS public.practice_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    topic_profile_id UUID REFERENCES public.topic_knowledge_profiles(id) ON DELETE SET NULL,
    session_id UUID REFERENCES public.learning_sessions(id) ON DELETE SET NULL,
    concept_key TEXT,
    question_prompt TEXT NOT NULL,
    student_answer TEXT NOT NULL DEFAULT '',
    is_correct BOOLEAN,
    score NUMERIC(5,2) CHECK (score IS NULL OR (score BETWEEN 0 AND 100)),
    feedback TEXT,
    attempted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 11. Aggregated per-topic student learning progress
CREATE TABLE IF NOT EXISTS public.learning_progress (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    topic_profile_id UUID NOT NULL REFERENCES public.topic_knowledge_profiles(id) ON DELETE CASCADE,
    mastery_score NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (mastery_score BETWEEN 0 AND 100),
    mastered_count INTEGER NOT NULL DEFAULT 0 CHECK (mastered_count >= 0),
    active_gap_count INTEGER NOT NULL DEFAULT 0 CHECK (active_gap_count >= 0),
    resolved_gap_count INTEGER NOT NULL DEFAULT 0 CHECK (resolved_gap_count >= 0),
    practice_accuracy NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (practice_accuracy BETWEEN 0 AND 100),
    streak_days INTEGER NOT NULL DEFAULT 0 CHECK (streak_days >= 0),
    last_session_id UUID REFERENCES public.learning_sessions(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_learning_progress_student_topic UNIQUE (student_id, topic_profile_id)
);

-- 12. Append-only learning analytics events
CREATE TABLE IF NOT EXISTS public.learning_analytics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    session_id UUID REFERENCES public.learning_sessions(id) ON DELETE SET NULL,
    topic_profile_id UUID REFERENCES public.topic_knowledge_profiles(id) ON DELETE SET NULL,
    event_type TEXT NOT NULL CHECK (
        event_type IN (
            'tutor_turn',
            'gap_detected',
            'gap_resolved',
            'concept_mastered',
            'practice_attempt',
            'visual_generated',
            'analysis_run'
        )
    ),
    learning_state TEXT,
    strategy TEXT,
    topic_key TEXT,
    concept_key TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Performance indexes
CREATE INDEX IF NOT EXISTS idx_subjects_student ON public.subjects (student_id, subject_key);
CREATE INDEX IF NOT EXISTS idx_sessions_student_activity ON public.learning_sessions (student_id, last_activity_at DESC);
CREATE INDEX IF NOT EXISTS idx_conversations_student_session ON public.conversations (student_id, session_id);
CREATE INDEX IF NOT EXISTS idx_messages_conversation_turn ON public.messages (conversation_id, turn_index);
CREATE INDEX IF NOT EXISTS idx_messages_student_created ON public.messages (student_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_topic_profiles_student_topic ON public.topic_knowledge_profiles (student_id, topic_key);
CREATE INDEX IF NOT EXISTS idx_mastered_concepts_topic ON public.mastered_concepts (topic_profile_id, student_id);
CREATE INDEX IF NOT EXISTS idx_knowledge_gaps_topic_status ON public.knowledge_gaps (topic_profile_id, status);
CREATE INDEX IF NOT EXISTS idx_knowledge_gaps_student_status ON public.knowledge_gaps (student_id, status);
CREATE INDEX IF NOT EXISTS idx_verification_evidence_gap ON public.verification_evidence (gap_id, verified_at DESC);
CREATE INDEX IF NOT EXISTS idx_practice_attempts_student ON public.practice_attempts (student_id, attempted_at DESC);
CREATE INDEX IF NOT EXISTS idx_learning_progress_student ON public.learning_progress (student_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_learning_analytics_student_time ON public.learning_analytics (student_id, recorded_at DESC);

-- Attach updated_at triggers
DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_subjects_updated_at ON public.subjects;
CREATE TRIGGER trg_subjects_updated_at BEFORE UPDATE ON public.subjects
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_learning_sessions_updated_at ON public.learning_sessions;
CREATE TRIGGER trg_learning_sessions_updated_at BEFORE UPDATE ON public.learning_sessions
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_conversations_updated_at ON public.conversations;
CREATE TRIGGER trg_conversations_updated_at BEFORE UPDATE ON public.conversations
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_topic_profiles_updated_at ON public.topic_knowledge_profiles;
CREATE TRIGGER trg_topic_profiles_updated_at BEFORE UPDATE ON public.topic_knowledge_profiles
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_mastered_concepts_updated_at ON public.mastered_concepts;
CREATE TRIGGER trg_mastered_concepts_updated_at BEFORE UPDATE ON public.mastered_concepts
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_knowledge_gaps_updated_at ON public.knowledge_gaps;
CREATE TRIGGER trg_knowledge_gaps_updated_at BEFORE UPDATE ON public.knowledge_gaps
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_learning_progress_updated_at ON public.learning_progress;
CREATE TRIGGER trg_learning_progress_updated_at BEFORE UPDATE ON public.learning_progress
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
