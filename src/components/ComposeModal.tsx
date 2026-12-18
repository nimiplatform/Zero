import React, { useEffect, useState } from 'react';
import { Save, Send, X } from 'lucide-react';
import type { MailLabel } from '../mail/types';
import { LABEL_DOT_CLASS } from './ZeroMark';

export interface ComposePrefill {
  readonly to?: string;
  readonly cc?: string;
  readonly subject?: string;
  readonly body?: string;
}

export interface ComposeModalProps {
  readonly open: boolean;
  readonly labels: readonly MailLabel[];
  readonly prefill?: ComposePrefill | null;
  readonly onClose: () => void;
  readonly onSubmit: (payload: {
    readonly to: string;
    readonly cc: string;
    readonly subject: string;
    readonly body: string;
    readonly labels: readonly string[];
    readonly saveAsDraft: boolean;
  }) => void;
}

export function ComposeModal({
  open,
  labels,
  prefill,
  onClose,
  onSubmit,
}: ComposeModalProps) {
  const [to, setTo] = useState('');
  const [cc, setCc] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [selectedLabels, setSelectedLabels] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    setTo(prefill?.to ?? '');
    setCc(prefill?.cc ?? '');
    setSubject(prefill?.subject ?? '');
    setBody(prefill?.body ?? '');
    setSelectedLabels([]);
  }, [open, prefill]);

  if (!open) return null;

  const toggleLabel = (id: string) => {
    setSelectedLabels((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleAction = (saveAsDraft: boolean) => {
    if (!saveAsDraft && !to.trim() && !subject.trim() && !body.trim()) return;
    onSubmit({
      to,
      cc,
      subject,
      body,
      labels: selectedLabels,
      saveAsDraft,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="New Message"
      onClick={onClose}
    >
      <div
        data-testid="zero-compose-modal"
        className="flex w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-[#141416]"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-zinc-200 px-5 py-3 dark:border-zinc-800">
          <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">New Message</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close composer"
            className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="divide-y divide-zinc-100 px-5 dark:divide-zinc-800/80">
          <label className="flex items-center gap-3 py-2 text-xs">
            <span className="w-14 shrink-0 text-zinc-400">To</span>
            <input
              type="text"
              autoFocus
              value={to}
              onChange={(e) => setTo(e.target.value)}
              placeholder="maya@linearflow.dev"
              className="w-full bg-transparent text-zinc-900 outline-none dark:text-zinc-100"
            />
          </label>
          <label className="flex items-center gap-3 py-2 text-xs">
            <span className="w-14 shrink-0 text-zinc-400">Cc</span>
            <input
              type="text"
              value={cc}
              onChange={(e) => setCc(e.target.value)}
              placeholder="Optional Cc recipients"
              className="w-full bg-transparent text-zinc-900 outline-none dark:text-zinc-100"
            />
          </label>
          <label className="flex items-center gap-3 py-2 text-xs">
            <span className="w-14 shrink-0 text-zinc-400">Subject</span>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subject line"
              className="w-full bg-transparent font-medium text-zinc-900 outline-none dark:text-zinc-100"
            />
          </label>
        </div>

        <div className="px-5 py-3">
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={10}
            placeholder="Write your email..."
            className="w-full resize-none bg-transparent text-sm leading-relaxed text-zinc-900 placeholder:text-zinc-400 outline-none dark:text-zinc-100 dark:placeholder:text-zinc-600"
          />

          <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-zinc-100 pt-2.5 dark:border-zinc-800">
            <span className="text-[11px] text-zinc-400">Labels:</span>
            {labels.map((label) => {
              const active = selectedLabels.includes(label.id);
              return (
                <button
                  key={label.id}
                  type="button"
                  onClick={() => toggleLabel(label.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] transition-colors ${
                    active
                      ? 'border-[#437dfb] bg-[#437dfb]/15 text-[#2563eb] dark:text-[#7ca8ff]'
                      : 'border-zinc-200 text-zinc-500 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900'
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${LABEL_DOT_CLASS[label.color]}`} />
                  {label.name}
                </button>
              );
            })}
          </div>
        </div>

        <footer className="flex items-center justify-between border-t border-zinc-200 bg-zinc-50 px-5 py-3 dark:border-zinc-800 dark:bg-[#111113]">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-500 hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleAction(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Save className="h-3.5 w-3.5" />
              Save Draft
            </button>
            <button
              type="button"
              disabled={!body.trim() && !subject.trim()}
              onClick={() => handleAction(false)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#437dfb] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#316ce9] disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
              Send
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
