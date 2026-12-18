import { createStarterMailState, DEFAULT_LABELS } from './starterData';
import type {
  InboxCategory,
  LabelColor,
  MailLabel,
  MailState,
  MailThread,
  StoredThreadFolder,
  ThemeMode,
} from './types';

export const ZERO_STORAGE_KEY = 'zero.nimi.mailbox.v1';

const VALID_FOLDERS: readonly StoredThreadFolder[] = [
  'inbox',
  'snoozed',
  'sent',
  'drafts',
  'archive',
  'trash',
];

const VALID_CATEGORIES: readonly InboxCategory[] = ['priority', 'updates', 'newsletters'];

const VALID_LABEL_COLORS: readonly LabelColor[] = [
  'blue',
  'emerald',
  'amber',
  'violet',
  'rose',
  'sky',
  'orange',
  'zinc',
];

function normalizeLabels(raw: unknown): MailLabel[] {
  if (!Array.isArray(raw)) {
    return DEFAULT_LABELS.map((l) => ({ ...l }));
  }
  const seen = new Set<string>();
  const out: MailLabel[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim().toLowerCase() : '';
    const name = typeof obj.name === 'string' ? obj.name.trim() : '';
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    const rawColor = typeof obj.color === 'string' ? obj.color : 'zinc';
    const color: LabelColor = VALID_LABEL_COLORS.includes(rawColor as LabelColor)
      ? (rawColor as LabelColor)
      : 'zinc';
    out.push({ id, name, color });
  }
  return out.length > 0 ? out : DEFAULT_LABELS.map((l) => ({ ...l }));
}

function normalizeThreads(raw: unknown): MailThread[] | null {
  if (!Array.isArray(raw)) return null;
  const out: MailThread[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : '';
    const subject = typeof obj.subject === 'string' ? obj.subject : '(No Subject)';
    if (!id) continue;

    const rawFolder = typeof obj.folder === 'string' ? obj.folder : 'inbox';
    const folder: StoredThreadFolder = VALID_FOLDERS.includes(rawFolder as StoredThreadFolder)
      ? (rawFolder as StoredThreadFolder)
      : 'inbox';

    const rawCategory = typeof obj.category === 'string' ? obj.category : 'priority';
    const category: InboxCategory = VALID_CATEGORIES.includes(rawCategory as InboxCategory)
      ? (rawCategory as InboxCategory)
      : 'priority';

    const labels = Array.isArray(obj.labels)
      ? obj.labels
          .filter((l): l is string => typeof l === 'string' && l.trim().length > 0)
          .map((l) => l.trim().toLowerCase())
      : [];

    const messages = Array.isArray(obj.messages) ? (obj.messages as MailThread['messages']) : [];
    const draft =
      obj.draft && typeof obj.draft === 'object' ? (obj.draft as MailThread['draft']) : undefined;

    const updatedAt =
      typeof obj.updatedAt === 'string' && obj.updatedAt
        ? obj.updatedAt
        : new Date().toISOString();

    const snippet =
      typeof obj.snippet === 'string'
        ? obj.snippet
        : draft?.body?.replace(/\s+/g, ' ').trim().slice(0, 140) ||
          messages[messages.length - 1]?.body?.replace(/\s+/g, ' ').trim().slice(0, 140) ||
          '';

    out.push({
      id,
      subject,
      folder,
      ...(typeof obj.previousFolder === 'string' &&
      VALID_FOLDERS.includes(obj.previousFolder as StoredThreadFolder)
        ? { previousFolder: obj.previousFolder as StoredThreadFolder }
        : {}),
      category,
      unread: Boolean(obj.unread),
      starred: Boolean(obj.starred),
      ...(typeof obj.snoozedUntil === 'string' && obj.snoozedUntil
        ? { snoozedUntil: obj.snoozedUntil }
        : {}),
      labels: [...new Set(labels)],
      messages,
      ...(draft ? { draft } : {}),
      snippet,
      updatedAt,
    });
  }
  return out;
}

export function normalizeMailState(raw: unknown): MailState {
  if (!raw || typeof raw !== 'object') {
    return createStarterMailState();
  }
  const obj = raw as Record<string, unknown>;
  const threads = normalizeThreads(obj.threads);
  if (!threads) {
    return createStarterMailState();
  }
  const theme: ThemeMode = obj.theme === 'light' ? 'light' : 'dark';
  return {
    version: 1,
    theme,
    labels: normalizeLabels(obj.labels),
    threads,
  };
}

export function loadMailState(): MailState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createStarterMailState();
  }
  try {
    const raw = window.localStorage.getItem(ZERO_STORAGE_KEY);
    if (!raw) return createStarterMailState();
    return normalizeMailState(JSON.parse(raw) as unknown);
  } catch {
    return createStarterMailState();
  }
}

export function saveMailState(state: MailState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(ZERO_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors cleanly.
  }
}

export function exportMailboxJson(state: MailState): string {
  return JSON.stringify(
    {
      format: 'zero-nimi-mailbox-backup',
      exportedAt: new Date().toISOString(),
      state,
    },
    null,
    2,
  );
}

export function parseMailboxBackupJson(rawJson: string): MailState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson) as unknown;
  } catch {
    throw new Error('Invalid JSON backup file.');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Backup JSON must be an object.');
  }
  const obj = parsed as Record<string, unknown>;
  const candidate = obj.state && typeof obj.state === 'object' ? obj.state : obj;
  if (!Array.isArray((candidate as Record<string, unknown>).threads)) {
    throw new Error('Backup JSON is missing a valid threads array.');
  }
  return normalizeMailState(candidate);
}
