import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AiCopilotDrawer } from './components/AiCopilotDrawer';
import { ComposeModal, type ComposePrefill } from './components/ComposeModal';
import { ImportExportModal } from './components/ImportExportModal';
import { ReadingPane, type ComposerInjection } from './components/ReadingPane';
import { ShortcutsModal } from './components/ShortcutsModal';
import { Sidebar } from './components/Sidebar';
import { ThreadList } from './components/ThreadList';
import { exportThreadToEml } from './mail/eml';
import { createStarterMailState } from './mail/starterData';
import {
  exportMailboxJson,
  loadMailState,
  parseMailboxBackupJson,
  saveMailState,
} from './mail/storage';
import {
  applySuggestedLabelsToThreads,
  archiveThread,
  composeNewThread,
  computeMailboxCounts,
  createCustomLabel,
  deleteThreadPermanently,
  discardThreadDraft,
  filterThreads,
  getThreadPrimarySender,
  importEmlIntoState,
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
} from './mail/store';
import type {
  InboxCategoryFilter,
  LabelColor,
  MailDraft,
  MailFolder,
  MailState,
  MailThread,
} from './mail/types';
import type { SmartReplyDraft } from './nimi/copilot';
import { attachZeroMailProvider } from './nimi/mail-provider';
import { startPassiveNimiLifecycleObserver } from './nimi/runtime';

function downloadTextFile(filename: string, content: string, mimeType: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.isContentEditable;
}

