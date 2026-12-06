import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Code2,
  GitFork,
  Lightbulb,
  Loader2,
  Lock,
  RotateCcw,
  TerminalSquare,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { useStrings } from '../i18n/translations';
import {
  ApiClientError,
  learnmateApi,
  type PracticeEvaluateResponse,
} from '../services/learnmateApi';
import { MarkdownMath } from '../components/ui/MarkdownMath';
import { Badge, Button, Card, cn } from '../components/ui/Primitives';

interface PracticeTask {
  id: string;
  topic: string;
  concept: string;
  questionType: 'conceptual' | 'numerical' | 'mcq' | 'reasoning' | 'code';
  title: string;
  prompt: string;
  options?: string[];
  expectedAnswer: string;
  acceptedAlternatives?: string[];
}

const PRACTICE_TASKS: PracticeTask[] = [
  {
    id: 'prac-binary-mid',
    topic: 'Binary Search',
    concept: 'Overflow-Safe Midpoint & Inclusive Bounds',
    questionType: 'conceptual',
    title: 'Why low <= high and Overflow-Safe Midpoint?',
    prompt:
      'In iterative Binary Search over a sorted array, why can replacing `while (low <= high)` with `while (low < high)` fail to locate a present target, and why do we avoid `(low + high) / 2` in C++/Java?',
    expectedAnswer:
      'When low == high one candidate remains unchecked; (low + high) can overflow 32-bit signed int before division.',
    acceptedAlternatives: [
      'low + ((high - low) >> 1)',
      'When single element interval remains, strict inequality exits before checking mid',
    ],
  },
  {
    id: 'prac-bst-comparisons',
    topic: 'Binary Search',
    concept: 'Worst-Case Comparisons',
    questionType: 'numerical',
    title: 'Upper Bound Comparisons (N = 16)',
    prompt:
      'For a sorted array of $N = 16$ distinct integers, what is the maximum number of midpoint comparisons Binary Search takes using $\\lfloor \\log_2 N \\rfloor + 1$?',
    expectedAnswer: '5',
    acceptedAlternatives: ['5 comparisons'],
  },
  {
    id: 'prac-deadlock-mcq',
    topic: 'Deadlocks & CPU Scheduling',
    concept: 'Coffman Necessary Conditions',
    questionType: 'mcq',
    title: 'Breaking Circular Wait Condition',
    prompt:
      'Which practical resource-allocation policy prevents the **Circular Wait** condition without disabling Mutual Exclusion?',
    options: [
      'Assign a strict global numerical ordering to all resource types and require requests in increasing order',
      'Allow processes to preempt CPU time every 10ms quantum',
      'Use larger virtual memory page frames',
      'Disable interrupts around critical sections only',
    ],
    expectedAnswer:
      'Assign a strict global numerical ordering to all resource types and require requests in increasing order',
  },
  {
    id: 'prac-recursion-trace',
    topic: 'Recursion & Backtracking',
    concept: 'Recurrence Tree Reasoning',
    questionType: 'reasoning',
    title: 'Step-by-Step Complexity Justification',
    prompt:
      'Explain step by step why naive recursive Fibonacci `fib(n) = fib(n-1) + fib(n-2)` exhibits exponential $O(2^n)$ time complexity, whereas memoizing solved subproblems reduces it to $O(n)$.',
    expectedAnswer:
      'Each call branches into two overlapping subproblems yielding roughly 2^n nodes; memoization caches n+1 unique states so each state computes in O(1) once.',
    acceptedAlternatives: [
      'Bottom-up tabulation computes dp[0..n] iteratively in O(n) eliminating redundant subtrees',
    ],
  },
  {
    id: 'prac-linkedlist-code',
    topic: 'Linked Lists',
    concept: 'In-Place Pointer Reversal',
    questionType: 'code',
    title: 'Reverse Singly Linked List',
    prompt:
      'Write a function or clear algorithm (iterative OR recursive) to reverse a singly linked list `head` in $O(n)$ time and explain how you avoid losing the `next` pointer.',
    expectedAnswer: 'prev = None; curr = head; save nxt = curr.next before flipping curr.next = prev',
    acceptedAlternatives: [
      'Recursive approach setting head.next.next = head and head.next = None',
    ],
  },
];

