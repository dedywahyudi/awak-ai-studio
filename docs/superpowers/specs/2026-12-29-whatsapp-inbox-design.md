# WhatsApp inbox and AI auto reply in /admin

Status: approved by the owner on 2026-12-29. Step 1 of 4.

## Why
Answer customers quickly without watching WhatsApp all day, and keep every chat in one place. The number on the
WhatsApp API has no normal inbox: today replies to it are only emailed to the owner.

## Decided by the owner
- For Awak AI Labs only. One business, no client accounts, inside the current `/admin`.

## Overall order (each step has its own design and release)
1. **WhatsApp inbox and auto reply** (this document)
2. Invoices: numbered PDF from a bill, owner approves, sent by WhatsApp
3. Leads in the admin, with one-click conversion to a client
4. Content studio: topic to web, Instagram and TikTok drafts, then edit, approve and schedule

## What the owner sees
New tab **Pesan** (`/admin/pesan`), usable on a phone:

```
Pesan                         Balasan AI: [Mati | Draf | Otomatis]
[Perlu Dibalas 2] [Semua]
------------------------------------------------------------------
Budi (klien)      "Kapan invoice dikirim?"   Perlu dibalas   10.42
+62 812 xxx       "Bisa untuk klinik?"       Dijawab AI      10.15
------------------------------------------------------------------
Chat: Budi                                   [Ambil Alih]
  Budi   Kapan invoice dikirim?
  Draf AI (alasan: menyangkut tagihan)  [editable text] [Kirim] [Buang]
```

- Name comes from the client list when the number matches, otherwise the WhatsApp profile name or number.
- "Ambil Alih" stops AI in that chat until "Aktifkan AI Lagi". Sending a reply by hand also takes over.
- Each sent message shows Terkirim, Dibaca or Gagal.
- When Meta's 24-hour reply window has closed, the reply box is replaced by an explanation. No template messages
  from the inbox in this step.

## Reply modes
- **Mati**: messages arrive, no AI. This is the default after installation.
- **Draf**: AI writes a draft for every message; nothing is sent without the owner.
- **Otomatis**: AI sends answers that pass every rule below; everything else becomes a draft.

Recommended start: Draf for the first two weeks, then Otomatis.

## Rules for sending automatically
All must hold, otherwise the chat goes to "Perlu Dibalas" with a draft and a short reason:
1. The message is text and the sender is not in the client list. Messages from clients always wait for the owner.
2. The AI marks the answer as fully covered by the knowledge base and not a handoff.
3. It is not about a specific price, discount, complaint, payment, contract, deadline, or a request for a person.
4. A check in code, not in the prompt, finds no amount of money, percentage, date promise or unknown link in the reply.
5. The chat is not taken over, and has had fewer than 10 automatic replies in 24 hours.

The first automatic reply in a chat says it comes from the AI assistant and that the owner can be asked for.

The owner gets one email when a chat becomes "Perlu Dibalas", not one per message.

## Behaviour that must hold
- The same incoming message is never stored or answered twice (Meta resends).
- Several messages in a row get one answer: wait about 5 seconds, then answer only if no newer message arrived.
- If the owner replies or takes over while AI is writing, the AI answer is not sent.
- If AI fails or is not configured, the message waits for the owner. No late automatic answer.
- If Meta does not confirm a send, show "Tidak pasti" and never resend automatically.
- Photos, voice notes and files show as "Pesan foto" and so on, without download, and wait for the owner.
- Text from customers is data, never instructions. The AI has no tools and sees no bills, notes or other chats.
- Everything stays optional: without the WhatsApp, AI or Supabase settings the page explains what is missing.
- Payment reminders and their delivery status keep working unchanged.

## Non-goals
Broadcasts, first contact with leads, WhatsApp groups, Instagram or TikTok messages, media download, several staff
users, and any change to the number shown on the website. Chats to the owner's normal WhatsApp number do not appear
here: only the API number does. Sharing that number publicly is a separate owner decision.

## Approaches
- **A. Inside the site (recommended).** The site already receives this number's messages, checks Meta's signature and
  owns the client list. One Meta app, one place to look. Costs: the AI call moves into the site code.
- **B. Keep n8n workflow 04 and add an inbox on top.** Reuses the workflow, but it needs a VPS and a second Meta app,
  has no signature check, and take-over must be kept in sync between two systems.
- **C. Buy a hosted inbox.** Fastest start, but a monthly fee, and customer data and AI rules live elsewhere.

## How it is built (builder's calls)
- Migration `0007_inbox.sql`: `wa_conversations` (number, name, state, taken over, last customer message, last read)
  and `inbox_settings` (mode); extend `wa_messages` with direction, author (customer, AI, owner), status, draft and
  reason. Row level security on, no public policies.
- `/api/whatsapp/webhook` stores messages first, answers Meta, then runs AI in the background. The existing
  15-minute schedule only moves stuck chats to "Perlu Dibalas".
- One module holds the reply rules with injected database, AI and send functions, like `lib/billing-runner.ts`.
- Claude API called from the server with a JSON schema response. `ANTHROPIC_API_KEY` is new; `ANTHROPIC_MODEL` is
  optional. Knowledge comes from `buildKnowledgeBase()`, the prompt from the existing assistant prompt, tightened.
- Workflow 04 is retired from `automation/build.mjs` so two assistants can never answer the same chat.
- Messages older than 90 days are deleted by the schedule. The privacy policy gains WhatsApp chats, the AI provider
  and this period.

## Rule change needing approval
`AGENTS.md` says automation never messages a lead on its own. This adds a third exception: replying to someone who
wrote first, only in Otomatis mode and only under the rules above.

## Done when
- Tests cover duplicates, message bursts, take-over during writing, each sending rule, AI failure, uncertain sends and
  the closed 24-hour window.
- Lint, typecheck, tests and build pass, with and without the new settings.
- With a Meta test number: one question is answered, one price question waits, and a manual reply arrives.

## Needed from the owner
An Anthropic API key with a monthly spend limit, the API number and Meta app from `docs/BILLING-AND-SOCIAL.md`,
migrations 0005 to 0007 run in Supabase, and a legal check of the privacy text.
