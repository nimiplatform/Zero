import type {
  NimiLocalAppTextMessage,
  NimiLocalAppTextTurnEvent,
  NimiLocalAppTextTurnInput,
} from '@nimiplatform/sdk/app';
import { getThreadPrimarySender } from '../mail/store';
import type { MailLabel, MailThread } from '../mail/types';
import {
  guardNimiRuntime,
  isNimiConnectionRequiredResult,
  registerActiveNimiOperation,
  type NimiRequireRuntimeBlockedResult,
  type RequireRuntimeFn,
} from './runtime';

export const MAIL_COPILOT_SLOT_ID = 'mail_copilot';

export type ReplyTone = 'concise' | 'warm' | 'executive';
export type TriagePriority = 'urgent' | 'follow-up' | 'fyi';

export interface SmartReplyDraft {
  readonly subject: string;
  readonly body: string;
  readonly tone: ReplyTone;
  readonly keyPoints: readonly string[];
  readonly rawText: string;
}

export interface InboxTriageItem {
  readonly threadId: string;
  readonly subject: string;
  readonly senderName: string;
  readonly priority: TriagePriority;
  readonly actionItem: string;
  readonly suggestedLabels: readonly string[];
}

export interface InboxTriageReport {
  readonly briefing: string;
  readonly items: readonly InboxTriageItem[];
  readonly rawText: string;
}

export type CopilotStreamResult<T> =
  | { readonly status: 'completed'; readonly data: T }
  | { readonly status: 'cancelled'; readonly partialText: string }
  | { readonly status: 'connection-required'; readonly blocked: NimiRequireRuntimeBlockedResult }
  | { readonly status: 'failed'; readonly message: string; readonly partialText: string };

type RawStreamOutcome =
  | { readonly status: 'completed'; readonly text: string }
  | { readonly status: 'cancelled'; readonly partialText: string }
  | { readonly status: 'connection-required'; readonly blocked: NimiRequireRuntimeBlockedResult }
  | { readonly status: 'failed'; readonly message: string; readonly partialText: string };

async function runCopilotTextStream(input: {
  readonly feature: string;
  readonly messages: readonly NimiLocalAppTextMessage[];
  readonly temperature?: number;
  readonly maxTokens?: number;
  readonly signal?: AbortSignal;
  readonly onDelta?: (delta: string, accumulated: string) => void;
  readonly requireRuntimeFn?: RequireRuntimeFn;
}): Promise<RawStreamOutcome> {
  const guardFn = input.requireRuntimeFn ?? guardNimiRuntime;
  const guard = await guardFn({
    feature: input.feature,
    action: 'ai',
    slotId: MAIL_COPILOT_SLOT_ID,
    ...(input.signal ? { signal: input.signal } : {}),
  });

  if (isNimiConnectionRequiredResult(guard) || !guard.ok) {
    return { status: 'connection-required', blocked: guard };
  }

  const scope = guard.scope;
  if (scope.signal.aborted || input.signal?.aborted) {
    return { status: 'cancelled', partialText: '' };
  }

  let cancelled = false;
  let streamCancel: (() => Promise<void>) | null = null;
  const triggerCancel = () => {
    if (cancelled) return;
    cancelled = true;
    void streamCancel?.().catch(() => undefined);
  };

  const unregister = registerActiveNimiOperation(triggerCancel);
  const onAbort = () => triggerCancel();
  input.signal?.addEventListener('abort', onAbort, { once: true });
  scope.signal.addEventListener('abort', onAbort, { once: true });

  let accumulated = '';
  let sawTerminal = false;

  try {
    const turnInput: NimiLocalAppTextTurnInput = {
      selection: { slotId: MAIL_COPILOT_SLOT_ID },
      messages: [...input.messages],
      ...(input.temperature !== undefined ? { temperature: input.temperature } : {}),
      ...(input.maxTokens !== undefined ? { maxTokens: input.maxTokens } : {}),
    };

    const stream = await scope.client.ai.text.streamTurn(turnInput);
    streamCancel = () => stream.cancel();

    if (cancelled || scope.signal.aborted || input.signal?.aborted) {
      await stream.cancel().catch(() => undefined);
      return { status: 'cancelled', partialText: accumulated };
    }

    for await (const event of stream as AsyncIterable<NimiLocalAppTextTurnEvent>) {
      if (cancelled || scope.signal.aborted || input.signal?.aborted) {
        await stream.cancel().catch(() => undefined);
        return { status: 'cancelled', partialText: accumulated };
      }

      if (event.type === 'delta' && event.text) {
        accumulated += event.text;
        input.onDelta?.(event.text, accumulated);
      } else if (event.type === 'completed') {
        sawTerminal = true;
        return { status: 'completed', text: accumulated };
      } else if (event.type === 'failed') {
        sawTerminal = true;
        const message = event.actionHint
          ? `${event.reasonCode}: ${event.actionHint}`
          : `AI generation failed (${event.reasonCode || 'unknown'})`;
        return { status: 'failed', message, partialText: accumulated };
      }
    }

    if (!sawTerminal) {
      if (cancelled) {
        return { status: 'cancelled', partialText: accumulated };
      }
      if (accumulated.trim().length > 0) {
        return { status: 'completed', text: accumulated };
      }
      return {
        status: 'failed',
        message: 'Stream ended before returning text.',
        partialText: accumulated,
      };
    }

    return { status: 'completed', text: accumulated };
  } catch (error) {
    if (cancelled || scope.signal.aborted || input.signal?.aborted) {
      return { status: 'cancelled', partialText: accumulated };
    }
    if (isNimiConnectionRequiredResult(error)) {
      return { status: 'connection-required', blocked: error };
    }
    return {
      status: 'failed',
      message: error instanceof Error ? error.message : String(error),
      partialText: accumulated,
    };
  } finally {
    unregister();
    input.signal?.removeEventListener('abort', onAbort);
    scope.signal.removeEventListener('abort', onAbort);
  }
}

