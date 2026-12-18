import {
  getNimiShell,
  waitForNimiShell,
  type NimiAppScope,
  type NimiShellElement,
} from '@nimiplatform/app-shell';
import type {
  NimiAppIntegrationProvider,
  NimiIntegrationProviderOperation,
} from '@nimiplatform/sdk/app';
import { loadMailState } from '../mail/storage';
import {
  getThreadPrimarySender,
  matchesThreadQuery,
  slugifyLabelId,
  threadHasDraft,
  threadHasSentMessage,
} from '../mail/store';
import type { InboxCategory, MailFolder, MailState, MailThread } from '../mail/types';

export const ZERO_MAIL_INTEGRATION_ID = 'io.github.nimiplatform.zero.mail.v1';
export const ZERO_MAIL_DISPLAY_NAME = 'Zero · Unified Mail';
export const ZERO_MAIL_LIST_UNREAD_OP = 'mail.list_unread';
export const ZERO_MAIL_SEARCH_THREADS_OP = 'mail.search_threads';

export interface ListUnreadInput {
  readonly category?: InboxCategory;
  readonly label?: string;
  readonly starredOnly?: boolean;
  readonly limit?: number;
}

export interface SearchThreadsInput {
  readonly query?: string;
  readonly folder?: MailFolder | 'all';
  readonly category?: InboxCategory;
  readonly label?: string;
  readonly unreadOnly?: boolean;
  readonly starredOnly?: boolean;
  readonly includeTrash?: boolean;
  readonly limit?: number;
}

export interface ExportedThreadSummary {
  readonly id: string;
  readonly subject: string;
  readonly folder: string;
  readonly category: InboxCategory;
  readonly unread: boolean;
  readonly starred: boolean;
  readonly labels: readonly string[];
  readonly messageCount: number;
  readonly participants: readonly string[];
  readonly latestSenderName: string;
  readonly latestSenderEmail: string;
  readonly snippet: string;
  readonly updatedAt: string;
}

export interface ListUnreadOutput {
  readonly totalUnread: number;
  readonly threads: readonly ExportedThreadSummary[];
}

export interface SearchThreadsOutput {
  readonly totalMatched: number;
  readonly threads: readonly ExportedThreadSummary[];
}

const EXPORTED_THREAD_SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    subject: { type: 'string' },
    folder: { type: 'string' },
    category: { type: 'string', enum: ['priority', 'updates', 'newsletters'] },
    unread: { type: 'boolean' },
    starred: { type: 'boolean' },
    labels: { type: 'array', items: { type: 'string' } },
    messageCount: { type: 'integer' },
    participants: { type: 'array', items: { type: 'string' } },
    latestSenderName: { type: 'string' },
    latestSenderEmail: { type: 'string' },
    snippet: { type: 'string' },
    updatedAt: { type: 'string' },
  },
  required: [
    'id',
    'subject',
    'folder',
    'category',
    'unread',
    'starred',
    'labels',
    'messageCount',
    'participants',
    'latestSenderName',
    'latestSenderEmail',
    'snippet',
    'updatedAt',
  ],
};

const LIST_UNREAD_INPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    category: { type: 'string', enum: ['priority', 'updates', 'newsletters'] },
    label: { type: 'string', maxLength: 64 },
    starredOnly: { type: 'boolean' },
    limit: { type: 'integer', minimum: 1, maximum: 100 },
  },
});

const LIST_UNREAD_OUTPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    totalUnread: { type: 'integer' },
    threads: { type: 'array', items: EXPORTED_THREAD_SCHEMA },
  },
  required: ['totalUnread', 'threads'],
});

const SEARCH_THREADS_INPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    query: { type: 'string', maxLength: 200 },
    folder: {
      type: 'string',
      enum: ['inbox', 'starred', 'snoozed', 'sent', 'drafts', 'archive', 'trash', 'all'],
    },
    category: { type: 'string', enum: ['priority', 'updates', 'newsletters'] },
    label: { type: 'string', maxLength: 64 },
    unreadOnly: { type: 'boolean' },
    starredOnly: { type: 'boolean' },
    includeTrash: { type: 'boolean' },
    limit: { type: 'integer', minimum: 1, maximum: 100 },
  },
});

