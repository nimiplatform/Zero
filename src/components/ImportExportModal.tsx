import React, { useRef, useState } from 'react';
import { Download, FileText, RotateCcw, Upload, X } from 'lucide-react';
import { SAMPLE_EML_SOURCE } from '../mail/eml';
import type { MailThread } from '../mail/types';

export interface ImportExportModalProps {
  readonly open: boolean;
  readonly selectedThread: MailThread | null;
  readonly onClose: () => void;
  readonly onImportEml: (rawEml: string) => { ok: boolean; message: string };
  readonly onExportSelectedEml: () => void;
  readonly onExportJsonBackup: () => void;
  readonly onImportJsonBackup: (rawJson: string) => { ok: boolean; message: string };
  readonly onResetDemoMailbox: () => void;
}

export function ImportExportModal({
  open,
  selectedThread,
  onClose,
  onImportEml,
  onExportSelectedEml,
  onExportJsonBackup,
  onImportJsonBackup,
  onResetDemoMailbox,
}: ImportExportModalProps) {
  const [emlText, setEmlText] = useState('');
  const [status, setStatus] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const emlFileRef = useRef<HTMLInputElement | null>(null);
  const jsonFileRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const handleImportPastedEml = () => {
    const res = onImportEml(emlText);
    setStatus({ kind: res.ok ? 'success' : 'error', text: res.message });
    if (res.ok) setEmlText('');
  };

  const handleEmlFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    void file.text().then((content) => {
      const res = onImportEml(content);
      setStatus({ kind: res.ok ? 'success' : 'error', text: res.message });
    });
    e.target.value = '';
  };

  const handleJsonFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    void file.text().then((content) => {
      const res = onImportJsonBackup(content);
      setStatus({ kind: res.ok ? 'success' : 'error', text: res.message });
    });
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Import and Export Mailbox"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-[#141416]"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5 dark:border-zinc-800">
          <div>
            <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              Import &amp; Export (.eml / JSON Backup)
            </h2>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Open RFC 5322 email import/export and full local mailbox backups
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import export dialog"
            className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="space-y-5 p-5">
          {status && (
            <div
              className={`rounded-lg border px-3 py-2 text-xs ${
                status.kind === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300'
              }`}
            >
              {status.text}
            </div>
          )}

          {/* RFC 5322 .eml Import */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                Import RFC 5322 .eml Message
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEmlText(SAMPLE_EML_SOURCE)}
                  className="text-[11px] font-medium text-[#2563eb] hover:underline dark:text-[#7ca8ff]"
                >
                  Load Sample .eml
                </button>
                <button
                  type="button"
                  onClick={() => emlFileRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <Upload className="h-3 w-3" />
                  Upload .eml
                </button>
                <input
                  ref={emlFileRef}
                  type="file"
                  accept=".eml,message/rfc822,text/plain"
                  onChange={handleEmlFileChange}
                  className="hidden"
                />
              </div>
            </div>

            <textarea
              value={emlText}
              onChange={(e) => setEmlText(e.target.value)}
              rows={5}
              placeholder="Paste raw RFC 5322 .eml headers + body (From, To, Subject, Date, Message-ID...)"
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-[11px] text-zinc-800 outline-none focus:border-zinc-400 dark:border-zinc-800 dark:bg-[#0e0e10] dark:text-zinc-200"
            />
            <div className="flex justify-end">
              <button
                type="button"
                disabled={!emlText.trim()}
                onClick={handleImportPastedEml}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-950"
              >
                <FileText className="h-3.5 w-3.5" />
                Import .eml into Inbox
              </button>
            </div>
          </section>

          {/* Export & JSON Backup */}
          <section className="grid grid-cols-1 gap-2.5 border-t border-zinc-200 pt-4 sm:grid-cols-2 dark:border-zinc-800">
            <button
              type="button"
              disabled={!selectedThread}
              onClick={() => {
                onExportSelectedEml();
                setStatus({ kind: 'success', text: 'Exported selected thread as .eml.' });
              }}
              className="flex items-center justify-center gap-2 rounded-xl border border-zinc-200 px-3 py-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-900"
            >
              <Download className="h-3.5 w-3.5" />
              Export Selected Thread (.eml)
            </button>

            <button
              type="button"
              onClick={() => {
                onExportJsonBackup();
                setStatus({ kind: 'success', text: 'Downloaded JSON mailbox backup.' });
              }}
              className="flex items-center justify-center gap-2 rounded-xl border border-zinc-200 px-3 py-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-900"
            >
              <Download className="h-3.5 w-3.5" />
              Backup Full Mailbox (JSON)
            </button>

            <button
              type="button"
              onClick={() => jsonFileRef.current?.click()}
              className="flex items-center justify-center gap-2 rounded-xl border border-zinc-200 px-3 py-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-900"
            >
              <Upload className="h-3.5 w-3.5" />
              Restore from JSON Backup
            </button>
            <input
              ref={jsonFileRef}
              type="file"
              accept=".json,application/json"
              onChange={handleJsonFileChange}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => {
                onResetDemoMailbox();
                setStatus({
                  kind: 'success',
                  text: 'Restored 12 starter threads and default labels.',
                });
              }}
              className="flex items-center justify-center gap-2 rounded-xl border border-zinc-200 px-3 py-2.5 text-xs font-semibold text-zinc-500 hover:bg-zinc-50 hover:text-zinc-800 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-200"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Demo Mailbox
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
