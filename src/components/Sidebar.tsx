import React, { useState } from 'react';
import {
  Archive,
  Clock,
  Download,
  FileEdit,
  Inbox,
  Keyboard,
  Moon,
  PenSquare,
  Plus,
  Send,
  Star,
  Sun,
  Trash2,
} from 'lucide-react';
import type {
  LabelColor,
  MailboxCounts,
  MailFolder,
  MailLabel,
  ThemeMode,
} from '../mail/types';
import { LABEL_DOT_CLASS, ZeroMark } from './ZeroMark';

export interface SidebarProps {
  readonly activeFolder: MailFolder;
  readonly activeLabelId: string | null;
  readonly counts: MailboxCounts;
  readonly labels: readonly MailLabel[];
  readonly theme: ThemeMode;
  readonly onSelectFolder: (folder: MailFolder) => void;
  readonly onSelectLabel: (labelId: string) => void;
  readonly onCreateLabel: (name: string, color: LabelColor) => void;
  readonly onOpenCompose: () => void;
  readonly onOpenImportExport: () => void;
  readonly onOpenShortcuts: () => void;
  readonly onToggleTheme: () => void;
}

const LABEL_COLOR_OPTIONS: readonly LabelColor[] = [
  'blue',
  'emerald',
  'amber',
  'violet',
  'rose',
  'sky',
  'orange',
  'zinc',
];

