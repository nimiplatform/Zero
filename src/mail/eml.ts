import type { InboxCategory, MailAddress, MailMessage, MailThread } from './types';
import { CURRENT_USER } from './types';

export interface ParsedEmlMessage {
  readonly messageId: string;
  readonly inReplyTo?: string;
  readonly references: readonly string[];
  readonly from: MailAddress;
  readonly to: readonly MailAddress[];
  readonly cc: readonly MailAddress[];
  readonly subject: string;
  readonly date: string;
  readonly body: string;
  readonly headers: Readonly<Record<string, string>>;
}

function unfoldHeaders(rawHeaderBlock: string): Array<{ key: string; value: string }> {
  const lines = rawHeaderBlock.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const unfolded: string[] = [];

  for (const line of lines) {
    if (/^[ \t]/.test(line) && unfolded.length > 0) {
      unfolded[unfolded.length - 1] += ' ' + line.trim();
    } else if (line.trim().length > 0) {
      unfolded.push(line);
    }
  }

  const parsed: Array<{ key: string; value: string }> = [];
  for (const entry of unfolded) {
    const colon = entry.indexOf(':');
    if (colon <= 0) continue;
    const key = entry.slice(0, colon).trim().toLowerCase();
    const value = entry.slice(colon + 1).trim();
    parsed.push({ key, value });
  }
  return parsed;
}

function decodeBase64Utf8(raw: string): string {
  const cleaned = raw.replace(/\s+/g, '');
  try {
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(cleaned, 'base64').toString('utf8');
    }
    const binary = atob(cleaned);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  } catch {
    return raw;
  }
}

function decodeQuotedPrintableUtf8(raw: string): string {
  const softUnwrapped = raw.replace(/=\r?\n/g, '');
  const bytes: number[] = [];
  for (let i = 0; i < softUnwrapped.length; i += 1) {
    const ch = softUnwrapped[i];
    if (ch === '=' && i + 2 < softUnwrapped.length) {
      const hex = softUnwrapped.slice(i + 1, i + 3);
      if (/^[0-9A-Fa-f]{2}$/.test(hex)) {
        bytes.push(Number.parseInt(hex, 16));
        i += 2;
        continue;
      }
    }
    const code = softUnwrapped.charCodeAt(i);
    if (code < 128) {
      bytes.push(code);
    } else {
      const encoded = new TextEncoder().encode(ch);
      encoded.forEach((b) => bytes.push(b));
    }
  }
  try {
    return new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(bytes));
  } catch {
    return softUnwrapped;
  }
}

/**
 * Decodes RFC 2047 encoded-word header values (e.g. `=?UTF-8?B?...?=` or `=?UTF-8?Q?...?=`).
 */
export function decodeRfc2047Header(input: string): string {
  return input.replace(
    /=\?([^?]+)\?([BbQq])\?([^?]*)\?=/g,
    (_full, _charset: string, encoding: string, payload: string) => {
      if (encoding.toUpperCase() === 'B') {
        return decodeBase64Utf8(payload);
      }
      return decodeQuotedPrintableUtf8(payload.replace(/_/g, ' '));
    },
  );
}