const SEARCH_THREADS_OUTPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    totalMatched: { type: 'integer' },
    threads: { type: 'array', items: EXPORTED_THREAD_SCHEMA },
  },
  required: ['totalMatched', 'threads'],
});

export const ZERO_MAIL_OPERATIONS: readonly NimiIntegrationProviderOperation[] = Object.freeze([
  {
    name: ZERO_MAIL_LIST_UNREAD_OP,
    displayName: 'List unread inbox threads',
    description:
      'List unread Zero inbox email threads with sender, subject, category, labels, and snippet, optionally filtered by category, label, or starred status.',
    inputSchemaJson: LIST_UNREAD_INPUT_SCHEMA,
    outputSchemaJson: LIST_UNREAD_OUTPUT_SCHEMA,
    effect: 'read',
    supportsCancel: false,
    retryPolicy: 'none',
  },
  {
    name: ZERO_MAIL_SEARCH_THREADS_OP,
    displayName: 'Search mailbox threads',
    description:
      'Search Zero email threads across sender, recipients, subject, message body, and labels, optionally scoped by folder, category, or unread status.',
    inputSchemaJson: SEARCH_THREADS_INPUT_SCHEMA,
    outputSchemaJson: SEARCH_THREADS_OUTPUT_SCHEMA,
    effect: 'read',
    supportsCancel: false,
    retryPolicy: 'none',
  },
]);

const VALID_CATEGORIES: readonly InboxCategory[] = ['priority', 'updates', 'newsletters'];
const VALID_FOLDERS: readonly (MailFolder | 'all')[] = [
  'inbox',
  'starred',
  'snoozed',
  'sent',
  'drafts',
  'archive',
  'trash',
  'all',
];

function summarizeThread(thread: MailThread): ExportedThreadSummary {
  const sender = getThreadPrimarySender(thread);
  const participants = new Set<string>();
  for (const msg of thread.messages) {
    participants.add(msg.from.email);
    msg.to.forEach((t) => participants.add(t.email));
  }
  if (thread.draft) {
    thread.draft.to.forEach((email) => participants.add(email));
  }

  return {
    id: thread.id,
    subject: thread.subject,
    folder: thread.folder,
    category: thread.category,
    unread: thread.unread,
    starred: thread.starred,
    labels: [...thread.labels],
    messageCount: thread.messages.length,
    participants: [...participants],
    latestSenderName: sender.name,
    latestSenderEmail: sender.email,
    snippet: thread.snippet,
    updatedAt: thread.updatedAt,
  };
}

function resolveLabelFilter(state: MailState, rawLabel?: string): string {
  if (!rawLabel || !rawLabel.trim()) return '';
  const needle = rawLabel.trim().toLowerCase();
  const slug = slugifyLabelId(needle);
  const found = state.labels.find(
    (l) => l.id === needle || l.id === slug || l.name.toLowerCase() === needle,
  );
  return found ? found.id : slug;
}

