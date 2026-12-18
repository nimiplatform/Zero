import React, { useEffect, useState } from 'react';
import {
  Archive,
  ChevronDown,
  ChevronRight,
  Clock,
  Code2,
  Download,
  Forward,
  Inbox,
  Mail,
  MailOpen,
  Paperclip,
  Reply,
  ReplyAll,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  Star,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { getThreadPrimarySender } from '../mail/store';
import type { MailDraft, MailLabel, MailThread } from '../mail/types';
import { CURRENT_USER } from '../mail/types';
import {
  CATEGORY_LABELS,
  formatFullTimestamp,
  formatShortTimestamp,
  getAvatarColor,
  getInitials,
  LABEL_CHIP_CLASS,
  LABEL_DOT_CLASS,
} from './ZeroMark';

export interface ComposerInjection {
  readonly nonce: number;
  readonly mode: MailDraft['mode'];
  readonly subject?: string;
  readonly body: string;
}

export interface ReadingPaneProps {
  readonly thread: MailThread | null;
  readonly labels: readonly MailLabel[];
  readonly labelsById: ReadonlyMap<string, MailLabel>;
  readonly composerInjection: ComposerInjection | null;
  readonly onArchive: (threadId: string) => void;
  readonly onMoveToInbox: (threadId: string) => void;
  readonly onToggleStar: (threadId: string) => void;
  readonly onToggleRead: (threadId: string, unread: boolean) => void;
  readonly onSnooze: (threadId: string, wakeAtIso: string) => void;
  readonly onUnsnooze: (threadId: string) => void;
  readonly onTrash: (threadId: string) => void;
  readonly onRestore: (threadId: string) => void;
  readonly onDeleteForever: (threadId: string) => void;
  readonly onToggleLabel: (threadId: string, labelId: string) => void;
  readonly onExportEml: (thread: MailThread) => void;
  readonly onSendReply: (
    threadId: string,
    payload: {
      readonly to: readonly string[];
      readonly cc?: readonly string[];
      readonly subject?: string;
      readonly body: string;
    },
  ) => void;
  readonly onSaveDraft: (
    threadId: string,
    draft: {
      readonly mode: MailDraft['mode'];
      readonly to: readonly string[];
      readonly cc?: readonly string[];
      readonly subject: string;
      readonly body: string;
    },
  ) => void;
  readonly onDiscardDraft: (threadId: string) => void;
  readonly onOpenAiCopilot: () => void;
}

function getDefaultReplyRecipients(
  thread: MailThread,
  mode: MailDraft['mode'],
): { to: string; cc: string; subject: string } {
  const sender = getThreadPrimarySender(thread);
  const reSubject = thread.subject.toLowerCase().startsWith('re:')
    ? thread.subject
    : `Re: ${thread.subject}`;
  const fwdSubject = thread.subject.toLowerCase().startsWith('fwd:')
    ? thread.subject
    : `Fwd: ${thread.subject}`;

  if (mode === 'forward') {
    return { to: '', cc: '', subject: fwdSubject };
  }
  if (mode === 'reply-all') {
    const latest = thread.messages[thread.messages.length - 1];
    const ccSet = new Set<string>();
    if (latest) {
      latest.to.forEach((a) => {
        if (
          a.email.toLowerCase() !== CURRENT_USER.email.toLowerCase() &&
          a.email.toLowerCase() !== sender.email.toLowerCase()
        ) {
          ccSet.add(a.email);
        }
      });
      (latest.cc ?? []).forEach((a) => {
        if (a.email.toLowerCase() !== CURRENT_USER.email.toLowerCase()) {
          ccSet.add(a.email);
        }
      });
    }
    return {
      to: sender.email,
      cc: [...ccSet].join(', '),
      subject: reSubject,
    };
  }
  return { to: sender.email, cc: '', subject: reSubject };
}

export function ReadingPane({
  thread,
  labels,
  labelsById,
  composerInjection,
  onArchive,
  onMoveToInbox,
  onToggleStar,
  onToggleRead,
  onSnooze,
  onUnsnooze,
  onTrash,
  onRestore,
  onDeleteForever,
  onToggleLabel,
  onExportEml,
  onSendReply,
  onSaveDraft,
  onDiscardDraft,
  onOpenAiCopilot,
}: ReadingPaneProps) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [showRawHeadersFor, setShowRawHeadersFor] = useState<string | null>(null);
  const [labelMenuOpen, setLabelMenuOpen] = useState(false);
  const [snoozeMenuOpen, setSnoozeMenuOpen] = useState(false);
  const [customSnoozeInput, setCustomSnoozeInput] = useState('');

  // Inline Reply / Forward Composer state
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerMode, setComposerMode] = useState<MailDraft['mode']>('reply');
  const [composerTo, setComposerTo] = useState('');
  const [composerCc, setComposerCc] = useState('');
  const [composerSubject, setComposerSubject] = useState('');
  const [composerBody, setComposerBody] = useState('');
  const [draftSavedFlash, setDraftSavedFlash] = useState(false);

  // Sync message expansion and existing draft whenever selected thread changes
  useEffect(() => {
    setLabelMenuOpen(false);
    setSnoozeMenuOpen(false);
    setShowRawHeadersFor(null);
    setDraftSavedFlash(false);

    if (!thread) {
      setExpandedIds(new Set());
      setComposerOpen(false);
      return;
    }

    const latest = thread.messages[thread.messages.length - 1];
    setExpandedIds(latest ? new Set([latest.id]) : new Set());

    if (thread.draft) {
      setComposerOpen(true);
      setComposerMode(thread.draft.mode);
      setComposerTo(thread.draft.to.join(', '));
      setComposerCc((thread.draft.cc ?? []).join(', '));
      setComposerSubject(thread.draft.subject);
      setComposerBody(thread.draft.body);
    } else {
      setComposerOpen(false);
      setComposerBody('');
    }
  }, [thread?.id]);

  // Handle external composer trigger (`r` shortcut or AI Copilot "Insert into Reply")
  useEffect(() => {
    if (!composerInjection || !thread) return;
    const defaults = getDefaultReplyRecipients(thread, composerInjection.mode);
    setComposerOpen(true);
    setComposerMode(composerInjection.mode);
    setComposerTo(thread.draft?.to.join(', ') || defaults.to);
    setComposerCc(thread.draft?.cc?.join(', ') || defaults.cc);
    setComposerSubject(composerInjection.subject || defaults.subject);
    if (composerInjection.body) {
      setComposerBody(composerInjection.body);
    }
    setDraftSavedFlash(false);
  }, [composerInjection?.nonce]);

  if (!thread) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center bg-[#fafafa] px-8 text-center dark:bg-[#0f0f11]">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-zinc-200 bg-white text-zinc-400 shadow-xs dark:border-zinc-800 dark:bg-[#161619]">
          <Mail className="h-5 w-5" />
        </div>
        <h2 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
          Select a conversation to read
        </h2>
        <p className="mt-1 max-w-xs text-xs text-zinc-500 dark:text-zinc-400">
          Use <kbd className="zero-kbd">j</kbd> / <kbd className="zero-kbd">k</kbd> to move through threads,{' '}
          <kbd className="zero-kbd">e</kbd> to archive, or{' '}
          <kbd className="zero-kbd">c</kbd> to compose.
        </p>
        <button
          type="button"
          data-testid="zero-open-ai-btn"
          onClick={onOpenAiCopilot}
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 shadow-2xs transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          <Sparkles className="h-3.5 w-3.5 text-[#437dfb]" />
          AI Mail Copilot
        </button>
      </main>
    );
  }

  const openComposer = (mode: MailDraft['mode']) => {
    const defaults = getDefaultReplyRecipients(thread, mode);
    setComposerMode(mode);
    setComposerTo(defaults.to);
    setComposerCc(defaults.cc);
    setComposerSubject(defaults.subject);
    if (mode === 'forward') {
      const latest = thread.messages[thread.messages.length - 1];
      const quoted = latest
        ? `\n\n---------- Forwarded message ----------\nFrom: ${latest.from.name} <${latest.from.email}>\nDate: ${formatFullTimestamp(latest.date)}\nSubject: ${latest.subject}\n\n${latest.body}`
        : '';
      setComposerBody(quoted);
    }
    setComposerOpen(true);
    setDraftSavedFlash(false);
  };

  const handleSend = () => {
    if (!composerBody.trim()) return;
    onSendReply(thread.id, {
      to: composerTo.split(',').map((s) => s.trim()).filter(Boolean),
      cc: composerCc.split(',').map((s) => s.trim()).filter(Boolean),
      subject: composerSubject,
      body: composerBody,
    });
    setComposerOpen(false);
    setComposerBody('');
  };

  const handleSaveDraft = () => {
    onSaveDraft(thread.id, {
      mode: composerMode,
      to: composerTo.split(',').map((s) => s.trim()).filter(Boolean),
      cc: composerCc.split(',').map((s) => s.trim()).filter(Boolean),
      subject: composerSubject || thread.subject,
      body: composerBody,
    });
    setDraftSavedFlash(true);
  };

  const applySnoozePreset = (hoursFromNow: number | 'tomorrow' | 'next-week') => {
    const target = new Date();
    if (typeof hoursFromNow === 'number') {
      target.setHours(target.getHours() + hoursFromNow);
    } else if (hoursFromNow === 'tomorrow') {
      target.setDate(target.getDate() + 1);
      target.setHours(9, 0, 0, 0);
    } else {
      const daysUntilMon = (8 - target.getDay()) % 7 || 7;
      target.setDate(target.getDate() + daysUntilMon);
      target.setHours(9, 0, 0, 0);
    }
    onSnooze(thread.id, target.toISOString());
    setSnoozeMenuOpen(false);
  };

  const toggleExpandMessage = (msgId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(msgId)) next.delete(msgId);
      else next.add(msgId);
      return next;
    });
  };

  return (
    <main className="flex min-w-0 flex-1 flex-col bg-[#fafafa] dark:bg-[#0f0f11]">
      {/* Top Action Toolbar */}
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-zinc-200 bg-white px-4 py-2.5 dark:border-zinc-800/80 dark:bg-[#141416]">
        <div className="flex items-center gap-1">
          {thread.folder === 'archive' ? (
            <button
              type="button"
              onClick={() => onMoveToInbox(thread.id)}
              title="Move to Inbox"
              className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white"
            >
              <Inbox className="h-3.5 w-3.5" />
              <span>Move to Inbox</span>
            </button>
          ) : thread.folder === 'trash' ? (
            <>
              <button
                type="button"
                onClick={() => onRestore(thread.id)}
                className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Restore</span>
              </button>
              <button
                type="button"
                onClick={() => onDeleteForever(thread.id)}
                className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete Forever</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onArchive(thread.id)}
              title="Archive (e)"
              aria-label="Archive thread"
              className="rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
            >
              <Archive className="h-4 w-4" />
            </button>
          )}

          {/* Snooze Popover */}
          {thread.folder === 'snoozed' ? (
            <button
              type="button"
              onClick={() => onUnsnooze(thread.id)}
              className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-1 text-xs font-medium text-amber-700 hover:bg-amber-500/25 dark:text-amber-300"
            >
              <Clock className="h-3.5 w-3.5" />
              Unsnooze
            </button>
          ) : (
            thread.folder !== 'trash' && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setSnoozeMenuOpen((prev) => !prev);
                    setLabelMenuOpen(false);
                  }}
                  title="Snooze thread"
                  aria-label="Snooze thread"
                  className="rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
                >
                  <Clock className="h-4 w-4" />
                </button>
                {snoozeMenuOpen && (
                  <div className="absolute top-full left-0 z-30 mt-1.5 w-60 rounded-xl border border-zinc-200 bg-white p-2 shadow-xl dark:border-zinc-700 dark:bg-[#1a1a1e]">
                    <p className="px-2 py-1 text-[11px] font-semibold text-zinc-400 uppercase">
                      Snooze until
                    </p>
                    <button
                      type="button"
                      onClick={() => applySnoozePreset(3)}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                      <span>Later today</span>
                      <span className="text-[11px] text-zinc-400">+3 hours</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => applySnoozePreset('tomorrow')}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                      <span>Tomorrow morning</span>
                      <span className="text-[11px] text-zinc-400">9:00 AM</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => applySnoozePreset('next-week')}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                      <span>Next week</span>
                      <span className="text-[11px] text-zinc-400">Mon 9:00 AM</span>
                    </button>
                    <div className="mt-1.5 border-t border-zinc-100 pt-2 dark:border-zinc-800">
                      <input
                        type="datetime-local"
                        value={customSnoozeInput}
                        onChange={(e) => setCustomSnoozeInput(e.target.value)}
                        className="w-full rounded-md border border-zinc-200 bg-transparent px-2 py-1 text-xs text-zinc-800 dark:border-zinc-700 dark:text-zinc-200"
                      />
                      <button
                        type="button"
                        disabled={!customSnoozeInput}
                        onClick={() => {
                          const d = new Date(customSnoozeInput);
                          if (!Number.isNaN(d.getTime())) {
                            onSnooze(thread.id, d.toISOString());
                            setSnoozeMenuOpen(false);
                          }
                        }}
                        className="mt-1.5 w-full rounded-md bg-zinc-900 py-1 text-xs font-medium text-white disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900"
                      >
                        Set Custom Snooze
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          )}

          {/* Star */}
          <button
            type="button"
            onClick={() => onToggleStar(thread.id)}
            title="Toggle star (s)"
            aria-label={thread.starred ? 'Unstar conversation' : 'Star conversation'}
            className={`rounded-md p-1.5 transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800 ${
              thread.starred
                ? 'text-amber-500'
                : 'text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white'
            }`}
          >
            <Star className={`h-4 w-4 ${thread.starred ? 'fill-amber-400' : ''}`} />
          </button>

          {/* Read / Unread */}
          <button
            type="button"
            onClick={() => onToggleRead(thread.id, !thread.unread)}
            title={thread.unread ? 'Mark as read (u)' : 'Mark as unread (u)'}
            aria-label={thread.unread ? 'Mark as read' : 'Mark as unread'}
            className="rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
          >
            {thread.unread ? <MailOpen className="h-4 w-4" /> : <Mail className="h-4 w-4" />}
          </button>

          {/* Labels Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setLabelMenuOpen((prev) => !prev);
                setSnoozeMenuOpen(false);
              }}
              title="Manage labels"
              aria-label="Manage labels"
              className="rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
            >
              <Tag className="h-4 w-4" />
            </button>
            {labelMenuOpen && (
              <div className="absolute top-full left-0 z-30 mt-1.5 w-48 rounded-xl border border-zinc-200 bg-white p-1.5 shadow-xl dark:border-zinc-700 dark:bg-[#1a1a1e]">
                <p className="px-2 py-1 text-[11px] font-semibold text-zinc-400 uppercase">
                  Apply labels
                </p>
                {labels.map((label) => {
                  const assigned = thread.labels.includes(label.id);
                  return (
                    <button
                      key={label.id}
                      type="button"
                      onClick={() => onToggleLabel(thread.id, label.id)}
                      className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-xs text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                      <span className="flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full ${LABEL_DOT_CLASS[label.color]}`} />
                        {label.name}
                      </span>
                      {assigned && (
                        <span className="text-[11px] font-semibold text-[#437dfb]">✓</span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Export RFC 5322 .eml */}
          <button
            type="button"
            onClick={() => onExportEml(thread)}
            title="Export thread as RFC 5322 .eml"
            aria-label="Export .eml"
            className="rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
          >
            <Download className="h-4 w-4" />
          </button>

          {thread.folder !== 'trash' && (
            <button
              type="button"
              onClick={() => onTrash(thread.id)}
              title="Move to Trash"
              aria-label="Move thread to trash"
              className="rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-rose-600 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-rose-400"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Right Side: On-Demand AI Mail Copilot Trigger */}
        <button
          type="button"
          data-testid="zero-open-ai-btn"
          onClick={onOpenAiCopilot}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-semibold text-zinc-800 transition-colors hover:border-[#437dfb]/50 hover:bg-[#437dfb]/10 hover:text-[#2563eb] dark:border-zinc-700/80 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:border-[#437dfb]/60 dark:hover:bg-[#437dfb]/15 dark:hover:text-[#7ca8ff]"
        >
          <Sparkles className="h-3.5 w-3.5 text-[#437dfb]" />
          <span>AI Copilot</span>
        </button>
      </header>

      {/* Scrollable Thread Conversation & Inline Reply */}
      <div className="flex-1 overflow-y-auto px-6 py-5">
        <div className="mx-auto max-w-3xl">
          {/* Subject & Labels Header */}
          <div className="mb-5">
            <h2 className="text-xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
              {thread.subject}
            </h2>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="rounded-md border border-zinc-200 bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-600 dark:border-zinc-800 dark:bg-zinc-800/80 dark:text-zinc-300">
                {CATEGORY_LABELS[thread.category]}
              </span>
              {thread.snoozedUntil && (
                <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                  <Clock className="h-3 w-3" />
                  Snoozed until {formatFullTimestamp(thread.snoozedUntil)}
                </span>
              )}
              {thread.labels.map((labelId) => {
                const label = labelsById.get(labelId);
                if (!label) return null;
                return (
                  <span
                    key={label.id}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${LABEL_CHIP_CLASS[label.color]}`}
                  >
                    {label.name}
                    <button
                      type="button"
                      onClick={() => onToggleLabel(thread.id, label.id)}
                      aria-label={`Remove label ${label.name}`}
                      className="opacity-60 hover:opacity-100"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </span>
                );
              })}
            </div>
          </div>

          {/* Messages List */}
          <div className="space-y-3">
            {thread.messages.map((msg) => {
              const isExpanded = expandedIds.has(msg.id);
              const avatarTone = getAvatarColor(msg.from.email);
              const headersVisible = showRawHeadersFor === msg.id;

              return (
                <article
                  key={msg.id}
                  className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-2xs dark:border-zinc-800/90 dark:bg-[#141416]"
                >
                  {/* Message Header */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => toggleExpandMessage(msg.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleExpandMessage(msg.id);
                      }
                    }}
                    className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-zinc-50/70 dark:hover:bg-zinc-900/50"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${avatarTone}`}
                      >
                        {getInitials(msg.from.name)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-[13px] font-semibold text-zinc-900 dark:text-zinc-100">
                            {msg.from.name}
                          </span>
                          <span className="truncate text-xs text-zinc-400 dark:text-zinc-500">
                            &lt;{msg.from.email}&gt;
                          </span>
                        </div>
                        {isExpanded ? (
                          <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                            to {msg.to.map((a) => a.name || a.email).join(', ')}
                            {msg.cc && msg.cc.length > 0
                              ? ` · cc ${msg.cc.map((a) => a.name || a.email).join(', ')}`
                              : ''}
                          </p>
                        ) : (
                          <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                            {msg.body.replace(/\s+/g, ' ').slice(0, 110)}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-mono text-[11px] text-zinc-400 tabular-nums dark:text-zinc-500">
                        {isExpanded
                          ? formatFullTimestamp(msg.date)
                          : formatShortTimestamp(msg.date)}
                      </span>
                      {isExpanded && (
                        <button
                          type="button"
                          title="Inspect RFC 5322 headers"
                          aria-label="Inspect RFC 5322 headers"
                          onClick={(e) => {
                            e.stopPropagation();
                            setShowRawHeadersFor((curr) => (curr === msg.id ? null : msg.id));
                          }}
                          className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                        >
                          <Code2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4 text-zinc-400" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-zinc-400" />
                      )}
                    </div>
                  </div>

                  {/* Expanded Body */}
                  {isExpanded && (
                    <div className="border-t border-zinc-100 px-4 py-4 dark:border-zinc-800/70">
                      {headersVisible && (
                        <div className="mb-3 rounded-lg border border-zinc-200 bg-zinc-50 p-2.5 font-mono text-[11px] text-zinc-600 dark:border-zinc-800 dark:bg-[#0e0e10] dark:text-zinc-400">
                          <div>Message-ID: {msg.messageId}</div>
                          {msg.inReplyTo && <div>In-Reply-To: {msg.inReplyTo}</div>}
                          <div>Date: {new Date(msg.date).toUTCString()}</div>
                        </div>
                      )}

                      <div className="whitespace-pre-wrap text-[13.5px] leading-relaxed text-zinc-800 dark:text-zinc-200">
                        {msg.body}
                      </div>

                      {msg.attachments && msg.attachments.length > 0 && (
                        <div className="mt-4 flex flex-wrap gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800/70">
                          {msg.attachments.map((att) => (
                            <span
                              key={att.name}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                            >
                              <Paperclip className="h-3 w-3 text-zinc-400" />
                              <span className="font-medium">{att.name}</span>
                              <span className="font-mono text-[10px] text-zinc-400">
                                {att.sizeLabel}
                              </span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          {/* Quick Reply / Forward Action Bar OR Inline Composer */}
          <div className="mt-4">
            {!composerOpen ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => openComposer('reply')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-800 shadow-2xs transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:bg-[#141416] dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <Reply className="h-3.5 w-3.5" />
                  Reply
                  <kbd className="zero-kbd ml-1">R</kbd>
                </button>
                <button
                  type="button"
                  onClick={() => openComposer('reply-all')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-600 shadow-2xs transition-colors hover:bg-zinc-50 hover:text-zinc-900 dark:border-zinc-800 dark:bg-[#141416] dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  <ReplyAll className="h-3.5 w-3.5" />
                  Reply All
                </button>
                <button
                  type="button"
                  onClick={() => openComposer('forward')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-600 shadow-2xs transition-colors hover:bg-zinc-50 hover:text-zinc-900 dark:border-zinc-800 dark:bg-[#141416] dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  <Forward className="h-3.5 w-3.5" />
                  Forward
                </button>
                <button
                  type="button"
                  onClick={onOpenAiCopilot}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#437dfb]/30 bg-[#437dfb]/8 px-3.5 py-2 text-xs font-medium text-[#2563eb] transition-colors hover:bg-[#437dfb]/15 dark:text-[#7ca8ff]"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Draft with AI
                </button>
              </div>
            ) : (
              <div
                data-testid="zero-inline-composer"
                className="overflow-hidden rounded-xl border border-zinc-300 bg-white shadow-sm dark:border-zinc-700 dark:bg-[#141416]"
              >
                <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-2 dark:border-zinc-800">
                  <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                    {composerMode === 'forward'
                      ? 'Forward Message'
                      : composerMode === 'new'
                        ? 'Saved Draft'
                        : composerMode === 'reply-all'
                          ? 'Reply All'
                          : 'Reply'}
                  </span>
                  <div className="flex items-center gap-2">
                    {draftSavedFlash && (
                      <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                        Draft saved
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={onOpenAiCopilot}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[#2563eb] hover:bg-[#437dfb]/10 dark:text-[#7ca8ff]"
                    >
                      <Sparkles className="h-3 w-3" />
                      AI Copilot
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-zinc-100 px-4 dark:divide-zinc-800/80">
                  <label className="flex items-center gap-2 py-1.5 text-xs">
                    <span className="w-12 shrink-0 text-zinc-400">To</span>
                    <input
                      type="text"
                      value={composerTo}
                      onChange={(e) => {
                        setComposerTo(e.target.value);
                        setDraftSavedFlash(false);
                      }}
                      placeholder="recipient@example.com"
                      className="w-full bg-transparent text-zinc-900 outline-none dark:text-zinc-100"
                    />
                  </label>
                  <label className="flex items-center gap-2 py-1.5 text-xs">
                    <span className="w-12 shrink-0 text-zinc-400">Cc</span>
                    <input
                      type="text"
                      value={composerCc}
                      onChange={(e) => {
                        setComposerCc(e.target.value);
                        setDraftSavedFlash(false);
                      }}
                      placeholder="Optional Cc recipients"
                      className="w-full bg-transparent text-zinc-900 outline-none dark:text-zinc-100"
                    />
                  </label>
                  {(composerMode === 'forward' || composerMode === 'new') && (
                    <label className="flex items-center gap-2 py-1.5 text-xs">
                      <span className="w-12 shrink-0 text-zinc-400">Subject</span>
                      <input
                        type="text"
                        value={composerSubject}
                        onChange={(e) => {
                          setComposerSubject(e.target.value);
                          setDraftSavedFlash(false);
                        }}
                        className="w-full bg-transparent text-zinc-900 outline-none dark:text-zinc-100"
                      />
                    </label>
                  )}
                </div>

                <div className="p-4 pt-2">
                  <textarea
                    data-testid="zero-reply-textarea"
                    value={composerBody}
                    onChange={(e) => {
                      setComposerBody(e.target.value);
                      setDraftSavedFlash(false);
                    }}
                    rows={6}
                    placeholder="Write your reply..."
                    className="w-full resize-y bg-transparent text-[13.5px] leading-relaxed text-zinc-900 placeholder:text-zinc-400 outline-none dark:text-zinc-100 dark:placeholder:text-zinc-600"
                  />
                </div>

                <div className="flex items-center justify-between border-t border-zinc-100 bg-zinc-50/70 px-4 py-2.5 dark:border-zinc-800 dark:bg-[#111113]">
                  <button
                    type="button"
                    onClick={() => {
                      if (thread.draft) {
                        onDiscardDraft(thread.id);
                      }
                      setComposerOpen(false);
                      setComposerBody('');
                    }}
                    className="rounded-md px-2.5 py-1.5 text-xs font-medium text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                  >
                    Discard
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSaveDraft}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                      <Save className="h-3.5 w-3.5" />
                      Save Draft
                    </button>
                    <button
                      type="button"
                      data-testid="zero-send-reply-btn"
                      disabled={!composerBody.trim()}
                      onClick={handleSend}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#437dfb] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#316ce9] disabled:opacity-40"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Send
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