export function parseMailAddress(raw: string): MailAddress {
  const decoded = decodeRfc2047Header(raw).trim();
  const angleMatch = /^(.*?)\s*<\s*([^<>\s]+@[^<>\s]+)\s*>$/.exec(decoded);
  if (angleMatch) {
    const rawName = angleMatch[1].trim().replace(/^["']|["']$/g, '').trim();
    const email = angleMatch[2].trim().toLowerCase();
    return {
      name: rawName || deriveNameFromEmail(email),
      email,
    };
  }
  const emailOnly = /([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/.exec(decoded);
  if (emailOnly) {
    const email = emailOnly[1].toLowerCase();
    return {
      name: deriveNameFromEmail(email),
      email,
    };
  }
  const fallbackEmail = decoded ? decoded.toLowerCase() : 'unknown@zero.local';
  return {
    name: decoded || 'Unknown Sender',
    email: fallbackEmail,
  };
}

export function parseAddressList(raw: string | undefined): MailAddress[] {
  if (!raw || !raw.trim()) return [];
  const parts: string[] = [];
  let current = '';
  let inQuotes = false;
  let angleDepth = 0;

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === '"' && raw[i - 1] !== '\\') {
      inQuotes = !inQuotes;
      current += ch;
    } else if (ch === '<' && !inQuotes) {
      angleDepth += 1;
      current += ch;
    } else if (ch === '>' && !inQuotes && angleDepth > 0) {
      angleDepth -= 1;
      current += ch;
    } else if (ch === ',' && !inQuotes && angleDepth === 0) {
      if (current.trim()) parts.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts.map(parseMailAddress);
}

export function deriveNameFromEmail(email: string): string {
  const local = email.split('@')[0] ?? 'contact';
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ') || email;
}

function stripHtmlToPlainText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function decodeBodyWithTransferEncoding(rawBody: string, encoding: string | undefined): string {
  const enc = (encoding ?? '').trim().toLowerCase();
  if (enc === 'base64') {
    return decodeBase64Utf8(rawBody);
  }
  if (enc === 'quoted-printable') {
    return decodeQuotedPrintableUtf8(rawBody);
  }
  return rawBody;
}

function extractMultipartBody(rawBody: string, boundary: string): string {
  const delimiter = `--${boundary}`;
  const segments = rawBody.split(delimiter).slice(1);
  let plainCandidate = '';
  let htmlCandidate = '';

  for (const seg of segments) {
    const trimmed = seg.trimStart();
    if (trimmed.startsWith('--')) break; // closing boundary
    const normalized = seg.replace(/\r\n/g, '\n').replace(/^\n/, '');
    const splitIndex = normalized.indexOf('\n\n');
    if (splitIndex === -1) continue;
    const partHeadersRaw = normalized.slice(0, splitIndex);
    const partBodyRaw = normalized.slice(splitIndex + 2).replace(/\n$/, '');
    const partHeaders = new Map<string, string>();
    for (const h of unfoldHeaders(partHeadersRaw)) {
      partHeaders.set(h.key, h.value);
    }

    const contentType = (partHeaders.get('content-type') ?? 'text/plain').toLowerCase();
    const transferEncoding = partHeaders.get('content-transfer-encoding');

    if (contentType.startsWith('multipart/')) {
      const nestedBoundary = /boundary="?([^";\s]+)"?/i.exec(contentType)?.[1];
      if (nestedBoundary) {
        const nested = extractMultipartBody(partBodyRaw, nestedBoundary);
        if (nested) return nested;
      }
      continue;
    }

    const decoded = decodeBodyWithTransferEncoding(partBodyRaw, transferEncoding);
    if (contentType.includes('text/plain') && !plainCandidate) {
      plainCandidate = decoded.trim();
    } else if (contentType.includes('text/html') && !htmlCandidate) {
      htmlCandidate = stripHtmlToPlainText(decoded);
    }
  }

  return plainCandidate || htmlCandidate || rawBody.trim();
}

function normalizeMessageId(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const match = /<[^>]+>/.exec(raw);
  if (match) return match[0];
  const cleaned = raw.trim();
  return cleaned ? `<${cleaned.replace(/^<|>$/g, '')}>` : undefined;
}

function extractReferences(raw: string | undefined): string[] {
  if (!raw) return [];
  const matches = raw.match(/<[^>]+>/g);
  return matches ? [...new Set(matches)] : [];
}

/**
 * Parses an RFC 5322 `.eml` text document into a typed email message.
 */
export function parseEml(rawSource: string): ParsedEmlMessage {
  const normalized = rawSource.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!normalized) {
    throw new Error('EML source is empty.');
  }

  const separatorIdx = normalized.indexOf('\n\n');
  const headerPart = separatorIdx === -1 ? normalized : normalized.slice(0, separatorIdx);
  const rawBody = separatorIdx === -1 ? '' : normalized.slice(separatorIdx + 2);

  const headerPairs = unfoldHeaders(headerPart);
  if (headerPairs.length === 0) {
    throw new Error('EML source is missing valid RFC 5322 headers.');
  }

  const headers: Record<string, string> = {};
  for (const { key, value } of headerPairs) {
    headers[key] = headers[key] ? `${headers[key]}, ${value}` : value;
  }

  const fromRaw = headers['from'];
  const subjectRaw = headers['subject'];
  if (!fromRaw && !subjectRaw) {
    throw new Error('EML source must include at least a From or Subject header.');
  }

  const from = parseMailAddress(fromRaw || 'imported@zero.local');
  const to = parseAddressList(headers['to']);
  const cc = parseAddressList(headers['cc']);
  const subject = decodeRfc2047Header(subjectRaw || '(No Subject)').trim() || '(No Subject)';

  let dateIso = new Date().toISOString();
  if (headers['date']) {
    const parsedDate = new Date(headers['date']);
    if (!Number.isNaN(parsedDate.getTime())) {
      dateIso = parsedDate.toISOString();
    }
  }

  const contentType = headers['content-type'] ?? 'text/plain; charset=utf-8';
  const boundary = /boundary="?([^";\s]+)"?/i.exec(contentType)?.[1];
  let body: string;

  if (boundary && contentType.toLowerCase().includes('multipart/')) {
    body = extractMultipartBody(rawBody, boundary);
  } else {
    const decoded = decodeBodyWithTransferEncoding(
      rawBody,
      headers['content-transfer-encoding'],
    );
    body = contentType.toLowerCase().includes('text/html')
      ? stripHtmlToPlainText(decoded)
      : decoded.trim();
  }

  const messageId =
    normalizeMessageId(headers['message-id']) ??
    `<import-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@zero.local>`;

  const inReplyTo = normalizeMessageId(headers['in-reply-to']);
  const references = extractReferences(headers['references']);

  return {
    messageId,
    ...(inReplyTo ? { inReplyTo } : {}),
    references,
    from,
    to: to.length > 0 ? to : [CURRENT_USER],
    cc,
    subject,
    date: dateIso,
    body,
    headers,
  };
}

