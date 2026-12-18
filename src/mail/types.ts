export type MailFolder =
  | 'inbox'
  | 'starred'
  | 'snoozed'
  | 'sent'
  | 'drafts'
  | 'archive'
  | 'trash';

export type StoredThreadFolder = 'inbox' | 'snoozed' | 'sent' | 'drafts' | 'archive' | 'trash';

export type InboxCategory = 'priority' | 'updates' | 'newsletters';

export type InboxCategoryFilter = 'all' | InboxCategory;

export type LabelColor =
  | 'blue'
  | 'emerald'
  | 'amber'
  | 'violet'
  | 'rose'
  | 'sky'
  | 'orange'
  | 'zinc';

export type ThemeMode = 'dark' | 'light';

export interface MailAddress {
  readonly name: string;
  readonly email: string;
}

export interface MailAttachment {
  readonly name: string;
  readonly sizeLabel: string;
  readonly mimeType: string;
}

export interface MailMessage {
  readonly id: string;
  readonly messageId: string;
  readonly inReplyTo?: string;
  readonly from: MailAddress;
  readonly to: readonly MailAddress[];
  readonly cc?: readonly MailAddress[];
  readonly subject: string;
  readonly date: string; // ISO-8601
  readonly body: string;
  readonly isOutgoing?: boolean;
  readonly attachments?: readonly MailAttachment[];
}

export interface MailDraft {
  readonly id: string;
  readonly mode: 'reply' | 'reply-all' | 'forward' | 'new';
  readonly to: readonly string[];
  readonly cc?: readonly string[];
  readonly subject: string;
  readonly body: string;
  readonly updatedAt: string;
}

export interface MailThread {
  readonly id: string;
  readonly subject: string;
  readonly folder: StoredThreadFolder;
  readonly previousFolder?: StoredThreadFolder;
  readonly category: InboxCategory;
  readonly unread: boolean;
  readonly starred: boolean;
  readonly snoozedUntil?: string; // ISO-8601 when folder === 'snoozed'
  readonly labels: readonly string[]; // label IDs
  readonly messages: readonly MailMessage[];
  readonly draft?: MailDraft;
  readonly snippet: string;
  readonly updatedAt: string; // ISO-8601
}

export interface MailLabel {
  readonly id: string;
  readonly name: string;
  readonly color: LabelColor;
}

export interface MailState {
  readonly version: 1;
  readonly theme: ThemeMode;
  readonly labels: readonly MailLabel[];
  readonly threads: readonly MailThread[];
}

export interface MailboxCounts {
  readonly inboxTotal: number;
  readonly inboxUnread: number;
  readonly priorityUnread: number;
  readonly updatesUnread: number;
  readonly newslettersUnread: number;
  readonly starred: number;
  readonly snoozed: number;
  readonly sent: number;
  readonly drafts: number;
  readonly archive: number;
  readonly trash: number;
  readonly labelUnread: Readonly<Record<string, number>>;
  readonly labelTotal: Readonly<Record<string, number>>;
}

export const CURRENT_USER: MailAddress = {
  name: 'Alex Morgan',
  email: 'alex@zero.local',
};