function extractJsonBlock(rawText: string): unknown | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const candidate = fenced ? fenced[1].trim() : trimmed;

  try {
    return JSON.parse(candidate) as unknown;
  } catch {
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(candidate.slice(firstBrace, lastBrace + 1)) as unknown;
      } catch {
        return null;
      }
    }
    return null;
  }
}

// ============================================================================
// 1. Smart Reply & Draft Composer
// ============================================================================

const TONE_GUIDANCE: Readonly<Record<ReplyTone, string>> = {
  concise: 'Crisp, direct, and minimal—short sentences with zero filler.',
  warm: 'Friendly, thoughtful, and human—collaborative and approachable.',
  executive: 'Structured, decisive, and action-oriented—clear next steps and ownership.',
};

export function buildSmartReplyMessages(input: {
  readonly mode: 'reply' | 'new';
  readonly tone: ReplyTone;
  readonly thread?: MailThread | null;
  readonly userIntent: string;
}): readonly NimiLocalAppTextMessage[] {
  const systemPrompt = [
    'You are Zero AI Mail Copilot. Write a realistic, ready-to-send email reply or new email draft signed as "Alex".',
    `Tone requirement (${input.tone}): ${TONE_GUIDANCE[input.tone]}`,
    'Respond ONLY with valid JSON matching this exact schema (no commentary outside JSON):',
    '{"subject":"Email subject line","body":"Full email body with greeting, clear paragraphs, and sign-off","keyPoints":["short summary of decision 1","short summary of decision 2"]}',
  ].join('\n');

  const parts: string[] = [];

  if (input.mode === 'reply' && input.thread) {
    const recentMessages = input.thread.messages.slice(-4);
    const transcript =
      recentMessages.length > 0
        ? recentMessages
            .map(
              (m) =>
                `From: ${m.from.name} <${m.from.email}>\nDate: ${m.date}\nBody:\n${m.body.slice(0, 900)}`,
            )
            .join('\n\n---\n\n')
        : input.thread.draft?.body ?? input.thread.snippet;

    parts.push(`Thread Subject: ${input.thread.subject}`);
    parts.push(`Conversation Context:\n${transcript}`);
    parts.push(
      input.userIntent.trim()
        ? `User reply instructions / bullet points:\n${input.userIntent.trim()}`
        : 'User reply instructions: Draft a helpful, directly relevant reply addressing every open question in the latest message.',
    );
  } else {
    parts.push('Task: Compose a brand-new email from the user bullet points below.');
    parts.push(`User bullet points:\n${input.userIntent.trim()}`);
  }

  return [
    { role: 'system', text: systemPrompt },
    { role: 'user', text: parts.join('\n\n') },
  ];
}

export function parseSmartReplyOutput(
  rawModelOutput: string,
  tone: ReplyTone,
  fallbackSubject: string,
): SmartReplyDraft | null {
  const trimmed = rawModelOutput.trim();
  if (!trimmed) return null;

  const parsed = extractJsonBlock(trimmed);
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const obj = parsed as Record<string, unknown>;
    const body = typeof obj.body === 'string' ? obj.body.trim() : '';
    if (body) {
      const subject =
        typeof obj.subject === 'string' && obj.subject.trim()
          ? obj.subject.trim()
          : fallbackSubject;
      const keyPoints = Array.isArray(obj.keyPoints)
        ? obj.keyPoints
            .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
            .map((item) => item.trim())
            .slice(0, 4)
        : [];
      return {
        subject,
        body,
        tone,
        keyPoints,
        rawText: trimmed,
      };
    }
  }

  // Fallback for plain-text or "Subject: ...\n\n..." responses
  const subjectMatch = /^(?:\*\*)?Subject(?:\*\*)?\s*:\s*(.+)$/im.exec(trimmed);
  const subject = subjectMatch ? subjectMatch[1].trim() : fallbackSubject;
  const cleanedBody = subjectMatch
    ? trimmed.replace(subjectMatch[0], '').trim()
    : trimmed;

  if (!cleanedBody) return null;

  return {
    subject,
    body: cleanedBody,
    tone,
    keyPoints: [],
    rawText: trimmed,
  };
}

