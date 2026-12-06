import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Compass,
  Info,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAppState } from '../context/AppStateContext';
import { useStrings } from '../i18n/translations';
import { Badge, Button, Card } from '../components/ui/Primitives';

export function ProgressPage() {
  const navigate = useNavigate();
  const {
    isAuthenticated,
    setAuthModalOpen,
    preferredLanguage,
    topicSummary,
    savedSessions,
    analyticsData,
  } = useAppState();

  const t = useStrings(preferredLanguage);

  const topics = Object.values(topicSummary);
  const progressRows = analyticsData?.progress ?? [];
  const events = analyticsData?.recent_events ?? [];
  const attempts = analyticsData?.practice_attempts ?? [];

  const masteredConcepts = topics.flatMap((tp) => tp.mastered_concepts);
  const activeGaps = topics.flatMap((tp) =>
    tp.active_gaps.map((g) => ({ topic: tp.display_name, ...g }))
  );
  const resolvedConcepts = topics.flatMap((tp) =>
    tp.resolved_concepts.map((r) => ({ topic: tp.display_name, ...r }))
  );

  const gradedAttempts = attempts.filter((a) => typeof a.is_correct === 'boolean');
  const practiceAccuracy =
    gradedAttempts.length > 0
      ? Math.round(
          (gradedAttempts.filter((a) => a.is_correct).length / gradedAttempts.length) * 100
        )
      : null;

  const topicChartData = topics.map((tp) => ({
    topic: tp.display_name,
    mastered: tp.mastered_concepts.length,
    activeGaps: tp.active_gaps.length,
    resolved: tp.resolved_concepts.length,
  }));

  return (
    <div className="space-y-8">
      <section className="flex flex-col justify-between gap-4 border-b border-[#DED9CD] pb-5 md:flex-row md:items-end">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-widest text-[#D65A3A]">
            MisconceptDialogue &amp; Evidence Integrity
          </span>
          <h1 className="mt-1 font-serif-editorial text-3xl text-[#242522]">{t.progress.title}</h1>
          <p className="mt-1 max-w-2xl text-sm text-[#77766F]">{t.progress.subtitle}</p>
        </div>

        {!isAuthenticated && (
          <Button size="sm" onClick={() => setAuthModalOpen(true)}>
            <Lock className="h-3.5 w-3.5" />
            {t.nav.signIn}
          </Button>
        )}
      </section>

      {/* Transparency Banner */}
      <div className="flex items-start gap-2.5 rounded-lg border border-[#DED9CD] bg-[#EFEBE1] px-4 py-3 text-xs text-[#242522]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#D65A3A]" />
        <span>{t.progress.transparencyNote}</span>
      </div>

      {/* Three Explicitly Separated Pillars (Paper 6: never equate activity with verified improvement) */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Pillar 1: Activity Metrics */}
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#77766F]">
              1. {t.progress.activityPillar}
            </span>
            <Activity className="h-4 w-4 text-[#77766F]" />
          </div>
          <div className="grid grid-cols-3 gap-2 pt-1">
            <div className="rounded border border-[#DED9CD] bg-[#F7F5EF] p-2.5">
              <div className="text-[11px] text-[#77766F]">Sessions</div>
              <div className="font-serif-editorial text-2xl text-[#242522]">
                {savedSessions.length}
              </div>
            </div>
            <div className="rounded border border-[#DED9CD] bg-[#F7F5EF] p-2.5">
              <div className="text-[11px] text-[#77766F]">Practice</div>
              <div className="font-serif-editorial text-2xl text-[#242522]">{attempts.length}</div>
            </div>
            <div className="rounded border border-[#DED9CD] bg-[#F7F5EF] p-2.5">
              <div className="text-[11px] text-[#77766F]">Events</div>
              <div className="font-serif-editorial text-2xl text-[#242522]">{events.length}</div>
            </div>
          </div>
          <p className="text-[11px] text-[#77766F]">
            Measures engagement volume only — not mastery or understanding gain.
          </p>
        </Card>

        {/* Pillar 2: Diagnostic Metrics */}
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#77766F]">
              2. {t.progress.diagnosticPillar}
            </span>
            <AlertTriangle className="h-4 w-4 text-[#D65A3A]" />
          </div>
          <div className="grid grid-cols-2 gap-2 pt-1">
            <div className="rounded border border-[#DED9CD] bg-[#F7F5EF] p-2.5">
              <div className="text-[11px] text-[#77766F]">Active Gaps</div>
              <div className="font-serif-editorial text-2xl text-[#D65A3A]">
                {activeGaps.length}
              </div>
            </div>
            <div className="rounded border border-[#DED9CD] bg-[#F7F5EF] p-2.5">
              <div className="text-[11px] text-[#77766F]">Practice Accuracy</div>
              <div className="font-serif-editorial text-2xl text-[#242522]">
                {practiceAccuracy !== null ? `${practiceAccuracy}%` : '—'}
              </div>
            </div>
          </div>
          <p className="text-[11px] text-[#77766F]">
            Derived from identified misconceptions and real graded practice submissions.
          </p>
        </Card>

        {/* Pillar 3: Verified Mastery Metrics */}
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#77766F]">
              3. {t.progress.verifiedMasteryPillar}
            </span>
            <ShieldCheck className="h-4 w-4 text-[#71866A]" />
          </div>
          <div className="grid grid-cols-2 gap-2 pt-1">
            <div className="rounded border border-[#DED9CD] bg-[#F7F5EF] p-2.5">
              <div className="text-[11px] text-[#77766F]">Mastered</div>
              <div className="font-serif-editorial text-2xl text-[#495C43]">
                {masteredConcepts.length}
              </div>
            </div>
            <div className="rounded border border-[#DED9CD] bg-[#F7F5EF] p-2.5">
              <div className="text-[11px] text-[#77766F]">Gaps Resolved</div>
              <div className="font-serif-editorial text-2xl text-[#495C43]">
                {resolvedConcepts.length}
              </div>
            </div>
          </div>
          <p className="text-[11px] text-[#77766F]">
            Counted only when concrete explanation, solution, or verification evidence is recorded.
          </p>
        </Card>
      </section>

      {/* Chart + Gap/Resolution Breakdown */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-serif-editorial text-xl text-[#242522]">
                Topic Concept Breakdown
              </h2>
              <p className="text-xs text-[#77766F]">
                Real concept counts per studied topic (empty until you study in Learn)
              </p>
            </div>
            <Badge variant="outline">PostgreSQL Real Data</Badge>
          </div>

          {topicChartData.length === 0 ? (
            <div className="flex h-56 flex-col items-center justify-center rounded-md border border-dashed border-[#DED9CD] bg-[#F7F5EF] p-5 text-center">
              <p className="text-sm font-medium text-[#242522]">No topic profiles recorded yet</p>
              <p className="mt-1 max-w-md text-xs text-[#77766F]">
                No simulated or placeholder charts are shown. Start a session in Learn or submit a practice evaluation to populate real topic analytics.
              </p>
              <Button size="sm" className="mt-3" onClick={() => navigate('/learn')}>
                Open Learn
              </Button>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topicChartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#DED9CD" />
                  <XAxis dataKey="topic" tick={{ fontSize: 11, fill: '#77766F' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#77766F' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FDFCF9',
                      borderColor: '#DED9CD',
                      borderRadius: '6px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="mastered" name="Mastered" fill="#71866A" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="activeGaps" name="Active Gaps" fill="#D65A3A" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="resolved" name="Resolved Gaps" fill="#E6B653" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        {/* Suggested Next Steps + Resolved Evidence */}
        <Card className="lg:col-span-5 space-y-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#77766F]">
            <Compass className="h-4 w-4 text-[#D65A3A]" />
            <span>Suggested Next Actions</span>
          </div>

          {activeGaps.length > 0 ? (
            <div className="space-y-2.5">
              {activeGaps.slice(0, 3).map((g) => (
                <div
                  key={`${g.topic}-${g.concept}`}
                  className="rounded-md border border-[#D65A3A]/35 bg-[#D65A3A]/10 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2 font-semibold text-[#242522]">
                    <span>Resolve: {g.concept}</span>
                    <Badge variant="terracotta">{g.gap_type.replace(/_/g, ' ')}</Badge>
                  </div>
                  <p className="mt-1 text-[#77766F]">{g.evidence}</p>
                </div>
              ))}
              <Button size="sm" onClick={() => navigate('/learn')} className="w-full">
                Address Active Gaps in Learn
              </Button>
            </div>
          ) : (
            <p className="text-xs text-[#77766F]">
              {topics.length > 0
                ? 'All recorded concepts currently have zero active gaps. Try harder practice or explore a new CSE unit.'
                : 'Start studying in Learn or complete Practice items to generate tailored next-step recommendations.'}
            </p>
          )}

          {resolvedConcepts.length > 0 && (
            <div className="border-t border-[#DED9CD] pt-3 space-y-2">
              <div className="text-xs font-semibold text-[#495C43]">
                Verified Gap Resolutions ({resolvedConcepts.length})
              </div>
              {resolvedConcepts.slice(0, 3).map((rc) => (
                <div
                  key={`${rc.topic}-${rc.concept}`}
                  className="rounded-md border border-[#71866A]/35 bg-[#71866A]/10 p-2.5 text-xs"
                >
                  <div className="flex items-center gap-1.5 font-semibold text-[#242522]">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#495C43]" />
                    <span>{rc.concept}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#77766F]">{rc.resolution_evidence}</p>
                </div>
              ))}
            </div>
          )}

          {progressRows.length > 0 && (
            <div className="border-t border-[#DED9CD] pt-3 text-[11px] text-[#77766F]">
              Tracking {progressRows.length} persistent topic progress record(s) in PostgreSQL.
            </div>
          )}
        </Card>
      </section>

      {/* Learning Timeline */}
      <Card>
        <h2 className="font-serif-editorial text-xl text-[#242522]">{t.progress.timelineTitle}</h2>
        {events.length === 0 ? (
          <p className="mt-2 text-xs text-[#77766F]">
            No analytics events recorded yet. Events are appended on each tutor turn, gap detection, verified gap resolution, practice evaluation, and visual generation.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-[#DED9CD]">
            {events.map((ev) => (
              <div key={ev.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">{ev.event_type.replace(/_/g, ' ')}</Badge>
                  {ev.topic_key && <span className="font-medium text-[#242522]">{ev.topic_key}</span>}
                  {ev.concept_key && <span className="text-[#77766F]">• {ev.concept_key}</span>}
                  {ev.strategy && (
                    <span className="text-[11px] text-[#D65A3A]">({ev.strategy.replace(/_/g, ' ')})</span>
                  )}
                </div>
                <span className="text-[11px] text-[#77766F]">
                  {new Date(ev.recorded_at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
