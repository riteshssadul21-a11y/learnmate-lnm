import type { LearningMode, ThreeWayEvaluation } from './tutor';

export type SlipDifficulty = 'Easy' | 'Medium' | 'Hard';

export interface SlipQuestion {
  id: string;
  number: number;
  prompt: string;
  subjectId: string;
  subjectName: string;
  topicName: string;
  prerequisites: string[];
  difficulty: SlipDifficulty;
  syllabusMatch: boolean;
  status: 'unattempted' | 'in_progress' | 'needs_transfer' | 'mastered';
  studentAttempt?: string;
  lastEvaluation?: ThreeWayEvaluation;
  misconceptionFound?: string;
  hintsUsed: number;
  vivaQuestions: {
    id: string;
    question: string;
    expectedPoints: string[];
    studentAnswer?: string;
    feedback?: string;
  }[];
  transferQuestion: {
    prompt: string;
    solved: boolean;
    studentAnswer?: string;
  };
}

export interface UploadedSlip {
  id: string;
  title: string;
  fileName: string;
  fileType: 'pdf' | 'image' | 'text';
  uploadedAt: string;
  universityTag: string;
  mode: LearningMode;
  extractionConfidence: number;
  isSampleData: boolean;
  questions: SlipQuestion[];
}
