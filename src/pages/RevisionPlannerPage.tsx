import { useNavigate } from 'react-router-dom';
import { Calendar, CheckCircle2, RefreshCw } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { Badge, Button, Card } from '../components/ui/Primitives';

export function RevisionPlannerPage() {
  const navigate = useNavigate();
  const { topicSummary, isAuthenticated, setAuthModalOpen } = useAppState();

  const topics = Object.values(topicSummary);
  const dueTopics = topics.filter(
    (tp) => tp.active_gaps.length > 0 || tp.resolved_concepts.length > 0
  );

  return (
    <div className="space-y-6">
      <Card className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <Badge variant="terracotta">
            <RefreshCw className="h-3 w-3" />
            Revision Rescue
          </Badge>
          <h1 className="mt-2 font-serif-editorial text-2xl text-[#242522]">
            Evidence-Driven Recall &amp; Gap Review
          </h1>
          <p className="mt-1 text-xs text-[#77766F]">
            Schedules review directly from persisted active knowledge gaps and previously resolved concepts.
          </p>
        </div>
        <Button size="sm" onClick={() => navigate('/practice')}>
          Open Adaptive Practice
        </Button>
      </Card>

      {!isAuthenticated ? (
        <Card className="space-y-3">
          <p className="text-sm text-[#77766F]">
            Sign in to load your persisted active gaps and resolved concepts for targeted recall.
          </p>
          <Button size="sm" onClick={() => setAuthModalOpen(true)}>
            Sign In
          </Button>
        </Card>
      ) : dueTopics.length === 0 ? (
        <Card className="space-y-2 border-dashed bg-[#F7F5EF]">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#242522]">
            <Calendar className="h-4 w-4 text-[#D65A3A]" />
            <span>No revision items queued yet</span>
          </div>
          <p className="text-xs text-[#77766F]">
            Once LearnMate detects or resolves knowledge gaps during Learn or Practice sessions, they appear here for spaced verification.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {dueTopics.map((tp) => (
            <Card key={tp.display_name} className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-serif-editorial text-lg text-[#242522]">{tp.display_name}</h2>
                <Badge variant={tp.active_gaps.length > 0 ? 'terracotta' : 'sage'}>
                  {tp.active_gaps.length > 0 ? `${tp.active_gaps.length} Active Gaps` : 'Retention Check'}
                </Badge>
              </div>
              <div className="space-y-1.5 text-xs text-[#77766F]">
                {tp.active_gaps.map((g) => (
                  <div key={g.concept} className="rounded border border-[#DED9CD] bg-[#F7F5EF] p-2">
                    <span className="font-semibold text-[#242522]">{g.concept}</span> — {g.evidence}
                  </div>
                ))}
                {tp.resolved_concepts.map((rc) => (
                  <div
                    key={rc.concept}
                    className="flex items-center gap-1.5 rounded border border-[#71866A]/35 bg-[#71866A]/10 p-2 text-[#242522]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#495C43]" />
                    <span>Recall verify: {rc.concept}</span>
                  </div>
                ))}
              </div>
              <Button size="sm" variant="outline" onClick={() => navigate('/learn')}>
                Review in Learn
              </Button>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
