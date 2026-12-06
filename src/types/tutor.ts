export type PedagogicalMove =
  | 'focus'
  | 'probing'
  | 'telling'
  | 'generic'
  | 'socratic_question'
  | 'hint'
  | 'misconception_warning'
  | 'verified_solution'
  | 'transfer_challenge';

export type ThreeWayEvaluation = 'optimal' | 'valid_suboptimal' | 'incorrect';

export type VerificationStatus =
  | 'verified_execution'
  | 'verified_symbolic'
  | 'unverified_guidance';

export type LearningMode = 'learn' | 'slip' | 'exam';

export type ClosedLoopStage =
  | 'attempt'
  | 'reasoning_extraction'
  | 'error_detection'
  | 'misconception_diagnosis'
  | 'knowledge_update'
  | 'adaptive_teaching'
  | 'socratic_guidance'
  | 'retry'
  | 'independent_verification'
  | 'transfer_test'
  | 'mastery_update'
  | 'revision_scheduling';

export interface VisualArtifact {
  should_visualize: boolean;
  explicit_request?: boolean;
  visual_format: 'flowchart' | 'concept_map' | 'execution_trace' | 'table_trace' | null;
  title: string;
  reason?: string;
  mermaid_code: string;
  markdown_table: string;
  caption: string;
}

export interface TopicKnowledgeSummaryEntry {
  display_name: string;
  learning_state: string;
  mastered_concepts: string[];
  active_gaps: {
    concept: string;
    status: string;
    gap_type: string;
    evidence: string;
    confidence: string;
    attempts: number;
    awaiting_verification?: boolean;
  }[];
  resolved_concepts: {
    concept: string;
    status: string;
    previous_gap_type: string;
    resolution_evidence: string;
  }[];
}

export interface SourceReference {
  id: string;
  title: string;
  sourceType: 'university_syllabus' | 'uploaded_slip' | 'supplementary_cs';
  excerpt: string;
}

export interface TutorDiagnosis {
  threeWayVerdict?: ThreeWayEvaluation;
  detectedError?: string;
  underlyingMisconception?: string;
  cognitiveStateEstimate: string;
  recommendedMove: PedagogicalMove;
  verificationStatus: VerificationStatus;
  verificationNote: string;
  confidence: number;
  explainableReason: string;
}

export interface TutorMessage {
  id: string;
  role: 'student' | 'tutor';
  content: string;
  timestamp: string;
  moveType?: PedagogicalMove;
  language?: 'en' | 'hi' | 'mr';
  diagnosis?: TutorDiagnosis;
  loopStage?: ClosedLoopStage;
  sources?: SourceReference[];
  attachments?: { name: string; type: string; sizeLabel: string }[];
  visualResult?: VisualArtifact | null;
  visualError?: string | null;
  reportedIncorrect?: boolean;
}

export interface TutorConversation {
  id: string;
  title: string;
  subjectId: string;
  topicId: string;
  mode: LearningMode;
  currentLoopStage: ClosedLoopStage;
  hintLevel: number;
  transferReady: boolean;
  updatedAt: string;
  messages: TutorMessage[];
}
