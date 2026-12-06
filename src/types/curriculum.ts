import type { MasteryEvidence, UniversityId } from './student';

export type SubjectCategory = 'Programming' | 'Computer Science' | 'Mathematics';

export interface ConceptNode {
  id: string;
  subjectId: string;
  name: string;
  prerequisites: string[];
  masteryScore: number; // 0-100
  confidence: number; // 0-100
  retentionRate: number; // 0-100
  isSyllabusCore: boolean;
  evidence: MasteryEvidence;
  nextRevisionDate: string;
  lastPracticedAt: string;
  commonMisconception?: string;
}

export interface UniversitySyllabusSubject {
  id: string;
  code: string;
  name: string;
  shortName: string;
  category: SubjectCategory;
  universityId: UniversityId;
  semester: number;
  credits: number;
  isSyllabusTopic: boolean;
  units: string[];
  conceptIds: string[];
  masteryAvg: number;
}

export interface RevisionItem {
  id: string;
  conceptId: string;
  conceptName: string;
  subjectId: string;
  subjectName: string;
  reason: 'forgotten_curve' | 'repeated_misconception' | 'exam_upcoming';
  retentionEstimate: number;
  dueLabel: string;
  estimatedMinutes: number;
  quickCheckQuestion: string;
  quickCheckOptions: string[];
  correctOptionIndex: number;
  explanation: string;
  completed: boolean;
}

export interface ArenaChallenge {
  id: string;
  type: 'daily_brain' | 'boss_battle' | 'viva_arena' | 'campus_challenge';
  title: string;
  subjectId: string;
  subjectName: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  xpReward: number;
  estimatedMinutes: number;
  stages?: {
    id: string;
    title: string;
    prompt: string;
    options?: string[];
    correctIndex?: number;
    explanation: string;
  }[];
  completed: boolean;
  shareCode?: string;
}
