import { env } from '../config/env';
import type {
  AssessmentService,
  AuthService,
  AutopsyService,
  BackendConnectionStatus,
  KnowledgeService,
  ProfileService,
  RevisionService,
  SlipService,
  TutorService,
} from './interfaces';
import {
  liveAssessmentService,
  liveAuthService,
  liveAutopsyService,
  liveKnowledgeService,
  liveProfileService,
  liveRevisionService,
  liveSlipService,
  liveTutorService,
} from './live/liveApiAdapters';
import { analyzeMockCodeAutopsy } from './mock/mockAutopsyAnalyzer';
import {
  CODING_PROBLEMS,
  INITIAL_ARENA_CHALLENGES,
  INITIAL_CONCEPT_GRAPH,
  INITIAL_CONVERSATIONS,
  INITIAL_DEMO_PROFILE,
  INITIAL_MISCONCEPTIONS,
  INITIAL_REVISION_QUEUE,
  INITIAL_SLIPS,
  UNIVERSITY_SUBJECTS,
} from './mock/mockData';
import { evaluateMockSlipAttempt, processMockSlipUpload } from './mock/mockSlipProcessor';
import { generateMockTutorTurn } from './mock/mockTutorEngine';

const mockAuthService: AuthService = {
  async getSession() {
    return { token: 'demo-local-token', userId: INITIAL_DEMO_PROFILE.id, isDemo: true };
  },
  async loginDemo() {
    return { token: 'demo-local-token', userId: INITIAL_DEMO_PROFILE.id, isDemo: true };
  },
  async loginWithCredentials(email: string) {
    return { token: 'demo-local-token', userId: email, isDemo: true };
  },
  async logout() {
    return;
  },
};

const mockProfileService: ProfileService = {
  async getProfile() {
    return INITIAL_DEMO_PROFILE;
  },
  async updateProfile(patch) {
    return { ...INITIAL_DEMO_PROFILE, ...patch };
  },
};

const mockTutorService: TutorService = {
  async listConversations() {
    return INITIAL_CONVERSATIONS;
  },
  async sendTurn(input, currentConversation) {
    await new Promise((r) => setTimeout(r, 260));
    return generateMockTutorTurn(input, currentConversation);
  },
  async reportExplanation() {
    return;
  },
};

const mockSlipService: SlipService = {
  async listSlips() {
    return INITIAL_SLIPS;
  },
  async processUpload(input) {
    await new Promise((r) => setTimeout(r, 320));
    return processMockSlipUpload(input);
  },
  async evaluateAttempt(_slipId, _questionId, attempt, language) {
    await new Promise((r) => setTimeout(r, 240));
    // Caller supplies current question via state; fallback lookup across initial slips
    const fallbackQ = INITIAL_SLIPS.flatMap((s) => s.questions)[0];
    return evaluateMockSlipAttempt(fallbackQ, attempt, language);
  },
  async evaluateVivaAnswer(_slipId, _questionId, _vivaId, answer) {
    await new Promise((r) => setTimeout(r, 200));
    const passed = answer.trim().length >= 18;
    return {
      passed,
      feedback: passed
        ? 'Solid viva explanation! You articulated the core mechanism clearly without relying on rote wording.'
        : 'Too brief for an external viva. Include the concrete reason/complexity trade-off in 1–2 complete sentences.',
    };
  },
  async evaluateTransferAnswer(_slipId, _questionId, answer) {
    await new Promise((r) => setTimeout(r, 200));
    const passed = answer.trim().length >= 20;
    return {
      passed,
      feedback: passed
        ? 'Transfer Verified! You successfully adapted the underlying invariant to an unseen variant.'
        : 'Explain *how* the modified constraint changes your invariant or boundary condition.',
    };
  },
};

const mockAutopsyService: AutopsyService = {
  async listProblems() {
    return CODING_PROBLEMS;
  },
  async analyzeCode(input) {
    await new Promise((r) => setTimeout(r, 180));
    return analyzeMockCodeAutopsy(input);
  },
};

const mockKnowledgeService: KnowledgeService = {
  async getSubjectsByUniversity(universityId) {
    return UNIVERSITY_SUBJECTS.filter((s) => s.universityId === universityId);
  },
  async getConceptGraph() {
    return INITIAL_CONCEPT_GRAPH;
  },
  async getMisconceptions() {
    return INITIAL_MISCONCEPTIONS;
  },
};

const mockAssessmentService: AssessmentService = {
  async listArenaChallenges() {
    return INITIAL_ARENA_CHALLENGES;
  },
};

const mockRevisionService: RevisionService = {
  async listRevisionQueue() {
    return INITIAL_REVISION_QUEUE;
  },
};

export interface ServiceRegistry {
  auth: AuthService;
  profile: ProfileService;
  tutor: TutorService;
  slip: SlipService;
  autopsy: AutopsyService;
  knowledge: KnowledgeService;
  assessment: AssessmentService;
  revision: RevisionService;
  getBackendStatus: () => BackendConnectionStatus;
}

export const services: ServiceRegistry = {
  auth: env.useMockApi ? mockAuthService : liveAuthService,
  profile: env.useMockApi ? mockProfileService : liveProfileService,
  tutor: env.useMockApi ? mockTutorService : liveTutorService,
  slip: env.useMockApi ? mockSlipService : liveSlipService,
  autopsy: env.useMockApi ? mockAutopsyService : liveAutopsyService,
  knowledge: env.useMockApi ? mockKnowledgeService : liveKnowledgeService,
  assessment: env.useMockApi ? mockAssessmentService : liveAssessmentService,
  revision: env.useMockApi ? mockRevisionService : liveRevisionService,
  getBackendStatus: () => ({
    mode: env.useMockApi ? 'mock' : 'live',
    apiBaseUrl: env.apiBaseUrl,
    connectedServices: env.useMockApi
      ? ['Browser JS Sandbox (Code Autopsy JS)', 'Local Persistent Learning State (localStorage)']
      : [
          'Auth API',
          'Profile API',
          'Tutor API',
          'Slip OCR/RAG API',
          'Code Runner API',
          'Knowledge Graph API',
          'Assessments API',
          'Revision API',
        ],
    awaitingBackendServices: env.useMockApi
      ? [
          'Live LLM Socratic Dialogue (/tutor/conversations)',
          'PDF/Image OCR Extraction (/slips/upload)',
          'Native C/C++/Python/Java Sandbox (/autopsy/analyze)',
          'Database-backed Knowledge Tracing & Auth (/students/me)',
        ]
      : [],
  }),
};
