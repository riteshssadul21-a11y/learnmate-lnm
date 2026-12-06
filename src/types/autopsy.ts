import type { ThreeWayEvaluation, VerificationStatus } from './tutor';

export type CodeLanguage = 'javascript' | 'python' | 'cpp' | 'c' | 'java';

export type CodeErrorCategory =
  | 'none'
  | 'syntax'
  | 'runtime'
  | 'algorithmic'
  | 'conceptual';

export interface CodeTestCase {
  id: string;
  name: string;
  inputDisplay: string;
  expectedDisplay: string;
  actualDisplay?: string;
  passed?: boolean;
  isEdgeCase?: boolean;
}

export interface ExecutionTraceStep {
  step: number;
  variables: Record<string, string | number>;
  note: string;
}

export interface AlternativeApproach {
  name: string;
  timeComplexity: string;
  spaceComplexity: string;
  verdict: ThreeWayEvaluation;
  summary: string;
}

export interface CodeAutopsyReport {
  id: string;
  problemId: string;
  language: CodeLanguage;
  verdict: ThreeWayEvaluation;
  errorCategory: CodeErrorCategory;
  verificationStatus: VerificationStatus;
  verificationSourceNote: string;
  whyCodeFailed: string;
  whatBrainMisunderstood: string;
  howToThink: string;
  debuggingHints: string[];
  executionTrace: ExecutionTraceStep[];
  edgeCases: CodeTestCase[];
  testResults: CodeTestCase[];
  timeComplexity: string;
  spaceComplexity: string;
  alternativeApproaches: AlternativeApproach[];
  transferPrompt: string;
}

export interface CodingProblem {
  id: string;
  title: string;
  subjectId: string;
  topicId: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  statement: string;
  starterCodes: Record<CodeLanguage, string>;
  buggyCodes: Record<CodeLanguage, string>;
  jsFunctionName?: string;
  jsTests?: {
    id: string;
    name: string;
    args: unknown[];
    expected: unknown;
    isEdgeCase?: boolean;
  }[];
  transferChallenge: {
    title: string;
    prompt: string;
  };
}
