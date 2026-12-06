import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FileScan,
  FileText,
  Lightbulb,
  Mic,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { services } from '../services/serviceRegistry';
import { evaluateMockSlipAttempt } from '../services/mock/mockSlipProcessor';
import type { LearningMode, SlipQuestion, UploadedSlip } from '../types';
import { MarkdownMath } from '../components/ui/MarkdownMath';
import { Badge, Button, Card, ProgressBar, cn } from '../components/ui/Primitives';

export function SlipModePage() {
  const { profile, slips, addSlip, upsertSlip, awardXpAndMastery, showToast } = useAppState();
  const [selectedSlipId, setSelectedSlipId] = useState<string>(slips[0]?.id ?? '');
  const [selectedQId, setSelectedQId] = useState<string>(slips[0]?.questions[0]?.id ?? '');
  const [mode, setMode] = useState<LearningMode>('slip');
  const [isUploading, setIsUploading] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [attemptDrafts, setAttemptDrafts] = useState<Record<string, string>>({});
  const [feedbackBanner, setFeedbackBanner] = useState<{
    feedback: string;
    hint?: string;
    misconception?: string;
  } | null>(null);
  const [vivaDrafts, setVivaDrafts] = useState<Record<string, string>>({});
  const [transferDrafts, setTransferDrafts] = useState<Record<string, string>>({});
  const [transferFeedback, setTransferFeedback] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const cameraRef = useRef<HTMLInputElement | null>(null);

  const activeSlip: UploadedSlip | undefined =
    slips.find((s) => s.id === selectedSlipId) ?? slips[0];
  const activeQuestion: SlipQuestion | undefined =
    activeSlip?.questions.find((q) => q.id === selectedQId) ?? activeSlip?.questions[0];

  const currentAttempt = activeQuestion
    ? attemptDrafts[activeQuestion.id] ?? activeQuestion.studentAttempt ?? ''
    : '';
  const currentTransfer = activeQuestion
    ? transferDrafts[activeQuestion.id] ?? activeQuestion.transferQuestion.studentAnswer ?? ''
    : '';

  const handleUploadFile = async (file: File) => {
    setIsUploading(true);
    try {
      const fileType = file.name.toLowerCase().endsWith('.pdf') ? 'pdf' : 'image';
      const newSlip = await services.slip.processUpload({
        fileName: file.name,
        fileType,
        universityId: profile.universityId,
        mode,
      });
      addSlip(newSlip);
      setSelectedSlipId(newSlip.id);
      setSelectedQId(newSlip.questions[0]?.id ?? '');
      setFeedbackBanner(null);
      showToast(`Extracted ${newSlip.questions.length} question(s) from ${file.name}.`);
    } finally {
      setIsUploading(false);
    }
  };

  const handlePasteExtract = async () => {
    if (!pasteText.trim()) return;
    setIsUploading(true);
    try {
      const newSlip = await services.slip.processUpload({
        fileName: 'Pasted_Assignment_Slip.txt',
        fileType: 'text',
        rawText: pasteText,
        universityId: profile.universityId,
        mode,
      });
      addSlip(newSlip);
      setSelectedSlipId(newSlip.id);
      setSelectedQId(newSlip.questions[0]?.id ?? '');
      setPasteText('');
      setShowPasteBox(false);
      setFeedbackBanner(null);
      showToast(`Extracted ${newSlip.questions.length} question(s) from pasted assignment.`);
    } finally {
      setIsUploading(false);
    }
  };

  const handleEvaluateAttempt = async () => {
    if (!activeSlip || !activeQuestion || !currentAttempt.trim()) return;
    const res =
      services.getBackendStatus().mode === 'mock'
        ? evaluateMockSlipAttempt(activeQuestion, currentAttempt, profile.preferredLanguage)
        : await services.slip.evaluateAttempt(
            activeSlip.id,
            activeQuestion.id,
            currentAttempt,
            profile.preferredLanguage
          );

    const updatedSlip: UploadedSlip = {
      ...activeSlip,
      questions: activeSlip.questions.map((q) => (q.id === activeQuestion.id ? res.question : q)),
    };
    upsertSlip(updatedSlip);
    setFeedbackBanner({
      feedback: res.feedback,
      hint: res.hint,
      misconception: res.misconception,
    });
    if (res.question.lastEvaluation === 'optimal') {
      awardXpAndMastery({ xpDelta: 25, minutesDelta: 4 });
    }
  };

  const handleVivaSubmit = async (vivaId: string) => {
    if (!activeSlip || !activeQuestion) return;
    const answer = vivaDrafts[vivaId] || '';
    if (!answer.trim()) return;
    const res = await services.slip.evaluateVivaAnswer(activeSlip.id, activeQuestion.id, vivaId, answer);
    const updatedSlip: UploadedSlip = {
      ...activeSlip,
      questions: activeSlip.questions.map((q) =>
        q.id === activeQuestion.id
          ? {
              ...q,
              vivaQuestions: q.vivaQuestions.map((v) =>
                v.id === vivaId ? { ...v, studentAnswer: answer, feedback: res.feedback } : v
              ),
            }
          : q
      ),
    };
    upsertSlip(updatedSlip);
    if (res.passed) {
      awardXpAndMastery({ xpDelta: 20, minutesDelta: 3 });
      showToast('Viva answer verified! +20 XP');
    }
  };

  const handleTransferSubmit = async () => {
    if (!activeSlip || !activeQuestion || !currentTransfer.trim()) return;
    const res = await services.slip.evaluateTransferAnswer(
      activeSlip.id,
      activeQuestion.id,
      currentTransfer
    );
    setTransferFeedback(res.feedback);
    if (res.passed) {
      const updatedSlip: UploadedSlip = {
        ...activeSlip,
        questions: activeSlip.questions.map((q) =>
          q.id === activeQuestion.id
            ? {
                ...q,
                status: 'mastered',
                transferQuestion: { ...q.transferQuestion, solved: true, studentAnswer: currentTransfer },
              }
            : q
        ),
      };
      upsertSlip(updatedSlip);
      awardXpAndMastery({ xpDelta: 40, minutesDelta: 5, transferPassed: true, independent: true });
      showToast('Transfer verified! Question marked Mastered (+40 XP).');
    }
  };

  const masteredCount = activeSlip?.questions.filter((q) => q.status === 'mastered').length ?? 0;
  const slipProgress = activeSlip
    ? Math.round((masteredCount / Math.max(1, activeSlip.questions.length)) * 100)
    : 0;

  return (
    <div className="space-y-6">
      {/* Header + 3 Learning Modes */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-[#11141d]">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="cyan">
              <FileScan className="h-3 w-3" />
              SLIP MODE — AI Lab Partner
            </Badge>
            {activeSlip?.isSampleData && <Badge variant="amber">Sample College Slip</Badge>}
          </div>
          <h2 className="mt-2 font-display text-xl font-bold">
            Turn Practical Slips &amp; Lab Journals into Real Understanding
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Upload your practical slip, attempt first, resolve misconceptions, pass oral viva, and verify on an unseen question.
          </p>
        </div>

        <div className="flex shrink-0 rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-800 dark:bg-[#161a26]">
          {(['learn', 'slip', 'exam'] as LearningMode[]).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={cn(
                'cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition-all',
                mode === m
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              )}
            >
              {m} Mode
            </button>
          ))}
        </div>
      </div>

      {/* Upload Dropzone & Actions */}
      <Card
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer.files?.[0];
          if (f) void handleUploadFile(f);
        }}
        className="border-dashed border-indigo-500/35 bg-indigo-500/[0.03]"
      >
        <div className="flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
          <div className="flex items-center gap-3.5">
            <div className="rounded-xl bg-indigo-600/15 p-3 text-indigo-500">
              <Upload className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-semibold">
                Drop Practical Slip PDF, Handwritten Photo, or Assignment Text
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Mock OCR adapter active locally; ready for backend OCR/Vision endpoint (`/slips/upload`).
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUploadFile(f);
              }}
            />
            <input
              ref={cameraRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUploadFile(f);
              }}
            />
            <Button size="sm" onClick={() => fileRef.current?.click()} disabled={isUploading}>
              <FileText className="h-3.5 w-3.5" />
              Upload PDF / Image
            </Button>
            <Button size="sm" variant="outline" onClick={() => cameraRef.current?.click()} disabled={isUploading}>
              <Camera className="h-3.5 w-3.5" />
              Camera Snap
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setShowPasteBox((v) => !v)}>
              <Sparkles className="h-3.5 w-3.5" />
              Paste Questions
            </Button>
          </div>
        </div>

        {showPasteBox && (
          <div className="mt-4 space-y-2 border-t border-slate-200/70 pt-4 dark:border-slate-800">
            <textarea
              rows={3}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder="Paste 1–4 assignment questions (one per line), e.g. Write an SQL query using LEFT JOIN..."
              className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm outline-none focus:border-indigo-500 dark:border-slate-800 dark:bg-[#11141d]"
            />
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setShowPasteBox(false)}>
                Cancel
              </Button>
              <Button size="sm" onClick={() => void handlePasteExtract()} disabled={!pasteText.trim() || isUploading}>
                Extract Questions
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Slips & Extracted Questions */}
        <div className="space-y-4 lg:col-span-4">
          <Card className="p-4">
            <h3 className="mb-3 font-display text-sm font-bold">Uploaded Slips</h3>
            <div className="space-y-2">
              {slips.map((slip) => (
                <button
                  key={slip.id}
                  onClick={() => {
                    setSelectedSlipId(slip.id);
                    setSelectedQId(slip.questions[0]?.id ?? '');
                    setFeedbackBanner(null);
                    setTransferFeedback(null);
                  }}
                  className={cn(
                    'w-full cursor-pointer rounded-xl border p-3 text-left transition-all',
                    slip.id === activeSlip?.id
                      ? 'border-indigo-500/40 bg-indigo-500/10'
                      : 'border-slate-200/80 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50'
                  )}
                >
                  <div className="text-xs font-semibold">{slip.title}</div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                    <span>{slip.universityTag}</span>
                    <span>{slip.questions.length} Qs</span>
                  </div>
                </button>
              ))}
            </div>
          </Card>

          {activeSlip && (
            <Card className="p-4">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-semibold">Slip Mastery Progress</span>
                <span className="font-mono text-indigo-500">{slipProgress}%</span>
              </div>
              <ProgressBar value={slipProgress} className="mb-4" />

              <div className="space-y-2">
                {activeSlip.questions.map((q) => (
                  <button
                    key={q.id}
                    onClick={() => {
                      setSelectedQId(q.id);
                      setFeedbackBanner(null);
                      setTransferFeedback(null);
                    }}
                    className={cn(
                      'w-full cursor-pointer rounded-xl border p-3 text-left transition-all',
                      q.id === activeQuestion?.id
                        ? 'border-indigo-500/50 bg-indigo-500/10'
                        : 'border-slate-200/80 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50'
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold">Question {q.number}</span>
                      <Badge
                        variant={
                          q.status === 'mastered'
                            ? 'emerald'
                            : q.status === 'needs_transfer'
                            ? 'cyan'
                            : q.status === 'in_progress'
                            ? 'amber'
                            : 'default'
                        }
                      >
                        {q.status.replace(/_/g, ' ')}
                      </Badge>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                      {q.prompt}
                    </p>
                  </button>
                ))}
              </div>
            </Card>
          )}
        </div>

        {/* Right: Question Tutoring, Attempt Diagnosis, Viva & Transfer */}
        <div className="space-y-5 lg:col-span-8">
          {activeQuestion ? (
            <>
              <Card>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="indigo">{activeQuestion.subjectName}</Badge>
                  <Badge variant="outline">{activeQuestion.topicName}</Badge>
                  <Badge
                    variant={
                      activeQuestion.difficulty === 'Hard'
                        ? 'rose'
                        : activeQuestion.difficulty === 'Medium'
                        ? 'amber'
                        : 'emerald'
                    }
                  >
                    {activeQuestion.difficulty}
                  </Badge>
                  {activeQuestion.syllabusMatch && (
                    <Badge variant="emerald">Syllabus Verified Match</Badge>
                  )}
                </div>

                <h3 className="mt-3 font-display text-lg font-bold">
                  Question {activeQuestion.number}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                  {activeQuestion.prompt}
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                  <span className="font-medium">Prerequisites:</span>
                  {activeQuestion.prerequisites.map((pre) => (
                    <span
                      key={pre}
                      className="rounded-md bg-slate-100 px-2 py-0.5 dark:bg-slate-800"
                    >
                      {pre}
                    </span>
                  ))}
                </div>

                {/* Step 1: Student Attempt */}
                <div className="mt-5 space-y-2 border-t border-slate-200/80 pt-4 dark:border-slate-800">
                  <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
                    1. Your Attempt (Write Logic, SQL, or Code Before Viewing Hints)
                  </label>
                  <textarea
                    rows={4}
                    value={currentAttempt}
                    onChange={(e) =>
                      setAttemptDrafts((p) => ({ ...p, [activeQuestion.id]: e.target.value }))
                    }
                    placeholder="Write your approach, pseudocode, or SQL query here..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs outline-none focus:border-indigo-500 dark:border-slate-800 dark:bg-[#161a26]"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500">
                      Slip Mode protects understanding — Cognify diagnoses reasoning instead of giving copy-paste answers.
                    </span>
                    <Button size="sm" onClick={() => void handleEvaluateAttempt()}>
                      Diagnose My Attempt
                    </Button>
                  </div>
                </div>

                {/* Diagnosis Output */}
                {(feedbackBanner || activeQuestion.misconceptionFound) && (
                  <div className="mt-4 space-y-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
                    {feedbackBanner && <MarkdownMath content={feedbackBanner.feedback} />}
                    {!feedbackBanner && activeQuestion.misconceptionFound && (
                      <div className="flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                        <span>
                          <strong>Previous Misconception:</strong> {activeQuestion.misconceptionFound}
                        </span>
                      </div>
                    )}
                    {feedbackBanner?.hint && (
                      <div className="flex items-start gap-2 rounded-lg bg-black/15 p-2.5 text-xs">
                        <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                        <span>{feedbackBanner.hint}</span>
                      </div>
                    )}
                  </div>
                )}
              </Card>

              {/* Step 2: Oral Viva Simulator */}
              <Card>
                <div className="mb-3 flex items-center gap-2">
                  <Mic className="h-4 w-4 text-indigo-500" />
                  <h4 className="font-display text-sm font-bold">
                    2. Short Practical Viva Check (Examiner Prep)
                  </h4>
                </div>
                <div className="space-y-4">
                  {activeQuestion.vivaQuestions.map((vq) => (
                    <div
                      key={vq.id}
                      className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#161a26]"
                    >
                      <div className="text-xs font-semibold">{vq.question}</div>
                      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                        <input
                          type="text"
                          value={vivaDrafts[vq.id] ?? vq.studentAnswer ?? ''}
                          onChange={(e) =>
                            setVivaDrafts((p) => ({ ...p, [vq.id]: e.target.value }))
                          }
                          placeholder="Answer as you would to an external examiner..."
                          className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-[#11141d]"
                        />
                        <Button size="sm" variant="secondary" onClick={() => void handleVivaSubmit(vq.id)}>
                          Check Viva
                        </Button>
                      </div>
                      {vq.feedback && (
                        <p className="mt-2 text-xs text-emerald-600 dark:text-emerald-400">
                          {vq.feedback}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </Card>

              {/* Step 3: Unseen Transfer Test */}
              <Card>
                <div className="mb-2 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                    <h4 className="font-display text-sm font-bold">
                      3. Unseen Transfer Verification
                    </h4>
                  </div>
                  {activeQuestion.transferQuestion.solved && (
                    <Badge variant="emerald">Mastery Verified</Badge>
                  )}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {activeQuestion.transferQuestion.prompt}
                </p>
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={currentTransfer}
                    onChange={(e) =>
                      setTransferDrafts((p) => ({ ...p, [activeQuestion.id]: e.target.value }))
                    }
                    placeholder="Explain how your concept transfers to this unseen variant..."
                    className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-indigo-500 dark:border-slate-800 dark:bg-[#161a26]"
                  />
                  <Button size="sm" onClick={() => void handleTransferSubmit()}>
                    Verify Transfer
                  </Button>
                </div>
                {transferFeedback && (
                  <p className="mt-2 text-xs font-medium text-indigo-500 dark:text-indigo-400">
                    {transferFeedback}
                  </p>
                )}
              </Card>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
