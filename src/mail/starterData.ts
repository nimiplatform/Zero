import type { MailLabel, MailState, MailThread } from './types';
import { CURRENT_USER } from './types';

export const DEFAULT_LABELS: readonly MailLabel[] = [
  { id: 'work', name: 'Work', color: 'blue' },
  { id: 'action-needed', name: 'Action Needed', color: 'rose' },
  { id: 'shipping', name: 'Shipping', color: 'amber' },
  { id: 'receipts', name: 'Receipts', color: 'emerald' },
  { id: 'newsletter', name: 'Newsletter', color: 'violet' },
  { id: 'personal', name: 'Personal', color: 'sky' },
  { id: 'design', name: 'Design', color: 'orange' },
  { id: 'finance', name: 'Finance', color: 'zinc' },
];

function makeSnippet(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, 140);
}

export function createStarterThreads(): readonly MailThread[] {
  const threads: MailThread[] = [
    // 1. Work / Priority — Unread, Starred, 3-message conversation (includes outgoing reply)
    {
      id: 'thr-arch-rfc',
      subject: 'Q1 Platform Architecture Review & Local-First Sync RFC',
      folder: 'inbox',
      category: 'priority',
      unread: true,
      starred: true,
      labels: ['work', 'action-needed'],
      updatedAt: '2026-12-18T16:42:00.000Z',
      snippet: makeSnippet(
        'Can you sign off on Section 4 (offline conflict resolution & EML snapshot exports) before Thursday 2pm PT?',
      ),
      messages: [
        {
          id: 'msg-arch-1',
          messageId: '<arch-rfc-1@linearflow.dev>',
          from: { name: 'Maya Chen', email: 'maya@linearflow.dev' },
          to: [CURRENT_USER, { name: 'Devin Ortiz', email: 'devin@linearflow.dev' }],
          subject: 'Q1 Platform Architecture Review & Local-First Sync RFC',
          date: '2026-12-17T18:10:00.000Z',
          body: [
            'Hey Alex & Devin,',
            '',
            'I just published draft v3 of the Local-First Sync RFC after incorporating last week’s storage latency benchmarks.',
            '',
            'Key updates:',
            '- Switched local state snapshots to bounded append logs so cold startup stays under 35ms.',
            '- Kept RFC 5322 .eml export strictly client-side with zero external relay dependency.',
            '- Deferred multi-device CRDT replication to Phase 2 until single-node durability tests are green.',
            '',
            'Take a look when you get a quiet block and flag anything that looks brittle.',
            '',
            'Best,',
            'Maya',
          ].join('\n'),
          attachments: [
            {
              name: 'local-first-sync-rfc-v3.pdf',
              sizeLabel: '412 KB',
              mimeType: 'application/pdf',
            },
          ],
        },
        {
          id: 'msg-arch-2',
          messageId: '<arch-rfc-2@zero.local>',
          inReplyTo: '<arch-rfc-1@linearflow.dev>',
          from: CURRENT_USER,
          to: [
            { name: 'Maya Chen', email: 'maya@linearflow.dev' },
            { name: 'Devin Ortiz', email: 'devin@linearflow.dev' },
          ],
          subject: 'Re: Q1 Platform Architecture Review & Local-First Sync RFC',
          date: '2026-12-18T09:15:00.000Z',
          isOutgoing: true,
          body: [
            'Thanks Maya — v3 reads much cleaner.',
            '',
            'I verified the client-side RFC 5322 parser against nested multipart/alternative payloads and quoted-printable UTF-8 subjects; roundtrip fidelity is 100%.',
            'One small question on Section 4: should transient runtime disconnects keep unsent reply drafts mounted in place without resetting composer state?',
            '',
            '— Alex',
          ].join('\n'),
        },
        {
          id: 'msg-arch-3',
          messageId: '<arch-rfc-3@linearflow.dev>',
          inReplyTo: '<arch-rfc-2@zero.local>',
          from: { name: 'Maya Chen', email: 'maya@linearflow.dev' },
          to: [CURRENT_USER, { name: 'Devin Ortiz', email: 'devin@linearflow.dev' }],
          subject: 'Re: Q1 Platform Architecture Review & Local-First Sync RFC',
          date: '2026-12-18T16:42:00.000Z',
          body: [
            'Yes — 100% agree on keeping unsent drafts intact across transient disconnects. I added an explicit invariant to Section 4.2.',
            '',
            'Can you sign off on Section 4 (offline conflict resolution & EML snapshot exports) before Thursday 2pm PT so we can freeze Q1 milestones?',
            '',
            'Also let me know if you want to lead the 15-minute live walkthrough.',
            '',
            '— Maya',
          ].join('\n'),
        },
      ],
    },

    // 2. Work / Priority — Unread, 2-message conversation
    {
      id: 'thr-design-specs',
      subject: 'Updated Zero Command Bar & Keyboard Focus Specs (v2.4)',
      folder: 'inbox',
      category: 'priority',
      unread: true,
      starred: false,
      labels: ['work', 'design'],
      updatedAt: '2026-12-18T15:18:00.000Z',
      snippet: makeSnippet(
        'Uploaded the dark/light contrast tokens and tighter thread density specs. Notice the cobalt unread dot (#437dfb) and j/k focus ring.',
      ),
      messages: [
        {
          id: 'msg-design-1',
          messageId: '<design-v24-1@acme-design.io>',
          from: { name: 'Priya Nair', email: 'priya.nair@acme-design.io' },
          to: [CURRENT_USER],
          subject: 'Updated Zero Command Bar & Keyboard Focus Specs (v2.4)',
          date: '2026-12-18T11:04:00.000Z',
          body: [
            'Hi Alex,',
            '',
            'Sharing the refined 3-pane visual tokens before we polish the dark and light surfaces:',
            '- Sidebar canvas: #0e0e10 (dark) / #fafafa (light) with subtle 1px hairlines.',
            '- Thread list density: 64px compact rows with tabular timestamps and hover-only triage icons.',
            '- On-demand AI Copilot drawer: slides from the right edge so the reading pane remains scannable.',
            '',
            'Let me know how the contrast feels on your external display.',
            '',
            'Best,',
            'Priya',
          ].join('\n'),
        },
        {
          id: 'msg-design-2',
          messageId: '<design-v24-2@acme-design.io>',
          inReplyTo: '<design-v24-1@acme-design.io>',
          from: { name: 'Priya Nair', email: 'priya.nair@acme-design.io' },
          to: [CURRENT_USER],
          subject: 'Re: Updated Zero Command Bar & Keyboard Focus Specs (v2.4)',
          date: '2026-12-18T15:18:00.000Z',
          body: [
            'Quick follow-up — uploaded the dark/light contrast tokens and tighter thread density specs. Notice the cobalt unread dot (#437dfb) and j/k focus ring.',
            '',
            'Could you confirm whether we should keep Snooze presets to Later Today, Tomorrow 9:00 AM, and Next Week plus a custom picker?',
            '',
            'Thanks!',
            'Priya',
          ].join('\n'),
          attachments: [
            {
              name: 'zero-tokens-v2.4.fig.json',
              sizeLabel: '88 KB',
              mimeType: 'application/json',
            },
          ],
        },
      ],
    },

    // 3. Work / Priority — Unread, 1 message
    {
      id: 'thr-demo-checkin',
      subject: 'Quick check-in before Thursday’s product demo',
      folder: 'inbox',
      category: 'priority',
      unread: true,
      starred: true,
      labels: ['work', 'action-needed'],
      updatedAt: '2026-12-18T13:55:00.000Z',
      snippet: makeSnippet(
        'Would love to see the live keyboard triage flow and AI Mail Copilot drafting a reply in under 10 seconds.',
      ),
      messages: [
        {
          id: 'msg-demo-1',
          messageId: '<demo-checkin@northstarvc.com>',
          from: { name: 'Marcus Vance', email: 'mvance@northstarvc.com' },
          to: [CURRENT_USER],
          cc: [{ name: 'Maya Chen', email: 'maya@linearflow.dev' }],
          subject: 'Quick check-in before Thursday’s product demo',
          date: '2026-12-18T13:55:00.000Z',
          body: [
            'Hi Alex,',
            '',
            'Looking forward to Thursday’s walkthrough at 10:30 AM PT.',
            '',
            'Would love to see the live keyboard triage flow and AI Mail Copilot drafting a reply in under 10 seconds, plus how users export their mailbox cleanly with zero lock-in.',
            '',
            'Do you need an HDMI adapter in the conference room or are you presenting over screen share? Send over any pre-read bullets if you have them.',
            '',
            'Cheers,',
            'Marcus',
          ].join('\n'),
        },
      ],
    },

    // 4. Shipping / Updates — Unread, 1 message
    {
      id: 'thr-framework-delivery',
      subject: 'Out for delivery: Framework Laptop 13 Expansion Cards (#FW-84920)',
      folder: 'inbox',
      category: 'updates',
      unread: true,
      starred: false,
      labels: ['shipping', 'receipts'],
      updatedAt: '2026-12-18T12:20:00.000Z',
      snippet: makeSnippet(
        'Your package is on the local FedEx vehicle and scheduled to arrive today between 2:00 PM and 5:30 PM. Signature not required.',
      ),
      messages: [
        {
          id: 'msg-fw-1',
          messageId: '<order-fw-84920@frame.work>',
          from: { name: 'Framework Direct', email: 'orders@frame.work' },
          to: [CURRENT_USER],
          subject: 'Out for delivery: Framework Laptop 13 Expansion Cards (#FW-84920)',
          date: '2026-12-18T12:20:00.000Z',
          body: [
            'Good news, Alex — your Framework order #FW-84920 is out for delivery!',
            '',
            'Items in this shipment:',
            '- 1x USB-C Expansion Card (Matte Black) — $9.00',
            '- 1x 2.5Gb Ethernet Expansion Card — $39.00',
            '- 1x DisplayPort (2nd Gen) Expansion Card — $19.00',
            '',
            'Carrier: FedEx Ground (Tracking: 7849 2019 4412)',
            'Delivery Window: Today between 2:00 PM and 5:30 PM. Signature not required.',
            '',
            'Thank you for supporting repairable hardware.',
            'Framework Support Team',
          ].join('\n'),
        },
      ],
    },

    // 5. Personal / Priority — Unread, 2-message conversation (includes outgoing reply)
    {
      id: 'thr-kyoto-trip',
      subject: 'Kyoto autumn itinerary + ryokan confirmation',
      folder: 'inbox',
      category: 'priority',
      unread: true,
      starred: true,
      labels: ['personal'],
      updatedAt: '2026-12-18T10:05:00.000Z',
      snippet: makeSnippet(
        'Tawaraya confirmed our two nights! Let me know if you want the early Shinkansen from Tokyo Station or the 10:30 AM train.',
      ),
      messages: [
        {
          id: 'msg-kyoto-1',
          messageId: '<kyoto-plan-1@zero.local>',
          from: CURRENT_USER,
          to: [{ name: 'Samira Patel', email: 'samira.patel@hey.com' }],
          subject: 'Kyoto autumn itinerary + ryokan confirmation',
          date: '2026-12-17T21:30:00.000Z',
          isOutgoing: true,
          body: [
            'Hey Samira,',
            '',
            'I booked the Philosopher’s Path coffee tasting and reserved bikes for Arashiyama on Day 2. Did the ryokan confirm our late check-in?',
            '',
            '— Alex',
          ].join('\n'),
        },
        {
          id: 'msg-kyoto-2',
          messageId: '<kyoto-plan-2@hey.com>',
          inReplyTo: '<kyoto-plan-1@zero.local>',
          from: { name: 'Samira Patel', email: 'samira.patel@hey.com' },
          to: [CURRENT_USER],
          subject: 'Re: Kyoto autumn itinerary + ryokan confirmation',
          date: '2026-12-18T10:05:00.000Z',
          body: [
            'Tawaraya confirmed our two nights! Late check-in up to 8:00 PM is totally fine, and they noted our vegetarian kaiseki request.',
            '',
            'Let me know if you want the early Shinkansen from Tokyo Station (8:12 AM) or the 10:30 AM train so I can grab seats on the Mount Fuji side (E seats).',
            '',
            'Can’t wait!',
            'Samira',
          ].join('\n'),
        },
      ],
    },

    // 6. Newsletter / Newsletters — Unread, 1 message
    {
      id: 'thr-pragmatic-weekly',
      subject: 'Issue #148: Why Local-First Apps Beat Cloud CRUD on Latency',
      folder: 'inbox',
      category: 'newsletters',
      unread: true,
      starred: false,
      labels: ['newsletter'],
      updatedAt: '2026-12-18T08:00:00.000Z',
      snippet: makeSnippet(
        'When every keystroke mutates local state first, 120Hz responsiveness stops being a luxury and becomes the default baseline.',
      ),
      messages: [
        {
          id: 'msg-prag-1',
          messageId: '<issue-148@pragmaticsystems.news>',
          from: { name: 'Pragmatic Systems Weekly', email: 'dispatch@pragmaticsystems.news' },
          to: [CURRENT_USER],
          subject: 'Issue #148: Why Local-First Apps Beat Cloud CRUD on Latency',
          date: '2026-12-18T08:00:00.000Z',
          body: [
            'PRAGMATIC SYSTEMS WEEKLY — ISSUE #148',
            '',
            '1. The 16ms Budget for Keyboard-Driven Tools',
            'When every keystroke mutates local state first, 120Hz responsiveness stops being a luxury and becomes the default baseline. Users feel the difference between 8ms local triage and a 280ms REST round-trip immediately.',
            '',
            '2. Open Export Formats as User Trust',
            'Tools that import and export plain RFC 5322 .eml, Markdown, and JSON files earn durable trust because your archive outlives any single vendor.',
            '',
            '3. On-Demand Local & Private AI',
            'Keep AI strictly opt-in and context-scoped—summarize the thread you are reading or triage your unread pile without turning your inbox into a noisy feed.',
            '',
            'Reply directly to suggest topics for Issue #149.',
          ].join('\n'),
        },
      ],
    },

    // 7. Shipping / Updates — Unread, 1 message
    {
      id: 'thr-fellow-shipped',
      subject: 'Your Stagg EKG Pro Studio order has shipped via UPS',
      folder: 'inbox',
      category: 'updates',
      unread: true,
      starred: false,
      labels: ['shipping'],
      updatedAt: '2026-12-17T22:14:00.000Z',
      snippet: makeSnippet(
        'Order #FLW-30918 left our San Francisco warehouse. Estimated arrival: Monday, Dec 21.',
      ),
      messages: [
        {
          id: 'msg-fellow-1',
          messageId: '<ship-flw-30918@fellowproducts.com>',
          from: { name: 'Fellow Coffee', email: 'care@fellowproducts.com' },
          to: [CURRENT_USER],
          subject: 'Your Stagg EKG Pro Studio order has shipped via UPS',
          date: '2026-12-17T22:14:00.000Z',
          body: [
            'Hi Alex,',
            '',
            'Order #FLW-30918 left our San Francisco warehouse via UPS Ground.',
            '',
            'Item: Stagg EKG Pro Studio Electric Kettle — Matte Black + Walnut Handle',
            'Tracking: 1Z999AA10123456784',
            'Estimated arrival: Monday, Dec 21',
            '',
            'Happy brewing,',
            'Fellow Care Team',
          ].join('\n'),
        },
      ],
    },

    // 8. Work / Priority — Read, Starred, 2-message conversation (includes outgoing reply)
    {
      id: 'thr-edge-postmortem',
      subject: 'Postmortem: Edge cache invalidation latency spike',
      folder: 'inbox',
      category: 'priority',
      unread: false,
      starred: true,
      labels: ['work'],
      updatedAt: '2026-12-17T17:05:00.000Z',
      snippet: makeSnippet(
        'Root cause confirmed: stale ETag fanout on regional POPs. Patch deployed and p99 settled back at 22ms.',
      ),
      messages: [
        {
          id: 'msg-pm-1',
          messageId: '<postmortem-1217@cloudscale.systems>',
          from: { name: 'Elena Rostova', email: 'elena@cloudscale.systems' },
          to: [CURRENT_USER],
          subject: 'Postmortem: Edge cache invalidation latency spike',
          date: '2026-12-17T15:30:00.000Z',
          body: [
            'Team,',
            '',
            'Root cause confirmed: stale ETag fanout on regional POPs caused a 4-minute p99 spike to 640ms. Patch deployed at 14:42 UTC and p99 settled back at 22ms.',
            '',
            'Action items tracked:',
            '- Add circuit breaker on concurrent purge broadcasts.',
            '- Publish replayable synthetic load trace in staging.',
            '',
            'Thanks everyone for the fast diagnosis.',
            '— Elena',
          ].join('\n'),
        },
        {
          id: 'msg-pm-2',
          messageId: '<postmortem-1217-reply@zero.local>',
          inReplyTo: '<postmortem-1217@cloudscale.systems>',
          from: CURRENT_USER,
          to: [{ name: 'Elena Rostova', email: 'elena@cloudscale.systems' }],
          subject: 'Re: Postmortem: Edge cache invalidation latency spike',
          date: '2026-12-17T17:05:00.000Z',
          isOutgoing: true,
          body: [
            'Super clear write-up, Elena. Let me know if you want help wiring the synthetic purge replay into our nightly checks.',
            '',
            '— Alex',
          ].join('\n'),
        },
      ],
    },

    // 9. Receipts / Updates — Read, 1 message
    {
      id: 'thr-stripe-receipt',
      subject: 'Receipt for your Domain & DNS Annual Renewal ($28.40)',
      folder: 'inbox',
      category: 'updates',
      unread: false,
      starred: false,
      labels: ['receipts', 'finance'],
      updatedAt: '2026-12-17T11:48:00.000Z',
      snippet: makeSnippet(
        'Receipt #2481-9904 — Amount paid: $28.40 USD on Visa ending in 4242. Renews automatically on Dec 17, 2027.',
      ),
      messages: [
        {
          id: 'msg-stripe-1',
          messageId: '<receipt-2481-9904@stripe.com>',
          from: { name: 'Stripe Billing', email: 'receipts@stripe.com' },
          to: [CURRENT_USER],
          subject: 'Receipt for your Domain & DNS Annual Renewal ($28.40)',
          date: '2026-12-17T11:48:00.000Z',
          body: [
            'Receipt #2481-9904',
            'Date paid: December 17, 2026',
            'Payment method: Visa ending in 4242',
            '',
            'Summary:',
            '- zero-notes.dev (1-year renewal) ........ $14.20',
            '- localmail.tools (1-year renewal) ....... $14.20',
            'Total paid: $28.40 USD',
            '',
            'Keep this receipt for your expense records.',
          ].join('\n'),
          attachments: [
            {
              name: 'invoice-2481-9904.pdf',
              sizeLabel: '54 KB',
              mimeType: 'application/pdf',
            },
          ],
        },
      ],
    },

    // 10. Newsletter / Newsletters — Read, 1 message
    {
      id: 'thr-dense-discovery',
      subject: 'Issue 314: Calm software, tactile typography & indie tools',
      folder: 'inbox',
      category: 'newsletters',
      unread: false,
      starred: false,
      labels: ['newsletter', 'design'],
      updatedAt: '2026-12-16T14:00:00.000Z',
      snippet: makeSnippet(
        'This week: why dark-mode monochrome chrome puts focus back on human words, plus three tiny keyboard utilities worth bookmarking.',
      ),
      messages: [
        {
          id: 'msg-dd-1',
          messageId: '<issue-314@densediscovery.com>',
          from: { name: 'Dense Discovery', email: 'kai@densediscovery.com' },
          to: [CURRENT_USER],
          subject: 'Issue 314: Calm software, tactile typography & indie tools',
          date: '2026-12-16T14:00:00.000Z',
          body: [
            'Hello friends,',
            '',
            'This week: why dark-mode monochrome chrome puts focus back on human words, plus three tiny keyboard utilities worth bookmarking.',
            '',
            'Featured Essay: Software Without Growth-Hacks',
            'The best productivity tools feel like a quiet workshop—no persistent notification banners, no forced upsells, just sharp typography and predictable shortcuts.',
            '',
            'Enjoy the weekend reading,',
            'Kai',
          ].join('\n'),
        },
      ],
    },

    // 11. Personal / Snoozed — Snoozed until next Monday morning
    {
      id: 'thr-trail-run-snoozed',
      subject: 'Saturday morning Marin Headlands trail run + espresso?',
      folder: 'snoozed',
      previousFolder: 'inbox',
      category: 'priority',
      unread: false,
      starred: false,
      snoozedUntil: '2026-12-21T16:00:00.000Z',
      labels: ['personal'],
      updatedAt: '2026-12-16T19:30:00.000Z',
      snippet: makeSnippet(
        'Thinking 8am at the Tennessee Valley trailhead for a 6-mile loop, then coffee afterward. Let me know by Friday evening!',
      ),
      messages: [
        {
          id: 'msg-run-1',
          messageId: '<trail-run-1216@fastmail.com>',
          from: { name: 'Jordan Brooks', email: 'jordan.b@fastmail.com' },
          to: [CURRENT_USER],
          subject: 'Saturday morning Marin Headlands trail run + espresso?',
          date: '2026-12-16T19:30:00.000Z',
          body: [
            'Hey Alex,',
            '',
            'Thinking 8am at the Tennessee Valley trailhead for a 6-mile loop, then coffee afterward at Sightglass. Forecast says crisp clear skies.',
            '',
            'Let me know by Friday evening if you’re in!',
            '',
            '— Jordan',
          ].join('\n'),
        },
      ],
    },

    // 12. Work / Drafts — Standalone work draft ready to polish & send
    {
      id: 'thr-draft-checklist',
      subject: 'Offline RFC 5322 backup & archive checklist',
      folder: 'drafts',
      category: 'priority',
      unread: false,
      starred: false,
      labels: ['work'],
      updatedAt: '2026-12-18T14:10:00.000Z',
      snippet: makeSnippet(
        'Draft: Hi Maya, here is the quick checklist we validated for quarterly .eml exports and JSON mailbox backups...',
      ),
      messages: [],
      draft: {
        id: 'draft-starter-1',
        mode: 'new',
        to: ['maya@linearflow.dev'],
        cc: ['devin@linearflow.dev'],
        subject: 'Offline RFC 5322 backup & archive checklist',
        body: [
          'Hi Maya,',
          '',
          'Here is the quick checklist we validated for quarterly .eml exports and JSON mailbox backups:',
          '1. Verify Message-ID and In-Reply-To headers survive roundtrip import.',
          '2. Confirm UTF-8 quoted-printable subjects decode cleanly.',
          '3. Store an encrypted JSON archive snapshot alongside our RFC docs.',
          '',
          'Let me know if you want to add anything before we share with the team.',
          '',
          '— Alex',
        ].join('\n'),
        updatedAt: '2026-12-18T14:10:00.000Z',
      },
    },
  ];

  return threads;
}

export function createStarterMailState(): MailState {
  const prefersDark =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;

  return {
    version: 1,
    theme: prefersDark ? 'dark' : 'dark', // Zero signature dark-first aesthetic; toggleable to light anytime
    labels: DEFAULT_LABELS.map((l) => ({ ...l })),
    threads: createStarterThreads(),
  };
}
