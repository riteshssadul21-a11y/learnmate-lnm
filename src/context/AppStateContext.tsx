import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  ApiClientError,
  learnmateApi,
  type AuthStudentProfile,
  type BackendHealthResponse,
  type LearningAnalyticsApiResponse,
  type PersistedSessionSummary,
} from '../services/learnmateApi';
import type {
  ConceptNode,
  PreferredLanguage,
  StudentProfile,
  TopicKnowledgeSummaryEntry,
  UniversityId,
  UniversitySyllabusSubject,
  UploadedSlip,
} from '../types';
import {
  INITIAL_CONCEPT_GRAPH,
  INITIAL_SLIPS,
  UNIVERSITY_SUBJECTS,
} from '../services/mock/mockData';

const AUTH_TOKEN_KEY = 'learnmate_access_token_v1';
const LANGUAGE_KEY = 'learnmate_language_v1';
const UNIVERSITY_KEY = 'learnmate_university_v1';
const GOAL_KEY = 'learnmate_learning_goal_v1';

interface AppStateContextValue {
  // Authentic Backend / Auth State
  accessToken: string | null;
  authUser: AuthStudentProfile | null;
  isAuthenticated: boolean;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  backendHealth: BackendHealthResponse | null;
  backendReachable: boolean;
  isSyncingData: boolean;
  syncError: string | null;

  // Authentic Persisted Learning State (empty when signed out or first-time user)
  topicSummary: Record<string, TopicKnowledgeSummaryEntry>;
  savedSessions: PersistedSessionSummary[];
  analyticsData: LearningAnalyticsApiResponse | null;
  activeSessionId: string | null;
  setActiveSessionId: (id: string | null) => void;

  // Domain Syllabus & UI Preferences
  preferredLanguage: PreferredLanguage;
  setPreferredLanguage: (lang: PreferredLanguage) => void;
  universityId: UniversityId;
  setUniversityId: (id: UniversityId) => void;
  learningGoal: string;
  setLearningGoal: (goal: string) => void;
  domainSubjects: UniversitySyllabusSubject[];
  domainConcepts: ConceptNode[];

  // Compatibility / Lab tools
  profile: StudentProfile;
  slips: UploadedSlip[];
  addSlip: (slip: UploadedSlip) => void;
  upsertSlip: (slip: UploadedSlip) => void;
  recordMisconception: (record: {
    conceptId: string;
    conceptName: string;
    subjectId: string;
    title: string;
    description: string;
    severity: 'low' | 'medium' | 'high';
    detectedFrom: 'tutor' | 'slip' | 'autopsy' | 'arena';
    prerequisiteRecommended?: string;
  }) => void;
  awardXpAndMastery: (opts: {
    xpDelta?: number;
    minutesDelta?: number;
    conceptId?: string;
    masteryDelta?: number;
    independent?: boolean;
    transferPassed?: boolean;
  }) => void;

  // Actions
  toastMessage: string | null;
  showToast: (msg: string) => void;
  refreshBackendHealth: () => Promise<void>;
  refreshLearningData: () => Promise<void>;
  updateTopicSummaryFromTurn: (nextSummary: Record<string, TopicKnowledgeSummaryEntry>) => void;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    email: string;
    password: string;
    full_name: string;
    institution?: string;
    branch?: string;
    semester?: number | null;
  }) => Promise<{ confirmationRequired: boolean }>;
  logout: () => Promise<void>;
  updateAccountProfile: (patch: {
    full_name?: string;
    institution?: string;
    branch?: string;
    semester?: number | null;
    preferred_language?: PreferredLanguage;
  }) => Promise<void>;
}

const AppStateContext = createContext<AppStateContextValue | undefined>(undefined);

function loadStoredLanguage(): PreferredLanguage {
  const saved = localStorage.getItem(LANGUAGE_KEY);
  return saved === 'en' || saved === 'hi' || saved === 'mr' ? saved : 'en';
}

