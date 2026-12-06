import React, { useState } from 'react';
import { AlertCircle, GitBranch, Loader2, Sparkles, Table2, Workflow, X } from 'lucide-react';
import { useAppState } from '../../context/AppStateContext';
import { ApiClientError, learnmateApi } from '../../services/learnmateApi';
import type { VisualArtifact } from '../../types';
import { MermaidDiagram } from '../ui/MermaidDiagram';
import { MarkdownMath } from '../ui/MarkdownMath';
import { Badge, Button } from '../ui/Primitives';

const FORMAT_OPTIONS: {
  id: 'concept_map' | 'flowchart' | 'execution_trace' | 'table_trace';
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'concept_map', label: 'Concept Map', desc: 'Prerequisite & concept links', icon: GitBranch },
  { id: 'flowchart', label: 'Flowchart', desc: 'Control flow & decisions', icon: Workflow },
  { id: 'execution_trace', label: 'Execution Trace', desc: 'Call stack / sequence states', icon: Sparkles },
  { id: 'table_trace', label: 'Step Table', desc: 'Dry-run iteration matrix', icon: Table2 },
];

export function VisualStudioModal({
  open,
  onClose,
  initialTopic = 'Binary Search',
  initialFormat = 'concept_map',
}: {
  open: boolean;
  onClose: () => void;
  initialTopic?: string;
  initialFormat?: 'concept_map' | 'flowchart' | 'execution_trace' | 'table_trace';
}) {
  const { accessToken, isAuthenticated, setAuthModalOpen } = useAppState();
  const [topic, setTopic] = useState(initialTopic);
  const [format, setFormat] = useState<'concept_map' | 'flowchart' | 'execution_trace' | 'table_trace'>(
    initialFormat
  );
  const [prompt, setPrompt] = useState(`Create a clear visual explanation for ${initialTopic}`);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [artifact, setArtifact] = useState<VisualArtifact | null>(null);

  if (!open) return null;

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated || !accessToken) {
      setAuthModalOpen(true);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await learnmateApi.visualize(accessToken, {
        topic: topic.trim() || 'Computer Science',
        prompt: prompt.trim(),
        visual_format: format,
      });
      setArtifact(res.visual_result);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError
          ? `${err.message} (${err.code})`
          : 'Failed to generate visual artifact from Python visual_engine.py.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#242522]/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Visual Learning Studio"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-[#DED9CD] bg-[#FDFCF9]">
        <div className="flex items-center justify-between border-b border-[#DED9CD] bg-[#EFEBE1] px-5 py-4">
          <div>
            <Badge variant="terracotta">Python Visual Engine</Badge>
            <h2 className="mt-1 font-serif-editorial text-xl text-[#242522]">
              Visual Learning Studio
            </h2>
            <p className="text-xs text-[#77766F]">
              Powered by <code>backend/learnmate_engine/visual_engine.py</code> — zero fake outputs.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-md border border-[#DED9CD] bg-[#FDFCF9] p-1.5 text-[#77766F] hover:text-[#242522]"
            aria-label="Close Visual Learning Studio"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <form onSubmit={handleGenerate} className="space-y-4">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {FORMAT_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = format === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFormat(opt.id)}
                    className={`cursor-pointer rounded-lg border p-3 text-left transition-colors ${
                      active
                        ? 'border-[#D65A3A] bg-[#D65A3A]/10 text-[#242522]'
                        : 'border-[#DED9CD] bg-[#F7F5EF] text-[#77766F] hover:bg-[#EFEBE1]'
                    }`}
                  >
                    <Icon className={`h-4 w-4 ${active ? 'text-[#D65A3A]' : 'text-[#77766F]'}`} />
                    <div className="mt-1.5 text-xs font-semibold text-[#242522]">{opt.label}</div>
                    <div className="text-[11px] text-[#77766F]">{opt.desc}</div>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#242522]">Topic</label>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className="w-full rounded-md border border-[#DED9CD] bg-[#F7F5EF] px-3 py-2 text-sm text-[#242522]"
                  placeholder="e.g., Dijkstra's Algorithm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-[#242522]">
                  What should be visualized?
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    className="flex-1 rounded-md border border-[#DED9CD] bg-[#F7F5EF] px-3 py-2 text-sm text-[#242522]"
                    placeholder="Describe the trace, recurrence, or relationship..."
                  />
                  <Button type="submit" disabled={loading}>
                    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Generate'}
                  </Button>
                </div>
              </div>
            </div>
          </form>

          {!isAuthenticated && (
            <div className="flex items-center justify-between gap-3 rounded-md border border-[#E6B653]/50 bg-[#E6B653]/15 p-3 text-xs text-[#242522]">
              <span>Sign in to invoke the authenticated FastAPI Visual Engine.</span>
              <Button size="sm" variant="secondary" onClick={() => setAuthModalOpen(true)}>
                Sign In
              </Button>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-md border border-[#D65A3A]/40 bg-[#D65A3A]/10 p-3 text-xs text-[#8E321B]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {artifact && (
            <div className="rounded-lg border border-[#DED9CD] bg-[#F7F5EF] p-4">
              {artifact.should_visualize ? (
                <>
                  <div className="flex items-center justify-between">
                    <Badge variant="sage">{artifact.visual_format || format}</Badge>
                    {artifact.reason && <span className="text-[11px] text-[#77766F]">{artifact.reason}</span>}
                  </div>
                  {artifact.mermaid_code ? (
                    <MermaidDiagram
                      code={artifact.mermaid_code}
                      title={artifact.title}
                      caption={artifact.caption}
                    />
                  ) : artifact.markdown_table ? (
                    <div className="mt-3 rounded-lg border border-[#DED9CD] bg-[#FDFCF9] p-4">
                      {artifact.title && (
                        <div className="mb-2 text-xs font-semibold text-[#242522]">{artifact.title}</div>
                      )}
                      <MarkdownMath content={artifact.markdown_table} />
                      {artifact.caption && (
                        <p className="mt-2 text-[11px] text-[#77766F]">{artifact.caption}</p>
                      )}
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-[#77766F]">
                      Visual engine returned no diagram markup for this prompt.
                    </p>
                  )}
                </>
              ) : (
                <p className="text-xs text-[#77766F]">
                  Visual engine determined text/math suffices ({artifact.reason || 'no visual needed'}).
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
