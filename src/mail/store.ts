import { inferCategoryFromEml, parseAddressList, parseEml, parseMailAddress } from './eml';
import type {
  InboxCategory,
  InboxCategoryFilter,
  LabelColor,
  MailboxCounts,
  MailDraft,
  MailFolder,
  MailLabel,
  MailMessage,
  MailState,
  MailThread,
  StoredThreadFolder,
} from './types';
import { CURRENT_USER } from './types';

function makeSnippet(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, 140);
}

export function slugifyLabelId(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
}

export function threadHasSentMessage(thread: MailThread): boolean {
  if (thread.folder === 'trash') return false;
  if (thread.folder === 'sent') return true;
  return thread.messages.some(
    (msg) =>
      msg.isOutgoing || msg.from.email.toLowerCase() === CURRENT_USER.email.toLowerCase(),
  );
}

export function threadHasDraft(thread: MailThread): boolean {
  if (thread.folder === 'trash') return false;
  return Boolean(thread.draft) || thread.folder === 'drafts';
}

export function getThreadPrimarySender(thread: MailThread): { name: string; email: string } {
  // Prefer the latest non-outgoing sender in inbox/archive views; fall back to latest message or draft recipient.
  const latestNonSelf = [...thread.messages]
    .reverse()
    .find(
      (msg) =>
        !msg.isOutgoing && msg.from.email.toLowerCase() !== CURRENT_USER.email.toLowerCase(),
    );
  if (latestNonSelf) return latestNonSelf.from;

  const latest = thread.messages[thread.messages.length - 1];
  if (latest) return latest.from;

  if (thread.draft && thread.draft.to.length > 0) {
    return parseMailAddress(thread.draft.to[0]);
  }
  return CURRENT_USER;
}

export function computeMailboxCounts(state: MailState): MailboxCounts {
  let inboxTotal = 0;
  let inboxUnread = 0;
  let priorityUnread = 0;
  let updatesUnread = 0;
  let newslettersUnread = 0;
  let starred = 0;
  let snoozed = 0;
  let sent = 0;
  let drafts = 0;
  let archive = 0;
  let trash = 0;

  const labelUnread: Record<string, number> = {};
  const labelTotal: Record<string, number> = {};
  for (const label of state.labels) {
    labelUnread[label.id] = 0;
    labelTotal[label.id] = 0;
  }

  for (const thread of state.threads) {
    if (thread.folder === 'inbox') {
      inboxTotal += 1;
      if (thread.unread) {
        inboxUnread += 1;
        if (thread.category === 'priority') priorityUnread += 1;
        else if (thread.category === 'updates') updatesUnread += 1;
        else if (thread.category === 'newsletters') newslettersUnread += 1;
      }
    } else if (thread.folder === 'snoozed') {
      snoozed += 1;
    } else if (thread.folder === 'archive') {
      archive += 1;
    } else if (thread.folder === 'trash') {
      trash += 1;
    }

    if (thread.folder !== 'trash') {
      if (thread.starred) starred += 1;
      if (threadHasSentMessage(thread)) sent += 1;
      if (threadHasDraft(thread)) drafts += 1;

      for (const labelId of thread.labels) {
        labelTotal[labelId] = (labelTotal[labelId] ?? 0) + 1;
        if (thread.unread) {
          labelUnread[labelId] = (labelUnread[labelId] ?? 0) + 1;
        }
      }
    }
  }

  return {
    inboxTotal,
    inboxUnread,
    priorityUnread,
    updatesUnread,
    newslettersUnread,
    starred,
    snoozed,
    sent,
    drafts,
    archive,
    trash,
    labelUnread,
    labelTotal,
  };
}

export interface ThreadFilterCriteria {
  readonly folder: MailFolder;
  readonly categoryFilter?: InboxCategoryFilter;
  readonly activeLabelId?: string | null;
  readonly unreadOnly?: boolean;
  readonly searchQuery?: string;
}

