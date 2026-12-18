import { describe, expect, it } from 'vitest';
import { createStarterMailState } from '../starterData';
import { exportMailboxJson, parseMailboxBackupJson } from '../storage';
import {
  applySuggestedLabelsToThreads,
  archiveThread,
  composeNewThread,
  computeMailboxCounts,
  createCustomLabel,
  deleteThreadPermanently,
  discardThreadDraft,
  filterThreads,
  markThreadRead,
  moveThreadToInbox,
  restoreThreadFromTrash,
  saveThreadDraft,
  sendReplyOnThread,
  snoozeThread,
  toggleThreadLabel,
  toggleThreadStar,
  trashThread,
  unsnoozeThread,
} from '../store';

describe('Zero mailbox state transitions & triage', () => {
  it('seeds 12 realistic threads across Work, Shipping/Receipts, Newsletters, Personal, Snoozed, and Drafts', () => {
    const state = createStarterMailState();
    expect(state.threads).toHaveLength(12);

    const counts = computeMailboxCounts(state);
    expect(counts.inboxTotal).toBe(10);
    expect(counts.inboxUnread).toBe(7);
    expect(counts.priorityUnread).toBe(4);
    expect(counts.updatesUnread).toBe(2);
    expect(counts.newslettersUnread).toBe(1);
    expect(counts.snoozed).toBe(1);
    expect(counts.drafts).toBe(1);
    expect(counts.sent).toBeGreaterThanOrEqual(3);
  });

  it('filters inbox threads by category (priority / updates / newsletters), unreadOnly, label, and search query', () => {
    const state = createStarterMailState();

    const priority = filterThreads(state, { folder: 'inbox', categoryFilter: 'priority' });
    expect(priority.every((t) => t.category === 'priority')).toBe(true);
    expect(priority.length).toBe(5);

    const updates = filterThreads(state, { folder: 'inbox', categoryFilter: 'updates' });
    expect(updates.length).toBe(3);

    const newsletters = filterThreads(state, { folder: 'inbox', categoryFilter: 'newsletters' });
    expect(newsletters.length).toBe(2);

    const unreadUpdates = filterThreads(state, {
      folder: 'inbox',
      categoryFilter: 'updates',
      unreadOnly: true,
    });
    expect(unreadUpdates.length).toBe(2);

    const shipping = filterThreads(state, { folder: 'inbox', activeLabelId: 'shipping' });
    expect(shipping.length).toBe(2);

    const searchResult = filterThreads(state, {
      folder: 'inbox',
      searchQuery: 'Framework Expansion',
    });
    expect(searchResult).toHaveLength(1);
    expect(searchResult[0].id).toBe('thr-framework-delivery');
  });

  it('archives, moves back to inbox, stars, and toggles read/unread cleanly', () => {
    let state = createStarterMailState();
    const initialUnread = computeMailboxCounts(state).inboxUnread;

    state = archiveThread(state, 'thr-arch-rfc');
    expect(computeMailboxCounts(state).archive).toBe(1);
    expect(computeMailboxCounts(state).inboxUnread).toBe(initialUnread - 1);
    expect(state.threads.find((t) => t.id === 'thr-arch-rfc')?.unread).toBe(false);

    state = moveThreadToInbox(state, 'thr-arch-rfc');
    expect(computeMailboxCounts(state).archive).toBe(0);
    expect(state.threads.find((t) => t.id === 'thr-arch-rfc')?.folder).toBe('inbox');

    state = markThreadRead(state, 'thr-arch-rfc', true);
    expect(computeMailboxCounts(state).inboxUnread).toBe(initialUnread);

    const wasStarred = state.threads.find((t) => t.id === 'thr-design-specs')?.starred;
    state = toggleThreadStar(state, 'thr-design-specs');
    expect(state.threads.find((t) => t.id === 'thr-design-specs')?.starred).toBe(!wasStarred);
  });

  it('snoozes and unsnoozes threads with wake timestamps and unread restoration', () => {
    let state = createStarterMailState();
    const wakeAt = '2026-12-22T17:00:00.000Z';

    state = snoozeThread(state, 'thr-demo-checkin', wakeAt);
    const snoozed = state.threads.find((t) => t.id === 'thr-demo-checkin');
    expect(snoozed?.folder).toBe('snoozed');
    expect(snoozed?.snoozedUntil).toBe(wakeAt);
    expect(computeMailboxCounts(state).snoozed).toBe(2);

    state = unsnoozeThread(state, 'thr-demo-checkin');
    const returned = state.threads.find((t) => t.id === 'thr-demo-checkin');
    expect(returned?.folder).toBe('inbox');
    expect(returned?.unread).toBe(true);
    expect(returned?.snoozedUntil).toBeUndefined();
    expect(computeMailboxCounts(state).snoozed).toBe(1);
  });

  it('supports trash, restore to previous folder, and permanent delete', () => {
    let state = createStarterMailState();
    state = trashThread(state, 'thr-trail-run-snoozed');
    expect(state.threads.find((t) => t.id === 'thr-trail-run-snoozed')?.folder).toBe('trash');
    expect(computeMailboxCounts(state).trash).toBe(1);

    state = restoreThreadFromTrash(state, 'thr-trail-run-snoozed');
    expect(state.threads.find((t) => t.id === 'thr-trail-run-snoozed')?.folder).toBe('snoozed');

    state = deleteThreadPermanently(state, 'thr-trail-run-snoozed');
    expect(state.threads.find((t) => t.id === 'thr-trail-run-snoozed')).toBeUndefined();
    expect(state.threads).toHaveLength(11);
  });

  it('saves/discards reply drafts, sends replies into Sent, and composes new threads', () => {
    let state = createStarterMailState();
    expect(computeMailboxCounts(state).drafts).toBe(1);

    state = saveThreadDraft(state, 'thr-design-specs', {
      mode: 'reply',
      to: ['priya.nair@acme-design.io'],
      subject: 'Re: Updated Zero Command Bar & Keyboard Focus Specs (v2.4)',
      body: 'Looks super crisp, Priya. Confirmed on the Snooze presets!',
    });
    expect(computeMailboxCounts(state).drafts).toBe(2);

    state = sendReplyOnThread(state, 'thr-design-specs', {
      to: ['priya.nair@acme-design.io'],
      body: 'Looks super crisp, Priya. Confirmed on the Snooze presets!',
    });
    expect(computeMailboxCounts(state).drafts).toBe(1);
    const updated = state.threads.find((t) => t.id === 'thr-design-specs');
    expect(updated?.messages).toHaveLength(3);
    expect(updated?.draft).toBeUndefined();

    const composed = composeNewThread(state, {
      to: 'team@zero.local',
      subject: 'Weekly release notes',
      body: 'All local-first checks are green.',
      labels: ['work'],
      saveAsDraft: true,
    });
    state = composed.state;
    expect(computeMailboxCounts(state).drafts).toBe(2);

    state = discardThreadDraft(state, composed.threadId);
    expect(computeMailboxCounts(state).drafts).toBe(1);
  });

  it('creates custom labels, toggles labels, applies AI suggested labels, and roundtrips JSON backups', () => {
    let state = createStarterMailState();
    const created = createCustomLabel(state, 'Q1 Launch', 'violet');
    state = created.state;
    expect(created.label?.id).toBe('q1-launch');

    state = toggleThreadLabel(state, 'thr-demo-checkin', 'q1-launch');
    expect(state.threads.find((t) => t.id === 'thr-demo-checkin')?.labels).toContain('q1-launch');

    state = applySuggestedLabelsToThreads(state, [
      { threadId: 'thr-kyoto-trip', labels: ['Travel', 'Action Needed'] },
    ]);
    expect(state.labels.some((l) => l.id === 'travel')).toBe(true);
    expect(state.threads.find((t) => t.id === 'thr-kyoto-trip')?.labels).toContain('travel');
    expect(state.threads.find((t) => t.id === 'thr-kyoto-trip')?.labels).toContain(
      'action-needed',
    );

    const backupJson = exportMailboxJson(state);
    const restored = parseMailboxBackupJson(backupJson);
    expect(restored.threads).toHaveLength(state.threads.length);
    expect(restored.labels.some((l) => l.id === 'travel')).toBe(true);
  });
});
