import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  GitBranch,
  HelpCircle,
  Layers,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { useStrings, type KnowledgeConceptStatus } from '../i18n/translations';
import { UNIVERSITIES } from '../services/mock/mockData';
import type { ConceptNode, SubjectCategory, UniversityId } from '../types';
import { Badge, Button, Card, cn } from '../components/ui/Primitives';

interface InspectedConcept {
  id: string;
  name: string;
  status: KnowledgeConceptStatus;
  prerequisites: string[];
  objectives: string[];
  evidenceSummary: string;
  gapType?: string;
  attempts?: number;
  topicName: string;
}

const STATUS_BADGE: Record<KnowledgeConceptStatus, 'outline' | 'ochre' | 'terracotta' | 'sage'> = {
  NOT_STARTED: 'outline',
  LEARNING: 'ochre',
  NEEDS_ATTENTION: 'terracotta',
  AWAITING_VERIFICATION: 'ochre',
  MASTERED: 'sage',
};

export function SubjectsPage() {
  const navigate = useNavigate();
  const {
    preferredLanguage,
    universityId,
    setUniversityId,
    domainSubjects,
    domainConcepts,
    topicSummary,
    analyticsData,
  } = useAppState();

  const t = useStrings(preferredLanguage);
  const [categoryFilter, setCategoryFilter] = useState<'All' | SubjectCategory>('All');
  const [selected, setSelected] = useState<InspectedConcept | null>(null);

  const liveTopicList = Object.values(topicSummary);

  // Derive concept status strictly from real persisted DB evidence
  const resolveConceptEvidence = (concept: ConceptNode): InspectedConcept => {
    const cnameLower = concept.name.toLowerCase();
    const subjectName =
      domainSubjects.find((s) => s.id === concept.subjectId)?.name || 'Computer Science';

    for (const tp of liveTopicList) {
      const activeGap = tp.active_gaps.find(
        (g) => g.concept.toLowerCase().includes(cnameLower) || cnameLower.includes(g.concept.toLowerCase())
      );
      if (activeGap) {
        return {
          id: concept.id,
          name: concept.name,
          status: activeGap.awaiting_verification ? 'AWAITING_VERIFICATION' : 'NEEDS_ATTENTION',
          prerequisites: concept.prerequisites,
          objectives: [`Resolve ${activeGap.gap_type.replace(/_/g, ' ')} on ${concept.name}`],
          evidenceSummary: activeGap.evidence || 'Active knowledge gap recorded during tutoring.',
          gapType: activeGap.gap_type,
          attempts: activeGap.attempts,
          topicName: tp.display_name,
        };
      }

      const resolved = tp.resolved_concepts.find(
        (r) => r.concept.toLowerCase().includes(cnameLower) || cnameLower.includes(r.concept.toLowerCase())
      );
      if (resolved) {
        return {
          id: concept.id,
          name: concept.name,
          status: 'MASTERED',
          prerequisites: concept.prerequisites,
          objectives: [`Maintain transfer proficiency in ${concept.name}`],
          evidenceSummary: `Verified resolution (${resolved.previous_gap_type.replace(/_/g, ' ')}): ${resolved.resolution_evidence}`,
          topicName: tp.display_name,
        };
      }

      const mastered = tp.mastered_concepts.find(
        (m) => m.toLowerCase().includes(cnameLower) || cnameLower.includes(m.toLowerCase())
      );
      if (mastered) {
        return {
          id: concept.id,
          name: concept.name,
          status: 'MASTERED',
          prerequisites: concept.prerequisites,
          objectives: [`Demonstrated understanding of ${concept.name}`],
          evidenceSummary: `Verified in "${tp.display_name}" tutoring profile.`,
          topicName: tp.display_name,
        };
      }

      if (
        tp.display_name.toLowerCase().includes(cnameLower) ||
        cnameLower.includes(tp.display_name.toLowerCase())
      ) {
        return {
          id: concept.id,
          name: concept.name,
          status: 'LEARNING',
          prerequisites: concept.prerequisites,
          objectives: [`Complete understanding-check verification on ${concept.name}`],
          evidenceSummary: `Currently tracked as "${tp.learning_state.replace(/_/g, ' ')}". Mastery awaits verified problem solving.`,
          topicName: tp.display_name,
        };
      }
    }

    return {
      id: concept.id,
      name: concept.name,
      status: 'NOT_STARTED',
      prerequisites: concept.prerequisites,
      objectives: [
        `Build conceptual mental model of ${concept.name}`,
        `Complete an independent reasoning or code trace exercise`,
      ],
      evidenceSummary:
        'No verified learning or practice evidence recorded for this concept yet.',
      topicName: subjectName,
    };
  };

  const inspectedNodes = useMemo(
    () => domainConcepts.map(resolveConceptEvidence),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [domainConcepts, topicSummary, domainSubjects]
  );

  const filteredSubjects = useMemo(
    () =>
      categoryFilter === 'All'
        ? domainSubjects
        : domainSubjects.filter((s) => s.category === categoryFilter),
    [domainSubjects, categoryFilter]
  );

  const activeInspection = selected ?? inspectedNodes[0] ?? null;

  const lookupPrereqNames = (ids: string[]) =>
    ids.map((pid) => domainConcepts.find((c) => c.id === pid)?.name || pid);

  return (
    <div className="space-y-8">
      {/* Header & Syllabus Selector */}
      <section className="flex flex-col justify-between gap-4 border-b border-[#DED9CD] pb-5 lg:flex-row lg:items-end">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-widest text-[#D65A3A]">
            Domain &amp; Student Knowledge Models
          </span>
          <h1 className="mt-1 font-serif-editorial text-3xl text-[#242522]">{t.subjects.title}</h1>
          <p className="mt-1 max-w-2xl text-sm text-[#77766F]">{t.subjects.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={universityId}
            onChange={(e) => setUniversityId(e.target.value as UniversityId)}
            aria-label="University syllabus pattern"
            className="rounded-md border border-[#DED9CD] bg-[#FDFCF9] px-3 py-2 text-xs font-medium text-[#242522]"
          >
            {Object.values(UNIVERSITIES).map((u) => (
              <option key={u.id} value={u.id}>
                {u.shortName} ({u.pattern})
              </option>
            ))}
          </select>
          <Button size="sm" variant="outline" onClick={() => navigate('/learn')}>
            Open AI Tutor
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </section>

      {/* Persisted Topic Profiles from Supabase (if any) */}
      {liveTopicList.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-serif-editorial text-xl text-[#242522]">
            Your Tracked Topic Knowledge Profiles
          </h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {liveTopicList.map((tp) => {
              const status: KnowledgeConceptStatus =
                tp.active_gaps.some((g) => g.awaiting_verification)
                  ? 'AWAITING_VERIFICATION'
                  : tp.active_gaps.length > 0
                  ? 'NEEDS_ATTENTION'
                  : tp.mastered_concepts.length > 0
                  ? 'MASTERED'
                  : 'LEARNING';
              return (
                <Card key={tp.display_name} className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold text-sm text-[#242522]">{tp.display_name}</div>
                    <Badge variant={STATUS_BADGE[status]}>{t.subjects.statuses[status]}</Badge>
                  </div>
                  <div className="space-y-1.5 text-xs text-[#77766F]">
                    <div>
                      <span className="font-semibold text-[#495C43]">Mastered:</span>{' '}
                      {tp.mastered_concepts.length > 0 ? tp.mastered_concepts.join(', ') : 'None yet'}
                    </div>
                    <div>
                      <span className="font-semibold text-[#D65A3A]">Active gaps:</span>{' '}
                      {tp.active_gaps.length > 0
                        ? tp.active_gaps.map((g) => `${g.concept} (${g.attempts}x)`).join(' • ')
                        : 'None'}
                    </div>
                    <div>
                      <span className="font-semibold text-[#242522]">Verified resolved:</span>{' '}
                      {tp.resolved_concepts.length > 0
                        ? tp.resolved_concepts.map((r) => r.concept).join(', ')
                        : 'None yet'}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        </section>
      )}

      {/* Concept Knowledge Map + Evidence Inspector */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#D65A3A]">
                <GitBranch className="h-4 w-4" />
                <span>{t.subjects.knowledgeMapTitle}</span>
              </div>
              <p className="mt-0.5 text-xs text-[#77766F]">
                Select any concept to inspect prerequisite links and real mastery evidence.
              </p>
            </div>
          </div>

          {/* Prerequisite Concept Nodes */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {inspectedNodes.map((node) => {
              const isSelected = activeInspection?.id === node.id;
              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => setSelected(node)}
                  className={cn(
                    'flex cursor-pointer flex-col justify-between rounded-lg border p-3.5 text-left transition-colors',
                    isSelected
                      ? 'border-[#D65A3A] bg-[#EFEBE1]'
                      : 'border-[#DED9CD] bg-[#F7F5EF] hover:bg-[#EFEBE1]/70'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-semibold text-[#242522]">{node.name}</span>
                    <Badge variant={STATUS_BADGE[node.status]}>
                      {t.subjects.statuses[node.status]}
                    </Badge>
                  </div>
                  <div className="mt-2 text-[11px] text-[#77766F]">
                    {node.prerequisites.length > 0
                      ? `Requires: ${lookupPrereqNames(node.prerequisites).join(', ')}`
                      : 'Foundational concept (no prerequisites)'}
                  </div>
                </button>
              );
            })}
          </div>
        </Card>

        {/* Evidence Drawer */}
        <Card className="lg:col-span-5 bg-[#EFEBE1]/55 space-y-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#77766F]">
            <HelpCircle className="h-4 w-4 text-[#D65A3A]" />
            <span>{t.subjects.evidenceTitle}</span>
          </div>

          {activeInspection && (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2 border-b border-[#DED9CD] pb-3">
                <div>
                  <h3 className="font-serif-editorial text-xl text-[#242522]">
                    {activeInspection.name}
                  </h3>
                  <p className="text-xs text-[#77766F]">Subject: {activeInspection.topicName}</p>
                </div>
                <Badge variant={STATUS_BADGE[activeInspection.status]}>
                  {t.subjects.statuses[activeInspection.status]}
                </Badge>
              </div>

              <div className="rounded-md border border-[#DED9CD] bg-[#FDFCF9] p-3.5 text-xs space-y-1.5">
                <div className="font-semibold text-[#242522] flex items-center gap-1.5">
                  {activeInspection.status === 'MASTERED' ? (
                    <CheckCircle2 className="h-4 w-4 text-[#71866A]" />
                  ) : activeInspection.status === 'NEEDS_ATTENTION' ? (
                    <AlertTriangle className="h-4 w-4 text-[#D65A3A]" />
                  ) : (
                    <Clock className="h-4 w-4 text-[#77766F]" />
                  )}
                  Recorded Evidence
                </div>
                <p className="leading-relaxed text-[#77766F]">{activeInspection.evidenceSummary}</p>
                {activeInspection.gapType && (
                  <p className="text-[11px] font-medium text-[#D65A3A]">
                    Gap category: {activeInspection.gapType.replace(/_/g, ' ')} • Attempts:{' '}
                    {activeInspection.attempts ?? 1}
                  </p>
                )}
              </div>

              <div className="space-y-1.5 text-xs">
                <div className="font-semibold text-[#242522]">{t.subjects.prerequisitesLabel}</div>
                {activeInspection.prerequisites.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {lookupPrereqNames(activeInspection.prerequisites).map((p) => (
                      <Badge key={p} variant="default">
                        {p}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <p className="text-[#77766F]">None — good entry point.</p>
                )}
              </div>

              <div className="space-y-1.5 text-xs">
                <div className="font-semibold text-[#242522]">{t.subjects.objectivesLabel}</div>
                <ul className="list-disc pl-4 space-y-1 text-[#77766F]">
                  {activeInspection.objectives.map((obj) => (
                    <li key={obj}>{obj}</li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <Button size="sm" onClick={() => navigate('/learn')}>
                  Study in Learn
                </Button>
                <Button size="sm" variant="outline" onClick={() => navigate('/practice')}>
                  Practice Concept
                </Button>
              </div>
            </div>
          )}
        </Card>
      </section>

      {/* Subject Library (No simplistic single-percentage reduction) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-serif-editorial text-2xl text-[#242522]">
            B.Tech CSE Subject Library
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {(['All', 'Computer Science', 'Programming', 'Mathematics'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={cn(
                  'cursor-pointer rounded-md border px-3 py-1 text-xs font-medium transition-colors',
                  categoryFilter === cat
                    ? 'border-[#D65A3A] bg-[#D65A3A] text-white'
                    : 'border-[#DED9CD] bg-[#FDFCF9] text-[#77766F] hover:bg-[#EFEBE1]'
                )}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredSubjects.map((sub) => {
            const matchingAttempts = (analyticsData?.practice_attempts ?? []).filter((pa) =>
              pa.question_prompt.toLowerCase().includes(sub.shortName.toLowerCase())
            ).length;
            return (
              <Card key={sub.id} className="flex flex-col justify-between space-y-4">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <Badge variant="outline">{sub.code}</Badge>
                    <span className="text-[11px] font-medium text-[#77766F]">
                      Sem {sub.semester} • {sub.credits} Credits
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-[#D65A3A]" />
                    <h3 className="font-serif-editorial text-lg text-[#242522]">{sub.name}</h3>
                  </div>

                  <div className="space-y-1 text-xs text-[#77766F]">
                    <div className="font-semibold text-[#242522] flex items-center gap-1">
                      <Layers className="h-3.5 w-3.5" />
                      Topics &amp; Units ({sub.units.length})
                    </div>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {sub.units.slice(0, 4).map((u) => (
                        <li key={u}>{u}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-[#DED9CD] pt-3 text-xs">
                  <span className="text-[#77766F]">
                    Recorded practice: <strong className="text-[#242522]">{matchingAttempts}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate('/learn')}
                    className="cursor-pointer font-semibold text-[#D65A3A] hover:underline"
                  >
                    Open in Learn →
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
}
