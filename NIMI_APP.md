# Zero

Triage, read, compose, archive, and export email threads in a fast, private, local-first unified inbox—with keyboard-first navigation, RFC 5322 `.eml` import/export, and an on-demand Nimi AI Mail Copilot.

## What you can do today

- **Triage at keyboard speed**: Navigate your 3-pane unified mailbox across **Inbox** (**Priority**, **Updates**, and **Newsletters**), **Starred**, **Snoozed**, **Sent**, **Drafts**, **Archive**, **Trash**, and custom colored **Labels** with live unread counts. Use keyboard shortcuts (`j`/`k` move between threads, `e` archive, `s` star, `r` reply, `c` compose, `u` toggle unread, `/` search, `?` shortcuts).
- **Read & reply in full context**: Inspect multi-message conversations, expand earlier messages or raw RFC headers, toggle labels, snooze threads until a chosen time, reply or forward inline, save drafts, or start a fresh thread from the Compose modal.
- **Import & export open email formats**: Import standard RFC 5322 `.eml` messages (file upload or pasted source, preserving threading via `In-Reply-To`/`References` headers), export any thread or message back to `.eml`, and back up or restore your entire mailbox as JSON.
- **Use the AI Mail Copilot on demand**:
  - **Smart Reply & Draft Composer**: Draft a tone-matched reply (**Concise**, **Warm**, or **Executive**) from the selected email thread or from custom bullet points, then save directly to **Drafts** or insert into the inline **Reply** composer in one click.
  - **Inbox Triage & Action Extractor**: Scan unread inbox threads to generate a structured priority briefing with extracted follow-up action items and suggested labels, then apply the suggested labels in one click.
- **Share mailbox search across Nimi apps**: When connected in Nimi, Zero passively provides `Zero · Unified Mail` (`mail.list_unread` and `mail.search_threads`) so permitted Nimi apps can check unread summaries or search your local threads.

## Setup and sign-in

- No sign-in, external mail server, or Nimi PC connection is required to browse, search, triage, compose, snooze, label, or import/export `.eml` mail. Zero starts with 12 realistic seeded email threads across Work, Shipping/Receipts, Newsletters, and Personal so you can explore immediately.
- Connecting to Nimi PC is requested only on demand when you draft a reply or triage your unread inbox inside the **AI Mail Copilot** drawer (`mail_copilot` text slot). Model selection lives inside Nimi Center (accessible via the model pill inside the AI Mail Copilot drawer), and cross-app integration permissions are managed in Nimi Home Integrations.

## Data and storage

- All email threads, messages, drafts, snooze schedules, custom labels, and theme preferences are stored locally in your browser's `localStorage` so your mailbox works offline and stays on your device.
- No remote OAuth provider, PostgreSQL database, telemetry, or third-party email sync server is required.
- When you invoke the AI Mail Copilot, only the selected thread context (or your draft bullets) or the unread inbox thread summaries are sent to your chosen Nimi Runtime model.

## Limits and help

- Because Zero runs fully local-first in the browser without an external SMTP/IMAP relay, sending a message records it locally in your **Sent** view and thread history, and `.eml` import/export is the supported path for exchanging messages with external mail clients.
- Always review AI-drafted replies, extracted action items, and suggested labels before saving, applying, or exporting them.
- Adapted from the MIT-licensed [Zero (Mail-0)](https://github.com/Mail-0/Zero) project. Report Nimi adaptation issues on the [Nimi issue tracker](https://github.com/nimiplatform/nimi/issues).