export function matchesThreadQuery(thread: MailThread, rawQuery: string): boolean {
  const needle = rawQuery.trim().toLowerCase();
  if (!needle) return true;

  const terms = needle.split(/\s+/).filter(Boolean);
  const haystackParts: string[] = [
    thread.subject,
    thread.snippet,
    thread.category,
    thread.labels.join(' '),
  ];

  if (thread.draft) {
    haystackParts.push(
      thread.draft.subject,
      thread.draft.body,
      thread.draft.to.join(' '),
      (thread.draft.cc ?? []).join(' '),
    );
  }

  for (const msg of thread.messages) {
    haystackParts.push(
      msg.from.name,
      msg.from.email,
      msg.subject,
      msg.body,
      msg.to.map((addr) => `${addr.name} ${addr.email}`).join(' '),
      (msg.cc ?? []).map((addr) => `${addr.name} ${addr.email}`).join(' '),
    );
  }

  const haystack = haystackParts.join(' ').toLowerCase();
  return terms.every((term) => haystack.includes(term));
}

export function filterThreads(
  state: MailState,
  criteria: ThreadFilterCriteria,
): MailThread[] {
  const {
    folder,
    categoryFilter = 'all',
    activeLabelId = null,
    unreadOnly = false,
    searchQuery = '',
  } = criteria;

  const filtered = state.threads.filter((thread) => {
    if (activeLabelId) {
      if (thread.folder === 'trash') return false;
      if (!thread.labels.includes(activeLabelId)) return false;
    } else {
      switch (folder) {
        case 'inbox':
          if (thread.folder !== 'inbox') return false;
          if (categoryFilter !== 'all' && thread.category !== categoryFilter) return false;
          break;
        case 'starred':
          if (thread.folder === 'trash' || !thread.starred) return false;
          break;
        case 'snoozed':
          if (thread.folder !== 'snoozed') return false;
          break;
        case 'sent':
          if (!threadHasSentMessage(thread)) return false;
          break;
        case 'drafts':
          if (!threadHasDraft(thread)) return false;
          break;
        case 'archive':
          if (thread.folder !== 'archive') return false;
          break;
        case 'trash':
          if (thread.folder !== 'trash') return false;
          break;
      }
    }

    if (unreadOnly && !thread.unread) return false;
    if (searchQuery && !matchesThreadQuery(thread, searchQuery)) return false;
    return true;
  });

  return filtered.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function updateThreadById(
  state: MailState,
  threadId: string,
  updater: (thread: MailThread) => MailThread,
): MailState {
  let changed = false;
  const threads = state.threads.map((t) => {
    if (t.id !== threadId) return t;
    changed = true;
    return updater(t);
  });
  return changed ? { ...state, threads } : state;
}

export function markThreadRead(
  state: MailState,
  threadId: string,
  unread: boolean,
): MailState {
  return updateThreadById(state, threadId, (thread) =>
    thread.unread === unread ? thread : { ...thread, unread },
  );
}

export function toggleThreadStar(state: MailState, threadId: string): MailState {
  return updateThreadById(state, threadId, (thread) => ({
    ...thread,
    starred: !thread.starred,
  }));
}

export function archiveThread(state: MailState, threadId: string): MailState {
  return updateThreadById(state, threadId, (thread) => ({
    ...thread,
    previousFolder: thread.folder,
    folder: 'archive',
    unread: false,
    snoozedUntil: undefined,
  }));
}

export function moveThreadToInbox(state: MailState, threadId: string): MailState {
  return updateThreadById(state, threadId, (thread) => ({
    ...thread,
    folder: 'inbox',
    snoozedUntil: undefined,
  }));
}

export function snoozeThread(
  state: MailState,
  threadId: string,
  wakeAtIso: string,
): MailState {
  return updateThreadById(state, threadId, (thread) => ({
    ...thread,
    previousFolder: thread.folder === 'snoozed' ? thread.previousFolder ?? 'inbox' : thread.folder,
    folder: 'snoozed',
    snoozedUntil: wakeAtIso,
  }));
}

export function unsnoozeThread(state: MailState, threadId: string): MailState {
  return updateThreadById(state, threadId, (thread) => ({
    ...thread,
    folder: 'inbox',
    unread: true,
    snoozedUntil: undefined,
    updatedAt: new Date().toISOString(),
  }));
}

export function trashThread(state: MailState, threadId: string): MailState {
  return updateThreadById(state, threadId, (thread) => ({
    ...thread,
    previousFolder: thread.folder === 'trash' ? thread.previousFolder ?? 'inbox' : thread.folder,
    folder: 'trash',
    snoozedUntil: undefined,
  }));
}

export function restoreThreadFromTrash(state: MailState, threadId: string): MailState {
  return updateThreadById(state, threadId, (thread) => {
    const fallback: StoredThreadFolder =
      thread.previousFolder && thread.previousFolder !== 'trash'
        ? thread.previousFolder
        : thread.draft && thread.messages.length === 0
          ? 'drafts'
          : 'inbox';
    return {
      ...thread,
      folder: fallback,
      previousFolder: undefined,
    };
  });
}

export function deleteThreadPermanently(state: MailState, threadId: string): MailState {
  return {
    ...state,
    threads: state.threads.filter((t) => t.id !== threadId),
  };
}

export function toggleThreadLabel(
  state: MailState,
  threadId: string,
  labelId: string,
): MailState {
  const normalized = labelId.trim().toLowerCase();
  if (!normalized) return state;
  return updateThreadById(state, threadId, (thread) => {
    const exists = thread.labels.includes(normalized);
    const labels = exists
      ? thread.labels.filter((id) => id !== normalized)
      : [...thread.labels, normalized];
    return { ...thread, labels };
  });
}

export function createCustomLabel(
  state: MailState,
  name: string,
  color: LabelColor,
): { readonly state: MailState; readonly label: MailLabel | null } {
  const cleaned = name.trim();
  const id = slugifyLabelId(cleaned);
  if (!cleaned || !id) {
    return { state, label: null };
  }
  const existing = state.labels.find((l) => l.id === id);
  if (existing) {
    return { state, label: existing };
  }
  const label: MailLabel = { id, name: cleaned.slice(0, 28), color };
  return {
    state: {
      ...state,
      labels: [...state.labels, label],
    },
    label,
  };
}

export function applySuggestedLabelsToThreads(
  state: MailState,
  suggestions: readonly { readonly threadId: string; readonly labels: readonly string[] }[],
): MailState {
  const palette: readonly LabelColor[] = [
    'blue',
    'emerald',
    'amber',
    'violet',
    'rose',
    'sky',
    'orange',
  ];

  let nextLabels = [...state.labels];
  const labelIdByKey = new Map<string, string>();
  for (const label of nextLabels) {
    labelIdByKey.set(label.id.toLowerCase(), label.id);
    labelIdByKey.set(label.name.toLowerCase(), label.id);
  }

  const additionsByThread = new Map<string, Set<string>>();

  for (const entry of suggestions) {
    const targetSet = additionsByThread.get(entry.threadId) ?? new Set<string>();
    for (const rawName of entry.labels) {
      const cleaned = rawName.trim();
      if (!cleaned) continue;
      const slug = slugifyLabelId(cleaned);
      if (!slug) continue;
      let resolvedId =
        labelIdByKey.get(cleaned.toLowerCase()) ?? labelIdByKey.get(slug);
      if (!resolvedId) {
        const displayName = cleaned
          .split(/[-_\s]+/)
          .filter(Boolean)
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(' ')
          .slice(0, 28);
        const created: MailLabel = {
          id: slug,
          name: displayName || cleaned,
          color: palette[nextLabels.length % palette.length],
        };
        nextLabels.push(created);
        labelIdByKey.set(created.id, created.id);
        labelIdByKey.set(created.name.toLowerCase(), created.id);
        resolvedId = created.id;
      }
      targetSet.add(resolvedId);
    }
    if (targetSet.size > 0) {
      additionsByThread.set(entry.threadId, targetSet);
    }
  }

  if (additionsByThread.size === 0) return state;

  const threads = state.threads.map((thread) => {
    const toAdd = additionsByThread.get(thread.id);
    if (!toAdd || toAdd.size === 0) return thread;
    const merged = [...new Set([...thread.labels, ...toAdd])];
    return { ...thread, labels: merged };
  });

  return {
    ...state,
    labels: nextLabels,
    threads,
  };
}

export function saveThreadDraft(
  state: MailState,
  threadId: string,
  draftInput: {
    readonly mode: MailDraft['mode'];
    readonly to: readonly string[];
    readonly cc?: readonly string[];
    readonly subject: string;
    readonly body: string;
  },
): MailState {
  const now = new Date().toISOString();
  return updateThreadById(state, threadId, (thread) => {
    const draft: MailDraft = {
      id: thread.draft?.id ?? `draft-${Date.now()}`,
      mode: draftInput.mode,
      to: draftInput.to.filter((addr) => addr.trim().length > 0),
      ...(draftInput.cc && draftInput.cc.length > 0 ? { cc: [...draftInput.cc] } : {}),
      subject: draftInput.subject.trim() || thread.subject,
      body: draftInput.body,
      updatedAt: now,
    };
    return {
      ...thread,
      draft,
      ...(thread.messages.length === 0
        ? {
            subject: draft.subject,
            snippet: makeSnippet(`Draft: ${draft.body}`),
            updatedAt: now,
          }
        : {}),
    };
  });
}

export function discardThreadDraft(state: MailState, threadId: string): MailState {
  const target = state.threads.find((t) => t.id === threadId);
  if (!target) return state;
  if (target.folder === 'drafts' && target.messages.length === 0) {
    return {
      ...state,
      threads: state.threads.filter((t) => t.id !== threadId),
    };
  }
  return updateThreadById(state, threadId, (thread) => ({
    ...thread,
    draft: undefined,
  }));
}

export function sendReplyOnThread(
  state: MailState,
  threadId: string,
  input: {
    readonly to: readonly string[];
    readonly cc?: readonly string[];
    readonly subject?: string;
    readonly body: string;
  },
): MailState {
  const trimmedBody = input.body.trim();
  if (!trimmedBody) return state;
  const now = new Date().toISOString();

  return updateThreadById(state, threadId, (thread) => {
    const latest = thread.messages[thread.messages.length - 1];
    const toAddresses = input.to
      .flatMap((entry) => parseAddressList(entry))
      .filter((a) => a.email.length > 0);
    const ccAddresses = (input.cc ?? [])
      .flatMap((entry) => parseAddressList(entry))
      .filter((a) => a.email.length > 0);

    const subject =
      input.subject?.trim() ||
      (thread.subject.toLowerCase().startsWith('re:')
        ? thread.subject
        : `Re: ${thread.subject}`);

    const outgoing: MailMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      messageId: `<zero-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@zero.local>`,
      ...(latest ? { inReplyTo: latest.messageId } : {}),
      from: CURRENT_USER,
      to: toAddresses.length > 0 ? toAddresses : [getThreadPrimarySender(thread)],
      ...(ccAddresses.length > 0 ? { cc: ccAddresses } : {}),
      subject,
      date: now,
      body: trimmedBody,
      isOutgoing: true,
    };

    const nextFolder: StoredThreadFolder =
      thread.folder === 'drafts' ? 'sent' : thread.folder;

    return {
      ...thread,
      folder: nextFolder,
      subject: thread.messages.length === 0 ? subject : thread.subject,
      unread: false,
      draft: undefined,
      messages: [...thread.messages, outgoing],
      snippet: makeSnippet(trimmedBody),
      updatedAt: now,
    };
  });
}