export function selectUnreadThreadsPayload(
  state: MailState,
  input: ListUnreadInput = {},
): ListUnreadOutput {
  const labelId = resolveLabelFilter(state, input.label);
  const rawLimit =
    typeof input.limit === 'number' && Number.isFinite(input.limit)
      ? Math.trunc(input.limit)
      : 30;
  const limit = Math.max(1, Math.min(100, rawLimit));

  const matched = state.threads
    .filter((thread) => {
      if (thread.folder !== 'inbox' || !thread.unread) return false;
      if (input.category && thread.category !== input.category) return false;
      if (input.starredOnly && !thread.starred) return false;
      if (labelId && !thread.labels.includes(labelId)) return false;
      return true;
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  return {
    totalUnread: matched.length,
    threads: matched.slice(0, limit).map(summarizeThread),
  };
}

export function selectSearchThreadsPayload(
  state: MailState,
  input: SearchThreadsInput = {},
): SearchThreadsOutput {
  const labelId = resolveLabelFilter(state, input.label);
  const rawLimit =
    typeof input.limit === 'number' && Number.isFinite(input.limit)
      ? Math.trunc(input.limit)
      : 30;
  const limit = Math.max(1, Math.min(100, rawLimit));
  const folder = input.folder ?? 'all';

  const matched = state.threads
    .filter((thread) => {
      if (folder === 'all') {
        if (!input.includeTrash && thread.folder === 'trash') return false;
      } else if (folder === 'starred') {
        if (thread.folder === 'trash' || !thread.starred) return false;
      } else if (folder === 'sent') {
        if (!threadHasSentMessage(thread)) return false;
      } else if (folder === 'drafts') {
        if (!threadHasDraft(thread)) return false;
      } else {
        if (thread.folder !== folder) return false;
      }

      if (input.category && thread.category !== input.category) return false;
      if (input.unreadOnly && !thread.unread) return false;
      if (input.starredOnly && !thread.starred) return false;
      if (labelId && !thread.labels.includes(labelId)) return false;
      if (input.query && !matchesThreadQuery(thread, input.query)) return false;
      return true;
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  return {
    totalMatched: matched.length,
    threads: matched.slice(0, limit).map(summarizeThread),
  };
}

export function dispatchZeroMailOperation(
  readState: () => MailState,
  operation: string,
  inputJson: string,
): unknown {
  let parsed: unknown = {};
  if (inputJson && inputJson.trim().length > 0) {
    try {
      parsed = JSON.parse(inputJson) as unknown;
    } catch {
      throw new Error('ZERO_INVALID_INPUT');
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('ZERO_INVALID_INPUT');
  }

  const obj = parsed as Record<string, unknown>;
  const rawCategory =
    typeof obj.category === 'string' ? obj.category.trim().toLowerCase() : undefined;
  const category =
    rawCategory && VALID_CATEGORIES.includes(rawCategory as InboxCategory)
      ? (rawCategory as InboxCategory)
      : undefined;

  if (operation === ZERO_MAIL_LIST_UNREAD_OP) {
    return selectUnreadThreadsPayload(readState(), {
      category,
      label: typeof obj.label === 'string' ? obj.label : undefined,
      starredOnly: typeof obj.starredOnly === 'boolean' ? obj.starredOnly : undefined,
      limit: typeof obj.limit === 'number' ? obj.limit : undefined,
    });
  }

  if (operation === ZERO_MAIL_SEARCH_THREADS_OP) {
    const rawFolder =
      typeof obj.folder === 'string' ? obj.folder.trim().toLowerCase() : undefined;
    const folder =
      rawFolder && VALID_FOLDERS.includes(rawFolder as MailFolder | 'all')
        ? (rawFolder as MailFolder | 'all')
        : undefined;

    return selectSearchThreadsPayload(readState(), {
      query: typeof obj.query === 'string' ? obj.query : undefined,
      folder,
      category,
      label: typeof obj.label === 'string' ? obj.label : undefined,
      unreadOnly: typeof obj.unreadOnly === 'boolean' ? obj.unreadOnly : undefined,
      starredOnly: typeof obj.starredOnly === 'boolean' ? obj.starredOnly : undefined,
      includeTrash: typeof obj.includeTrash === 'boolean' ? obj.includeTrash : undefined,
      limit: typeof obj.limit === 'number' ? obj.limit : undefined,
    });
  }

  throw new Error('ZERO_UNSUPPORTED_OPERATION');
}

export async function serveZeroMailScope(
  provider: NimiAppIntegrationProvider,
  readState: () => MailState,
  signal: AbortSignal,
): Promise<void> {
  const target = await provider.registerProvider({
    integrationId: ZERO_MAIL_INTEGRATION_ID,
    displayName: ZERO_MAIL_DISPLAY_NAME,
    skill:
      'List unread Zero inbox email threads and search mailbox threads by sender, subject, body, folder, category, or label.',
    operations: [...ZERO_MAIL_OPERATIONS],
  });

  try {
    while (!signal.aborted) {
      let batch;
      try {
        batch = await provider.pollProvider({ waitMs: 25000 });
      } catch {
        if (signal.aborted) break;
        await new Promise((resolve) => setTimeout(resolve, 1500));
        continue;
      }

      for (const call of batch.calls) {
        if (signal.aborted) return;
        let resultJson = '';
        let errorCode = '';
        try {
          if (call.targetRef !== target.targetRef) {
            throw new Error('ZERO_TARGET_MISMATCH');
          }
          const payload = dispatchZeroMailOperation(
            readState,
            call.operation,
            call.inputJson,
          );
          resultJson = JSON.stringify(payload);
        } catch (cause) {
          resultJson = '';
          errorCode =
            cause instanceof Error && /^ZERO_[A-Z_]+$/.test(cause.message)
              ? cause.message
              : 'ZERO_OPERATION_FAILED';
        }

        if (!signal.aborted) {
          await provider
            .completeProvider({
              callId: call.callId,
              resultJson,
              errorCode,
            })
            .catch(() => undefined);
        }
      }
    }
  } finally {
    await provider
      .unregisterProvider({ targetRef: target.targetRef })
      .catch(() => undefined);
  }
}

/**
 * Passively attaches to `<nimi-shell>` and registers `io.github.nimiplatform.zero.mail.v1`
 * via direct `scope.client.integration` whenever a connected Runtime scope is active.
 * Never opens Nimi Center or clears local threads on disconnect.
 */
export function attachZeroMailProvider(
  options: {
    readonly shell?: NimiShellElement | null;
    readonly readState?: () => MailState;
  } = {},
): () => void {
  const readState = options.readState ?? (() => loadMailState());
  let disposed = false;
  let activeController: AbortController | null = null;
  let activeScopeRef: NimiAppScope | null = null;
  let boundShell: NimiShellElement | null = null;

  const stopCurrent = (): void => {
    activeController?.abort();
    activeController = null;
    activeScopeRef = null;
  };

  const startForScope = (scope: NimiAppScope | null | undefined): void => {
    if (disposed) return;
    if (!scope || scope.signal.aborted) {
      stopCurrent();
      return;
    }
    if (activeScopeRef === scope) return;
    stopCurrent();

    const candidate = (
      scope.client as { integration?: Partial<NimiAppIntegrationProvider> }
    ).integration;
    if (
      !candidate ||
      typeof candidate.registerProvider !== 'function' ||
      typeof candidate.pollProvider !== 'function' ||
      typeof candidate.completeProvider !== 'function' ||
      typeof candidate.unregisterProvider !== 'function'
    ) {
      return;
    }

    const provider = candidate as NimiAppIntegrationProvider;
    const controller = new AbortController();
    activeController = controller;
    activeScopeRef = scope;

    const onScopeAbort = () => controller.abort();
    scope.signal.addEventListener('abort', onScopeAbort, { once: true });

    void serveZeroMailScope(provider, readState, controller.signal)
      .catch(() => {
        // Provider unavailable or integration.provide not active on this session.
      })
      .finally(() => {
        scope.signal.removeEventListener('abort', onScopeAbort);
        if (activeController === controller) {
          activeController = null;
          activeScopeRef = null;
        }
      });
  };

  const onScopeChange = (event: Event): void => {
    const detail = (event as CustomEvent<{ scope?: NimiAppScope | null }>).detail;
    startForScope(detail?.scope ?? null);
  };

  const onDisconnected = (): void => {
    stopCurrent();
  };

  const onRevoked = (): void => {
    stopCurrent();
  };

  const bind = (shell: NimiShellElement): void => {
    if (disposed || boundShell === shell) return;
    boundShell = shell;
    shell.addEventListener('nimi:scope-change', onScopeChange);
    shell.addEventListener('nimi:disconnected', onDisconnected);
    shell.addEventListener('nimi:revoked', onRevoked);
    startForScope(shell.scope);
  };

  const immediate = options.shell ?? getNimiShell();
  if (immediate) {
    bind(immediate);
  } else if (typeof document !== 'undefined') {
    void waitForNimiShell({ timeoutMs: 15_000 })
      .then((shell) => bind(shell))
      .catch(() => undefined);
  }

  return () => {
    disposed = true;
    stopCurrent();
    if (boundShell) {
      boundShell.removeEventListener('nimi:scope-change', onScopeChange);
      boundShell.removeEventListener('nimi:disconnected', onDisconnected);
      boundShell.removeEventListener('nimi:revoked', onRevoked);
      boundShell = null;
    }
  };
}