export function Sidebar({
  activeFolder,
  activeLabelId,
  counts,
  labels,
  theme,
  onSelectFolder,
  onSelectLabel,
  onCreateLabel,
  onOpenCompose,
  onOpenImportExport,
  onOpenShortcuts,
  onToggleTheme,
}: SidebarProps) {
  const [addingLabel, setAddingLabel] = useState(false);
  const [newLabelName, setNewLabelName] = useState('');
  const [newLabelColor, setNewLabelColor] = useState<LabelColor>('blue');

  const handleSubmitLabel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabelName.trim()) return;
    onCreateLabel(newLabelName, newLabelColor);
    setNewLabelName('');
    setAddingLabel(false);
  };

  const navItems: Array<{
    id: MailFolder;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    testId: string;
    count: number;
    countTestId?: string;
    highlightCount?: boolean;
  }> = [
    {
      id: 'inbox',
      label: 'Inbox',
      icon: Inbox,
      testId: 'zero-nav-inbox',
      count: counts.inboxUnread,
      countTestId: 'zero-unread-count',
      highlightCount: counts.inboxUnread > 0,
    },
    {
      id: 'starred',
      label: 'Starred',
      icon: Star,
      testId: 'zero-nav-starred',
      count: counts.starred,
    },
    {
      id: 'snoozed',
      label: 'Snoozed',
      icon: Clock,
      testId: 'zero-nav-snoozed',
      count: counts.snoozed,
    },
    {
      id: 'sent',
      label: 'Sent',
      icon: Send,
      testId: 'zero-nav-sent',
      count: counts.sent,
    },
    {
      id: 'drafts',
      label: 'Drafts',
      icon: FileEdit,
      testId: 'zero-nav-drafts',
      count: counts.drafts,
      countTestId: 'zero-drafts-count',
    },
    {
      id: 'archive',
      label: 'Archive',
      icon: Archive,
      testId: 'zero-nav-archive',
      count: counts.archive,
    },
    {
      id: 'trash',
      label: 'Trash',
      icon: Trash2,
      testId: 'zero-nav-trash',
      count: counts.trash,
    },
  ];

  return (
    <aside className="flex h-full w-[224px] shrink-0 flex-col border-r border-zinc-200 bg-[#fafafa] select-none dark:border-zinc-800/80 dark:bg-[#0e0e10]">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-3.5 pt-3.5 pb-2.5">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-950 text-white shadow-xs dark:bg-white dark:text-zinc-950">
            <ZeroMark className="h-4 w-4" />
          </span>
          <div className="leading-tight">
            <span className="text-sm font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
              Zero
            </span>
            <span className="block text-[10px] font-medium text-zinc-500 dark:text-zinc-500">
              alex@zero.local
            </span>
          </div>
        </div>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={onOpenImportExport}
            title="Import / Export .eml & JSON backup"
            aria-label="Import or export mailbox"
            className="rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Primary Compose Action */}
      <div className="px-3 pb-3">
        <button
          type="button"
          data-testid="zero-compose-btn"
          onClick={onOpenCompose}
          className="flex w-full items-center justify-between rounded-lg bg-zinc-900 px-3 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
        >
          <span className="inline-flex items-center gap-2">
            <PenSquare className="h-3.5 w-3.5" />
            Compose
          </span>
          <kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-white/90 dark:bg-zinc-900/15 dark:text-zinc-800">
            C
          </kbd>
        </button>
      </div>

      {/* Scrollable Navigation + Custom Labels */}
      <div className="flex-1 overflow-y-auto px-2 pb-3">
        <nav aria-label="Mailbox folders" className="space-y-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = !activeLabelId && activeFolder === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={item.testId}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onSelectFolder(item.id)}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors ${
                  isActive
                    ? 'bg-zinc-200/80 text-zinc-950 dark:bg-zinc-800/90 dark:text-white'
                    : 'text-zinc-600 hover:bg-zinc-200/50 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/50 dark:hover:text-zinc-200'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? 'text-zinc-900 dark:text-white' : 'text-zinc-400 dark:text-zinc-500'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                <span
                  {...(item.countTestId ? { 'data-testid': item.countTestId } : {})}
                  className={`ml-2 shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[11px] tabular-nums ${
                    item.highlightCount
                      ? 'bg-[#437dfb]/15 font-semibold text-[#2563eb] dark:bg-[#437dfb]/20 dark:text-[#6ea0ff]'
                      : item.count > 0
                        ? 'text-zinc-500 dark:text-zinc-400'
                        : 'text-zinc-400/70 dark:text-zinc-600'
                  }`}
                >
                  {item.count}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Custom Labels Section */}
        <div className="mt-5">
          <div className="mb-1.5 flex items-center justify-between px-2.5">
            <span className="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase dark:text-zinc-500">
              Labels
            </span>
            <button
              type="button"
              onClick={() => setAddingLabel((prev) => !prev)}
              aria-label="Add custom label"
              className="rounded p-0.5 text-zinc-400 transition-colors hover:bg-zinc-200/70 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          {addingLabel && (
            <form
              onSubmit={handleSubmitLabel}
              className="mb-2 rounded-lg border border-zinc-200 bg-white p-2 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <input
                type="text"
                value={newLabelName}
                onChange={(e) => setNewLabelName(e.target.value)}
                placeholder="Label name..."
                autoFocus
                className="w-full rounded border border-zinc-200 bg-transparent px-2 py-1 text-xs text-zinc-900 outline-none focus:border-zinc-400 dark:border-zinc-700 dark:text-zinc-100"
              />
              <div className="mt-2 flex items-center justify-between gap-1">
                <div className="flex items-center gap-1">
                  {LABEL_COLOR_OPTIONS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setNewLabelColor(color)}
                      aria-label={`Label color ${color}`}
                      className={`h-3.5 w-3.5 rounded-full ${LABEL_DOT_CLASS[color]} ${
                        newLabelColor === color
                          ? 'ring-2 ring-zinc-900 ring-offset-1 dark:ring-white dark:ring-offset-zinc-900'
                          : 'opacity-70 hover:opacity-100'
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="submit"
                  className="rounded bg-zinc-900 px-2 py-0.5 text-[11px] font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
                >
                  Add
                </button>
              </div>
            </form>
          )}

          <div className="space-y-0.5">
            {labels.map((label) => {
              const isActive = activeLabelId === label.id;
              const unreadCount = counts.labelUnread[label.id] ?? 0;
              const totalCount = counts.labelTotal[label.id] ?? 0;
              return (
                <button
                  key={label.id}
                  type="button"
                  onClick={() => onSelectLabel(label.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[12.5px] font-medium transition-colors ${
                    isActive
                      ? 'bg-zinc-200/80 text-zinc-950 dark:bg-zinc-800/90 dark:text-white'
                      : 'text-zinc-600 hover:bg-zinc-200/50 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/50 dark:hover:text-zinc-200'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${LABEL_DOT_CLASS[label.color]}`} />
                    <span className="truncate">{label.name}</span>
                  </span>
                  <span className="ml-2 flex items-center gap-1 font-mono text-[11px] tabular-nums">
                    {unreadCount > 0 ? (
                      <span className="font-semibold text-[#2563eb] dark:text-[#6ea0ff]">
                        {unreadCount}
                      </span>
                    ) : totalCount > 0 ? (
                      <span className="text-zinc-400 dark:text-zinc-500">{totalCount}</span>
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Subtle Keyboard Hints Footer */}
      <div className="border-t border-zinc-200 px-3 py-2 dark:border-zinc-800/80">
        <button
          type="button"
          onClick={onOpenShortcuts}
          className="flex w-full items-center justify-between rounded-md px-1.5 py-1 text-[11px] text-zinc-500 transition-colors hover:bg-zinc-200/60 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800/60 dark:hover:text-zinc-200"
        >
          <span className="inline-flex items-center gap-1.5">
            <Keyboard className="h-3.5 w-3.5" />
            Shortcuts
          </span>
          <span className="font-mono text-[10px] text-zinc-400">j/k · e · s · r · ?</span>
        </button>
      </div>
    </aside>
  );
}
