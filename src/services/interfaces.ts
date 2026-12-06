import type {
  ArenaChallenge,
  CodeAutopsyReport,
  CodeLanguage,
  CodingProblem,
  ConceptNode,
  LearningMode,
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
} from '../types';

export interface AuthSession {
  token: string;
  userId: string;
  isDemo: boolean;
}

export interface AuthService {
  getSession(): Promise<AuthSession | null>;
  loginDemo(): Promise<AuthSession>;
  loginWithCredentials(email: string, password: string): Promise<AuthSession>;
  logout(): Promise<void>;
}

export interface ProfileService {
  getProfile(): Promise<StudentProfile>;
  updateProfile(patch: Partial<StudentProfile>): Promise<StudentProfile>;
}

export interface TutorTurnInput {
  conversationId: string;
  studentMessage: string;
  mode: LearningMode;
  language: PreferredLanguage;
  subjectId: string;
  topicId: string;
  requestedAction?:
    | 'normal'
    | 'hint'
    | 'explain_differently'
    | 'direct_concept'
    | 'challenge'
    | 'transfer_test';
  attachments?: { name: string; type: string; sizeLabel: string }[];
}

export interface TutorService {
  listConversations(): Promise<TutorConversation[]>;
  sendTurn(
    input: TutorTurnInput,
    currentConversation: TutorConversation
  ): Promise<{
    studentEntry: TutorMessage;
    tutorReply: TutorMessage;
    updatedConversation: TutorConversation;
  }>;
  reportExplanation(conversationId: string, messageId: string, reason: string): Promise<void>;
}

export interface SlipUploadInput {
  fileName: string;
  fileType: 'pdf' | 'image' | 'text';
  rawText?: string;
  universityId: UniversityId;
  mode: LearningMode;
}

export interface SlipService {
  listSlips(): Promise<UploadedSlip[]>;
  processUpload(input: SlipUploadInput): Promise<UploadedSlip>;
  evaluateAttempt(
    slipId: string,
    questionId: string,
    attempt: string,
    language: PreferredLanguage
  ): Promise<{
    question: SlipQuestion;
    feedback: string;
    hint?: string;
    misconception?: string;
  }>;
  evaluateVivaAnswer(
    slipId: string,
    questionId: string,
    vivaId: string,
    answer: string
  ): Promise<{ feedback: string; passed: boolean }>;
  evaluateTransferAnswer(
    slipId: string,
    questionId: string,
    answer: string
  ): Promise<{ passed: boolean; feedback: string }>;
}

export interface AutopsyAnalyzeInput {
  problem: CodingProblem;
  language: CodeLanguage;
  code: string;
  customProblemStatement?: string;
}

export interface AutopsyService {
  listProblems(): Promise<CodingProblem[]>;
  analyzeCode(input: AutopsyAnalyzeInput): Promise<CodeAutopsyReport>;
}

export interface KnowledgeService {
  getSubjectsByUniversity(universityId: UniversityId): Promise<UniversitySyllabusSubject[]>;
  getConceptGraph(): Promise<ConceptNode[]>;
  getMisconceptions(): Promise<MisconceptionRecord[]>;
}

export interface AssessmentService {
  listArenaChallenges(): Promise<ArenaChallenge[]>;
}

export interface RevisionService {
  listRevisionQueue(): Promise<RevisionItem[]>;
}

export interface BackendConnectionStatus {
  mode: 'mock' | 'live';
  apiBaseUrl: string;
  connectedServices: string[];
  awaitingBackendServices: string[];
}
