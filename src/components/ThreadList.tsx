import React from 'react';
import {
  Archive,
  Clock,
  Mail,
  MailOpen,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { getThreadPrimarySender } from '../mail/store';
import type {
  InboxCategoryFilter,
  MailboxCounts,
  MailFolder,
  MailLabel,
  MailThread,
} from '../mail/types';
import {
  formatShortTimestamp,
  getAvatarColor,
  getInitials,
  LABEL_CHIP_CLASS,
} from './ZeroMark';

export interface ThreadListProps {
  readonly activeFolder: MailFolder;
  readonly activeLabel: MailLabel | null;
  readonly categoryFilter: InboxCategoryFilter;
  readonly unreadOnly: boolean;
  readonly searchQuery: string;
  readonly searchInputRef: React.RefObject<HTMLInputElement | null>;
  readonly threads: readonly MailThread[];
  readonly selectedThreadId: string | null;
  readonly labelsById: ReadonlyMap<string, MailLabel>;
  readonly counts: MailboxCounts;
  readonly onChangeCategory: (category: InboxCategoryFilter) => void;
  readonly onToggleUnreadOnly: () => void;
  readonly onChangeSearch: (query: string) => void;
  readonly onSelectThread: (threadId: string) => void;
  readonly onToggleStar: (threadId: string) => void;
  readonly onArchiveThread: (threadId: string) => void;
  readonly onToggleRead: (threadId: string, unread: boolean) => void;
  readonly onTrashThread: (threadId: string) => void;
}

const FOLDER_TITLES: Readonly<Record<MailFolder, string>> = {
  inbox: 'Inbox',
  starred: 'Starred',
  snoozed: 'Snoozed',
  sent: 'Sent',
  drafts: 'Drafts',
  archive: 'Archive',
  trash: 'Trash',
};

export function ThreadList({
  activeFolder,
  activeLabel,
  categoryFilter,
  unreadOnly,
  searchQuery,
  searchInputRef,
  threads,
  selectedThreadId,
  labelsById,
  counts,
  onChangeCategory,
  onToggleUnreadOnly,
  onChangeSearch,
  onSelectThread,
  onToggleStar,
  onArchiveThread,
  onToggleRead,
  onTrashThread,
}: ThreadListProps) {
  const showInboxCategories = !activeLabel && activeFolder === 'inbox';
  const heading = activeLabel ? activeLabel.name : FOLDER_TITLES[activeFolder];

  const categories: Array<{ id: InboxCategoryFilter; label: string; unread: number }> = [
    { id: 'all', label: 'All', unread: counts.inboxUnread },
    { id: 'priority', label: 'Priority', unread: counts.priorityUnread },
    { id: 'updates', label: 'Updates', unread: counts.updatesUnread },
    { id: 'newsletters', label: 'Newsletters', unread: counts.newslettersUnread },
  ];

  return (
    <section
      aria-label="Email thread list"
      className="flex h-full w-[356px] shrink-0 flex-col border-r border-zinc-200 bg-white dark:border-zinc-800/80 dark:bg-[#141416]"
    >
      {/* Pane Header & Search */}
      <div className="shrink-0 border-b border-zinc-200 px-3.5 pt-3 pb-2.5 dark:border-zinc-800/80">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2 min-w-0">
            <h1 className="truncate text-[15px] font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
              {heading}
            </h1>
            <span className="font-mono text-[11px] text-zinc-400 tabular-nums dark:text-zinc-500">
              {threads.length}
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleUnreadOnly}
            aria-pressed={unreadOnly}
            className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
              unreadOnly
                ? 'bg-[#437dfb]/15 text-[#2563eb] dark:bg-[#437dfb]/25 dark:text-[#7ca8ff]'
                : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            Unread
          </button>
        </div>

        {/* Instant Search Input */}
        <div className="relative mt-2.5">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            ref={searchInputRef}
            type="text"
            data-testid="zero-search-input"
            value={searchQuery}
            onChange={(e) => onChangeSearch(e.target.value)}
            placeholder="Search mail, people, labels..."
            aria-label="Search emails"
            className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-1.5 pr-7 pl-8 text-xs text-zinc-900 placeholder:text-zinc-400 outline-none transition-colors focus:border-zinc-400 focus:bg-white dark:border-zinc-800 dark:bg-[#1a1a1e] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-zinc-600"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onChangeSearch('')}
              aria-label="Clear search"
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
            >
              <X className="h-3 w-3" />
            </button>
          ) : (
            <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 font-mono text-[10px] text-zinc-400 dark:text-zinc-600">
              /
            </span>
          )}
        </div>

        {/* Inbox Category Segmented Control: Priority / Updates / Newsletters */}
        {showInboxCategories && (
          <div
            role="tablist"
            aria-label="Inbox categories"
            className="mt-2.5 grid grid-cols-4 gap-1 rounded-lg bg-zinc-100 p-0.5 dark:bg-[#1b1b1f]"
          >
            {categories.map((cat) => {
              const active = categoryFilter === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onChangeCategory(cat.id)}
                  className={`flex items-center justify-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? 'bg-white text-zinc-950 shadow-2xs dark:bg-zinc-800 dark:text-white'
                      : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                  }`}
                >
                  <span className="truncate">{cat.label}</span>
                  {cat.id !== 'all' && cat.unread > 0 && (
                    <span className="font-mono text-[10px] text-[#2563eb] dark:text-[#6ea0ff]">
                      {cat.unread}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Scrollable Thread Rows */}
      <div className="flex-1 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/60">
        {threads.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-100 text-zinc-400 dark:bg-zinc-800/80 dark:text-zinc-500">
              <MailOpen className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              {searchQuery ? 'No matching threads' : 'Nothing here'}
            </p>
            <p className="mt-1 text-xs text-zinc-400 dark:text-zinc-500">
              {searchQuery
                ? 'Try another sender name, subject keyword, or label.'
                : 'You are completely caught up in this view.'}
            </p>
          </div>
        ) : (
          threads.map((thread) => {
            const isSelected = thread.id === selectedThreadId;
            const sender = getThreadPrimarySender(thread);
            const avatarTone = getAvatarColor(sender.email || sender.name);

            return (
              <div
                key={thread.id}
                role="button"
                tabIndex={0}
                data-testid="zero-thread-row"
                data-thread-id={thread.id}
                data-selected={isSelected ? 'true' : 'false'}
                data-unread={thread.unread ? 'true' : 'false'}
                onClick={() => onSelectThread(thread.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectThread(thread.id);
                  }
                }}
                className={`group relative flex cursor-pointer items-start gap-2.5 px-3.5 py-2.5 transition-colors outline-none ${
                  isSelected
                    ? 'bg-zinc-100/95 dark:bg-[#1e1f24]'
                    : 'hover:bg-zinc-50 dark:hover:bg-[#19191d]'
                }`}
              >
                {/* Left selection indicator bar */}
                {isSelected && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-1 left-0 w-[2.5px] rounded-r bg-[#437dfb]"
                  />
                )}

                {/* Unread dot + Sender Avatar */}
                <div className="relative mt-0.5 shrink-0">
                  <div
                    className={`flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-semibold ${avatarTone}`}
                  >
                    {getInitials(sender.name)}
                  </div>
                  {thread.unread && (
                    <span
                      aria-label="Unread"
                      className="absolute -top-0.5 -left-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#437dfb] dark:border-[#141416]"
                    />
                  )}
                </div>

                {/* Thread Content */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`truncate text-[13px] ${
                          thread.unread
                            ? 'font-semibold text-zinc-950 dark:text-white'
                            : 'font-medium text-zinc-700 dark:text-zinc-300'
                        }`}
                      >
                        {thread.messages.length === 0 && thread.draft
                          ? `To: ${thread.draft.to[0] || '(Draft)'}`
                          : sender.name}
                      </span>
                      {thread.messages.length > 1 && (
                        <span className="shrink-0 rounded bg-zinc-200/80 px-1 py-px font-mono text-[10px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                          {thread.messages.length}
                        </span>
                      )}
                      {thread.draft && (
                        <span className="shrink-0 rounded bg-amber-500/15 px-1.5 py-px text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                          Draft
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <span className="font-mono text-[11px] text-zinc-400 tabular-nums group-hover:hidden dark:text-zinc-500">
                        {formatShortTimestamp(thread.updatedAt)}
                      </span>
                      {/* Hover quick triage controls */}
                      <div className="hidden items-center gap-0.5 group-hover:flex">
                        {thread.folder !== 'archive' && (
                          <button
                            type="button"
                            title="Archive (e)"
                            aria-label={`Archive ${thread.subject}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onArchiveThread(thread.id);
                            }}
                            className="rounded p-1 text-zinc-400 hover:bg-zinc-200/80 hover:text-zinc-800 dark:hover:bg-zinc-700 dark:hover:text-zinc-100"
                          >
                            <Archive className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          title={thread.unread ? 'Mark read (u)' : 'Mark unread (u)'}
                          aria-label={thread.unread ? 'Mark read' : 'Mark unread'}
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleRead(thread.id, !thread.unread);
                          }}
                          className="rounded p-1 text-zinc-400 hover:bg-zinc-200/80 hover:text-zinc-800 dark:hover:bg-zinc-700 dark:hover:text-zinc-100"
                        >
                          {thread.unread ? (
                            <MailOpen className="h-3.5 w-3.5" />
                          ) : (
                            <Mail className="h-3.5 w-3.5" />
                          )}
                        </button>
                        {thread.folder !== 'trash' && (
                          <button
                            type="button"
                            title="Move to trash"
                            aria-label={`Trash ${thread.subject}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onTrashThread(thread.id);
                            }}
                            className="rounded p-1 text-zinc-400 hover:bg-zinc-200/80 hover:text-rose-600 dark:hover:bg-zinc-700 dark:hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Subject + Star */}
                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    <p
                      className={`truncate text-[12.5px] ${
                        thread.unread
                          ? 'font-medium text-zinc-900 dark:text-zinc-100'
                          : 'text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      {thread.subject}
                    </p>
                    <button
                      type="button"
                      aria-label={thread.starred ? 'Unstar thread' : 'Star thread'}
                      aria-pressed={thread.starred}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleStar(thread.id);
                      }}
                      className={`shrink-0 rounded p-0.5 transition-colors ${
                        thread.starred
                          ? 'text-amber-500'
                          : 'text-zinc-300 opacity-0 group-hover:opacity-100 hover:text-amber-400 dark:text-zinc-600'
                      }`}
                    >
                      <Star
                        className={`h-3.5 w-3.5 ${thread.starred ? 'fill-amber-400' : ''}`}
                      />
                    </button>
                  </div>

                  {/* Snippet */}
                  <p className="mt-0.5 line-clamp-1 text-[11.5px] leading-snug text-zinc-500 dark:text-zinc-500">
                    {thread.snippet}
                  </p>

                  {/* Labels & Snooze badge */}
                  {(thread.labels.length > 0 || thread.snoozedUntil) && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1">
                      {thread.snoozedUntil && (
                        <span className="inline-flex items-center gap-1 rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-px text-[10px] font-medium text-amber-700 dark:text-amber-300">
                          <Clock className="h-2.5 w-2.5" />
                          {formatShortTimestamp(thread.snoozedUntil)}
                        </span>
                      )}
                      {thread.labels.slice(0, 3).map((labelId) => {
                        const label = labelsById.get(labelId);
                        if (!label) return null;
                        return (
                          <span
                            key={label.id}
                            className={`inline-flex items-center rounded border px-1.5 py-px text-[10px] font-medium ${LABEL_CHIP_CLASS[label.color]}`}
                          >
                            {label.name}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
