import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Compass,
  Edit3,
  Layers,
  Lock,
  Sparkles,
  Swords,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { useStrings } from '../i18n/translations';
import { Badge, Button, Card } from '../components/ui/Primitives';

export function HomePage() {
  const navigate = useNavigate();
  const {
    isAuthenticated,
    authUser,
    setAuthModalOpen,
    learningGoal,
    setLearningGoal,
    preferredLanguage,
    savedSessions,
    topicSummary,
    analyticsData,
    setActiveSessionId,
    domainSubjects,
  } = useAppState();

  const t = useStrings(preferredLanguage);
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalDraft, setGoalDraft] = useState(learningGoal);

  const topics = Object.values(topicSummary);
  const lastSession = savedSessions[0] ?? null;

  const activeGaps = topics.flatMap((tp) =>
    tp.active_gaps.map((g) => ({
      topic: tp.display_name,
      ...g,
    }))
  );
  const masteredConcepts = topics.flatMap((tp) => tp.mastered_concepts);
  const resolvedConcepts = topics.flatMap((tp) => tp.resolved_concepts);

  // Recommend next concept strictly from real persisted gaps -> awaiting verification -> first syllabus unit
  const highestPriorityGap = activeGaps[0] ?? null;
  const recommendedTopic =
    highestPriorityGap?.topic ||
    lastSession?.active_topic ||
    domainSubjects[0]?.name ||
    'Binary Search & Asymptotic Analysis';
  const recommendedConcept =
    highestPriorityGap?.concept ||
    domainSubjects[0]?.units?.[0] ||
    'Algorithmic Complexity & Loop Invariants';

  const recentEvents = analyticsData?.recent_events?.slice(0, 6) ?? [];
  const recentPractice = analyticsData?.practice_attempts?.slice(0, 4) ?? [];
  const hasRealHistory =
    isAuthenticated &&
    (savedSessions.length > 0 || topics.length > 0 || recentEvents.length > 0 || recentPractice.length > 0);

  const handleSaveGoal = () => {
    setLearningGoal(goalDraft.trim() || learningGoal);
    setEditingGoal(false);
  };

  return (
    <div className="space-y-8">
      {/* A. Welcome Section */}
      <section className="flex flex-col justify-between gap-4 border-b border-[#DED9CD] pb-6 md:flex-row md:items-end">
        <div className="max-w-2xl">
          <div className="text-[11px] font-semibold uppercase tracking-widest text-[#D65A3A]">
            {t.home.eyebrow}
          </div>
          <h1 className="mt-1.5 font-serif-editorial text-3xl text-[#242522] sm:text-4xl">
            {isAuthenticated && authUser?.full_name
              ? `${authUser.full_name} — ${t.home.questionHeading}`
              : t.home.questionHeading}
          </h1>
          <p className="mt-2 text-sm text-[#77766F]">
            {hasRealHistory
              ? activeGaps.length > 0
                ? `You have ${activeGaps.length} active conceptual gap(s) waiting for guided resolution across ${topics.length} studied topic(s).`
                : `Your studied concepts are currently verified across ${topics.length} topic(s). Continue practicing transfer problems or explore a new unit.`
              : 'LearnMate understands how you reason, diagnoses conceptual gaps, adapts guidance step-by-step, and verifies understanding before marking mastery.'}
          </p>

          {/* Learning Goal Editor */}
          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-[#242522]">Learning Goal:</span>
            {editingGoal ? (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={goalDraft}
                  onChange={(e) => setGoalDraft(e.target.value)}
                  className="rounded-md border border-[#DED9CD] bg-[#FDFCF9] px-2.5 py-1 text-xs text-[#242522] w-72"
                />
                <Button size="sm" onClick={handleSaveGoal}>
                  {t.common.save}
                </Button>
                <Button size="sm" variant="outline" onClick={() => setEditingGoal(false)}>
                  {t.common.cancel}
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span className="rounded-md border border-[#DED9CD] bg-[#EFEBE1] px-2.5 py-1 text-[#242522]">
                  {learningGoal}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setGoalDraft(learningGoal);
                    setEditingGoal(true);
                  }}
                  className="cursor-pointer rounded p-1 text-[#77766F] hover:bg-[#EFEBE1] hover:text-[#242522]"
                  aria-label="Edit learning goal"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!isAuthenticated && (
            <Button variant="outline" onClick={() => setAuthModalOpen(true)}>
              <Lock className="h-3.5 w-3.5" />
              {t.nav.signIn}
            </Button>
          )}
          <Button onClick={() => navigate('/learn')}>
            {t.common.startLearning}
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </section>

      {/* Primary Two-Column Flow: Continue + Today's Learning Plan */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* B. Continue Learning */}
        <Card className="flex flex-col justify-between lg:col-span-6">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#77766F]">
                {t.home.continueTitle}
              </span>
              <Badge variant={lastSession ? 'sage' : 'outline'}>
                {lastSession ? 'Saved Session' : isAuthenticated ? 'No Saved Session' : 'Sign In Required'}
              </Badge>
            </div>

            {lastSession ? (
              <div className="mt-4 space-y-2">
                <h2 className="font-serif-editorial text-2xl text-[#242522]">
                  {lastSession.active_topic || lastSession.title}
                </h2>
                <p className="text-xs text-[#77766F]">
                  Session: <span className="font-medium text-[#242522]">{lastSession.title}</span> • Last active{' '}
                  {new Date(lastSession.last_activity_at).toLocaleString()}
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-2">
                <h2 className="font-serif-editorial text-xl text-[#242522]">
                  {isAuthenticated ? t.home.firstTimeTitle : t.common.authRequiredTitle}
                </h2>
                <p className="text-sm text-[#77766F]">
                  {isAuthenticated ? t.home.firstTimeBody : t.common.authRequiredBody}
                </p>
              </div>
            )}
          </div>

          <div className="mt-6 flex flex-wrap gap-2.5 border-t border-[#DED9CD] pt-4">
            {lastSession ? (
              <Button
                onClick={() => {
                  setActiveSessionId(lastSession.id);
                  navigate('/learn');
                }}
              >
                {t.common.continueLearning}
                <ArrowRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button onClick={() => (isAuthenticated ? navigate('/learn') : setAuthModalOpen(true))}>
                {isAuthenticated ? t.common.startLearning : t.nav.signIn}
                <ArrowRight className="h-4 w-4" />
              </Button>
            )}
            <Button variant="outline" onClick={() => navigate('/subjects')}>
              Browse CSE Subjects
            </Button>
          </div>
        </Card>

        {/* C. Today's Learning Plan */}
        <Card className="bg-[#EFEBE1]/60 lg:col-span-6">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#77766F]">
              {t.home.todaysPlanTitle}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] text-[#77766F]">
              <Clock className="h-3.5 w-3.5" />
              {t.common.estimatedDurationNotice}: 20–30 min
            </span>
          </div>

          <div className="mt-4 space-y-3">
            <div className="rounded-md border border-[#DED9CD] bg-[#FDFCF9] p-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#D65A3A]">
                <Compass className="h-3.5 w-3.5" />
                Recommended Next Concept
              </div>
              <div className="mt-1 text-sm font-semibold text-[#242522]">{recommendedConcept}</div>
              <div className="text-xs text-[#77766F]">Within {recommendedTopic}</div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-md border border-[#DED9CD] bg-[#FDFCF9] p-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#242522]">
                  <Swords className="h-3.5 w-3.5 text-[#D65A3A]" />
                  Practice Recommendation
                </div>
                <p className="mt-1 text-xs text-[#77766F]">
                  Attempt 1 reasoning or trace exercise without premature hints.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/practice')}
                  className="mt-2 cursor-pointer text-xs font-semibold text-[#D65A3A] hover:underline"
                >
                  Open Practice →
                </button>
              </div>

              <div className="rounded-md border border-[#DED9CD] bg-[#FDFCF9] p-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#242522]">
                  <AlertTriangle className="h-3.5 w-3.5 text-[#8F6510]" />
                  Unresolved Prerequisite
                </div>
                <p className="mt-1 text-xs text-[#77766F]">
                  {highestPriorityGap
                    ? `${highestPriorityGap.concept} (${highestPriorityGap.gap_type.replace(/_/g, ' ')})`
                    : 'No unresolved prerequisites detected yet.'}
                </p>
              </div>
            </div>
          </div>
        </Card>
      </section>

      {/* D. Knowledge Overview & E. Recent Activity */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Knowledge Overview (100% Real Counts) */}
        <Card className="lg:col-span-5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#77766F]">
            {t.home.knowledgeOverviewTitle}
          </span>
          <div className="mt-4 grid grid-cols-3 gap-3">
            <div className="rounded-md border border-[#DED9CD] bg-[#F7F5EF] p-3">
              <div className="text-xs text-[#77766F]">Verified Mastered</div>
              <div className="mt-1 font-serif-editorial text-2xl text-[#495C43]">
                {masteredConcepts.length}
              </div>
            </div>
            <div className="rounded-md border border-[#DED9CD] bg-[#F7F5EF] p-3">
              <div className="text-xs text-[#77766F]">Topics Studied</div>
              <div className="mt-1 font-serif-editorial text-2xl text-[#242522]">
                {topics.length}
              </div>
            </div>
            <div className="rounded-md border border-[#DED9CD] bg-[#F7F5EF] p-3">
              <div className="text-xs text-[#77766F]">Active Gaps</div>
              <div className="mt-1 font-serif-editorial text-2xl text-[#D65A3A]">
                {activeGaps.length}
              </div>
            </div>
          </div>

          <div className="mt-4 space-y-2 border-t border-[#DED9CD] pt-4 text-xs text-[#77766F]">
            {topics.length > 0 ? (
              topics.slice(0, 4).map((tp) => (
                <div key={tp.display_name} className="flex items-center justify-between">
                  <span className="font-medium text-[#242522]">{tp.display_name}</span>
                  <Badge variant={tp.active_gaps.length > 0 ? 'ochre' : 'sage'}>
                    {tp.learning_state.replace(/_/g, ' ')}
                  </Badge>
                </div>
              ))
            ) : (
              <p>
                Knowledge overview starts at zero until your first tutoring or practice turn is verified in PostgreSQL.
              </p>
            )}
          </div>
        </Card>

        {/* Recent Verified Activity */}
        <Card className="lg:col-span-7">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#77766F]">
              {t.home.recentActivityTitle}
            </span>
            <button
              type="button"
              onClick={() => navigate('/progress')}
              className="cursor-pointer text-xs font-semibold text-[#D65A3A] hover:underline"
            >
              View Progress →
            </button>
          </div>

          {hasRealHistory ? (
            <div className="mt-4 space-y-2.5">
              {resolvedConcepts.slice(0, 2).map((rc) => (
                <div
                  key={rc.concept}
                  className="flex items-start justify-between gap-3 rounded-md border border-[#71866A]/35 bg-[#71866A]/10 p-3 text-xs"
                >
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#495C43]" />
                    <div>
                      <span className="font-semibold text-[#242522]">
                        Verified resolution: {rc.concept}
                      </span>
                      <p className="mt-0.5 text-[#77766F]">{rc.resolution_evidence}</p>
                    </div>
                  </div>
                  <Badge variant="sage">VERIFIED</Badge>
                </div>
              ))}

              {recentEvents.slice(0, 4).map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-center justify-between rounded-md border border-[#DED9CD] bg-[#F7F5EF] px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <Layers className="h-3.5 w-3.5 text-[#77766F]" />
                    <span className="font-medium text-[#242522]">
                      {ev.event_type.replace(/_/g, ' ')}
                    </span>
                    {ev.topic_key && <span className="text-[#77766F]">• {ev.topic_key}</span>}
                  </div>
                  <span className="text-[11px] text-[#77766F]">
                    {new Date(ev.recorded_at).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-4 rounded-md border border-dashed border-[#DED9CD] bg-[#F7F5EF] p-5">
              <div className="flex items-start gap-3">
                <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-[#D65A3A]" />
                <div>
                  <div className="text-sm font-semibold text-[#242522]">
                    Socratic Learning Cycle Ready
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#77766F]">
                    Every interaction follows LearnMate&apos;s research loop: assess current understanding → detect misconceptions → adapt teaching strategy → guide with hints → practice → verify before updating your profile.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => navigate('/learn')}>
                      <BookOpen className="h-3.5 w-3.5" />
                      Open Learn Workspace
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => navigate('/practice')}>
                      Try 3-Way Practice
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </Card>
      </section>
    </div>
  );
}
