import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Compass,
  GitBranch,
  HelpCircle,
  Lightbulb,
  Loader2,
  Lock,
  MessageSquarePlus,
  PanelRightClose,
  PanelRightOpen,
  Send,
  Sparkles,
  Table2,
  Workflow,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { useStrings } from '../i18n/translations';
import {
  ApiClientError,
  learnmateApi,
  type BackendHistoryTurn,
  type PersistedMessage,
  type TutorChatResponse,
} from '../services/learnmateApi';
import type { VisualArtifact } from '../types';
import { MarkdownMath } from '../components/ui/MarkdownMath';
import { MermaidDiagram } from '../components/ui/MermaidDiagram';
import { Badge, Button, cn } from '../components/ui/Primitives';
import { VisualStudioModal } from '../components/visual/VisualStudioModal';

interface ChatMessageItem {
  id: string;
  role: 'user' | 'model';
  content: string;
  strategy?: string | null;
  learningState?: string | null;
  visual?: VisualArtifact | null;
  visualError?: string | null;
  timestamp: string;
}

const LEARNING_CYCLE = [
  'Understand',
  'Assess',
  'Gap Check',
  'Strategy',
  'Guide',
  'Verify',
];

export function LearnPage() {
  const {
    accessToken,
    isAuthenticated,
    setAuthModalOpen,
    preferredLanguage,
    savedSessions,
    activeSessionId,
    setActiveSessionId,
    topicSummary,
    domainSubjects,
    domainConcepts,
    updateTopicSummaryFromTurn,
    refreshLearningData,
  } = useAppState();

  const t = useStrings(preferredLanguage);

  const [selectedTopic, setSelectedTopic] = useState<string>('Binary Search');
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [inputText, setInputText] = useState('');
  const [loadingSession, setLoadingSession] = useState(false);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastStrategy, setLastStrategy] = useState<string | null>(null);
  const [lastLearningState, setLastLearningState] = useState<string>('unknown');
  const [rightPanelOpen, setRightPanelOpen] = useState(true);
  const [studioOpen, setStudioOpen] = useState(false);
  const [studioFormat, setStudioFormat] = useState<
    'concept_map' | 'flowchart' | 'execution_trace' | 'table_trace'
  >('concept_map');

  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  // Load persisted messages whenever an existing saved session is selected
  useEffect(() => {
    if (!isAuthenticated || !accessToken || !activeSessionId) return;
    let cancelled = false;
    setLoadingSession(true);
    setErrorMsg(null);
    learnmateApi
      .sessionDetail(accessToken, activeSessionId)
      .then((res) => {
        if (cancelled) return;
        if (res.session.active_topic) {
          setSelectedTopic(res.session.active_topic);
        }
        const mapped: ChatMessageItem[] = (res.messages || []).map((m: PersistedMessage) => ({
          id: m.id,
          role: m.role === 'model' ? 'model' : 'user',
          content: m.content,
          strategy: m.strategy,
          learningState: m.learning_state,
          visual: m.visual_payload,
          timestamp: new Date(m.created_at).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
        }));
        setMessages(mapped);
        const latestModel = [...mapped].reverse().find((m) => m.role === 'model');
        if (latestModel?.strategy) setLastStrategy(latestModel.strategy);
        if (latestModel?.learningState) setLastLearningState(latestModel.learningState);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiClientError && err.status !== 404) {
          setErrorMsg(`${err.message} (${err.code})`);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingSession(false);
      });
    return () => {
      cancelled = true;
    };
  }, [accessToken, isAuthenticated, activeSessionId]);

  const startNewSession = () => {
    const newClientKey = `sess-${Date.now()}`;
    setActiveSessionId(newClientKey);
    setMessages([]);
    setLastStrategy(null);
    setLastLearningState('unknown');
    setErrorMsg(null);
  };

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? inputText).trim();
    if (!text || sending) return;

    if (!isAuthenticated || !accessToken) {
      setAuthModalOpen(true);
      return;
    }

    const sessionRef = activeSessionId || `sess-${Date.now()}`;
    if (!activeSessionId) setActiveSessionId(sessionRef);

    const optimisticUser: ChatMessageItem = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, optimisticUser]);
    if (!textOverride) setInputText('');
    setSending(true);
    setErrorMsg(null);

    const historyPayload: BackendHistoryTurn[] = messages.map((m) => ({
      role: m.role,
      parts: [{ text: m.content }],
    }));

    try {
      const res: TutorChatResponse = await learnmateApi.chat(accessToken, {
        session_id: sessionRef,
        message: text,
        topic: selectedTopic,
        language: preferredLanguage,
        conversation_history: historyPayload.length > 0 ? historyPayload : undefined,
      });

      if (res.session_id && res.session_id !== sessionRef) {
        setActiveSessionId(res.session_id);
      }

      if (res.status === 'terminal_command') {
        setMessages((prev) => [
          ...prev,
          {
            id: `sys-${Date.now()}`,
            role: 'model',
            content:
              res.message ||
              'That looks like a shell command rather than a learning response. Share your question or reasoning.',
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
      } else {
        const tutorMsg: ChatMessageItem = {
          id: `tutor-${Date.now()}`,
          role: 'model',
          content: res.tutor_response,
          strategy: res.strategy,
          learningState: res.analysis?.learning_state || null,
          visual: res.visual_result || null,
          visualError: res.visual_error || null,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };
        setMessages((prev) => [...prev, tutorMsg]);
        setLastStrategy(res.strategy);
        if (res.analysis?.learning_state) {
          setLastLearningState(res.analysis.learning_state);
        }
        if (res.topic_summary) {
          updateTopicSummaryFromTurn(res.topic_summary);
        }
        void refreshLearningData();
      }
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUser.id));
      if (err instanceof ApiClientError) {
        setErrorMsg(`${err.message} (${err.code})`);
      } else {
        setErrorMsg('Tutor request failed. Ensure the FastAPI backend is reachable.');
      }
    } finally {
      setSending(false);
    }
  };

  const quickMovePrompts = [
    {
      label: t.learn.quickMoves.explain,
      prompt: `Explain ${selectedTopic} step by step starting from intuition and ask one understanding-check question.`,
      icon: Compass,
    },
    {
      label: t.learn.quickMoves.hint,
      prompt: `Give me only a subtle hint for ${selectedTopic} without revealing the final solution.`,
      icon: Lightbulb,
    },
    {
      label: t.learn.quickMoves.example,
      prompt: `Show me a concrete worked example for ${selectedTopic} and trace each step.`,
      icon: Sparkles,
    },
    {
      label: t.learn.quickMoves.askQuestion,
      prompt: `Ask me one targeted Socratic question to test my grasp of ${selectedTopic}.`,
      icon: HelpCircle,
    },
    {
      label: t.learn.quickMoves.simplify,
      prompt: `I am confused about ${selectedTopic}. Please explain it differently using a simpler analogy.`,
      icon: AlertTriangle,
    },
    {
      label: t.learn.quickMoves.visualize,
      prompt: `Draw a flowchart or concept diagram for ${selectedTopic}.`,
      icon: Workflow,
    },
    {
      label: t.learn.quickMoves.testMe,
      prompt: `Give me a short conceptual verification problem on ${selectedTopic} and evaluate my reasoning.`,
      icon: CheckCircle2,
    },
  ];

  // Match active topic summary entry
  const normalizedSelected = selectedTopic.trim().toLowerCase();
  const topicEntries = Object.values(topicSummary);
  const currentTopicProfile =
    topicEntries.find((tp) => tp.display_name.toLowerCase() === normalizedSelected) ||
    topicEntries[0] ||
    null;

  const activeGaps = currentTopicProfile?.active_gaps ?? [];
  const mastered = currentTopicProfile?.mastered_concepts ?? [];
  const resolved = currentTopicProfile?.resolved_concepts ?? [];
  const relevantSyllabusConcepts = domainConcepts.slice(0, 6);

  return (
    <div className="space-y-4">
      {/* Top Workspace Header + Cycle Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DED9CD] pb-4">
        <div>
          <h1 className="font-serif-editorial text-2xl text-[#242522]">{t.learn.title}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#77766F]">
            {LEARNING_CYCLE.map((stage, i) => (
              <React.Fragment key={stage}>
                <span className="rounded bg-[#EFEBE1] px-2 py-0.5 font-medium text-[#242522]">
                  {stage}
                </span>
                {i < LEARNING_CYCLE.length - 1 && <span>→</span>}
              </React.Fragment>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setStudioFormat('concept_map');
              setStudioOpen(true);
            }}
          >
            <Workflow className="h-3.5 w-3.5 text-[#D65A3A]" />
            {t.common.openVisualStudio}
          </Button>
          <button
            type="button"
            onClick={() => setRightPanelOpen((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#DED9CD] bg-[#FDFCF9] px-3 py-1.5 text-xs font-medium text-[#242522] hover:bg-[#EFEBE1]"
            aria-label="Toggle learning inspector panel"
          >
            {rightPanelOpen ? (
              <>
                <PanelRightClose className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Hide Inspector</span>
              </>
            ) : (
              <>
                <PanelRightOpen className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Inspector</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main 3-Column Tutoring Layout */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* LEFT RAIL: Subject/Topic + Session History + Context */}
        <aside className="space-y-4 lg:col-span-3">
          <div className="rounded-lg border border-[#DED9CD] bg-[#FDFCF9] p-4 space-y-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#77766F]">
                Subject &amp; Topic
              </label>
              <select
                value={selectedTopic}
                onChange={(e) => setSelectedTopic(e.target.value)}
                className="w-full rounded-md border border-[#DED9CD] bg-[#F7F5EF] px-2.5 py-2 text-xs font-medium text-[#242522]"
              >
                <option value="Binary Search">DSA — Binary Search</option>
                <option value="Recursion & Backtracking">DSA — Recursion &amp; Backtracking</option>
                <option value="Dynamic Programming">DSA — Dynamic Programming</option>
                <option value="SQL Joins & Normalization">DBMS — SQL &amp; Normalization</option>
                <option value="Deadlocks & CPU Scheduling">OS — Deadlocks &amp; Scheduling</option>
                <option value="TCP Congestion Control">CN — TCP Congestion Control</option>
                {domainSubjects.map((sub) => (
                  <option key={sub.id} value={sub.name}>
                    {sub.shortName} — {sub.name}
                  </option>
                ))}
              </select>
            </div>

            <Button size="sm" variant="secondary" onClick={startNewSession} className="w-full">
              <MessageSquarePlus className="h-3.5 w-3.5" />
              {t.learn.newSession}
            </Button>
          </div>

          {/* Saved Session History */}
          <div className="rounded-lg border border-[#DED9CD] bg-[#FDFCF9] p-4">
            <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-[#77766F]">
              {t.learn.sessionsHeading}
            </div>
            {!isAuthenticated ? (
              <p className="text-xs text-[#77766F]">
                Sign in to retrieve saved conversation threads from PostgreSQL.
              </p>
            ) : savedSessions.length === 0 ? (
              <p className="text-xs text-[#77766F]">No saved sessions yet. Send a message to begin.</p>
            ) : (
              <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                {savedSessions.map((sess) => {
                  const active = activeSessionId === sess.id;
                  return (
                    <button
                      key={sess.id}
                      type="button"
                      onClick={() => setActiveSessionId(sess.id)}
                      className={cn(
                        'flex w-full cursor-pointer items-center justify-between rounded-md border px-2.5 py-2 text-left text-xs transition-colors',
                        active
                          ? 'border-[#D65A3A]/50 bg-[#D65A3A]/10 font-semibold text-[#242522]'
                          : 'border-[#DED9CD] bg-[#F7F5EF] text-[#77766F] hover:bg-[#EFEBE1] hover:text-[#242522]'
                      )}
                    >
                      <span className="truncate">{sess.active_topic || sess.title}</span>
                      <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Relevant Domain Concepts */}
          <div className="hidden rounded-lg border border-[#DED9CD] bg-[#EFEBE1]/60 p-4 lg:block">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#77766F]">
              {t.learn.contextHeading}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {relevantSyllabusConcepts.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedTopic(c.name)}
                  className="cursor-pointer rounded border border-[#DED9CD] bg-[#FDFCF9] px-2 py-1 text-[11px] text-[#242522] hover:border-[#D65A3A]"
                >
                  {c.name}
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* CENTER WORKSPACE: Conversation + Math + Visuals + Quick Moves */}
        <section
          className={cn(
            'flex min-h-[580px] flex-col rounded-lg border border-[#DED9CD] bg-[#FDFCF9]',
            rightPanelOpen ? 'lg:col-span-6' : 'lg:col-span-9'
          )}
        >
          {/* Conversation Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DED9CD] bg-[#EFEBE1]/50 px-4 py-3">
            <div>
              <div className="text-sm font-semibold text-[#242522]">{selectedTopic}</div>
              <div className="text-[11px] text-[#77766F]">
                Connected to <code>POST /api/tutor/chat</code> (Python <code>tutor_core.py</code> + Gemini)
              </div>
            </div>
            {lastStrategy && <Badge variant="terracotta">{lastStrategy.replace(/_/g, ' ')}</Badge>}
          </div>

          {/* Auth Notice when Guest */}
          {!isAuthenticated && (
            <div className="m-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#E6B653]/60 bg-[#E6B653]/15 p-3.5 text-xs text-[#242522]">
              <div className="flex items-start gap-2">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#8F6510]" />
                <span>{t.common.authRequiredBody}</span>
              </div>
              <Button size="sm" onClick={() => setAuthModalOpen(true)}>
                {t.nav.signIn}
              </Button>
            </div>
          )}

          {/* Message Feed */}
          <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
            {loadingSession ? (
              <div className="flex items-center gap-2 text-xs text-[#77766F]">
                <Loader2 className="h-4 w-4 animate-spin text-[#D65A3A]" />
                <span>Loading saved session conversation...</span>
              </div>
            ) : messages.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#DED9CD] bg-[#F7F5EF] p-5 text-sm text-[#77766F]">
                <p className="font-semibold text-[#242522]">Ready to start on {selectedTopic}</p>
                <p className="mt-1.5 text-xs leading-relaxed">
                  Share what you currently understand, ask a question, or choose one of the guided pedagogical moves below. LearnMate asks one targeted question at a time instead of dumping passive answers.
                </p>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={cn(
                    'flex flex-col',
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  )}
                >
                  <div
                    className={cn(
                      'max-w-[92%] rounded-lg border px-4 py-3 text-sm sm:max-w-[85%]',
                      msg.role === 'user'
                        ? 'border-[#DED9CD] bg-[#EFEBE1] text-[#242522]'
                        : 'border-[#DED9CD] bg-[#F7F5EF] text-[#242522]'
                    )}
                  >
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#77766F]">
                      <span className="font-semibold text-[#242522]">
                        {msg.role === 'user' ? 'You' : 'LearnMate Mentor'}
                      </span>
                      <div className="flex items-center gap-2">
                        {msg.strategy && (
                          <Badge variant="outline">{msg.strategy.replace(/_/g, ' ')}</Badge>
                        )}
                        <span>{msg.timestamp}</span>
                      </div>
                    </div>

                    <MarkdownMath content={msg.content} />

                    {msg.visual && msg.visual.should_visualize && (
                      <>
                        {msg.visual.mermaid_code ? (
                          <MermaidDiagram
                            code={msg.visual.mermaid_code}
                            title={msg.visual.title}
                            caption={msg.visual.caption}
                          />
                        ) : msg.visual.markdown_table ? (
                          <div className="mt-3 rounded-md border border-[#DED9CD] bg-[#FDFCF9] p-3">
                            {msg.visual.title && (
                              <div className="mb-1.5 text-xs font-semibold text-[#242522]">
                                {msg.visual.title}
                              </div>
                            )}
                            <MarkdownMath content={msg.visual.markdown_table} />
                          </div>
                        ) : null}
                      </>
                    )}

                    {msg.visualError && (
                      <div className="mt-2 text-[11px] text-[#8E321B]">
                        Visual generation note: {msg.visualError}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}

            {sending && (
              <div className="flex items-center gap-2 text-xs text-[#77766F]">
                <Loader2 className="h-4 w-4 animate-spin text-[#D65A3A]" />
                <span>Analyzing learning state &amp; crafting adaptive response...</span>
              </div>
            )}

            {errorMsg && (
              <div className="flex items-start gap-2 rounded-md border border-[#D65A3A]/40 bg-[#D65A3A]/10 p-3 text-xs text-[#8E321B]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {/* 7 Pedagogical Quick Actions */}
          <div className="border-t border-[#DED9CD] bg-[#EFEBE1]/45 px-4 py-2.5">
            <div className="flex flex-wrap gap-1.5">
              {quickMovePrompts.map((qm) => {
                const Icon = qm.icon;
                return (
                  <button
                    key={qm.label}
                    type="button"
                    disabled={sending}
                    onClick={() => void sendMessage(qm.prompt)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#DED9CD] bg-[#FDFCF9] px-2.5 py-1 text-[11px] font-medium text-[#242522] hover:border-[#D65A3A] hover:bg-[#F7F5EF] disabled:opacity-50"
                  >
                    <Icon className="h-3 w-3 text-[#D65A3A]" />
                    <span>{qm.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Message Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="flex items-end gap-2 border-t border-[#DED9CD] bg-[#FDFCF9] p-3 sm:p-4"
          >
            <textarea
              rows={2}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void sendMessage();
                }
              }}
              placeholder={t.learn.sendPlaceholder}
              className="flex-1 resize-none rounded-md border border-[#DED9CD] bg-[#F7F5EF] px-3 py-2 text-sm text-[#242522] placeholder:text-[#77766F]"
            />
            <Button type="submit" disabled={sending || !inputText.trim()}>
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">{t.learn.sendButton}</span>
            </Button>
          </form>
        </section>

        {/* RIGHT INSPECTOR PANEL (Collapsible) */}
        {rightPanelOpen && (
          <aside className="space-y-4 lg:col-span-3">
            {/* Learning State & Strategy */}
            <div className="rounded-lg border border-[#DED9CD] bg-[#FDFCF9] p-4 space-y-3">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#77766F]">
                  {t.learn.stateHeading}
                </div>
                <div className="mt-1.5 flex items-center justify-between">
                  <span className="text-sm font-semibold text-[#242522] capitalize">
                    {(currentTopicProfile?.learning_state || lastLearningState).replace(/_/g, ' ')}
                  </span>
                  <Badge
                    variant={
                      activeGaps.length > 0
                        ? 'ochre'
                        : mastered.length > 0
                        ? 'sage'
                        : 'outline'
                    }
                  >
                    {activeGaps.length > 0 ? 'Gaps Tracked' : mastered.length > 0 ? 'Verified' : 'Initial'}
                  </Badge>
                </div>
              </div>

              <div className="border-t border-[#DED9CD] pt-3">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#77766F]">
                  {t.learn.strategyHeading}
                </div>
                <div className="mt-1 text-xs font-medium text-[#D65A3A]">
                  {lastStrategy ? lastStrategy.replace(/_/g, ' ') : 'Awaiting first turn'}
                </div>
              </div>
            </div>

            {/* Active Knowledge Gaps */}
            <div className="rounded-lg border border-[#DED9CD] bg-[#FDFCF9] p-4">
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#77766F]">
                  {t.learn.gapsHeading}
                </span>
                <span className="text-xs font-semibold text-[#D65A3A]">{activeGaps.length}</span>
              </div>
              {activeGaps.length === 0 ? (
                <p className="text-xs text-[#77766F]">
                  No active misconceptions or missing prerequisites detected yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {activeGaps.map((g) => (
                    <div
                      key={g.concept}
                      className="rounded-md border border-[#E6B653]/50 bg-[#E6B653]/10 p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-1 font-semibold text-[#242522]">
                        <span>{g.concept}</span>
                        <Badge variant="ochre">{g.gap_type.replace(/_/g, ' ')}</Badge>
                      </div>
                      <p className="mt-1 text-[11px] text-[#77766F]">{g.evidence}</p>
                      <div className="mt-1 text-[10px] text-[#77766F]">
                        Attempts: {g.attempts}{' '}
                        {g.awaiting_verification ? '• Awaiting student verification' : ''}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Mastered & Resolved Concepts */}
            <div className="rounded-lg border border-[#DED9CD] bg-[#FDFCF9] p-4">
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#77766F]">
                  {t.learn.masteredHeading}
                </span>
                <span className="text-xs font-semibold text-[#495C43]">{mastered.length}</span>
              </div>
              {mastered.length === 0 && resolved.length === 0 ? (
                <p className="text-xs text-[#77766F]">
                  Concepts appear here only after concrete student verification.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {mastered.map((c) => (
                    <Badge key={c} variant="sage">
                      {c}
                    </Badge>
                  ))}
                </div>
              )}
            </div>

            {/* Visual Explanation Controls */}
            <div className="rounded-lg border border-[#DED9CD] bg-[#EFEBE1]/60 p-4">
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#77766F]">
                {t.learn.visualControlsHeading}
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setStudioFormat('concept_map');
                    setStudioOpen(true);
                  }}
                  className="flex cursor-pointer items-center gap-1 rounded border border-[#DED9CD] bg-[#FDFCF9] px-2 py-1.5 font-medium text-[#242522] hover:border-[#D65A3A]"
                >
                  <GitBranch className="h-3 w-3 text-[#D65A3A]" />
                  Concept Map
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStudioFormat('flowchart');
                    setStudioOpen(true);
                  }}
                  className="flex cursor-pointer items-center gap-1 rounded border border-[#DED9CD] bg-[#FDFCF9] px-2 py-1.5 font-medium text-[#242522] hover:border-[#D65A3A]"
                >
                  <Workflow className="h-3 w-3 text-[#D65A3A]" />
                  Flowchart
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStudioFormat('execution_trace');
                    setStudioOpen(true);
                  }}
                  className="flex cursor-pointer items-center gap-1 rounded border border-[#DED9CD] bg-[#FDFCF9] px-2 py-1.5 font-medium text-[#242522] hover:border-[#D65A3A]"
                >
                  <Sparkles className="h-3 w-3 text-[#D65A3A]" />
                  Trace
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStudioFormat('table_trace');
                    setStudioOpen(true);
                  }}
                  className="flex cursor-pointer items-center gap-1 rounded border border-[#DED9CD] bg-[#FDFCF9] px-2 py-1.5 font-medium text-[#242522] hover:border-[#D65A3A]"
                >
                  <Table2 className="h-3 w-3 text-[#D65A3A]" />
                  Step Table
                </button>
              </div>
            </div>
          </aside>
        )}
      </div>

      <VisualStudioModal
        open={studioOpen}
        onClose={() => setStudioOpen(false)}
        initialTopic={selectedTopic}
        initialFormat={studioFormat}
      />
    </div>
  );
}