function formatAddressHeader(addr: MailAddress): string {
  const safeName = addr.name.replace(/[\r\n"]/g, '').trim();
  if (!safeName || safeName.toLowerCase() === addr.email.toLowerCase()) {
    return addr.email;
  }
  const needsQuotes = /[,;<>@:\\]/.test(safeName);
  const formattedName = needsQuotes ? `"${safeName}"` : safeName;
  return `${formattedName} <${addr.email}>`;
}

function formatRfc5322Date(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) {
    return new Date().toUTCString();
  }
  return d.toUTCString();
}

/**
 * Serializes a single `MailMessage` (or the latest message of a thread with References)
 * into a compliant RFC 5322 `.eml` string with CRLF line endings.
 */
export function serializeMessageToEml(
  message: MailMessage,
  references: readonly string[] = [],
): string {
  const lines: string[] = [
    `From: ${formatAddressHeader(message.from)}`,
    `To: ${message.to.map(formatAddressHeader).join(', ')}`,
  ];

  if (message.cc && message.cc.length > 0) {
    lines.push(`Cc: ${message.cc.map(formatAddressHeader).join(', ')}`);
  }

  lines.push(`Subject: ${message.subject.replace(/[\r\n]+/g, ' ').trim()}`);
  lines.push(`Date: ${formatRfc5322Date(message.date)}`);
  lines.push(`Message-ID: ${message.messageId}`);

  if (message.inReplyTo) {
    lines.push(`In-Reply-To: ${message.inReplyTo}`);
  }
  if (references.length > 0) {
    lines.push(`References: ${references.join(' ')}`);
  }

  lines.push('MIME-Version: 1.0');
  lines.push('Content-Type: text/plain; charset="UTF-8"');
  lines.push('Content-Transfer-Encoding: 8bit');

  const normalizedBody = message.body.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  return `${lines.join('\r\n')}\r\n\r\n${normalizedBody.replace(/\n/g, '\r\n')}\r\n`;
}

/**
 * Exports the latest message of a thread as an RFC 5322 `.eml` file,
 * carrying prior Message-IDs in the `References` header.
 */
export function exportThreadToEml(thread: MailThread): string {
  const latest = thread.messages[thread.messages.length - 1];
  if (!latest) {
    const synthetic: MailMessage = {
      id: `msg-${thread.id}`,
      messageId: `<${thread.id}@zero.local>`,
      from: CURRENT_USER,
      to: thread.draft?.to.map(parseMailAddress) ?? [CURRENT_USER],
      subject: thread.draft?.subject || thread.subject,
      date: thread.updatedAt,
      body: thread.draft?.body || '',
    };
    return serializeMessageToEml(synthetic);
  }
  const refs = thread.messages.slice(0, -1).map((m) => m.messageId);
  return serializeMessageToEml(latest, refs);
}

/**
 * Infers an inbox category (`priority`, `updates`, or `newsletters`) from parsed `.eml` headers/content.
 */
export function inferCategoryFromEml(parsed: ParsedEmlMessage): InboxCategory {
  if (
    parsed.headers['list-unsubscribe'] ||
    parsed.headers['list-id'] ||
    /newsletter|digest|issue #|weekly/i.test(parsed.subject)
  ) {
    return 'newsletters';
  }
  if (
    /receipt|invoice|order|shipped|delivery|tracking|statement|billing/i.test(
      `${parsed.subject} ${parsed.from.email}`,
    )
  ) {
    return 'updates';
  }
  return 'priority';
}

export const SAMPLE_EML_SOURCE = [
  'From: Nadia Okafor <nadia@fieldnotes.studio>',
  'To: Alex Morgan <alex@zero.local>',
  'Subject: Notes from our Zero local-first mail walkthrough',
  'Date: Fri, 18 Dec 2026 14:20:00 GMT',
  'Message-ID: <walkthrough-20261218@fieldnotes.studio>',
  'MIME-Version: 1.0',
  'Content-Type: text/plain; charset="UTF-8"',
  'Content-Transfer-Encoding: 8bit',
  '',
  'Hi Alex,',
  '',
  'Thanks for walking through the offline .eml export flow earlier today.',
  'Two follow-ups on our side:',
  '1. Could you share the sample RFC 5322 archive before Tuesday 3pm?',
  '2. Let us know if the keyboard triage shortcuts feel snappy on large threads.',
  '',
  'Best,',
  'Nadia',
].join('\r\n');
