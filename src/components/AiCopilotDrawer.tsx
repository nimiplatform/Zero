import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  FileEdit,
  Inbox,
  ListChecks,
  Loader2,
  Reply,
  Sparkles,
  Square,
  Tag,
  Wand2,
  X,
} from 'lucide-react';
import { getThreadPrimarySender } from '../mail/store';
import type { MailLabel, MailThread } from '../mail/types';
import {
  MAIL_COPILOT_SLOT_ID,
  streamInboxTriage,
  streamSmartReplyDraft,
  type InboxTriageReport,
  type ReplyTone,
  type SmartReplyDraft,
  type TriagePriority,
} from '../nimi/copilot';

type CopilotTab = 'reply' | 'triage';

const TONE_OPTIONS: readonly { readonly id: ReplyTone; readonly label: string }[] = [
  { id: 'concise', label: 'Concise' },
  { id: 'warm', label: 'Warm' },
  { id: 'executive', label: 'Executive' },
];

const QUICK_INTENTS = [
  'Confirm & approve next steps with timeline',
  'Ask two clarifying questions before deciding',
  'Politely defer to next week & keep it async',
];

const PRIORITY_BADGE_CLASS: Readonly<Record<TriagePriority, string>> = {
  urgent: 'border-rose-500/30 bg-rose-500/15 text-rose-700 dark:text-rose-300',
  'follow-up': 'border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-300',
  fyi: 'border-zinc-400/30 bg-zinc-500/10 text-zinc-600 dark:text-zinc-300',
};

export interface AiCopilotDrawerProps {
  readonly open: boolean;
  readonly selectedThread: MailThread | null;
  readonly unreadInboxThreads: readonly MailThread[];
  readonly existingLabels: readonly MailLabel[];
  readonly onClose: () => void;
  readonly onSaveDraft: (
    draft: SmartReplyDraft,
    mode: 'reply' | 'new',
    targetThreadId: string | null,
  ) => void;
  readonly onInsertIntoReply: (
    draft: SmartReplyDraft,
    mode: 'reply' | 'new',
    targetThreadId: string | null,
  ) => void;
  readonly onApplySuggestedLabels: (
    suggestions: readonly { readonly threadId: string; readonly labels: readonly string[] }[],
  ) => void;
  readonly onJumpToThread: (threadId: string) => void;
}

