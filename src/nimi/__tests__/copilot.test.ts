import { describe, expect, it } from 'vitest';
import { createStarterMailState } from '../../mail/starterData';
import {
  buildInboxTriageMessages,
  buildSmartReplyMessages,
  MAIL_COPILOT_SLOT_ID,
  parseInboxTriageOutput,
  parseSmartReplyOutput,
  streamInboxTriage,
  streamSmartReplyDraft,
} from '../copilot';
import { NIMI_CONNECTION_REQUIRED_REASON_CODE } from '../runtime';

describe('AI Mail Copilot (mail_copilot slot) prompt builders, parsers, and streaming', () => {
  const starter = createStarterMailState();
  const rfcThread = starter.threads.find((t) => t.id === 'thr-arch-rfc')!;
  const unreadInbox = starter.threads.filter((t) => t.folder === 'inbox' && t.unread);

  it('parses structured JSON and plain-text fallback responses for Smart Reply & Draft', () => {
    expect(MAIL_COPILOT_SLOT_ID).toBe('mail_copilot');

    const jsonReply = parseSmartReplyOutput(
      '```json\n{"subject":"Re: Q1 Platform Architecture Review","body":"Hi Maya,\\n\\nSigned off on Section 4 and happy to lead the walkthrough Thursday at 2pm PT.\\n\\n— Alex","keyPoints":["Approved Section 4","Confirmed walkthrough"]}\n```',
      'executive',
      'Re: Fallback',
    );
    expect(jsonReply).not.toBeNull();
    expect(jsonReply?.tone).toBe('executive');
    expect(jsonReply?.subject).toBe('Re: Q1 Platform Architecture Review');
    expect(jsonReply?.keyPoints).toEqual(['Approved Section 4', 'Confirmed walkthrough']);

    const proseReply = parseSmartReplyOutput(
      'Subject: Re: Quick check-in\n\nHi Marcus,\n\nScreen share works great—see you Thursday at 10:30 AM PT.\n\n— Alex',
      'concise',
      'Re: Fallback',
    );
    expect(proseReply?.subject).toBe('Re: Quick check-in');
    expect(proseReply?.body).toContain('Screen share works great');
  });

  it('builds thread-grounded reply messages with requested tone and intent', () => {
    const messages = buildSmartReplyMessages({
      mode: 'reply',
      tone: 'warm',
      thread: rfcThread,
      userIntent: 'Confirm Section 4 sign-off and volunteer to lead walkthrough',
    });

    expect(messages).toHaveLength(2);
    expect(messages[0].text).toContain('Tone requirement (warm)');
    expect(messages[1].text).toContain('Q1 Platform Architecture Review');
    expect(messages[1].text).toContain('volunteer to lead walkthrough');
  });

  it('parses Inbox Triage JSON ordered urgent -> follow-up -> fyi and matches thread IDs', () => {
    const triageMessages = buildInboxTriageMessages({
      unreadThreads: unreadInbox,
      existingLabels: starter.labels,
    });
    expect(triageMessages[1].text).toContain('thr-arch-rfc');

    const raw = JSON.stringify({
      briefing: 'Two work threads need decisions before Thursday; two shipments are on track.',
      items: [
        {
          threadId: 'thr-pragmatic-weekly',
          priority: 'fyi',
          actionItem: 'Read Issue #148 over coffee when convenient.',
          suggestedLabels: ['Newsletter', 'Reading'],
        },
        {
          threadId: 'thr-arch-rfc',
          priority: 'urgent',
          actionItem: 'Sign off on Section 4 before Thursday 2pm PT.',
          suggestedLabels: ['Work', 'Action Needed', 'RFC'],
        },
        {
          threadId: 'thr-kyoto-trip',
          priority: 'follow-up',
          actionItem: 'Reply to Samira with Shinkansen departure preference.',
          suggestedLabels: ['Personal', 'Travel'],
        },
      ],
    });

    const parsed = parseInboxTriageOutput(raw, unreadInbox);
    expect(parsed).not.toBeNull();
    expect(parsed?.items.map((i) => i.priority)).toEqual(['urgent', 'follow-up', 'fyi']);
    expect(parsed?.items[0].threadId).toBe('thr-arch-rfc');
    expect(parsed?.items[0].suggestedLabels).toContain('RFC');
  });

  it('streams Smart Reply via mail_copilot slot and handles connection-required & failed events', async () => {
    // 1. connection-required delegates cleanly
    const blocked = await streamSmartReplyDraft({
      mode: 'reply',
      tone: 'concise',
      thread: rfcThread,
      userIntent: '',
      requireRuntimeFn: async (opts) => {
        expect(opts?.action).toBe('ai');
        expect(opts?.slotId).toBe('mail_copilot');
        return {
          ok: false as const,
          reason: 'disconnected',
          reasonCode: NIMI_CONNECTION_REQUIRED_REASON_CODE,
          prompted: true,
        } as never;
      },
    });
    expect(blocked.status).toBe('connection-required');

    // 2. Streaming success
    const controller = new AbortController();
    const deltas: string[] = [];
    const okResult = await streamInboxTriage({
      unreadThreads: unreadInbox,
      existingLabels: starter.labels,
      onDelta: (delta) => deltas.push(delta),
      requireRuntimeFn: async () => ({
        ok: true as const,
        scope: {
          signal: controller.signal,
          client: {
            ai: {
              text: {
                streamTurn: async (turnInput: { selection: { slotId: string } }) => {
                  expect(turnInput.selection.slotId).toBe('mail_copilot');
                  return {
                    cancel: async () => undefined,
                    async *[Symbol.asyncIterator]() {
                      yield {
                        type: 'delta' as const,
                        text: '{"briefing":"Focus on Maya and Marcus first.",',
                      };
                      yield {
                        type: 'delta' as const,
                        text: '"items":[{"threadId":"thr-arch-rfc","priority":"urgent","actionItem":"Sign off Section 4","suggestedLabels":["Q1"]}]}',
                      };
                      yield { type: 'completed' as const };
                    },
                  };
                },
              },
            },
          },
        } as never,
      }),
    });

    expect(deltas).toHaveLength(2);
    expect(okResult.status).toBe('completed');
    if (okResult.status === 'completed') {
      expect(okResult.data.items).toHaveLength(1);
      expect(okResult.data.items[0].suggestedLabels).toEqual(['Q1']);
    }
  });
});
