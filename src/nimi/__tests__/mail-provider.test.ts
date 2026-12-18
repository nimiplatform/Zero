import { describe, expect, it, vi } from 'vitest';
import type { NimiAppIntegrationProvider } from '@nimiplatform/sdk/app';
import { createStarterMailState } from '../../mail/starterData';
import {
  attachZeroMailProvider,
  dispatchZeroMailOperation,
  serveZeroMailScope,
  ZERO_MAIL_INTEGRATION_ID,
  ZERO_MAIL_LIST_UNREAD_OP,
  ZERO_MAIL_OPERATIONS,
  ZERO_MAIL_SEARCH_THREADS_OP,
  type ListUnreadOutput,
  type SearchThreadsOutput,
} from '../mail-provider';
import { guardNimiIntegrationRuntime, setRequireRuntimeOverride } from '../runtime';

describe('Zero integration.provide (io.github.nimiplatform.zero.mail.v1)', () => {
  const starter = createStarterMailState();

  it('declares mail.list_unread and mail.search_threads with retryPolicy="none" and supportsCancel=false', () => {
    expect(ZERO_MAIL_OPERATIONS).toHaveLength(2);
    expect(ZERO_MAIL_OPERATIONS.map((op) => op.name)).toEqual([
      ZERO_MAIL_LIST_UNREAD_OP,
      ZERO_MAIL_SEARCH_THREADS_OP,
    ]);
    for (const op of ZERO_MAIL_OPERATIONS) {
      expect(op.effect).toBe('read');
      expect(op.retryPolicy).toBe('none');
      expect(op.supportsCancel).toBe(false);
      expect(() => JSON.parse(op.inputSchemaJson)).not.toThrow();
      expect(() => JSON.parse(op.outputSchemaJson)).not.toThrow();
    }
  });

  it('dispatches mail.list_unread filtered by category, label, and starredOnly', () => {
    const allUnread = dispatchZeroMailOperation(
      () => starter,
      ZERO_MAIL_LIST_UNREAD_OP,
      '{}',
    ) as ListUnreadOutput;
    expect(allUnread.totalUnread).toBe(7);

    const priorityStarred = dispatchZeroMailOperation(
      () => starter,
      ZERO_MAIL_LIST_UNREAD_OP,
      JSON.stringify({ category: 'priority', starredOnly: true }),
    ) as ListUnreadOutput;
    expect(priorityStarred.totalUnread).toBe(3);
    expect(priorityStarred.threads.every((t) => t.starred && t.unread)).toBe(true);

    const shippingUnread = dispatchZeroMailOperation(
      () => starter,
      ZERO_MAIL_LIST_UNREAD_OP,
      JSON.stringify({ label: 'Shipping' }),
    ) as ListUnreadOutput;
    expect(shippingUnread.totalUnread).toBe(2);
  });

  it('dispatches mail.search_threads across folder, query, and unreadOnly', () => {
    const byQuery = dispatchZeroMailOperation(
      () => starter,
      ZERO_MAIL_SEARCH_THREADS_OP,
      JSON.stringify({ query: 'Kyoto ryokan' }),
    ) as SearchThreadsOutput;
    expect(byQuery.totalMatched).toBe(1);
    expect(byQuery.threads[0].id).toBe('thr-kyoto-trip');

    const draftsOnly = dispatchZeroMailOperation(
      () => starter,
      ZERO_MAIL_SEARCH_THREADS_OP,
      JSON.stringify({ folder: 'drafts' }),
    ) as SearchThreadsOutput;
    expect(draftsOnly.totalMatched).toBe(1);
    expect(draftsOnly.threads[0].id).toBe('thr-draft-checklist');
  });

  it('rejects malformed input JSON and unknown operations with structured ZERO_* error codes', () => {
    expect(() =>
      dispatchZeroMailOperation(() => starter, ZERO_MAIL_LIST_UNREAD_OP, '{bad-json'),
    ).toThrow('ZERO_INVALID_INPUT');

    expect(() =>
      dispatchZeroMailOperation(() => starter, 'mail.delete_all', '{}'),
    ).toThrow('ZERO_UNSUPPORTED_OPERATION');
  });

  it('serves polled calls via direct scope.client.integration and unregisters cleanly on abort', async () => {
    const abortController = new AbortController();
    let pollCount = 0;

    const completeProvider = vi.fn(
      async (_input: { callId: string; resultJson: string; errorCode: string }) => undefined,
    );
    const unregisterProvider = vi.fn(async () => undefined);
    const registerProvider = vi.fn(async () => ({ targetRef: 'target-zero-1' }));
    const pollProvider = vi.fn(async () => {
      pollCount += 1;
      if (pollCount === 1) {
        return {
          calls: [
            {
              callId: 'call-zero-1',
              targetRef: 'target-zero-1',
              operation: ZERO_MAIL_SEARCH_THREADS_OP,
              inputJson: JSON.stringify({ query: 'Framework', folder: 'inbox' }),
            },
          ],
        };
      }
      abortController.abort();
      return { calls: [] };
    });

    const provider: NimiAppIntegrationProvider = {
      registerProvider,
      pollProvider,
      completeProvider,
      unregisterProvider,
    } as unknown as NimiAppIntegrationProvider;

    await serveZeroMailScope(provider, () => starter, abortController.signal);

    expect(registerProvider).toHaveBeenCalledWith(
      expect.objectContaining({
        integrationId: ZERO_MAIL_INTEGRATION_ID,
      }),
    );
    expect(completeProvider).toHaveBeenCalledTimes(1);
    const completed = completeProvider.mock.calls[0][0];
    expect(completed.callId).toBe('call-zero-1');
    expect(completed.errorCode).toBe('');
    const result = JSON.parse(completed.resultJson) as SearchThreadsOutput;
    expect(result.totalMatched).toBe(1);
    expect(result.threads[0].id).toBe('thr-framework-delivery');
    expect(unregisterProvider).toHaveBeenCalledWith({ targetRef: 'target-zero-1' });
  });

  it('omits action in requireNimiRuntime for integration calls and attaches passively to shell scope', async () => {
    const spy = vi.fn(async (_options?: Record<string, unknown>) => ({
      ok: false as const,
      reason: 'disconnected' as const,
      reasonCode: 'NIMI_CONNECTION_REQUIRED' as const,
      prompted: true,
    }));
    setRequireRuntimeOverride(spy as never);
    try {
      await guardNimiIntegrationRuntime({ feature: 'Mail Provider Check', silent: true });
      const passedOptions = spy.mock.calls[0][0] ?? {};
      expect(passedOptions.feature).toBe('Mail Provider Check');
      expect('action' in passedOptions).toBe(false);
    } finally {
      setRequireRuntimeOverride(null);
    }

    const fakeShell = new EventTarget() as unknown as {
      scope: unknown;
      addEventListener: EventTarget['addEventListener'];
      removeEventListener: EventTarget['removeEventListener'];
      dispatchEvent: EventTarget['dispatchEvent'];
    };
    const registerProvider = vi.fn(async () => ({ targetRef: 'target-live' }));
    const unregisterProvider = vi.fn(async () => undefined);
    const pollProvider = vi.fn(() => new Promise<{ calls: [] }>(() => undefined));
    const completeProvider = vi.fn(
      async (_input: { callId: string; resultJson: string; errorCode: string }) => undefined,
    );
    const scopeController = new AbortController();

    fakeShell.scope = {
      signal: scopeController.signal,
      client: {
        integration: {
          registerProvider,
          pollProvider,
          completeProvider,
          unregisterProvider,
        },
      },
    };

    const detach = attachZeroMailProvider({
      shell: fakeShell as never,
      readState: () => starter,
    });
    await Promise.resolve();
    expect(registerProvider).toHaveBeenCalledTimes(1);
    detach();
  });
});
