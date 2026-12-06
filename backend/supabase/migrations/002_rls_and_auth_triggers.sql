-- LearnMate (LNM) Phase C Migration 002: Row Level Security & Auth Profile Trigger
-- Enforces strict per-student data isolation in PostgreSQL.

-- 1. Enable Row Level Security on every user-owned table
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.topic_knowledge_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mastered_concepts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.knowledge_gaps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verification_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.practice_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_analytics ENABLE ROW LEVEL SECURITY;

-- 2. Revoke anonymous access and grant explicit table privileges to authenticated users
REVOKE ALL ON public.profiles, public.subjects, public.learning_sessions, public.conversations,
    public.messages, public.topic_knowledge_profiles, public.mastered_concepts,
    public.knowledge_gaps, public.verification_evidence, public.practice_attempts,
    public.learning_progress, public.learning_analytics FROM anon;

GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON
    public.profiles,
    public.subjects,
    public.learning_sessions,
    public.conversations,
    public.messages,
    public.topic_knowledge_profiles,
    public.mastered_concepts,
    public.knowledge_gaps,
    public.verification_evidence,
    public.practice_attempts,
    public.learning_progress,
    public.learning_analytics
TO authenticated;

-- 3. Profiles: each student can only view and edit their own profile row
DROP POLICY IF EXISTS profiles_select_own ON public.profiles;
CREATE POLICY profiles_select_own ON public.profiles
    FOR SELECT TO authenticated
    USING (auth.uid() = id);

DROP POLICY IF EXISTS profiles_insert_own ON public.profiles;
CREATE POLICY profiles_insert_own ON public.profiles
    FOR INSERT TO authenticated
    WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
CREATE POLICY profiles_update_own ON public.profiles
    FOR UPDATE TO authenticated
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

-- 4. Subjects
DROP POLICY IF EXISTS subjects_own_all ON public.subjects;
CREATE POLICY subjects_own_all ON public.subjects
    FOR ALL TO authenticated
    USING (auth.uid() = student_id)
    WITH CHECK (auth.uid() = student_id);

-- 5. Learning sessions (including foreign subject ownership validation)
DROP POLICY IF EXISTS learning_sessions_own_all ON public.learning_sessions;
CREATE POLICY learning_sessions_own_all ON public.learning_sessions
    FOR ALL TO authenticated
    USING (auth.uid() = student_id)
    WITH CHECK (
        auth.uid() = student_id
        AND (
            subject_id IS NULL
            OR EXISTS (
                SELECT 1 FROM public.subjects s
                WHERE s.id = subject_id AND s.student_id = auth.uid()
            )
        )
    );

-- 6. Conversations (verify student owns both conversation and linked session)
DROP POLICY IF EXISTS conversations_own_all ON public.conversations;
CREATE POLICY conversations_own_all ON public.conversations
    FOR ALL TO authenticated
    USING (auth.uid() = student_id)
    WITH CHECK (
        auth.uid() = student_id
        AND EXISTS (
            SELECT 1 FROM public.learning_sessions ls
            WHERE ls.id = session_id AND ls.student_id = auth.uid()
        )
    );

-- 7. Messages (verify student owns both message and parent conversation)
DROP POLICY IF EXISTS messages_own_all ON public.messages;
CREATE POLICY messages_own_all ON public.messages
    FOR ALL TO authenticated
    USING (auth.uid() = student_id)
    WITH CHECK (
        auth.uid() = student_id
        AND EXISTS (
            SELECT 1 FROM public.conversations c
            WHERE c.id = conversation_id AND c.student_id = auth.uid()
        )
    );

-- 8. Topic knowledge profiles
DROP POLICY IF EXISTS topic_profiles_own_all ON public.topic_knowledge_profiles;
CREATE POLICY topic_profiles_own_all ON public.topic_knowledge_profiles
    FOR ALL TO authenticated
    USING (auth.uid() = student_id)
    WITH CHECK (
        auth.uid() = student_id
        AND (
            subject_id IS NULL
            OR EXISTS (
                SELECT 1 FROM public.subjects s
                WHERE s.id = subject_id AND s.student_id = auth.uid()
            )
        )
    );

-- 9. Mastered concepts (verify student owns parent topic profile)
DROP POLICY IF EXISTS mastered_concepts_own_all ON public.mastered_concepts;
CREATE POLICY mastered_concepts_own_all ON public.mastered_concepts
    FOR ALL TO authenticated
    USING (auth.uid() = student_id)
    WITH CHECK (
        auth.uid() = student_id
        AND EXISTS (
            SELECT 1 FROM public.topic_knowledge_profiles tp
            WHERE tp.id = topic_profile_id AND tp.student_id = auth.uid()
        )
    );

-- 10. Knowledge gaps (verify student owns parent topic profile)
DROP POLICY IF EXISTS knowledge_gaps_own_all ON public.knowledge_gaps;
CREATE POLICY knowledge_gaps_own_all ON public.knowledge_gaps
    FOR ALL TO authenticated
    USING (auth.uid() = student_id)
    WITH CHECK (
        auth.uid() = student_id
        AND EXISTS (
            SELECT 1 FROM public.topic_knowledge_profiles tp
            WHERE tp.id = topic_profile_id AND tp.student_id = auth.uid()
        )
    );

-- 11. Verification evidence (verify student owns parent gap)
DROP POLICY IF EXISTS verification_evidence_own_all ON public.verification_evidence;
CREATE POLICY verification_evidence_own_all ON public.verification_evidence
    FOR ALL TO authenticated
    USING (auth.uid() = student_id)
    WITH CHECK (
        auth.uid() = student_id
        AND EXISTS (
            SELECT 1 FROM public.knowledge_gaps kg
            WHERE kg.id = gap_id AND kg.student_id = auth.uid()
        )
    );

-- 12. Practice attempts
DROP POLICY IF EXISTS practice_attempts_own_all ON public.practice_attempts;
CREATE POLICY practice_attempts_own_all ON public.practice_attempts
    FOR ALL TO authenticated
    USING (auth.uid() = student_id)
    WITH CHECK (
        auth.uid() = student_id
        AND (
            topic_profile_id IS NULL
            OR EXISTS (
                SELECT 1 FROM public.topic_knowledge_profiles tp
                WHERE tp.id = topic_profile_id AND tp.student_id = auth.uid()
            )
        )
    );

-- 13. Learning progress
DROP POLICY IF EXISTS learning_progress_own_all ON public.learning_progress;
CREATE POLICY learning_progress_own_all ON public.learning_progress
    FOR ALL TO authenticated
    USING (auth.uid() = student_id)
    WITH CHECK (
        auth.uid() = student_id
        AND EXISTS (
            SELECT 1 FROM public.topic_knowledge_profiles tp
            WHERE tp.id = topic_profile_id AND tp.student_id = auth.uid()
        )
    );

-- 14. Learning analytics
DROP POLICY IF EXISTS learning_analytics_own_all ON public.learning_analytics;
CREATE POLICY learning_analytics_own_all ON public.learning_analytics
    FOR ALL TO authenticated
    USING (auth.uid() = student_id)
    WITH CHECK (auth.uid() = student_id);

-- 15. Automatically provision public.profiles row when a Supabase user registers
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.profiles (id, email, full_name, branch, preferred_language)
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''),
        COALESCE(NULLIF(NEW.raw_user_meta_data ->> 'branch', ''), 'CSE'),
        CASE
            WHEN (NEW.raw_user_meta_data ->> 'preferred_language') IN ('en', 'hi', 'mr')
            THEN NEW.raw_user_meta_data ->> 'preferred_language'
            ELSE 'en'
        END
    )
    ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