export async function streamSmartReplyDraft(input: {
  readonly mode: 'reply' | 'new';
  readonly tone: ReplyTone;
  readonly thread?: MailThread | null;
  readonly userIntent: string;
  readonly signal?: AbortSignal;
  readonly onDelta?: (delta: string, accumulated: string) => void;
  readonly requireRuntimeFn?: RequireRuntimeFn;
}): Promise<CopilotStreamResult<SmartReplyDraft>> {
  if (input.mode === 'reply' && !input.thread) {
    return {
      status: 'failed',
      message: 'Select an email thread first, or switch to New Email from Bullets.',
      partialText: '',
    };
  }
  if (input.mode === 'new' && !input.userIntent.trim()) {
    return {
      status: 'failed',
      message: 'Add a few bullet points describing the email you want to draft.',
      partialText: '',
    };
  }

  const fallbackSubject =
    input.mode === 'reply' && input.thread
      ? input.thread.subject.toLowerCase().startsWith('re:')
        ? input.thread.subject
        : `Re: ${input.thread.subject}`
      : 'Quick follow-up';

  const messages = buildSmartReplyMessages({
    mode: input.mode,
    tone: input.tone,
    thread: input.thread,
    userIntent: input.userIntent,
  });

  const result = await runCopilotTextStream({
    feature: 'Smart Reply & Draft Composer',
    messages,
    temperature: 0.35,
    maxTokens: 900,
    signal: input.signal,
    onDelta: input.onDelta,
    requireRuntimeFn: input.requireRuntimeFn,
  });

  if (result.status !== 'completed') return result;

  const draft = parseSmartReplyOutput(result.text, input.tone, fallbackSubject);
  if (!draft) {
    return {
      status: 'failed',
      message: 'Could not extract an email draft from the model response.',
      partialText: result.text,
    };
  }

  return { status: 'completed', data: draft };
}

// ============================================================================
// 2. Inbox Triage & Action Extractor
// ============================================================================

const VALID_PRIORITIES: readonly TriagePriority[] = ['urgent', 'follow-up', 'fyi'];

export function buildInboxTriageMessages(input: {
  readonly unreadThreads: readonly MailThread[];
  readonly existingLabels: readonly MailLabel[];
}): readonly NimiLocalAppTextMessage[] {
  const labelNames = input.existingLabels.map((l) => l.name).join(', ');
  const systemPrompt = [
    'You are Zero AI Inbox Triage Assistant. Scan the unread inbox threads below and return a prioritized briefing with concrete follow-up action items and suggested labels.',
    'Respond ONLY with valid JSON matching this exact schema (no commentary outside JSON):',
    '{"briefing":"2-3 sentence executive summary of what needs attention today.","items":[{"threadId":"exact thread id from input","priority":"urgent|follow-up|fyi","actionItem":"Specific concise next action (or No action required)","suggestedLabels":["Work","Action Needed"]}]}',
    'Rules:',
    '- Order items with urgent first, then follow-up, then fyi.',
    '- Reuse existing label names whenever they fit.',
    '- Include every provided unread thread id at most once.',
  ].join('\n');

  const threadDigest = input.unreadThreads
    .slice(0, 12)
    .map((thread) => {
      const sender = getThreadPrimarySender(thread);
      const latest = thread.messages[thread.messages.length - 1];
      return [
        `ThreadID: ${thread.id}`,
        `From: ${sender.name} <${sender.email}>`,
        `Category: ${thread.category}`,
        `Subject: ${thread.subject}`,
        `CurrentLabels: ${thread.labels.join(', ') || 'none'}`,
        `Excerpt: ${(latest?.body ?? thread.snippet).slice(0, 360)}`,
      ].join('\n');
    })
    .join('\n\n---\n\n');

  return [
    { role: 'system', text: systemPrompt },
    {
      role: 'user',
      text: `Available labels: ${labelNames}\n\nUnread Inbox Threads (${input.unreadThreads.length}):\n\n${threadDigest}`,
    },
  ];
}