export function composeNewThread(
  state: MailState,
  input: {
    readonly to: string;
    readonly cc?: string;
    readonly subject: string;
    readonly body: string;
    readonly labels?: readonly string[];
    readonly category?: InboxCategory;
    readonly saveAsDraft?: boolean;
  },
): { readonly state: MailState; readonly threadId: string } {
  const now = new Date().toISOString();
  const threadId = `thr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const subject = input.subject.trim() || '(No Subject)';
  const toList = parseAddressList(input.to);
  const ccList = parseAddressList(input.cc);
  const labels = [...new Set((input.labels ?? []).map((l) => l.trim().toLowerCase()).filter(Boolean))];

  if (input.saveAsDraft) {
    const draftThread: MailThread = {
      id: threadId,
      subject,
      folder: 'drafts',
      category: input.category ?? 'priority',
      unread: false,
      starred: false,
      labels,
      messages: [],
      draft: {
        id: `draft-${Date.now()}`,
        mode: 'new',
        to: toList.map((a) => a.email),
        ...(ccList.length > 0 ? { cc: ccList.map((a) => a.email) } : {}),
        subject,
        body: input.body,
        updatedAt: now,
      },
      snippet: makeSnippet(`Draft: ${input.body || subject}`),
      updatedAt: now,
    };

    return {
      threadId,
      state: {
        ...state,
        threads: [draftThread, ...state.threads],
      },
    };
  }

  const outgoing: MailMessage = {
    id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    messageId: `<zero-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@zero.local>`,
    from: CURRENT_USER,
    to: toList.length > 0 ? toList : [{ name: 'Recipient', email: 'recipient@example.com' }],
    ...(ccList.length > 0 ? { cc: ccList } : {}),
    subject,
    date: now,
    body: input.body.trim(),
    isOutgoing: true,
  };

  const sentThread: MailThread = {
    id: threadId,
    subject,
    folder: 'sent',
    category: input.category ?? 'priority',
    unread: false,
    starred: false,
    labels,
    messages: [outgoing],
    snippet: makeSnippet(outgoing.body || subject),
    updatedAt: now,
  };

  return {
    threadId,
    state: {
      ...state,
      threads: [sentThread, ...state.threads],
    },
  };
}

export function importEmlIntoState(
  state: MailState,
  rawEml: string,
): { readonly state: MailState; readonly threadId: string; readonly mergedIntoExisting: boolean } {
  const parsed = parseEml(rawEml);
  const newMessage: MailMessage = {
    id: `msg-eml-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    messageId: parsed.messageId,
    ...(parsed.inReplyTo ? { inReplyTo: parsed.inReplyTo } : {}),
    from: parsed.from,
    to: parsed.to,
    ...(parsed.cc.length > 0 ? { cc: parsed.cc } : {}),
    subject: parsed.subject,
    date: parsed.date,
    body: parsed.body,
    isOutgoing: parsed.from.email.toLowerCase() === CURRENT_USER.email.toLowerCase(),
  };

  // Match existing thread by In-Reply-To / References messageId
  const refSet = new Set<string>([
    ...(parsed.inReplyTo ? [parsed.inReplyTo] : []),
    ...parsed.references,
  ]);

  if (refSet.size > 0) {
    const existing = state.threads.find((t) =>
      t.messages.some((m) => refSet.has(m.messageId)),
    );
    if (existing) {
      const alreadyExists = existing.messages.some(
        (m) => m.messageId === newMessage.messageId,
      );
      if (alreadyExists) {
        return { state, threadId: existing.id, mergedIntoExisting: true };
      }
      const nextMessages = [...existing.messages, newMessage].sort((a, b) =>
        a.date.localeCompare(b.date),
      );
      const nextState = updateThreadById(state, existing.id, (thread) => ({
        ...thread,
        folder: thread.folder === 'archive' ? 'inbox' : thread.folder,
        unread: true,
        messages: nextMessages,
        snippet: makeSnippet(newMessage.body || newMessage.subject),
        updatedAt:
          newMessage.date > thread.updatedAt ? newMessage.date : thread.updatedAt,
      }));
      return { state: nextState, threadId: existing.id, mergedIntoExisting: true };
    }
  }

  const category = inferCategoryFromEml(parsed);
  const autoLabels: string[] = [];
  if (category === 'newsletters') autoLabels.push('newsletter');
  else if (category === 'updates') autoLabels.push('receipts');
  else autoLabels.push('work');

  const threadId = `thr-eml-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const created: MailThread = {
    id: threadId,
    subject: parsed.subject,
    folder: 'inbox',
    category,
    unread: true,
    starred: false,
    labels: autoLabels,
    messages: [newMessage],
    snippet: makeSnippet(newMessage.body || newMessage.subject),
    updatedAt: parsed.date,
  };

  return {
    threadId,
    mergedIntoExisting: false,
    state: {
      ...state,
      threads: [created, ...state.threads],
    },
  };
}