const VERDICT_STYLES: Record<
  PracticeEvaluateResponse['verdict'],
  { badge: 'sage' | 'ochre' | 'terracotta'; border: string; bg: string }
> = {
  CORRECT: {
    badge: 'sage',
    border: 'border-[#71866A]/45',
    bg: 'bg-[#71866A]/10',
  },
  VALID_ALTERNATIVE: {
    badge: 'ochre',
    border: 'border-[#E6B653]/60',
    bg: 'bg-[#E6B653]/15',
  },
  INCORRECT: {
    badge: 'terracotta',
    border: 'border-[#D65A3A]/50',
    bg: 'bg-[#D65A3A]/10',
  },
};

export function PracticePage() {
  const navigate = useNavigate();
  const {
    accessToken,
    isAuthenticated,
    setAuthModalOpen,
    preferredLanguage,
    activeSessionId,
    analyticsData,
    refreshLearningData,
  } = useAppState();

  const t = useStrings(preferredLanguage);
  const [selectedTaskId, setSelectedTaskId] = useState<string>(PRACTICE_TASKS[0].id);
  const [typeFilter, setTypeFilter] = useState<'all' | PracticeTask['questionType']>('all');
  const [studentAnswer, setStudentAnswer] = useState('');
  const [evaluating, setEvaluating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<PracticeEvaluateResponse | null>(null);

  const visibleTasks =
    typeFilter === 'all'
      ? PRACTICE_TASKS
      : PRACTICE_TASKS.filter((task) => task.questionType === typeFilter);
  const activeTask =
    visibleTasks.find((task) => task.id === selectedTaskId) || visibleTasks[0] || PRACTICE_TASKS[0];

  const handleSelectTask = (id: string) => {
    setSelectedTaskId(id);
    setStudentAnswer('');
    setResult(null);
    setErrorMsg(null);
  };

  const handleEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentAnswer.trim() || evaluating) return;

    if (!isAuthenticated || !accessToken) {
      setAuthModalOpen(true);
      return;
    }

    setEvaluating(true);
    setErrorMsg(null);
    try {
      const res = await learnmateApi.evaluatePractice(accessToken, {
        topic: activeTask.topic,
        concept: activeTask.concept,
        question_type: activeTask.questionType,
        question_prompt: activeTask.prompt,
        student_answer: studentAnswer.trim(),
        expected_answer: activeTask.expectedAnswer,
        accepted_alternatives: activeTask.acceptedAlternatives,
        language: preferredLanguage,
        session_id: activeSessionId || undefined,
      });
      setResult(res);
      void refreshLearningData();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError
          ? `${err.message} (${err.code})`
          : 'Practice evaluation request failed.'
      );
    } finally {
      setEvaluating(false);
    }
  };

  const recentAttempts = analyticsData?.practice_attempts ?? [];

  return (
    <div className="space-y-8">
      <section className="flex flex-col justify-between gap-4 border-b border-[#DED9CD] pb-5 md:flex-row md:items-end">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-widest text-[#D65A3A]">
            BEA 2026 Three-Way Diagnostics
          </span>
          <h1 className="mt-1 font-serif-editorial text-3xl text-[#242522]">{t.practice.title}</h1>
          <p className="mt-1 max-w-2xl text-sm text-[#77766F]">{t.practice.subtitle}</p>
        </div>

        <Button size="sm" variant="outline" onClick={() => navigate('/tools/code-autopsy')}>
          <TerminalSquare className="h-3.5 w-3.5 text-[#D65A3A]" />
          Open Code Autopsy Sandbox
        </Button>
      </section>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'all', label: 'All Types' },
            { id: 'conceptual', label: 'Conceptual' },
            { id: 'numerical', label: 'Numerical' },
            { id: 'mcq', label: 'Multiple Choice' },
            { id: 'reasoning', label: 'Step-by-Step Reasoning' },
            { id: 'code', label: 'Code Exercise' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setTypeFilter(tab.id)}
            className={cn(
              'cursor-pointer rounded-md border px-3 py-1.5 text-xs font-medium transition-colors',
              typeFilter === tab.id
                ? 'border-[#D65A3A] bg-[#D65A3A] text-white'
                : 'border-[#DED9CD] bg-[#FDFCF9] text-[#77766F] hover:bg-[#EFEBE1]'
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Main Practice Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Task Selector */}
        <aside className="space-y-2.5 lg:col-span-4">
          {visibleTasks.map((task) => {
            const active = task.id === activeTask.id;
            return (
              <button
                key={task.id}
                type="button"
                onClick={() => handleSelectTask(task.id)}
                className={cn(
                  'w-full cursor-pointer rounded-lg border p-3.5 text-left transition-colors',
                  active
                    ? 'border-[#D65A3A] bg-[#EFEBE1]'
                    : 'border-[#DED9CD] bg-[#FDFCF9] hover:bg-[#F7F5EF]'
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="outline">{task.questionType.toUpperCase()}</Badge>
                  <span className="text-[11px] text-[#77766F]">{task.topic}</span>
                </div>
                <div className="mt-1.5 text-sm font-semibold text-[#242522]">{task.title}</div>
                <div className="mt-0.5 text-[11px] text-[#77766F]">{task.concept}</div>
              </button>
            );
          })}
        </aside>

        {/* Active Practice Workspace */}
        <Card className="lg:col-span-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DED9CD] pb-3">
            <div>
              <div className="text-xs font-semibold text-[#D65A3A]">
                {activeTask.topic} • {activeTask.concept}
              </div>
              <h2 className="mt-0.5 font-serif-editorial text-xl text-[#242522]">
                {activeTask.title}
              </h2>
            </div>
            <Badge variant="default">{activeTask.questionType}</Badge>
          </div>

          <div className="rounded-md border border-[#DED9CD] bg-[#F7F5EF] p-4">
            <MarkdownMath content={activeTask.prompt} />
          </div>

          {!isAuthenticated && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#E6B653]/60 bg-[#E6B653]/15 p-3 text-xs text-[#242522]">
              <span className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-[#8F6510]" />
                Sign in so your 3-way evaluation and practice attempt persist to PostgreSQL.
              </span>
              <Button size="sm" onClick={() => setAuthModalOpen(true)}>
                {t.nav.signIn}
              </Button>
            </div>
          )}

          <form onSubmit={handleEvaluate} className="space-y-4">
            {activeTask.questionType === 'mcq' && activeTask.options ? (
              <div className="space-y-2">
                {activeTask.options.map((option) => (
                  <label
                    key={option}
                    className={cn(
                      'flex cursor-pointer items-start gap-2.5 rounded-md border p-3 text-sm transition-colors',
                      studentAnswer === option
                        ? 'border-[#D65A3A] bg-[#D65A3A]/10 text-[#242522]'
                        : 'border-[#DED9CD] bg-[#FDFCF9] text-[#242522] hover:bg-[#EFEBE1]/60'
                    )}
                  >
                    <input
                      type="radio"
                      name={activeTask.id}
                      checked={studentAnswer === option}
                      onChange={() => setStudentAnswer(option)}
                      className="mt-1 accent-[#D65A3A]"
                    />
                    <span>{option}</span>
                  </label>
                ))}
              </div>
            ) : (
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#242522]">
                  {activeTask.questionType === 'code' && <Code2 className="h-3.5 w-3.5 text-[#D65A3A]" />}
                  Your Answer / Reasoning
                </label>
                <textarea
                  rows={activeTask.questionType === 'code' ? 6 : 4}
                  value={studentAnswer}
                  onChange={(e) => setStudentAnswer(e.target.value)}
                  placeholder={
                    activeTask.questionType === 'numerical'
                      ? 'Enter numerical value...'
                      : 'Show your step-by-step reasoning or alternative valid method...'
                  }
                  className={cn(
                    'w-full rounded-md border border-[#DED9CD] bg-[#F7F5EF] p-3 text-sm text-[#242522]',
                    activeTask.questionType === 'code' && 'font-mono text-xs'
                  )}
                />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <Button type="submit" disabled={evaluating || !studentAnswer.trim()}>
                {evaluating ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {t.practice.submitAnswer}
              </Button>
              {result && !result.is_correct && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setResult(null)}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {t.practice.tryAgain}
                </Button>
              )}
            </div>
          </form>

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-md border border-[#D65A3A]/40 bg-[#D65A3A]/10 p-3 text-xs text-[#8E321B]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {result && (
            <div
              className={cn(
                'rounded-lg border p-4 space-y-2.5',
                VERDICT_STYLES[result.verdict].border,
                VERDICT_STYLES[result.verdict].bg
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {result.verdict === 'VALID_ALTERNATIVE' ? (
                    <GitFork className="h-4 w-4 text-[#8F6510]" />
                  ) : result.verdict === 'CORRECT' ? (
                    <CheckCircle2 className="h-4 w-4 text-[#495C43]" />
                  ) : (
                    <AlertCircle className="h-4 w-4 text-[#D65A3A]" />
                  )}
                  <Badge variant={VERDICT_STYLES[result.verdict].badge}>
                    {t.practice.verdicts[result.verdict]}
                  </Badge>
                  <span className="text-xs font-medium text-[#77766F]">
                    ({result.evaluation_method.replace(/_/g, ' ')})
                  </span>
                </div>
                <span className="font-mono text-xs font-semibold text-[#242522]">
                  Score: {result.score}/100
                </span>
              </div>

              <div className="text-sm text-[#242522]">
                <MarkdownMath content={result.feedback} />
              </div>

              {result.misconception_detected && (
                <div className="text-xs font-medium text-[#A83E23]">
                  Misconception identified: {result.misconception_detected}
                </div>
              )}

              {result.hint && (
                <div className="flex items-start gap-2 rounded-md border border-[#DED9CD] bg-[#FDFCF9] p-3 text-xs text-[#242522]">
                  <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[#E6B653]" />
                  <div>
                    <span className="font-semibold">Hint for next attempt: </span>
                    {result.hint}
                  </div>
                </div>
              )}
            </div>
          )}
        </Card>
      </div>

      {/* Stored Practice Attempts (100% Real DB Records) */}
      <Card>
        <h3 className="font-serif-editorial text-lg text-[#242522]">
          Stored Practice Attempts (PostgreSQL)
        </h3>
        {recentAttempts.length === 0 ? (
          <p className="mt-2 text-xs text-[#77766F]">
            No practice attempts recorded yet for this account. Submit any exercise above to save verified attempts.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-[#DED9CD]">
            {recentAttempts.slice(0, 8).map((att) => (
              <div key={att.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium text-[#242522]">{att.question_prompt}</div>
                  {att.concept_key && (
                    <div className="text-[11px] text-[#77766F]">Concept: {att.concept_key}</div>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={att.is_correct ? 'sage' : 'terracotta'}>
                    {att.is_correct ? 'Verified' : 'Needs Review'}
                  </Badge>
                  {att.score !== null && att.score !== undefined && (
                    <span className="font-mono text-[#242522]">{att.score}%</span>
                  )}
                  <span className="text-[11px] text-[#77766F]">
                    {new Date(att.attempted_at).toLocaleDateString()}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