export function App() {
  const [state, setState] = useState<MailState>(() => loadMailState());
  const [activeFolder, setActiveFolder] = useState<MailFolder>('inbox');
  const [activeLabelId, setActiveLabelId] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<InboxCategoryFilter>('all');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(() => {
    const initial = loadMailState();
    const inboxThreads = filterThreads(initial, { folder: 'inbox' });
    return inboxThreads[0]?.id ?? initial.threads[0]?.id ?? null;
  });

  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [composeOpen, setComposeOpen] = useState(false);
  const [composePrefill, setComposePrefill] = useState<ComposePrefill | null>(null);
  const [importExportOpen, setImportExportOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [composerInjection, setComposerInjection] = useState<ComposerInjection | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const stateRef = useRef<MailState>(state);
  stateRef.current = state;

  // Persist local mailbox state cleanly on every change
  useEffect(() => {
    saveMailState(state);
  }, [state]);

  // Synchronize light / dark root class
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('dark', state.theme === 'dark');
  }, [state.theme]);

  // Passive Nimi lifecycle observer & cross-app integration.provide (never auto-opens Nimi Center,
  // never wipes local threads or unsent drafts on transient disconnect).
  useEffect(() => {
    const stopObserver = startPassiveNimiLifecycleObserver();
    const detachProvider = attachZeroMailProvider({
      readState: () => stateRef.current,
    });
    return () => {
      stopObserver();
      detachProvider();
    };
  }, []);

  const counts = useMemo(() => computeMailboxCounts(state), [state]);
  const labelsById = useMemo(
    () => new Map(state.labels.map((label) => [label.id, label])),
    [state.labels],
  );
  const activeLabel = activeLabelId ? (labelsById.get(activeLabelId) ?? null) : null;

  const visibleThreads = useMemo(
    () =>
      filterThreads(state, {
        folder: activeFolder,
        categoryFilter,
        activeLabelId,
        unreadOnly,
        searchQuery,
      }),
    [state, activeFolder, categoryFilter, activeLabelId, unreadOnly, searchQuery],
  );

  const unreadInboxThreads = useMemo(
    () =>
      state.threads
        .filter((t) => t.folder === 'inbox' && t.unread)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [state.threads],
  );

  // Keep selected thread aligned with visible list when navigating folders/filters
  useEffect(() => {
    if (visibleThreads.length === 0) {
      setSelectedThreadId(null);
      return;
    }
    if (!selectedThreadId || !visibleThreads.some((t) => t.id === selectedThreadId)) {
      setSelectedThreadId(visibleThreads[0].id);
    }
  }, [visibleThreads, selectedThreadId]);

  const selectedThread = useMemo(
    () => visibleThreads.find((t) => t.id === selectedThreadId) ?? null,
    [visibleThreads, selectedThreadId],
  );

  const handleSelectFolder = useCallback((folder: MailFolder) => {
    setActiveFolder(folder);
    setActiveLabelId(null);
    if (folder !== 'inbox') {
      setCategoryFilter('all');
    }
  }, []);

  const handleSelectLabel = useCallback((labelId: string) => {
    setActiveLabelId(labelId);
  }, []);

  const handleSelectThread = useCallback((threadId: string) => {
    setSelectedThreadId(threadId);
    setState((prev) => markThreadRead(prev, threadId, false));
  }, []);

  const handleArchive = useCallback((threadId: string) => {
    setState((prev) => archiveThread(prev, threadId));
  }, []);

  const handleMoveToInbox = useCallback((threadId: string) => {
    setState((prev) => moveThreadToInbox(prev, threadId));
  }, []);

  const handleToggleStar = useCallback((threadId: string) => {
    setState((prev) => toggleThreadStar(prev, threadId));
  }, []);

  const handleToggleRead = useCallback((threadId: string, unread: boolean) => {
    setState((prev) => markThreadRead(prev, threadId, unread));
  }, []);

  const handleSnooze = useCallback((threadId: string, wakeAtIso: string) => {
    setState((prev) => snoozeThread(prev, threadId, wakeAtIso));
  }, []);

  const handleUnsnooze = useCallback((threadId: string) => {
    setState((prev) => unsnoozeThread(prev, threadId));
  }, []);

  const handleTrash = useCallback((threadId: string) => {
    setState((prev) => trashThread(prev, threadId));
  }, []);

  const handleRestore = useCallback((threadId: string) => {
    setState((prev) => restoreThreadFromTrash(prev, threadId));
  }, []);

  const handleDeleteForever = useCallback((threadId: string) => {
    setState((prev) => deleteThreadPermanently(prev, threadId));
  }, []);

  const handleToggleLabel = useCallback((threadId: string, labelId: string) => {
    setState((prev) => toggleThreadLabel(prev, threadId, labelId));
  }, []);

  const handleCreateLabel = useCallback((name: string, color: LabelColor) => {
    setState((prev) => createCustomLabel(prev, name, color).state);
  }, []);

  const handleToggleTheme = useCallback(() => {
    setState((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  }, []);

  const handleSendReply = useCallback(
    (
      threadId: string,
      payload: {
        readonly to: readonly string[];
        readonly cc?: readonly string[];
        readonly subject?: string;
        readonly body: string;
      },
    ) => {
      setState((prev) => sendReplyOnThread(prev, threadId, payload));
    },
    [],
  );

  const handleSaveThreadDraft = useCallback(
    (
      threadId: string,
      draft: {
        readonly mode: MailDraft['mode'];
        readonly to: readonly string[];
        readonly cc?: readonly string[];
        readonly subject: string;
        readonly body: string;
      },
    ) => {
      setState((prev) => saveThreadDraft(prev, threadId, draft));
    },
    [],
  );

  const handleDiscardDraft = useCallback((threadId: string) => {
    setState((prev) => discardThreadDraft(prev, threadId));
  }, []);

  const handleComposeSubmit = useCallback(
    (payload: {
      readonly to: string;
      readonly cc: string;
      readonly subject: string;
      readonly body: string;
      readonly labels: readonly string[];
      readonly saveAsDraft: boolean;
    }) => {
      setState((prev) => {
        const res = composeNewThread(prev, payload);
        return res.state;
      });
    },
    [],
  );

  const handleExportEml = useCallback((thread: MailThread) => {
    const eml = exportThreadToEml(thread);
    const safeSlug =
      thread.subject
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48) || thread.id;
    downloadTextFile(`${safeSlug}.eml`, eml, 'message/rfc822;charset=utf-8');
  }, []);

  const handleImportEml = useCallback((rawEml: string) => {
    try {
      let importedId = '';
      let merged = false;
      setState((prev) => {
        const res = importEmlIntoState(prev, rawEml);
        importedId = res.threadId;
        merged = res.mergedIntoExisting;
        return res.state;
      });
      setActiveFolder('inbox');
      setActiveLabelId(null);
      setCategoryFilter('all');
      if (importedId) setSelectedThreadId(importedId);
      return {
        ok: true,
        message: merged
          ? 'Imported .eml message and threaded into existing conversation.'
          : 'Imported .eml message into Inbox.',
      };
    } catch (error) {
      return {
        ok: false,
        message: error instanceof Error ? error.message : 'Failed to parse .eml file.',
      };
    }
  }, []);

  const handleImportJsonBackup = useCallback((rawJson: string) => {
    try {
      const next = parseMailboxBackupJson(rawJson);
      setState(next);
      setActiveFolder('inbox');
      setActiveLabelId(null);
      setCategoryFilter('all');
      return {
        ok: true,
        message: `Restored ${next.threads.length} threads from JSON backup.`,
      };
    } catch (error) {
      return {
        ok: false,
        message: error instanceof Error ? error.message : 'Failed to restore JSON backup.',
      };
    }
  }, []);

  const handleExportJsonBackup = useCallback(() => {
    const json = exportMailboxJson(stateRef.current);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(`zero-mailbox-${stamp}.json`, json, 'application/json;charset=utf-8');
  }, []);

  const handleResetDemoMailbox = useCallback(() => {
    const fresh = createStarterMailState();
    setState(fresh);
    setActiveFolder('inbox');
    setActiveLabelId(null);
    setCategoryFilter('all');
    setUnreadOnly(false);
    setSearchQuery('');
    const firstInbox = filterThreads(fresh, { folder: 'inbox' })[0];
    setSelectedThreadId(firstInbox?.id ?? null);
  }, []);

  // AI Mail Copilot callbacks
  const handleSaveAiDraft = useCallback(
    (draft: SmartReplyDraft, mode: 'reply' | 'new', targetThreadId: string | null) => {
      setState((prev) => {
        if (mode === 'reply' && targetThreadId) {
          const target = prev.threads.find((t) => t.id === targetThreadId);
          if (target) {
            const sender = getThreadPrimarySender(target);
            return saveThreadDraft(prev, target.id, {
              mode: 'reply',
              to: [sender.email],
              subject: draft.subject,
              body: draft.body,
            });
          }
        }
        return composeNewThread(prev, {
          to: '',
          subject: draft.subject,
          body: draft.body,
          saveAsDraft: true,
        }).state;
      });
    },
    [],
  );

  const handleInsertAiDraft = useCallback(
    (draft: SmartReplyDraft, mode: 'reply' | 'new', targetThreadId: string | null) => {
      if (mode === 'reply' && targetThreadId) {
        setSelectedThreadId(targetThreadId);
        setComposerInjection({
          nonce: Date.now(),
          mode: 'reply',
          subject: draft.subject,
          body: draft.body,
        });
      } else {
        setComposePrefill({
          subject: draft.subject,
          body: draft.body,
        });
        setComposeOpen(true);
      }
    },
    [],
  );

  const handleApplySuggestedLabels = useCallback(
    (suggestions: readonly { readonly threadId: string; readonly labels: readonly string[] }[]) => {
      setState((prev) => applySuggestedLabelsToThreads(prev, suggestions));
    },
    [],
  );

  const handleJumpToThread = useCallback((threadId: string) => {
    setActiveFolder('inbox');
    setActiveLabelId(null);
    setCategoryFilter('all');
    setSearchQuery('');
    setSelectedThreadId(threadId);
    setState((prev) => markThreadRead(prev, threadId, false));
  }, []);

  // Global Superhuman/Linear-inspired keyboard navigation:
  // j/k move, e archive, s star, r reply, c compose, u read/unread, / search, ? shortcuts, Escape close
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.key === 'Escape') {
        if (aiDrawerOpen) setAiDrawerOpen(false);
        else if (composeOpen) setComposeOpen(false);
        else if (importExportOpen) setImportExportOpen(false);
        else if (shortcutsOpen) setShortcutsOpen(false);
        return;
      }

      if (isEditableTarget(event.target)) return;
      if (aiDrawerOpen || composeOpen || importExportOpen) return;

      const key = event.key;

      if (key === '?') {
        event.preventDefault();
        setShortcutsOpen((prev) => !prev);
        return;
      }

      if (shortcutsOpen) return;

      if (key === '/') {
        event.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if (key === 'c') {
        event.preventDefault();
        setComposePrefill(null);
        setComposeOpen(true);
        return;
      }

      if (visibleThreads.length === 0) return;

      const currentIdx = selectedThreadId
        ? visibleThreads.findIndex((t) => t.id === selectedThreadId)
        : -1;

      if (key === 'j') {
        event.preventDefault();
        const nextIdx = Math.min(
          visibleThreads.length - 1,
          currentIdx < 0 ? 0 : currentIdx + 1,
        );
        setSelectedThreadId(visibleThreads[nextIdx].id);
        return;
      }

      if (key === 'k') {
        event.preventDefault();
        const prevIdx = Math.max(0, currentIdx <= 0 ? 0 : currentIdx - 1);
        setSelectedThreadId(visibleThreads[prevIdx].id);
        return;
      }

      if (!selectedThread) return;

      if (key === 'e' && selectedThread.folder !== 'archive') {
        event.preventDefault();
        handleArchive(selectedThread.id);
      } else if (key === 's') {
        event.preventDefault();
        handleToggleStar(selectedThread.id);
      } else if (key === 'u') {
        event.preventDefault();
        handleToggleRead(selectedThread.id, !selectedThread.unread);
      } else if (key === 'r') {
        event.preventDefault();
        setComposerInjection({
          nonce: Date.now(),
          mode: 'reply',
          body: '',
        });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    aiDrawerOpen,
    composeOpen,
    importExportOpen,
    shortcutsOpen,
    visibleThreads,
    selectedThreadId,
    selectedThread,
    handleArchive,
    handleToggleStar,
    handleToggleRead,
  ]);

  return (
    <div className="flex h-full w-full overflow-hidden bg-[#f5f5f7] text-zinc-950 dark:bg-[#0a0a0a] dark:text-zinc-50">
      {/* Pane 1: Left Mailbox & Labels Sidebar */}
      <Sidebar
        activeFolder={activeFolder}
        activeLabelId={activeLabelId}
        counts={counts}
        labels={state.labels}
        theme={state.theme}
        onSelectFolder={handleSelectFolder}
        onSelectLabel={handleSelectLabel}
        onCreateLabel={handleCreateLabel}
        onOpenCompose={() => {
          setComposePrefill(null);
          setComposeOpen(true);
        }}
        onOpenImportExport={() => setImportExportOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onToggleTheme={handleToggleTheme}
      />

      {/* Pane 2: Middle Searchable & Filterable Thread List */}
      <ThreadList
        activeFolder={activeFolder}
        activeLabel={activeLabel}
        categoryFilter={categoryFilter}
        unreadOnly={unreadOnly}
        searchQuery={searchQuery}
        searchInputRef={searchInputRef}
        threads={visibleThreads}
        selectedThreadId={selectedThreadId}
        labelsById={labelsById}
        counts={counts}
        onChangeCategory={setCategoryFilter}
        onToggleUnreadOnly={() => setUnreadOnly((prev) => !prev)}
        onChangeSearch={setSearchQuery}
        onSelectThread={handleSelectThread}
        onToggleStar={handleToggleStar}
        onArchiveThread={handleArchive}
        onToggleRead={handleToggleRead}
        onTrashThread={handleTrash}
      />

      {/* Pane 3: Right Reading & Inline Reply/Forward Pane */}
      <ReadingPane
        thread={selectedThread}
        labels={state.labels}
        labelsById={labelsById}
        composerInjection={composerInjection}
        onArchive={handleArchive}
        onMoveToInbox={handleMoveToInbox}
        onToggleStar={handleToggleStar}
        onToggleRead={handleToggleRead}
        onSnooze={handleSnooze}
        onUnsnooze={handleUnsnooze}
        onTrash={handleTrash}
        onRestore={handleRestore}
        onDeleteForever={handleDeleteForever}
        onToggleLabel={handleToggleLabel}
        onExportEml={handleExportEml}
        onSendReply={handleSendReply}
        onSaveDraft={handleSaveThreadDraft}
        onDiscardDraft={handleDiscardDraft}
        onOpenAiCopilot={() => setAiDrawerOpen(true)}
      />

      {/* On-Demand AI Mail Copilot Drawer (exclusively mounts <nimi-model-pill slot-id="mail_copilot">) */}
      <AiCopilotDrawer
        open={aiDrawerOpen}
        selectedThread={selectedThread}
        unreadInboxThreads={unreadInboxThreads}
        existingLabels={state.labels}
        onClose={() => setAiDrawerOpen(false)}
        onSaveDraft={handleSaveAiDraft}
        onInsertIntoReply={handleInsertAiDraft}
        onApplySuggestedLabels={handleApplySuggestedLabels}
        onJumpToThread={handleJumpToThread}
      />

      {/* New Compose Modal */}
      <ComposeModal
        open={composeOpen}
        labels={state.labels}
        prefill={composePrefill}
        onClose={() => setComposeOpen(false)}
        onSubmit={handleComposeSubmit}
      />

      {/* RFC 5322 .eml & JSON Backup Modal */}
      <ImportExportModal
        open={importExportOpen}
        selectedThread={selectedThread}
        onClose={() => setImportExportOpen(false)}
        onImportEml={handleImportEml}
        onExportSelectedEml={() => {
          if (selectedThread) handleExportEml(selectedThread);
        }}
        onExportJsonBackup={handleExportJsonBackup}
        onImportJsonBackup={handleImportJsonBackup}
        onResetDemoMailbox={handleResetDemoMailbox}
      />

      {/* Keyboard Shortcuts Reference Modal */}
      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  );
}
