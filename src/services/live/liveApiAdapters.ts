import { apiClient } from '../apiClient';
import type {
  AssessmentService,
  AuthService,
  AuthSession,
  AutopsyAnalyzeInput,
  AutopsyService,
  KnowledgeService,
  ProfileService,
  RevisionService,
  SlipService,
  SlipUploadInput,
  TutorService,
  TutorTurnInput,
} from '../interfaces';
import type {
  ArenaChallenge,
  CodeAutopsyReport,
  CodingProblem,
  ConceptNode,
  MisconceptionRecord,
  PreferredLanguage,
  RevisionItem,
  SlipQuestion,
  StudentProfile,
  TutorConversation,
  TutorMessage,
  UniversityId,
  UniversitySyllabusSubject,
  UploadedSlip,
} from '../../types';

export const liveAuthService: AuthService = {
  getSession: () => apiClient.request<AuthSession | null>('/auth/session'),
  loginDemo: () => apiClient.request<AuthSession>('/auth/demo', { method: 'POST', skipAuth: true }),
  loginWithCredentials: (email, password) =>
    apiClient.request<AuthSession>('/auth/login', {
      method: 'POST',
      body: { email, password },
      skipAuth: true,
    }),
  logout: () => apiClient.request<void>('/auth/logout', { method: 'POST' }),
};

export const liveProfileService: ProfileService = {
  getProfile: () => apiClient.request<StudentProfile>('/students/me'),
  updateProfile: (patch) =>
    apiClient.request<StudentProfile>('/students/me', { method: 'PATCH', body: patch }),
};

export const liveTutorService: TutorService = {
  listConversations: () => apiClient.request<TutorConversation[]>('/tutor/conversations'),
  sendTurn: (input: TutorTurnInput, _currentConversation: TutorConversation) =>
    apiClient.request<{
      studentEntry: TutorMessage;
      tutorReply: TutorMessage;
      updatedConversation: TutorConversation;
    }>(`/tutor/conversations/${input.conversationId}/turns`, {
      method: 'POST',
      body: input,
    }),
  reportExplanation: (conversationId, messageId, reason) =>
    apiClient.request<void>(`/tutor/conversations/${conversationId}/messages/${messageId}/report`, {
      method: 'POST',
      body: { reason },
    }),
};

export const liveSlipService: SlipService = {
  listSlips: () => apiClient.request<UploadedSlip[]>('/slips'),
  processUpload: (input: SlipUploadInput) =>
    apiClient.request<UploadedSlip>('/slips/upload', { method: 'POST', body: input }),
  evaluateAttempt: (slipId, questionId, attempt, language: PreferredLanguage) =>
    apiClient.request<{
      question: SlipQuestion;
      feedback: string;
      hint?: string;
      misconception?: string;
    }>(`/slips/${slipId}/questions/${questionId}/attempt`, {
      method: 'POST',
      body: { attempt, language },
    }),
  evaluateVivaAnswer: (slipId, questionId, vivaId, answer) =>
    apiClient.request<{ feedback: string; passed: boolean }>(
      `/slips/${slipId}/questions/${questionId}/viva/${vivaId}`,
      { method: 'POST', body: { answer } }
    ),
  evaluateTransferAnswer: (slipId, questionId, answer) =>
    apiClient.request<{ passed: boolean; feedback: string }>(
      `/slips/${slipId}/questions/${questionId}/transfer`,
      { method: 'POST', body: { answer } }
    ),
};

export const liveAutopsyService: AutopsyService = {
  listProblems: () => apiClient.request<CodingProblem[]>('/autopsy/problems'),
  analyzeCode: (input: AutopsyAnalyzeInput) =>
    apiClient.request<CodeAutopsyReport>('/autopsy/analyze', {
      method: 'POST',
      body: {
        problemId: input.problem.id,
        language: input.language,
        code: input.code,
        customProblemStatement: input.customProblemStatement,
      },
    }),
};

export const liveKnowledgeService: KnowledgeService = {
  getSubjectsByUniversity: (universityId: UniversityId) =>
    apiClient.request<UniversitySyllabusSubject[]>(`/curriculum/subjects?university=${universityId}`),
  getConceptGraph: () => apiClient.request<ConceptNode[]>('/knowledge/graph'),
  getMisconceptions: () => apiClient.request<MisconceptionRecord[]>('/knowledge/misconceptions'),
};

export const liveAssessmentService: AssessmentService = {
  listArenaChallenges: () => apiClient.request<ArenaChallenge[]>('/assessments/arena'),
};

export const liveRevisionService: RevisionService = {
  listRevisionQueue: () => apiClient.request<RevisionItem[]>('/revision/queue'),
};
