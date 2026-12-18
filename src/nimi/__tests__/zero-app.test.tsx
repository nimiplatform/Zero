import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { ZERO_STORAGE_KEY } from '../../mail/storage';
import {
  getActiveNimiOperationCount,
  NIMI_CONNECTION_REQUIRED_REASON_CODE,
  registerActiveNimiOperation,
  setRequireRuntimeOverride,
  startPassiveNimiLifecycleObserver,
} from '../runtime';

describe('Zero App 3-Pane UX & Nimi v2 non-intrusive contract', () => {
  beforeEach(() => {
    window.localStorage.clear();
    setRequireRuntimeOverride(null);
  });

  afterEach(() => {
    cleanup();
    setRequireRuntimeOverride(null);
    document.querySelectorAll('nimi-shell').forEach((el) => el.remove());
  });

  it('renders 3-pane unified inbox immediately with live counts, search, category tabs, and folder switching', () => {
    render(<App />);

    expect(screen.getByTestId('zero-unread-count')).toHaveTextContent('7');
    expect(screen.getByTestId('zero-drafts-count')).toHaveTextContent('1');
    expect(screen.getAllByTestId('zero-thread-row')).toHaveLength(10);

    // Search filters instantaneously
    const search = screen.getByTestId('zero-search-input');
    fireEvent.change(search, { target: { value: 'Kyoto' } });
    expect(screen.getAllByTestId('zero-thread-row')).toHaveLength(1);
    fireEvent.change(search, { target: { value: '' } });
    expect(screen.getAllByTestId('zero-thread-row')).toHaveLength(10);

    // Switch folders: Drafts -> Sent -> Archive -> Inbox
    fireEvent.click(screen.getByTestId('zero-nav-drafts'));
    expect(screen.getAllByTestId('zero-thread-row')).toHaveLength(1);

    fireEvent.click(screen.getByTestId('zero-nav-sent'));
    expect(screen.getAllByTestId('zero-thread-row').length).toBeGreaterThanOrEqual(3);

    fireEvent.click(screen.getByTestId('zero-nav-archive'));
    expect(screen.queryAllByTestId('zero-thread-row')).toHaveLength(0);

    fireEvent.click(screen.getByTestId('zero-nav-inbox'));
    expect(screen.getAllByTestId('zero-thread-row')).toHaveLength(10);
  });

  it('supports Superhuman-style keyboard shortcuts: j/k move, e archive, s star, r reply, c compose', () => {
    render(<App />);

    const initialRows = screen.getAllByTestId('zero-thread-row');
    expect(initialRows[0]).toHaveAttribute('data-selected', 'true');

    // j moves down to second thread, k moves back up
    fireEvent.keyDown(window, { key: 'j' });
    expect(screen.getAllByTestId('zero-thread-row')[1]).toHaveAttribute('data-selected', 'true');

    fireEvent.keyDown(window, { key: 'k' });
    expect(screen.getAllByTestId('zero-thread-row')[0]).toHaveAttribute('data-selected', 'true');

    // s toggles star on selected thread
    const firstId = initialRows[0].getAttribute('data-thread-id');
    fireEvent.keyDown(window, { key: 's' });
    expect(window.localStorage.getItem(ZERO_STORAGE_KEY)).toContain(firstId!);

    // e archives selected thread -> inbox shrinks from 10 to 9 and Archive count rises to 1
    fireEvent.keyDown(window, { key: 'e' });
    expect(screen.getAllByTestId('zero-thread-row')).toHaveLength(9);
    expect(screen.getByTestId('zero-nav-archive')).toHaveTextContent('1');

    // r opens inline reply composer
    fireEvent.keyDown(window, { key: 'r' });
    expect(screen.getByTestId('zero-inline-composer')).toBeInTheDocument();

    // c opens Compose modal when focus is outside editable inputs
    fireEvent.keyDown(window, { key: 'c' });
    expect(screen.getByTestId('zero-compose-modal')).toBeInTheDocument();
  });

  it('mounts <nimi-model-pill slot-id="mail_copilot"> ONLY inside the on-demand AI Mail Copilot drawer', () => {
    render(<App />);

    // Zero model pills outside drawer
    expect(document.querySelectorAll('nimi-model-pill')).toHaveLength(0);
    expect(screen.queryByTestId('zero-ai-drawer')).not.toBeInTheDocument();

    // Open AI Mail Copilot -> pill mounts exclusively inside zero-ai-drawer
    fireEvent.click(screen.getByTestId('zero-open-ai-btn'));
    const drawer = screen.getByTestId('zero-ai-drawer');
    expect(drawer).toBeInTheDocument();

    const pills = drawer.querySelectorAll('nimi-model-pill');
    expect(pills).toHaveLength(1);
    expect(pills[0].getAttribute('slot-id')).toBe('mail_copilot');
  });

  it('drafts a reply with AI Mail Copilot and saves it to Drafts with persisted count update', async () => {
    const controller = new AbortController();
    const mockReply = JSON.stringify({
      subject: 'Re: Q1 Platform Architecture Review & Local-First Sync RFC',
      body: 'Hi Maya,\n\nSigned off on Section 4. Happy to lead the 15-minute walkthrough Thursday at 2pm PT.\n\n— Alex',
      keyPoints: ['Signed off on Section 4', 'Volunteered for Thursday walkthrough'],
    });

    setRequireRuntimeOverride(async () => ({
      ok: true as const,
      scope: {
        signal: controller.signal,
        client: {
          ai: {
            text: {
              streamTurn: async () => ({
                cancel: async () => undefined,
                async *[Symbol.asyncIterator]() {
                  yield { type: 'delta' as const, text: mockReply };
                  yield { type: 'completed' as const };
                },
              }),
            },
          },
        },
      } as never,
    }));

    render(<App />);
    expect(screen.getByTestId('zero-drafts-count')).toHaveTextContent('1');

    fireEvent.click(screen.getByTestId('zero-open-ai-btn'));
    fireEvent.click(screen.getByTestId('zero-ai-draft-btn'));

    const saveDraftBtn = await screen.findByTestId('zero-ai-save-draft-btn');
    fireEvent.click(saveDraftBtn);

    await waitFor(() => {
      expect(screen.getByTestId('zero-drafts-count')).toHaveTextContent('2');
    });
    expect(window.localStorage.getItem(ZERO_STORAGE_KEY)).toContain(
      'Happy to lead the 15-minute walkthrough Thursday at 2pm PT',
    );
  });

  it('shows zero-ai-error on genuine model failure while keeping connection-required clean', async () => {
    // 1. connection-required -> no zero-ai-error shown
    setRequireRuntimeOverride(async () => ({
      ok: false as const,
      reason: 'disconnected',
      reasonCode: NIMI_CONNECTION_REQUIRED_REASON_CODE,
      prompted: true,
    }) as never);

    render(<App />);
    fireEvent.click(screen.getByTestId('zero-open-ai-btn'));
    fireEvent.click(screen.getByTestId('zero-ai-draft-btn'));

    await waitFor(() => {
      expect(screen.queryByTestId('zero-ai-error')).not.toBeInTheDocument();
    });

    // 2. Real model failure -> displays zero-ai-error
    const controller = new AbortController();
    setRequireRuntimeOverride(async () => ({
      ok: true as const,
      scope: {
        signal: controller.signal,
        client: {
          ai: {
            text: {
              streamTurn: async () => ({
                cancel: async () => undefined,
                async *[Symbol.asyncIterator]() {
                  yield {
                    type: 'failed' as const,
                    reasonCode: 'MODEL_UNAVAILABLE',
                    actionHint: 'Select a text model in Nimi Center',
                  };
                },
              }),
            },
          },
        },
      } as never,
    }));

    fireEvent.click(screen.getByTestId('zero-ai-draft-btn'));
    const errorEl = await screen.findByTestId('zero-ai-error');
    expect(errorEl).toHaveTextContent('MODEL_UNAVAILABLE');
  });

  it('retains local threads and unsent reply drafts on transient nimi:scope-change({ scope: null, retained: true }) while aborting active AI ops', () => {
    const shellEl = document.createElement('nimi-shell');
    shellEl.setAttribute('app-id', 'io.github.nimiplatform.zero');
    document.body.appendChild(shellEl);

    render(<App />);

    // Open inline reply composer and type an unsent draft
    fireEvent.keyDown(window, { key: 'r' });
    const replyBox = screen.getByTestId('zero-reply-textarea') as HTMLTextAreaElement;
    fireEvent.change(replyBox, {
      target: { value: 'Unsent reply draft that must survive transient disconnect!' },
    });
    expect(replyBox.value).toContain('Unsent reply draft');

    // Register an active operation & passive observer
    const cancelSpy = vi.fn();
    const unregister = registerActiveNimiOperation(cancelSpy);
    const onTransient = vi.fn();
    const stopExtraObserver = startPassiveNimiLifecycleObserver({
      onTransientDisconnect: onTransient,
    });

    expect(getActiveNimiOperationCount()).toBeGreaterThanOrEqual(1);

    // Fire transient disconnect
    shellEl.dispatchEvent(
      new CustomEvent('nimi:scope-change', {
        detail: {
          scope: null,
          retained: true,
          reason: 'transient-disconnect',
        },
      }),
    );

    // Active AI op is aborted, while all local threads AND the unsent reply draft remain 100% intact!
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(onTransient).toHaveBeenCalledTimes(1);
    expect(screen.getAllByTestId('zero-thread-row')).toHaveLength(10);
    expect((screen.getByTestId('zero-reply-textarea') as HTMLTextAreaElement).value).toBe(
      'Unsent reply draft that must survive transient disconnect!',
    );

    unregister();
    stopExtraObserver();
  });
});
