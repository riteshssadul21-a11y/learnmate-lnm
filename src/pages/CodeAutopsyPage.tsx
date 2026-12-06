import { useState } from 'react';
import Editor from '@monaco-editor/react';
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  Compass,
  Lightbulb,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  TerminalSquare,
  XCircle,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { services } from '../services/serviceRegistry';
import { CODING_PROBLEMS } from '../services/mock/mockData';
import type { CodeAutopsyReport, CodeLanguage } from '../types';
import { Badge, Button, Card, cn } from '../components/ui/Primitives';

const LANGUAGES: { id: CodeLanguage; label: string; monacoId: string }[] = [
  { id: 'javascript', label: 'JavaScript (Live Sandbox)', monacoId: 'javascript' },
  { id: 'python', label: 'Python 3', monacoId: 'python' },
  { id: 'cpp', label: 'C++17', monacoId: 'cpp' },
  { id: 'c', label: 'C', monacoId: 'c' },
  { id: 'java', label: 'Java', monacoId: 'java' },
];

export function CodeAutopsyPage() {
  const { awardXpAndMastery, recordMisconception, showToast } = useAppState();
  const [selectedProblemId, setSelectedProblemId] = useState<string>(CODING_PROBLEMS[0].id);
  const [language, setLanguage] = useState<CodeLanguage>('javascript');
  const [code, setCode] = useState<string>(CODING_PROBLEMS[0].buggyCodes.javascript);
  const [report, setReport] = useState<CodeAutopsyReport | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [transferAnswer, setTransferAnswer] = useState('');
  const [transferDone, setTransferDone] = useState(false);

  const problem = CODING_PROBLEMS.find((p) => p.id === selectedProblemId) ?? CODING_PROBLEMS[0];
  const monacoLang = LANGUAGES.find((l) => l.id === language)?.monacoId ?? 'javascript';

  const handleSelectProblem = (id: string) => {
    const next = CODING_PROBLEMS.find((p) => p.id === id) ?? CODING_PROBLEMS[0];
    setSelectedProblemId(id);
    setCode(next.buggyCodes[language]);
    setReport(null);
    setTransferAnswer('');
    setTransferDone(false);
  };

  const handleLanguageChange = (nextLang: CodeLanguage) => {
    setLanguage(nextLang);
    setCode(problem.buggyCodes[nextLang]);
    setReport(null);
  };

  const handleRunAutopsy = async () => {
    setIsRunning(true);
    try {
      const res = await services.autopsy.analyzeCode({
        problem,
        language,
        code,
      });
      setReport(res);

      if (res.verdict === 'optimal' && res.verificationStatus === 'verified_execution') {
        awardXpAndMastery({
          xpDelta: 35,
          conceptId: problem.topicId,
          masteryDelta: 6,
          independent: true,
          minutesDelta: 5,
        });
        showToast('All deterministic tests passed optimally! +35 XP');
      } else if (res.verdict === 'incorrect' && res.errorCategory !== 'none') {
        recordMisconception({
          conceptId: problem.topicId,
          conceptName: problem.title,
          subjectId: problem.subjectId,
          title: `${res.errorCategory.toUpperCase()}: ${problem.title}`,
          description: res.whatBrainMisunderstood,
          severity: 'medium',
          detectedFrom: 'autopsy',
        });
      }
    } finally {
      setIsRunning(false);
    }
  };

  const handleVerifyTransfer = () => {
    if (transferAnswer.trim().length < 15) {
      showToast('Write at least 1–2 sentences explaining your answer to the transfer challenge.');
      return;
    }
    setTransferDone(true);
    awardXpAndMastery({
      xpDelta: 30,
      conceptId: problem.topicId,
      masteryDelta: 5,
      transferPassed: true,
    });
    showToast('Transfer challenge logged! +30 Mastery XP');
  };

  return (
    <div className="space-y-6">
      {/* Top Bar: Problem & Language Selector */}
      <Card className="p-4">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="indigo">
                <TerminalSquare className="h-3 w-3" />
                CODE AUTOPSY
              </Badge>
              <Badge variant={language === 'javascript' ? 'emerald' : 'amber'}>
                {language === 'javascript'
                  ? 'Live Browser JS Test Sandbox'
                  : 'Static Autopsy (Backend Sandbox Ready)'}
              </Badge>
            </div>
            <h2 className="font-display text-lg font-bold">
              Diagnose Why Your Brain Misunderstood — Not Just Syntax
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedProblemId}
              onChange={(e) => handleSelectProblem(e.target.value)}
              aria-label="Select coding problem"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium outline-none focus:border-indigo-500 dark:border-slate-800 dark:bg-[#161a26]"
            >
              {CODING_PROBLEMS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>

            <select
              value={language}
              onChange={(e) => handleLanguageChange(e.target.value as CodeLanguage)}
              aria-label="Select programming language"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium outline-none focus:border-indigo-500 dark:border-slate-800 dark:bg-[#161a26]"
            >
              {LANGUAGES.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Card>

      {/* Main Split: Editor Left + Autopsy Diagnostic Right */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Problem Statement + Monaco Editor */}
        <div className="space-y-4 xl:col-span-6">
          <Card className="p-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold">{problem.title}</h3>
              <Badge variant="outline">{problem.difficulty}</Badge>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {problem.statement}
            </p>
          </Card>

          <Card className="overflow-hidden p-0">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-4 py-2.5 dark:border-slate-800">
              <span className="font-mono text-xs text-slate-500">
                student_attempt.{language === 'python' ? 'py' : language === 'cpp' ? 'cpp' : language === 'java' ? 'java' : language === 'c' ? 'c' : 'js'}
              </span>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setCode(problem.buggyCodes[language])}
                  title="Load typical student misconception attempt"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Buggy Sample
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setCode(problem.starterCodes[language])}
                  title="Load optimal reference implementation"
                >
                  Reference Fix
                </Button>
                <Button size="sm" onClick={() => void handleRunAutopsy()} disabled={isRunning}>
                  <Play className="h-3.5 w-3.5" />
                  {isRunning ? 'Running...' : 'Run & Diagnose'}
                </Button>
              </div>
            </div>

            <div className="h-[340px] w-full">
              <Editor
                height="340px"
                language={monacoLang}
                value={code}
                theme="light"
                onChange={(val) => setCode(val ?? '')}
                options={{
                  minimap: { enabled: false },
                  fontSize: 13,
                  fontFamily: 'JetBrains Mono, monospace',
                  padding: { top: 12 },
                  scrollBeyondLastLine: false,
                  automaticLayout: true,
                }}
              />
            </div>
          </Card>
        </div>

        {/* Right: 4 Signature Autopsy Panels & Test Cases */}
        <div className="space-y-4 xl:col-span-6">
          {!report ? (
            <Card className="flex h-full min-h-[420px] flex-col items-center justify-center text-center">
              <div className="rounded-2xl bg-indigo-500/10 p-4 text-indigo-500">
                <Brain className="h-8 w-8" />
              </div>
              <h3 className="mt-4 font-display text-base font-bold">
                Ready for Cognitive Code Autopsy
              </h3>
              <p className="mt-1.5 max-w-md text-xs text-slate-500 dark:text-slate-400">
                Edit the student code on the left (try fixing <code className="font-mono">low &lt; high</code> to{' '}
                <code className="font-mono">low &lt;= high</code> in JS!) and click{' '}
                <strong>Run &amp; Diagnose</strong> to inspect real test results, execution traces, and misconception analysis.
              </p>
              <Button className="mt-5" onClick={() => void handleRunAutopsy()}>
                <Play className="h-4 w-4" />
                Run Initial Autopsy on Sample Code
              </Button>
            </Card>
          ) : (
            <div className="space-y-4">
              {/* Verdict & Verification Header */}
              <Card className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant={
                        report.verdict === 'optimal'
                          ? 'emerald'
                          : report.verdict === 'valid_suboptimal'
                          ? 'amber'
                          : 'rose'
                      }
                    >
                      {report.verdict === 'optimal'
                        ? 'Three-Way: Optimal'
                        : report.verdict === 'valid_suboptimal'
                        ? 'Three-Way: Valid but Suboptimal'
                        : 'Three-Way: Incorrect'}
                    </Badge>
                    <Badge variant="outline">
                      Error Class: {report.errorCategory.toUpperCase()}
                    </Badge>
                    <Badge variant="cyan">
                      <ShieldCheck className="h-3 w-3" />
                      {report.verificationStatus === 'verified_execution'
                        ? 'Deterministically Verified'
                        : 'Static Check (Awaiting Backend Runner)'}
                    </Badge>
                  </div>
                  <div className="font-mono text-xs text-slate-500">
                    Time: {report.timeComplexity} • Space: {report.spaceComplexity}
                  </div>
                </div>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  {report.verificationSourceNote}
                </p>
              </Card>

              {/* 4 Signature Autopsy Cards */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Card className="border-rose-500/30 p-4">
                  <div className="flex items-center gap-2 text-xs font-bold text-rose-500">
                    <XCircle className="h-4 w-4" />
                    Why Your Code Failed
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {report.whyCodeFailed}
                  </p>
                </Card>

                <Card className="border-amber-500/30 p-4">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-500">
                    <Brain className="h-4 w-4" />
                    What Your Brain Misunderstood
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {report.whatBrainMisunderstood}
                  </p>
                </Card>

                <Card className="border-indigo-500/30 p-4">
                  <div className="flex items-center gap-2 text-xs font-bold text-indigo-500">
                    <Compass className="h-4 w-4" />
                    How to Think About This Problem
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {report.howToThink}
                  </p>
                </Card>

                <Card className="border-emerald-500/30 p-4">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-500">
                    <Sparkles className="h-4 w-4" />
                    Can You Solve Another One?
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {report.transferPrompt}
                  </p>
                  <div className="mt-2.5 flex gap-2">
                    <input
                      type="text"
                      value={transferAnswer}
                      onChange={(e) => setTransferAnswer(e.target.value)}
                      placeholder="Your transfer answer..."
                      disabled={transferDone}
                      className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs outline-none dark:border-slate-700 dark:bg-[#161a26]"
                    />
                    <Button size="sm" onClick={handleVerifyTransfer} disabled={transferDone}>
                      {transferDone ? 'Done' : 'Check'}
                    </Button>
                  </div>
                </Card>
              </div>

              {/* Test Cases & Edge Cases */}
              <Card className="p-4">
                <h4 className="mb-2.5 font-display text-xs font-bold uppercase tracking-wider text-slate-500">
                  Test Cases &amp; Edge Cases
                </h4>
                <div className="space-y-2">
                  {report.testResults.map((tc) => (
                    <div
                      key={tc.id}
                      className={cn(
                        'flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs',
                        tc.passed
                          ? 'border-emerald-500/25 bg-emerald-500/5'
                          : 'border-rose-500/30 bg-rose-500/10'
                      )}
                    >
                      <div className="flex items-center gap-2">
                        {tc.passed ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                        ) : (
                          <AlertTriangle className="h-4 w-4 text-rose-500" />
                        )}
                        <span className="font-semibold">{tc.name}</span>
                        {tc.isEdgeCase && <Badge variant="outline">Edge Case</Badge>}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500 dark:text-slate-300">
                        in: {tc.inputDisplay} • exp: {tc.expectedDisplay} • got: {tc.actualDisplay}
                      </div>
                    </div>
                  ))}
                </div>
              </Card>

              {/* Execution Trace & Alternative Algorithms */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Card className="p-4">
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-bold">
                    <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
                    Execution Dry-Run Trace
                  </div>
                  <div className="space-y-2">
                    {report.executionTrace.map((st) => (
                      <div
                        key={st.step}
                        className="rounded-lg bg-slate-50 p-2 font-mono text-[11px] dark:bg-[#161a26]"
                      >
                        <div className="font-semibold text-indigo-500">Step {st.step}</div>
                        <div className="text-slate-600 dark:text-slate-300">
                          {JSON.stringify(st.variables)}
                        </div>
                        <div className="mt-0.5 font-sans text-slate-500">{st.note}</div>
                      </div>
                    ))}
                  </div>
                </Card>

                <Card className="p-4">
                  <div className="mb-2 text-xs font-bold">Alternative Valid Algorithms</div>
                  <div className="space-y-2">
                    {report.alternativeApproaches.map((alt) => (
                      <div
                        key={alt.name}
                        className="rounded-lg border border-slate-200/80 p-2.5 text-xs dark:border-slate-800"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold">{alt.name}</span>
                          <Badge variant={alt.verdict === 'optimal' ? 'emerald' : 'amber'}>
                            {alt.timeComplexity} / {alt.spaceComplexity}
                          </Badge>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          {alt.summary}
                        </p>
                      </div>
                    ))}
                  </div>
                </Card>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