export function AiCopilotDrawer({
  open,
  selectedThread,
  unreadInboxThreads,
  existingLabels,
  onClose,
  onSaveDraft,
  onInsertIntoReply,
  onApplySuggestedLabels,
  onJumpToThread,
}: AiCopilotDrawerProps) {
  const [activeTab, setActiveTab] = useState<CopilotTab>('reply');

  // Tab 1: Smart Reply & Draft Composer
  const [composeMode, setComposeMode] = useState<'reply' | 'new'>(
    selectedThread ? 'reply' : 'new',
  );
  const [tone, setTone] = useState<ReplyTone>('concise');
  const [userIntent, setUserIntent] = useState('');
  const [replyRunning, setReplyRunning] = useState(false);
  const [replyStreamPreview, setReplyStreamPreview] = useState('');
  const [replyDraft, setReplyDraft] = useState<SmartReplyDraft | null>(null);
  const [editableSubject, setEditableSubject] = useState('');
  const [editableBody, setEditableBody] = useState('');
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);

  // Tab 2: Inbox Triage & Action Extractor
  const [triageRunning, setTriageRunning] = useState(false);
  const [triageStreamPreview, setTriageStreamPreview] = useState('');
  const [triageReport, setTriageReport] = useState<InboxTriageReport | null>(null);
  const [labelsAppliedFeedback, setLabelsAppliedFeedback] = useState(false);

  // Shared genuine error state (never shown on connection-required)
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!selectedThread && composeMode === 'reply') {
      setComposeMode('new');
    }
  }, [selectedThread, composeMode]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  if (!open) return null;

  const cancelRunning = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setReplyRunning(false);
    setTriageRunning(false);
  };

  const handleGenerateDraft = async () => {
    if (composeMode === 'new' && !userIntent.trim()) {
      setErrorMessage('Enter a few bullet points describing the email you want to draft.');
      return;
    }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setReplyRunning(true);
    setReplyStreamPreview('');
    setReplyDraft(null);
    setSavedFeedback(null);
    setErrorMessage(null);

    const outcome = await streamSmartReplyDraft({
      mode: composeMode,
      tone,
      thread: composeMode === 'reply' ? selectedThread : null,
      userIntent,
      signal: controller.signal,
      onDelta: (_delta, accumulated) => {
        setReplyStreamPreview(accumulated);
      },
    });

    if (abortRef.current === controller) {
      abortRef.current = null;
    }
    setReplyRunning(false);

    if (outcome.status === 'completed') {
      setReplyDraft(outcome.data);
      setEditableSubject(outcome.data.subject);
      setEditableBody(outcome.data.body);
      setReplyStreamPreview('');
    } else if (outcome.status === 'failed') {
      setErrorMessage(outcome.message);
    }
    // On `connection-required` or `cancelled`, `<nimi-shell>` owns Nimi Center cleanly.
  };

  const buildEditedDraft = (): SmartReplyDraft | null => {
    if (!replyDraft) return null;
    return {
      ...replyDraft,
      subject: editableSubject.trim() || replyDraft.subject,
      body: editableBody.trim() || replyDraft.body,
    };
  };

  const handleSaveToDrafts = () => {
    const finalDraft = buildEditedDraft();
    if (!finalDraft) return;
    onSaveDraft(
      finalDraft,
      composeMode,
      composeMode === 'reply' ? (selectedThread?.id ?? null) : null,
    );
    setSavedFeedback('Saved to Drafts.');
  };

  const handleInsertIntoReply = () => {
    const finalDraft = buildEditedDraft();
    if (!finalDraft) return;
    onInsertIntoReply(
      finalDraft,
      composeMode,
      composeMode === 'reply' ? (selectedThread?.id ?? null) : null,
    );
    onClose();
  };

  const handleRunInboxTriage = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setTriageRunning(true);
    setTriageStreamPreview('');
    setTriageReport(null);
    setLabelsAppliedFeedback(false);
    setErrorMessage(null);

    const outcome = await streamInboxTriage({
      unreadThreads: unreadInboxThreads,
      existingLabels,
      signal: controller.signal,
      onDelta: (_delta, accumulated) => {
        setTriageStreamPreview(accumulated);
      },
    });

    if (abortRef.current === controller) {
      abortRef.current = null;
    }
    setTriageRunning(false);

    if (outcome.status === 'completed') {
      setTriageReport(outcome.data);
      setTriageStreamPreview('');
    } else if (outcome.status === 'failed') {
      setErrorMessage(outcome.message);
    }
  };

  const handleApplyLabels = () => {
    if (!triageReport) return;
    const suggestions = triageReport.items
      .filter((item) => item.suggestedLabels.length > 0)
      .map((item) => ({
        threadId: item.threadId,
        labels: item.suggestedLabels,
      }));
    if (suggestions.length === 0) return;
    onApplySuggestedLabels(suggestions);
    setLabelsAppliedFeedback(true);
  };

  const selectedSender = selectedThread ? getThreadPrimarySender(selectedThread) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="AI Mail Copilot"
      onClick={onClose}
    >
      <div
        data-testid="zero-ai-drawer"
        className="flex h-full w-full max-w-xl flex-col border-l border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-[#111113]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header with EXCLUSIVE <nimi-model-pill slot-id="mail_copilot"> */}
        <header className="shrink-0 border-b border-zinc-200 px-5 py-3.5 dark:border-zinc-800">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950">
                <Sparkles className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                  AI Mail Copilot
                </h2>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  On-demand reply composer &amp; unread inbox triage
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close AI Mail Copilot"
              className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('reply');
                  setErrorMessage(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  activeTab === 'reply'
                    ? 'bg-white text-zinc-950 shadow-2xs dark:bg-zinc-800 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                }`}
              >
                <Wand2 className="h-3.5 w-3.5" />
                Smart Reply &amp; Draft
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('triage');
                  setErrorMessage(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  activeTab === 'triage'
                    ? 'bg-white text-zinc-950 shadow-2xs dark:bg-zinc-800 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                }`}
              >
                <ListChecks className="h-3.5 w-3.5" />
                Inbox Triage ({unreadInboxThreads.length})
              </button>
            </div>

            <nimi-model-pill slot-id={MAIL_COPILOT_SLOT_ID}></nimi-model-pill>
          </div>
        </header>

        {/* Drawer Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <p className="rounded-lg border border-zinc-200/90 bg-zinc-50 px-3 py-2 text-[11px] leading-relaxed text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400">
            AI responses run on demand through your configured Nimi model. Review drafted replies,
            action items, and suggested labels before saving or sending.
          </p>

          {errorMessage && (
            <div
              data-testid="zero-ai-error"
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-300"
            >
              {errorMessage}
            </div>
          )}

          {activeTab === 'reply' ? (
            <div className="space-y-4">
              {/* Context Toggle */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!selectedThread}
                  onClick={() => {
                    setComposeMode('reply');
                    setErrorMessage(null);
                  }}
                  className={`flex-1 rounded-lg border px-3 py-2 text-left text-xs transition-colors disabled:opacity-40 ${
                    composeMode === 'reply'
                      ? 'border-[#437dfb] bg-[#437dfb]/10 text-zinc-950 dark:text-white'
                      : 'border-zinc-200 bg-transparent text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900'
                  }`}
                >
                  <div className="font-semibold">Reply to Selected Thread</div>
                  <div className="mt-0.5 truncate text-[11px] opacity-75">
                    {selectedThread
                      ? `${selectedSender?.name ?? ''} · ${selectedThread.subject}`
                      : 'No thread selected'}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setComposeMode('new');
                    setErrorMessage(null);
                  }}
                  className={`flex-1 rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                    composeMode === 'new'
                      ? 'border-[#437dfb] bg-[#437dfb]/10 text-zinc-950 dark:text-white'
                      : 'border-zinc-200 bg-transparent text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900'
                  }`}
                >
                  <div className="font-semibold">New Email from Bullets</div>
                  <div className="mt-0.5 truncate text-[11px] opacity-75">
                    Turn rough notes into a ready draft
                  </div>
                </button>
              </div>

              {/* Tone Selector */}
              <div>
                <span className="mb-1.5 block text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
                  Tone
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {TONE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={tone === opt.id}
                      onClick={() => setTone(opt.id)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                        tone === opt.id
                          ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950'
                          : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Intent / Bullet Points Input */}
              <div>
                <label
                  htmlFor="zero-ai-intent-input"
                  className="mb-1.5 block text-xs font-semibold text-zinc-700 dark:text-zinc-200"
                >
                  {composeMode === 'reply'
                    ? 'Optional bullet points or angle (leave blank to answer open questions)'
                    : 'Bullet points for your new email'}
                </label>
                <textarea
                  id="zero-ai-intent-input"
                  data-testid="zero-ai-intent-input"
                  value={userIntent}
                  onChange={(e) => setUserIntent(e.target.value)}
                  rows={4}
                  placeholder={
                    composeMode === 'reply'
                      ? 'e.g. Sign off on Section 4, confirm I can lead the 15-min walkthrough Thursday at 2pm...'
                      : 'e.g. Follow up with Priya on v2.4 dark tokens, thank her for the tighter row density, propose Friday review...'
                  }
                  className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 outline-none focus:border-zinc-400 dark:border-zinc-800 dark:bg-[#161619] dark:text-zinc-100 dark:placeholder:text-zinc-500"
                />

                <div className="mt-2 flex flex-wrap gap-1.5">
                  {QUICK_INTENTS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setUserIntent(chip)}
                      className="rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] text-zinc-600 transition-colors hover:border-zinc-300 hover:bg-white dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                    >
                      {chip}
                    </button>
                  ))}
                </div>

                <div className="mt-3 flex items-center justify-end gap-2">
                  {replyRunning ? (
                    <button
                      type="button"
                      onClick={cancelRunning}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200"
                    >
                      <Square className="h-3 w-3 fill-current" />
                      Stop
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-testid="zero-ai-draft-btn"
                      onClick={() => void handleGenerateDraft()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#437dfb] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#316ce9]"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {composeMode === 'reply' ? 'Draft Reply' : 'Generate Draft'}
                    </button>
                  )}
                </div>
              </div>

              {replyRunning && (
                <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-900/60">
                  <div className="flex items-center gap-2 text-xs font-medium text-zinc-600 dark:text-zinc-300">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Drafting {tone} response...</span>
                  </div>
                  {replyStreamPreview && (
                    <pre className="mt-2.5 max-h-40 overflow-y-auto whitespace-pre-wrap font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                      {replyStreamPreview}
                    </pre>
                  )}
                </div>
              )}

              {savedFeedback && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                  <Check className="h-4 w-4" />
                  <span>{savedFeedback}</span>
                </div>
              )}

              {replyDraft && (
                <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-[#161619]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded bg-[#437dfb]/15 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[#2563eb] uppercase dark:text-[#7ca8ff]">
                      {replyDraft.tone} draft
                    </span>
                    <button
                      type="button"
                      onClick={() => setReplyDraft(null)}
                      className="text-xs text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                    >
                      Clear
                    </button>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-zinc-400">
                      Subject
                    </label>
                    <input
                      type="text"
                      value={editableSubject}
                      onChange={(e) => setEditableSubject(e.target.value)}
                      className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-900 outline-none focus:border-zinc-400 dark:border-zinc-800 dark:bg-[#111113] dark:text-zinc-100"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-zinc-400">
                      Body
                    </label>
                    <textarea
                      value={editableBody}
                      onChange={(e) => setEditableBody(e.target.value)}
                      rows={7}
                      className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs leading-relaxed text-zinc-900 outline-none focus:border-zinc-400 dark:border-zinc-800 dark:bg-[#111113] dark:text-zinc-100"
                    />
                  </div>

                  {replyDraft.keyPoints.length > 0 && (
                    <ul className="space-y-1 border-t border-zinc-100 pt-2.5 text-[11px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                      {replyDraft.keyPoints.map((pt, idx) => (
                        <li key={idx}>• {pt}</li>
                      ))}
                    </ul>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                    <button
                      type="button"
                      data-testid="zero-ai-save-draft-btn"
                      onClick={handleSaveToDrafts}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <FileEdit className="h-3.5 w-3.5" />
                      Save to Drafts
                    </button>
                    <button
                      type="button"
                      data-testid="zero-ai-insert-reply-btn"
                      onClick={handleInsertIntoReply}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <Reply className="h-3.5 w-3.5" />
                      {composeMode === 'reply' ? 'Insert into Reply' : 'Open in Compose'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Unread Inbox Briefing &amp; Action Extractor
                    </h3>
                    <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                      Scans {unreadInboxThreads.length} unread inbox{' '}
                      {unreadInboxThreads.length === 1 ? 'thread' : 'threads'} for urgency,
                      follow-up actions, and labels.
                    </p>
                  </div>
                  {triageRunning ? (
                    <button
                      type="button"
                      onClick={cancelRunning}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-semibold text-zinc-700 dark:border-zinc-700 dark:text-zinc-200"
                    >
                      <Square className="h-3 w-3 fill-current" />
                      Stop
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-testid="zero-ai-triage-btn"
                      disabled={unreadInboxThreads.length === 0}
                      onClick={() => void handleRunInboxTriage()}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#437dfb] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#316ce9] disabled:opacity-40"
                    >
                      <Inbox className="h-3.5 w-3.5" />
                      Scan Unread Inbox
                    </button>
                  )}
                </div>
              </div>

              {triageRunning && (
                <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-900/60">
                  <div className="flex items-center gap-2 text-xs font-medium text-zinc-600 dark:text-zinc-300">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Analyzing unread threads &amp; extracting action items...</span>
                  </div>
                  {triageStreamPreview && (
                    <pre className="mt-2.5 max-h-40 overflow-y-auto whitespace-pre-wrap font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                      {triageStreamPreview}
                    </pre>
                  )}
                </div>
              )}

              {triageReport && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-2xs dark:border-zinc-800 dark:bg-[#161619]">
                    <div className="mb-1.5 text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
                      Priority Briefing
                    </div>
                    <p className="text-xs leading-relaxed text-zinc-800 dark:text-zinc-200">
                      {triageReport.briefing}
                    </p>
                  </div>

                  {triageReport.items.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
                          Extracted Action Items ({triageReport.items.length})
                        </span>
                        <button
                          type="button"
                          data-testid="zero-ai-apply-labels-btn"
                          onClick={handleApplyLabels}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                        >
                          <Tag className="h-3 w-3" />
                          {labelsAppliedFeedback ? 'Labels Applied' : 'Apply Suggested Labels'}
                        </button>
                      </div>

                      {triageReport.items.map((item) => (
                        <div
                          key={item.threadId}
                          className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-[#161619]"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onJumpToThread(item.threadId);
                                onClose();
                              }}
                              className="min-w-0 text-left hover:underline"
                            >
                              <div className="truncate text-xs font-semibold text-zinc-950 dark:text-zinc-100">
                                {item.subject}
                              </div>
                              <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                {item.senderName}
                              </div>
                            </button>
                            <span
                              className={`shrink-0 rounded border px-2 py-0.5 text-[10px] font-semibold uppercase ${PRIORITY_BADGE_CLASS[item.priority]}`}
                            >
                              {item.priority}
                            </span>
                          </div>

                          <p className="mt-2 text-xs text-zinc-700 dark:text-zinc-300">
                            {item.actionItem}
                          </p>

                          {item.suggestedLabels.length > 0 && (
                            <div className="mt-2 flex flex-wrap items-center gap-1">
                              {item.suggestedLabels.map((lbl) => (
                                <span
                                  key={lbl}
                                  className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[10px] font-medium text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                                >
                                  <Tag className="h-2.5 w-2.5 opacity-60" />
                                  {lbl}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
