export type UniversityId = 'sppu' | 'solapur' | 'mumbai' | 'autonomous';

export type EngineeringBranch = 'CSE' | 'CE' | 'IT' | 'AIDS';

export type PreferredLanguage = 'en' | 'hi' | 'mr';

export type SkillLevel =
  | 'Beginner'
  | 'Explorer'
  | 'Builder'
  | 'Problem Solver'
  | 'Expert';

export type CognitiveState =
  | 'complete_beginner'
  | 'conceptually_confused'
  | 'theory_without_application'
  | 'calculation_mistake'
  | 'logical_mistake'
  | 'implementation_struggle'
  | 'advanced_learner';

export interface MasteryEvidence {
  independentAttempts: number;
  correctFirstTry: number;
  reasoningQualityScore: number; // 0-100
  hintDependencyRate: number; // 0-1 (lower is better)
  delayedRecallScore: number; // 0-100
  transferTestsPassed: number;
  transferTestsAttempted: number;
  lastUpdated: string;
}

export interface MisconceptionRecord {
  id: string;
  conceptId: string;
  conceptName: string;
  subjectId: string;
  title: string;
  description: string;
  severity: 'low' | 'medium' | 'high';
  occurrences: number;
  resolved: boolean;
  detectedFrom: 'tutor' | 'slip' | 'autopsy' | 'arena';
  prerequisiteRecommended?: string;
  lastSeenAt: string;
}

export interface ExamDateEntry {
  id: string;
  title: string;
  subjectId: string;
  examType: 'Unit Test' | 'Internal Viva' | 'Practical Exam' | 'End-Sem Exam';
  date: string; // ISO date YYYY-MM-DD
  syllabusUnits: string[];
}

export interface StudentProfile {
  id: string;
  name: string;
  email: string;
  college: string;
  universityId: UniversityId;
  branch: EngineeringBranch;
  semester: number;
  preferredLanguage: PreferredLanguage;
  xp: number;
  streakDays: number;
  dailyTargetMinutes: number;
  todayMinutesCompleted: number;
  skillLevel: SkillLevel;
  cognitiveState: CognitiveState;
  isDemoProfile: boolean;
  upcomingExams: ExamDateEntry[];
}