export function parseInboxTriageOutput(
  rawModelOutput: string,
  unreadThreads: readonly MailThread[],
): InboxTriageReport | null {
  const trimmed = rawModelOutput.trim();
  if (!trimmed) return null;

  const byId = new Map(unreadThreads.map((t) => [t.id, t]));
  const parsed = extractJsonBlock(trimmed);

  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const obj = parsed as Record<string, unknown>;
    const briefing =
      typeof obj.briefing === 'string' && obj.briefing.trim()
        ? obj.briefing.trim()
        : typeof obj.summary === 'string' && obj.summary.trim()
          ? obj.summary.trim()
          : `Reviewed ${unreadThreads.length} unread inbox threads.`;

    const items: InboxTriageItem[] = [];
    const seenIds = new Set<string>();

    if (Array.isArray(obj.items)) {
      for (const rawItem of obj.items) {
        if (!rawItem || typeof rawItem !== 'object') continue;
        const entry = rawItem as Record<string, unknown>;
        const candidateId = typeof entry.threadId === 'string' ? entry.threadId.trim() : '';
        const candidateSubject =
          typeof entry.subject === 'string' ? entry.subject.trim().toLowerCase() : '';

        const matchedThread =
          byId.get(candidateId) ??
          unreadThreads.find(
            (t) =>
              !seenIds.has(t.id) &&
              candidateSubject &&
              t.subject.toLowerCase().includes(candidateSubject),
          );

        if (!matchedThread || seenIds.has(matchedThread.id)) continue;
        seenIds.add(matchedThread.id);

        const rawPriority =
          typeof entry.priority === 'string' ? entry.priority.trim().toLowerCase() : '';
        const priority: TriagePriority = VALID_PRIORITIES.includes(
          rawPriority as TriagePriority,
        )
          ? (rawPriority as TriagePriority)
          : 'follow-up';

        const actionItem =
          typeof entry.actionItem === 'string' && entry.actionItem.trim()
            ? entry.actionItem.trim()
            : typeof entry.action === 'string' && entry.action.trim()
              ? entry.action.trim()
              : 'Review and archive or reply.';

        const suggestedLabels = Array.isArray(entry.suggestedLabels)
          ? [
              ...new Set(
                entry.suggestedLabels
                  .filter((l): l is string => typeof l === 'string' && l.trim().length > 0)
                  .map((l) => l.trim())
                  .slice(0, 4),
              ),
            ]
          : [];

        const sender = getThreadPrimarySender(matchedThread);
        items.push({
          threadId: matchedThread.id,
          subject: matchedThread.subject,
          senderName: sender.name,
          priority,
          actionItem,
          suggestedLabels,
        });
      }
    }

    const order: Readonly<Record<TriagePriority, number>> = {
      urgent: 0,
      'follow-up': 1,
      fyi: 2,
    };
    items.sort((a, b) => order[a.priority] - order[b.priority]);

    return {
      briefing,
      items,
      rawText: trimmed,
    };
  }

  // Fallback for prose output
  return {
    briefing: trimmed.slice(0, 600),
    items: unreadThreads.slice(0, 5).map((thread) => {
      const sender = getThreadPrimarySender(thread);
      return {
        threadId: thread.id,
        subject: thread.subject,
        senderName: sender.name,
        priority: thread.category === 'priority' ? 'follow-up' : 'fyi',
        actionItem: 'Review message and decide whether to reply or archive.',
        suggestedLabels: thread.category === 'priority' ? ['Action Needed'] : [],
      };
    }),
    rawText: trimmed,
  };
}

export async function streamInboxTriage(input: {
  readonly unreadThreads: readonly MailThread[];
  readonly existingLabels: readonly MailLabel[];
  readonly signal?: AbortSignal;
  readonly onDelta?: (delta: string, accumulated: string) => void;
  readonly requireRuntimeFn?: RequireRuntimeFn;
}): Promise<CopilotStreamResult<InboxTriageReport>> {
  if (input.unreadThreads.length === 0) {
    return {
      status: 'failed',
      message: 'Inbox Zero achieved — there are no unread inbox threads to triage.',
      partialText: '',
    };
  }

  const messages = buildInboxTriageMessages({
    unreadThreads: input.unreadThreads,
    existingLabels: input.existingLabels,
  });

  const result = await runCopilotTextStream({
    feature: 'Inbox Triage & Action Extractor',
    messages,
    temperature: 0.25,
    maxTokens: 1100,
    signal: input.signal,
    onDelta: input.onDelta,
    requireRuntimeFn: input.requireRuntimeFn,
  });

  if (result.status !== 'completed') return result;

  const report = parseInboxTriageOutput(result.text, input.unreadThreads);
  if (!report) {
    return {
      status: 'failed',
      message: 'Could not extract a triage briefing from the model response.',
      partialText: result.text,
    };
  }

  return { status: 'completed', data: report };
}
