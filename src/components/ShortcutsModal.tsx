import React from 'react';
import { X } from 'lucide-react';

const SHORTCUTS: readonly { readonly key: string; readonly description: string }[] = [
  { key: 'j', description: 'Select next thread' },
  { key: 'k', description: 'Select previous thread' },
  { key: 'e', description: 'Archive selected thread' },
  { key: 's', description: 'Star / unstar selected thread' },
  { key: 'r', description: 'Reply to selected thread' },
  { key: 'c', description: 'Compose a new email' },
  { key: 'u', description: 'Toggle read / unread' },
  { key: '/', description: 'Focus instant search' },
  { key: '?', description: 'Toggle keyboard shortcuts' },
  { key: 'Esc', description: 'Close open modal or drawer' },
];

export function ShortcutsModal({
  open,
  onClose,
}: {
  readonly open: boolean;
  readonly onClose: () => void;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard Shortcuts"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-[#141416]"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-zinc-200 px-5 py-3 dark:border-zinc-800">
          <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
            Keyboard Shortcuts
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts"
            className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="divide-y divide-zinc-100 px-5 py-2 dark:divide-zinc-800/70">
          {SHORTCUTS.map((item) => (
            <div key={item.key} className="flex items-center justify-between py-2 text-xs">
              <span className="text-zinc-600 dark:text-zinc-300">{item.description}</span>
              <kbd className="zero-kbd text-zinc-800 dark:text-zinc-200">{item.key}</kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