function loadStoredUniversity(): UniversityId {
  const saved = localStorage.getItem(UNIVERSITY_KEY);
  return saved === 'sppu' || saved === 'solapur' || saved === 'mumbai' || saved === 'autonomous'
    ? saved
    : 'sppu';
}

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [accessToken, setAccessToken] = useState<string | null>(() =>
    localStorage.getItem(AUTH_TOKEN_KEY)
  );
  const [authUser, setAuthUser] = useState<AuthStudentProfile | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [backendHealth, setBackendHealth] = useState<BackendHealthResponse | null>(null);
  const [backendReachable, setBackendReachable] = useState<boolean>(true);
  const [isSyncingData, setIsSyncingData] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [topicSummary, setTopicSummary] = useState<Record<string, TopicKnowledgeSummaryEntry>>({});
  const [savedSessions, setSavedSessions] = useState<PersistedSessionSummary[]>([]);
  const [analyticsData, setAnalyticsData] = useState<LearningAnalyticsApiResponse | null>(null);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);

  const [preferredLanguage, setPreferredLanguageState] =
    useState<PreferredLanguage>(loadStoredLanguage);
  const [universityId, setUniversityIdState] = useState<UniversityId>(loadStoredUniversity);
  const [learningGoal, setLearningGoalState] = useState<string>(
    () => localStorage.getItem(GOAL_KEY) || 'Master Data Structures, Algorithms & Core B.Tech CSE'
  );
  const [slips, setSlips] = useState<UploadedSlip[]>(INITIAL_SLIPS);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const id = window.setTimeout(() => setToastMessage(null), 4000);
    return () => window.clearTimeout(id);
  }, [toastMessage]);

  const handleUnauthorized = useCallback(() => {
    localStorage.removeItem(AUTH_TOKEN_KEY);
    setAccessToken(null);
    setAuthUser(null);
    setTopicSummary({});
    setSavedSessions([]);
    setAnalyticsData(null);
    setActiveSessionId(null);
  }, []);

  const refreshBackendHealth = useCallback(async () => {
    try {
      const h = await learnmateApi.health();
      setBackendHealth(h);
      setBackendReachable(true);
    } catch {
      setBackendHealth(null);
      setBackendReachable(false);
    }
  }, []);

  const refreshLearningData = useCallback(async () => {
    if (!accessToken) {
      setAuthUser(null);
      setTopicSummary({});
      setSavedSessions([]);
      setAnalyticsData(null);
      return;
    }

    setIsSyncingData(true);
    setSyncError(null);
    try {
      const [me, prof, sessResp, analytics] = await Promise.all([
        learnmateApi.me(accessToken, handleUnauthorized),
        learnmateApi.profile(accessToken, undefined, handleUnauthorized),
        learnmateApi.sessions(accessToken, handleUnauthorized),
        learnmateApi.analytics(accessToken, handleUnauthorized),
      ]);
      setAuthUser(me);
      if (me.preferred_language && ['en', 'hi', 'mr'].includes(me.preferred_language)) {
        setPreferredLanguageState(me.preferred_language);
        localStorage.setItem(LANGUAGE_KEY, me.preferred_language);
      }
      setTopicSummary(prof.topics || {});
      setSavedSessions(sessResp.sessions || []);
      setAnalyticsData(analytics);
      if (!activeSessionId && sessResp.sessions?.length) {
        setActiveSessionId(sessResp.sessions[0].id);
      }
      setBackendReachable(true);
    } catch (err) {
      const message =
        err instanceof ApiClientError
          ? err.message
          : 'Unable to load persisted learning records from backend.';
      setSyncError(message);
    } finally {
      setIsSyncingData(false);
    }
  }, [accessToken, activeSessionId, handleUnauthorized]);

  useEffect(() => {
    void refreshBackendHealth();
  }, [refreshBackendHealth]);

  useEffect(() => {
    void refreshLearningData();
  }, [refreshLearningData]);

  const setPreferredLanguage = useCallback(
    (lang: PreferredLanguage) => {
      setPreferredLanguageState(lang);
      localStorage.setItem(LANGUAGE_KEY, lang);
      if (accessToken && authUser) {
        learnmateApi
          .updateMe(accessToken, { preferred_language: lang }, handleUnauthorized)
          .then((updated) => setAuthUser(updated))
          .catch(() => {});
      }
    },
    [accessToken, authUser, handleUnauthorized]
  );

  const setUniversityId = useCallback((id: UniversityId) => {
    setUniversityIdState(id);
    localStorage.setItem(UNIVERSITY_KEY, id);
  }, []);

  const setLearningGoal = useCallback((goal: string) => {
    setLearningGoalState(goal);
    localStorage.setItem(GOAL_KEY, goal);
  }, []);

  const updateTopicSummaryFromTurn = useCallback(
    (nextSummary: Record<string, TopicKnowledgeSummaryEntry>) => {
      setTopicSummary(nextSummary);
    },
    []
  );

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await learnmateApi.login({ email, password });
      if (!res.access_token) {
        throw new ApiClientError('Authentication session token was not returned.', 401, 'NO_TOKEN');
      }
      localStorage.setItem(AUTH_TOKEN_KEY, res.access_token);
      setAccessToken(res.access_token);
      setAuthUser(res.user);
      setAuthModalOpen(false);
      showToast(`Signed in as ${res.user.full_name || res.user.email || 'Student'}`);
    },
    [showToast]
  );

  const register = useCallback(
    async (payload: {
      email: string;
      password: string;
      full_name: string;
      institution?: string;
      branch?: string;
      semester?: number | null;
    }) => {
      const res = await learnmateApi.register({
        ...payload,
        preferred_language: preferredLanguage,
      });
      if (res.confirmation_required || !res.access_token) {
        showToast('Account created. Verify your email before signing in.');
        return { confirmationRequired: true };
      }
      localStorage.setItem(AUTH_TOKEN_KEY, res.access_token);
      setAccessToken(res.access_token);
      setAuthUser(res.user);
      setAuthModalOpen(false);
      showToast(`Welcome, ${res.user.full_name || res.user.email || 'Student'}`);
      return { confirmationRequired: false };
    },
    [preferredLanguage, showToast]
  );

  const logout = useCallback(async () => {
    const token = accessToken;
    handleUnauthorized();
    if (token) {
      try {
        await learnmateApi.logout(token);
      } catch {
        // Local session cleared regardless
      }
    }
    showToast('Signed out.');
  }, [accessToken, handleUnauthorized, showToast]);

  const updateAccountProfile = useCallback(
    async (patch: {
      full_name?: string;
      institution?: string;
      branch?: string;
      semester?: number | null;
      preferred_language?: PreferredLanguage;
    }) => {
      if (!accessToken) {
        throw new ApiClientError('Sign in required to save account profile.', 401, 'AUTH_REQUIRED');
      }
      const updated = await learnmateApi.updateMe(accessToken, patch, handleUnauthorized);
      setAuthUser(updated);
      showToast('Account profile updated in Supabase.');
    },
    [accessToken, handleUnauthorized, showToast]
  );

  const domainSubjects = UNIVERSITY_SUBJECTS.filter((s) => s.universityId === universityId);
  const domainConcepts = INITIAL_CONCEPT_GRAPH;

  // Derived non-fabricated StudentProfile shape ONLY for legacy secondary tools (CodeAutopsy/SlipMode)
  const compatibilityProfile: StudentProfile = {
    id: authUser?.id || 'unauthenticated',
    name: authUser?.full_name || authUser?.email?.split('@')[0] || 'Guest',
    email: authUser?.email || '',
    college: authUser?.institution || '',
    universityId,
    branch: (authUser?.branch as StudentProfile['branch']) || 'CSE',
    semester: authUser?.semester || 5,
    preferredLanguage,
    xp: 0,
    streakDays: analyticsData?.progress?.[0]?.streak_days ?? 0,
    dailyTargetMinutes: 45,
    todayMinutesCompleted: 0,
    skillLevel: 'Explorer',
    cognitiveState: 'theory_without_application',
    isDemoProfile: false,
    upcomingExams: [],
  };

  const addSlip = useCallback((slip: UploadedSlip) => {
    setSlips((prev) => [slip, ...prev]);
  }, []);

  const upsertSlip = useCallback((slip: UploadedSlip) => {
    setSlips((prev) => prev.map((s) => (s.id === slip.id ? slip : s)));
  }, []);

  const recordMisconception = useCallback(() => {
    // Persisted misconceptions are updated via FastAPI tutor/practice endpoints.
  }, []);

  const awardXpAndMastery = useCallback(() => {
    // Mastery is computed solely from verified database evidence, never client XP counters.
  }, []);

  return (
    <AppStateContext.Provider
      value={{
        accessToken,
        authUser,
        isAuthenticated: Boolean(accessToken && authUser),
        authModalOpen,
        setAuthModalOpen,
        backendHealth,
        backendReachable,
        isSyncingData,
        syncError,
        topicSummary,
        savedSessions,
        analyticsData,
        activeSessionId,
        setActiveSessionId,
        preferredLanguage,
        setPreferredLanguage,
        universityId,
        setUniversityId,
        learningGoal,
        setLearningGoal,
        domainSubjects,
        domainConcepts,
        profile: compatibilityProfile,
        slips,
        addSlip,
        upsertSlip,
        recordMisconception,
        awardXpAndMastery,
        toastMessage,
        showToast,
        refreshBackendHealth,
        refreshLearningData,
        updateTopicSummaryFromTurn,
        login,
        register,
        logout,
        updateAccountProfile,
      }}
    >
      {children}
    </AppStateContext.Provider>
  );
}

export function useAppState(): AppStateContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error('useAppState must be used inside AppStateProvider');
  return ctx;
}
