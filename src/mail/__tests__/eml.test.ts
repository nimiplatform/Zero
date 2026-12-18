import { describe, expect, it } from 'vitest';
import {
  decodeRfc2047Header,
  exportThreadToEml,
  parseEml,
  SAMPLE_EML_SOURCE,
  serializeMessageToEml,
} from '../eml';
import { createStarterMailState } from '../starterData';
import { importEmlIntoState } from '../store';

describe('RFC 5322 .eml parser & serializer roundtrip', () => {
  it('parses and roundtrips a standard RFC 5322 message preserving headers, addresses, and body', () => {
    const parsed = parseEml(SAMPLE_EML_SOURCE);
    expect(parsed.from).toEqual({
      name: 'Nadia Okafor',
      email: 'nadia@fieldnotes.studio',
    });
    expect(parsed.to[0]).toEqual({
      name: 'Alex Morgan',
      email: 'alex@zero.local',
    });
    expect(parsed.subject).toBe('Notes from our Zero local-first mail walkthrough');
    expect(parsed.messageId).toBe('<walkthrough-20261218@fieldnotes.studio>');
    expect(parsed.body).toContain('sample RFC 5322 archive before Tuesday 3pm');

    const exported = serializeMessageToEml({
      id: 'msg-roundtrip',
      messageId: parsed.messageId,
      from: parsed.from,
      to: parsed.to,
      subject: parsed.subject,
      date: parsed.date,
      body: parsed.body,
    });
    expect(exported).toContain('MIME-Version: 1.0');
    expect(exported).toContain('Message-ID: <walkthrough-20261218@fieldnotes.studio>');

    const reparsed = parseEml(exported);
    expect(reparsed.from.email).toBe(parsed.from.email);
    expect(reparsed.subject).toBe(parsed.subject);
    expect(reparsed.messageId).toBe(parsed.messageId);
    expect(reparsed.body).toBe(parsed.body);
  });

  it('exports a multi-message thread with References header and roundtrips via parseEml', () => {
    const state = createStarterMailState();
    const rfcThread = state.threads.find((t) => t.id === 'thr-arch-rfc');
    expect(rfcThread).toBeDefined();

    const eml = exportThreadToEml(rfcThread!);
    expect(eml).toContain('In-Reply-To: <arch-rfc-2@zero.local>');
    expect(eml).toContain('References: <arch-rfc-1@linearflow.dev> <arch-rfc-2@zero.local>');

    const reparsed = parseEml(eml);
    expect(reparsed.inReplyTo).toBe('<arch-rfc-2@zero.local>');
    expect(reparsed.references).toEqual([
      '<arch-rfc-1@linearflow.dev>',
      '<arch-rfc-2@zero.local>',
    ]);
    expect(reparsed.body).toContain('sign off on Section 4');
  });

  it('decodes multipart/alternative, quoted-printable UTF-8, and RFC 2047 subjects', () => {
    const subject = decodeRfc2047Header('=?UTF-8?Q?Caf=C3=A9_Notes_=E2=80=94_Q1?=');
    expect(subject).toBe('Café Notes — Q1');

    const multipartEml = [
      'From: "Kai, Editor" <kai@digest.news>',
      'To: alex@zero.local',
      'Subject: =?UTF-8?B?V2Vla2x5IERpZ2VzdCDigJQgTG9jYWwgRmlyc3Q=?=',
      'Date: Thu, 17 Dec 2026 10:00:00 GMT',
      'List-Unsubscribe: <mailto:unsub@digest.news>',
      'Content-Type: multipart/alternative; boundary="zero-bound-42"',
      '',
      '--zero-bound-42',
      'Content-Type: text/plain; charset="UTF-8"',
      'Content-Transfer-Encoding: quoted-printable',
      '',
      'Hello from Caf=C3=A9 Zero!=',
      '',
      'Plain text stays crisp.',
      '--zero-bound-42',
      'Content-Type: text/html; charset="UTF-8"',
      '',
      '<p>Hello <b>HTML</b></p>',
      '--zero-bound-42--',
    ].join('\r\n');

    const parsed = parseEml(multipartEml);
    expect(parsed.from.name).toBe('Kai, Editor');
    expect(parsed.subject).toBe('Weekly Digest — Local First');
    expect(parsed.body).toContain('Hello from Café Zero!');
    expect(parsed.body).toContain('Plain text stays crisp.');
  });

  it('threads imported .eml replies into matching existing conversations via In-Reply-To', () => {
    const state = createStarterMailState();

    // 1. Standalone EML imports as a new unread thread
    const standalone = importEmlIntoState(state, SAMPLE_EML_SOURCE);
    expect(standalone.mergedIntoExisting).toBe(false);
    expect(standalone.state.threads).toHaveLength(13);

    // 2. Reply referencing existing Message-ID merges into thr-arch-rfc
    const replyEml = [
      'From: Devin Ortiz <devin@linearflow.dev>',
      'To: Alex Morgan <alex@zero.local>',
      'Subject: Re: Q1 Platform Architecture Review & Local-First Sync RFC',
      'Date: Fri, 18 Dec 2026 17:15:00 GMT',
      'Message-ID: <arch-rfc-4@linearflow.dev>',
      'In-Reply-To: <arch-rfc-3@linearflow.dev>',
      '',
      'Count me in for Thursday 2pm PT as well!',
    ].join('\r\n');

    const threaded = importEmlIntoState(standalone.state, replyEml);
    expect(threaded.mergedIntoExisting).toBe(true);
    expect(threaded.threadId).toBe('thr-arch-rfc');
    expect(threaded.state.threads).toHaveLength(13);
    const mergedThread = threaded.state.threads.find((t) => t.id === 'thr-arch-rfc');
    expect(mergedThread?.messages).toHaveLength(4);
    expect(mergedThread?.messages[3].body).toContain('Count me in for Thursday 2pm PT');
  });

  it('rejects empty or headerless .eml input cleanly', () => {
    expect(() => parseEml('   ')).toThrow(/empty/i);
    expect(() => parseEml('Just a random paragraph without RFC headers')).toThrow(
      /missing valid RFC 5322 headers/i,
    );
  });
});
