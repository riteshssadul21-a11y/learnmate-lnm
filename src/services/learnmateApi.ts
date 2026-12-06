import { env } from '../config/env';
import type { PreferredLanguage, TopicKnowledgeSummaryEntry, VisualArtifact } from '../types';

export class ApiClientError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 500, code = 'API_ERROR') {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
  }
}

export interface BackendHealthResponse {
  status: 'ok' | 'degraded';
  service: string;
  version: string;
  environment: string;
  modules_operational: boolean;
  gemini_configured: boolean;
  supabase_configured: boolean;
  persistence_mode: 'supabase_postgresql' | 'unconfigured';
  model: string;
}

export interface AuthStudentProfile {
  id: string;
  email: string | null;
  full_name: string;
  institution: string;
  branch: string;
  semester: number | null;
  preferred_language: PreferredLanguage;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface AuthSessionResponse {
  status: string;
  confirmation_required: boolean;
  user: AuthStudentProfile;
  access_token: string | null;
  refresh_token: string | null;
  expires_in: number | null;
  token_type: string;
}

export interface BackendHistoryTurn {
  role: 'user' | 'model';
  parts: { text: string }[];
}

export interface TutorChatPayload {
  session_id?: string;
  message: string;
  topic?: string;
  language: PreferredLanguage;
  conversation_history?: BackendHistoryTurn[];
}

export interface TutorChatResponse {
  status: string;
  student_id: string;
  session_id: string;
  strategy: string | null;
  tutor_response: string;
  message: string | null;
  analysis?: {
    topic: string;
    learning_state: string;
    mastered_concepts: string[];
    active_gaps: {
      concept: string;
      gap_type: string;
      evidence: string;
      confidence: string;
    }[];
    verified_resolved_gaps: {
      concept: string;
      evidence: string;
    }[];
    strategy: string;
    reason: string;
  } | null;
  topic_summary: Record<string, TopicKnowledgeSummaryEntry>;
  primary_gap?: {
    concept: string;
    gap_type: string;
    evidence: string;
    confidence: string;
    attempts: number;
    awaiting_verification?: boolean;
  } | null;
  visual_result?: VisualArtifact | null;
  explicit_visual: boolean;
  visual_error?: string | null;
  persistence_mode: 'supabase_postgresql';
  conversation_history: BackendHistoryTurn[];
}

export interface PersistedSessionSummary {
  id: string;
  client_session_key?: string | null;
  title: string;
  active_topic?: string | null;
  language: PreferredLanguage;
  status: string;
  started_at: string;
  last_activity_at: string;
}

export interface PersistedMessage {
  id: string;
  turn_index: number;
  role: 'user' | 'model' | 'system';
  content: string;
  strategy?: string | null;
  learning_state?: string | null;
  visual_payload?: VisualArtifact | null;
  created_at: string;
}

export interface LearningProfileApiResponse {
  student_id: string;
  session_id: string;
  persistence_mode: string;
  persistent_database_connected: boolean;
  note: string;
  topics: Record<string, TopicKnowledgeSummaryEntry>;
  message_count: number;
}

export interface LearningAnalyticsApiResponse {
  student_id: string;
  subjects: {
    id: string;
    subject_key: string;
    display_name: string;
    overall_mastery: number;
    last_studied_at: string | null;
  }[];
  progress: {
    id: string;
    topic_profile_id: string;
    mastery_score: number;
    mastered_count: number;
    active_gap_count: number;
    resolved_gap_count: number;
    practice_accuracy: number;
    streak_days: number;
    updated_at: string;
  }[];
  recent_events: {
    id: string;
    event_type: string;
    learning_state?: string | null;
    strategy?: string | null;
    topic_key?: string | null;
    concept_key?: string | null;
    metadata?: Record<string, unknown>;
    recorded_at: string;
  }[];
  practice_attempts: {
    id: string;
    topic_profile_id?: string | null;
    concept_key?: string | null;
    question_prompt: string;
    is_correct?: boolean | null;
    score?: number | null;
    attempted_at: string;
  }[];
}

export interface PracticeEvaluatePayload {
  topic: string;
  concept?: string;
  question_type: 'conceptual' | 'numerical' | 'mcq' | 'reasoning' | 'code';
  question_prompt: string;
  student_answer: string;
  expected_answer?: string;
  accepted_alternatives?: string[];
  language: PreferredLanguage;
  session_id?: string;
}

export interface PracticeEvaluateResponse {
  status: string;
  student_id: string;
  verdict: 'CORRECT' | 'VALID_ALTERNATIVE' | 'INCORRECT';
  evaluation_method: 'deterministic' | 'deterministic_plus_gemini';
  is_correct: boolean;
  score: number;
  feedback: string;
  hint: string;
  misconception_detected?: string | null;
  attempt: Record<string, unknown>;
}

export interface VisualStudioResponse {
  status: string;
  student_id: string;
  visual_result: VisualArtifact;
}

function buildUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${env.apiBaseUrl}${normalized}`;
}

async function requestJson<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null,
  onUnauthorized?: () => void
): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), env.apiTimeoutMs);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    const res = await fetch(buildUrl(path), {
      ...options,
      headers,
      signal: controller.signal,
    });

    const contentType = res.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const body = isJson ? await res.json() : null;

    if (!res.ok) {
      if (res.status === 401 && onUnauthorized) {
        onUnauthorized();
      }
      const detail = body?.detail;
      const code =
        typeof detail === 'object' && detail?.code
          ? String(detail.code)
          : `HTTP_${res.status}`;
      const message =
        typeof detail === 'object' && detail?.message
          ? String(detail.message)
          : typeof detail === 'string'
          ? detail
          : body?.error || `Backend request failed (HTTP ${res.status}).`;
      throw new ApiClientError(message, res.status, code);
    }

    if (!isJson || body === null) {
      throw new ApiClientError(
        `FastAPI backend returned non-JSON response for ${path}. Ensure FastAPI is running and VITE_API_BASE_URL is configured.`,
        res.status,
        'NON_JSON_RESPONSE'
      );
    }

    return body as T;
  } catch (err) {
    if (err instanceof ApiClientError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiClientError('Backend request timed out. Please retry.', 504, 'TIMEOUT');
    }
    throw new ApiClientError(
      'Unable to reach the LearnMate FastAPI backend. Start the backend server or verify VITE_API_BASE_URL.',
      0,
      'NETWORK_UNREACHABLE'
    );
  } finally {
    window.clearTimeout(timeout);
  }
}

export const learnmateApi = {
  health: () => requestJson<BackendHealthResponse>('/api/health', { method: 'GET' }),

  register: (payload: {
    email: string;
    password: string;
    full_name?: string;
    institution?: string;
    branch?: string;
    semester?: number | null;
    preferred_language?: PreferredLanguage;
  }) =>
    requestJson<AuthSessionResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    requestJson<AuthSessionResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logout: (token: string, onUnauthorized?: () => void) =>
    requestJson<{ status: string; message: string }>(
      '/api/auth/logout',
      { method: 'POST' },
      token,
      onUnauthorized
    ),

  me: (token: string, onUnauthorized?: () => void) =>
    requestJson<AuthStudentProfile>('/api/auth/me', { method: 'GET' }, token, onUnauthorized),

  updateMe: (
    token: string,
    payload: Partial<Pick<AuthStudentProfile, 'full_name' | 'institution' | 'branch' | 'semester' | 'preferred_language'>>,
    onUnauthorized?: () => void
  ) =>
    requestJson<AuthStudentProfile>(
      '/api/auth/me',
      { method: 'PATCH', body: JSON.stringify(payload) },
      token,
      onUnauthorized
    ),

  chat: (token: string, payload: TutorChatPayload, onUnauthorized?: () => void) =>
    requestJson<TutorChatResponse>(
      '/api/tutor/chat',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
      onUnauthorized
    ),

  analyze: (
    token: string,
    payload: { session_id?: string; conversation_history?: BackendHistoryTurn[] },
    onUnauthorized?: () => void
  ) =>
    requestJson<{
      status: string;
      student_id: string;
      session_id: string;
      analysis: TutorChatResponse['analysis'];
      topic_summary: Record<string, TopicKnowledgeSummaryEntry>;
    }>(
      '/api/learning/analyze',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
      onUnauthorized
    ),

  profile: (token: string, sessionId?: string, onUnauthorized?: () => void) => {
    const query = sessionId ? `?session_id=${encodeURIComponent(sessionId)}` : '';
    return requestJson<LearningProfileApiResponse>(
      `/api/learning/profile${query}`,
      { method: 'GET' },
      token,
      onUnauthorized
    );
  },

  sessions: (token: string, onUnauthorized?: () => void) =>
    requestJson<{ student_id: string; sessions: PersistedSessionSummary[] }>(
      '/api/learning/sessions',
      { method: 'GET' },
      token,
      onUnauthorized
    ),

  sessionDetail: (token: string, sessionRef: string, onUnauthorized?: () => void) =>
    requestJson<{ session: PersistedSessionSummary; messages: PersistedMessage[] }>(
      `/api/learning/sessions/${encodeURIComponent(sessionRef)}`,
      { method: 'GET' },
      token,
      onUnauthorized
    ),

  evaluatePractice: (token: string, payload: PracticeEvaluatePayload, onUnauthorized?: () => void) =>
    requestJson<PracticeEvaluateResponse>(
      '/api/learning/practice/evaluate',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
      onUnauthorized
    ),

  recordPractice: (
    token: string,
    payload: {
      topic: string;
      question_prompt: string;
      student_answer: string;
      is_correct?: boolean;
      score?: number;
      feedback?: string;
      concept?: string;
      session_id?: string;
    },
    onUnauthorized?: () => void
  ) =>
    requestJson<{ status: string; student_id: string; attempt: Record<string, unknown> }>(
      '/api/learning/practice',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
      onUnauthorized
    ),

  analytics: (token: string, onUnauthorized?: () => void) =>
    requestJson<LearningAnalyticsApiResponse>(
      '/api/learning/analytics',
      { method: 'GET' },
      token,
      onUnauthorized
    ),

  visualize: (
    token: string,
    payload: {
      topic: string;
      prompt: string;
      visual_format?: 'flowchart' | 'concept_map' | 'execution_trace' | 'table_trace';
      session_id?: string;
    },
    onUnauthorized?: () => void
  ) =>
    requestJson<VisualStudioResponse>(
      '/api/learning/visualize',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
      onUnauthorized
    ),
};
