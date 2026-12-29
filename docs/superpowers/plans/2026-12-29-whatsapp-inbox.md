# WhatsApp Inbox and Auto Reply Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One inbox in `/admin/pesan` for the WhatsApp API number, with AI replies that are off, drafted, or sent under strict rules.

**Architecture:** The webhook stores each message, answers Meta, then processes the chat in the background. Pure rules live in `lib/inbox.ts`; `lib/inbox-runner.ts` takes injected database, AI, send and notify functions, like `lib/billing-runner.ts`. Conditional updates on the conversation row decide who may send.

**Tech Stack:** Next.js 14.2, Supabase, WhatsApp Cloud API, Claude Messages API over `fetch`, node:test.

**Spec:** `docs/superpowers/specs/2026-12-29-whatsapp-inbox-design.md`

## Global Constraints

- **No commits, no pushes.** Work stays in the working tree until the owner has reviewed it and says so. Each task ends with a passing check instead of a commit.
- User-facing copy: Bahasa Indonesia, "Anda", sentence-case headings, Title Case buttons, no emoji.
- Tokens from `app/globals.css`, Lucide icons, 44px targets, labelled inputs, real `<button>`/`<a>`.
- Every integration optional: missing env must not break the build or a page.
- Service role key and `ANTHROPIC_API_KEY` are server only. Never log message text or numbers.
- One new package: `@vercel/functions` (`waitUntil`; Next 14.2 has no stable `after`).
- Default mode `off`. 24-hour reply window. Max 10 automatic replies per chat per 24 hours. 5-second burst wait. 90-day retention.
- `lib/inbox*.ts` use relative `.ts` imports, so node:test can load them.

## Review Focus

1. A customer reacts with an emoji to a message: no draft, no email, no state change. (Task 3)
2. The owner double-clicks "Kirim": one message goes out. (Task 4)
3. A new message arrives while the owner is typing: the typed text is not lost. (Task 6)
4. A message has no phone number (Meta can hide it): the owner is emailed; nothing is silently dropped. (Task 5)
5. A customer writes again while the chat already waits for the owner: the draft is refreshed, AI never sends, no second email. (Task 3)

## Files

| File | Responsibility |
|---|---|
| `supabase/migrations/0007_inbox.sql` | Tables and columns |
| `lib/inbox.ts` | Types, labels, reply rules, window check |
| `lib/inbox-prompt.ts` | Assistant prompt (replaces `automation/prompts/wa-assistant.md`) |
| `lib/claude.ts` | One Claude call returning a checked reply |
| `lib/inbox-runner.ts` | Store, process, owner reply, sweep |
| `lib/meta.ts` | Add `sendWhatsAppText` |
| `app/api/whatsapp/webhook/route.ts`, `app/api/reminders/run/route.ts` | Wiring |
| `app/admin/pesan/*`, `components/admin/Inbox.tsx`, `AdminNav.tsx` | Screens |
| `tests/inbox.test.mjs`, `tests/fake-db.mjs` | Tests |

---

### Task 1: Database and reply rules

**Files:** Create `supabase/migrations/0007_inbox.sql`, `lib/inbox.ts`, `tests/inbox.test.mjs`

**Interfaces, produces:**

```ts
type InboxMode = 'off' | 'draft' | 'auto';
type ChatState = 'new' | 'sending' | 'needs_owner' | 'ai_answered' | 'done';
type Topic = 'umum' | 'harga' | 'diskon' | 'keluhan' | 'pembayaran' | 'kontrak' | 'jadwal' | 'minta_orang' | 'lain';
interface AiReply { reply: string; covered: boolean; handoff: boolean; topic: Topic; reason: string }
interface Conversation { wa_id: string; profile_name: string; state: ChatState; taken_over: boolean; last_in_id: number | null;
  last_customer_at: string | null; last_message_at: string; draft: string | null; draft_reason: string | null; updated_at: string }
interface InboxMessage { id: number; created_at: string; wa_id: string; author: 'customer' | 'ai' | 'owner'; kind: string; body: string;
  wa_message_id: string | null; status: 'received' | 'sending' | 'sent' | 'delivered' | 'read' | 'failed' | 'uncertain'; error: string | null }
const aiIntro: (brand: string) => string;
function windowOpen(lastCustomerAt: string | null, now?: Date): boolean;
function replyTextBlock(reply: string, allowedLinks: string[]): string | null;   // reason, or null when safe
function autoSendBlock(i: { mode: InboxMode; kind: string; isClient: boolean; takenOver: boolean; recentAuto: number; ai: AiReply; allowedLinks: string[] }): string | null;
function messageText(m: { type?: string; text?: { body?: string } }): { kind: string; body: string } | null;   // null = ignore
```

`aiIntro(brand)` returns exactly: `Anda terhubung dengan asisten AI ${brand}. Tulis "pemilik" bila ingin dibalas langsung oleh pemilik.`

- [ ] **Step 1: Write the migration.** Follow 0005 (RLS on, no policies, `set_updated_at` trigger, safe to re-run).
  - `wa_messages`: rename `role` to `author`, map `user` to `customer` and `assistant` to `ai`, replace its check constraint; add `kind text not null default 'text'`, `status text not null default 'received'` (existing `ai` rows become `sent`), `error text`, `reply_to bigint unique` (inbound id an automatic reply answers), `client_key uuid unique` (one per owner send).
  - `wa_conversations`: columns as in `Conversation`, `wa_id` primary key, checks for `state`, index on `last_message_at desc`. Backfill one `done` row per existing `wa_id`.
  - `inbox_settings`: single row `id = 1`, `mode` default `'off'`.
- [ ] **Step 2: Write failing tests** in `tests/inbox.test.mjs`:

```js
test('reply text: amounts, percentages, promises and unknown links wait for the owner', () => {
  const links = ['https://awak.example'];
  for (const bad of ['Mulai Rp 10 juta', 'Sekitar 500rb', 'Diskon 10%', 'Selesai dalam 3 hari', 'Kami kirim besok', 'Lihat https://lain.com', 'Buka lain.com/promo'])
    assert.ok(replyTextBlock(bad, links), bad);
  for (const good of ['Ya, asisten bisa dipasang di website Anda.', 'Lihat https://awak.example/layanan'])
    assert.equal(replyTextBlock(good, links), null, good);
  assert.ok(replyTextBlock('Buka https://awak.example.lain.com', links));
});
test('auto send needs every rule', () => {
  const ai = { reply: 'Bisa.', covered: true, handoff: false, topic: 'umum', reason: '' };
  const ok = { mode: 'auto', kind: 'text', isClient: false, takenOver: false, recentAuto: 9, ai, allowedLinks: [] };
  assert.equal(autoSendBlock(ok), null);
  for (const over of [{ mode: 'draft' }, { mode: 'off' }, { kind: 'image' }, { isClient: true }, { takenOver: true }, { recentAuto: 10 },
    { ai: { ...ai, covered: false } }, { ai: { ...ai, handoff: true } }, { ai: { ...ai, topic: 'harga' } }, { ai: { ...ai, reply: ' ' } }])
    assert.ok(autoSendBlock({ ...ok, ...over }), JSON.stringify(over));
});
test('window closes 24 hours after the last customer message', () => {
  const now = new Date('2027-01-10T03:00:00Z');
  assert.equal(windowOpen('2027-01-09T03:00:01Z', now), true);
  assert.equal(windowOpen('2027-01-09T03:00:00Z', now), false);
  assert.equal(windowOpen(null, now), false);
});
test('message text', () => {
  assert.deepEqual(messageText({ type: 'text', text: { body: 'Halo' } }), { kind: 'text', body: 'Halo' });
  assert.deepEqual(messageText({ type: 'image' }), { kind: 'image', body: 'Pesan foto' });
  assert.equal(messageText({ type: 'reaction' }), null);
});
```

- [ ] **Step 3:** Run `npm test`. Expected: FAIL, `lib/inbox.ts` not found.
- [ ] **Step 4: Implement `lib/inbox.ts`.** Only topic `umum` may be sent. Compare links by parsed host, not by prefix. Prefer holding a harmless reply over sending a risky one (so "24 jam" may be held).
- [ ] **Step 5:** Run `npm test`. Expected: PASS. If a local Postgres is available, apply 0001 to 0007 twice without errors; otherwise report the migration as not run.

### Task 2: Claude call and WhatsApp text

**Files:** Create `lib/claude.ts`, `lib/inbox-prompt.ts`; modify `lib/meta.ts`, `.env.example`; test `tests/inbox.test.mjs`

**Interfaces, produces:**

```ts
const aiConfigured: () => boolean;                                                  // lib/claude.ts
function askAssistant(system: string, messages: { role: 'user' | 'assistant'; content: string }[]): Promise<AiReply>;  // throws on any failure
function inboxPrompt(brand: string, knowledge: string): string;                     // lib/inbox-prompt.ts
function sendWhatsAppText(to: string, body: string): Promise<string>;               // lib/meta.ts, returns message id
```

- [ ] **Step 1: Write failing tests** with a local `http` server (as `tests/billing.test.mjs` does for Meta), using `ANTHROPIC_BASE` and `META_GRAPH_BASE`:
  - a `thinking` block followed by a `text` block returns the parsed `AiReply`;
  - `stop_reason` of `max_tokens` or `refusal`, invalid JSON, an unknown topic, and HTTP 500 each reject;
  - the request has no `tools`, and `output_config.format.type` is `json_schema`;
  - `sendWhatsAppText` posts `type: 'text'` with `text.body`, and a 5xx rejects with `uncertain === true`.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.** POST `/v1/messages`, headers `x-api-key` and `anthropic-version: 2026-10-21`, model `ANTHROPIC_MODEL` or `claude-sonnet-5-6`, `max_tokens: 4096` (thinking is always on and counts), `output_config: { effort: 'low', format }`, 25-second timeout, no retry. Validate with zod; accept only `end_turn`. Knowledge goes in `system`; customer text only in `messages`.
- [ ] **Step 4: Move the prompt** from `automation/prompts/wa-assistant.md` into `inboxPrompt`: keep its rules, replace the output section with the `AiReply` field meanings, state that prices are never mentioned, and forbid claiming to be human.
- [ ] **Step 5:** Add `ANTHROPIC_API_KEY=` and `ANTHROPIC_MODEL=` to `.env.example` as server only. Run `npm test`. Expected: PASS.

### Task 3: Receive and process messages

**Files:** Create `lib/inbox-runner.ts`; modify `tests/fake-db.mjs`; test `tests/inbox.test.mjs`

**Interfaces, produces:**

```ts
interface InboxDeps { db: SupabaseClient; brand: string; knowledge: () => string; allowedLinks: string[]; aiReady: boolean; now?: () => Date;
  wait: (ms: number) => Promise<void>; ask: typeof askAssistant; send: (to: string, body: string) => Promise<string>;
  notify: (subject: string, text: string) => Promise<boolean> }
interface Inbound { waId: string; messageId: string; name: string; at: Date; kind: string; body: string }
function storeInbound(deps: Pick<InboxDeps, 'db'>, m: Inbound): Promise<number | null>;   // row id, or null for a duplicate
function processInbound(deps: InboxDeps, waId: string, inboundId: number): Promise<'skipped' | 'sent' | 'needs_owner'>;
```

How sending is decided (the one algorithm the tests do not fully determine):

1. `storeInbound` inserts the message, then updates the conversation: `last_in_id`, times and name. State becomes `new`, unless it is already `needs_owner`. Older messages arriving late never move `last_in_id` or `last_customer_at` backwards. A duplicate whose conversation was never updated is finished instead of skipped.
2. `processInbound` waits 5 seconds and stops if `last_in_id` is no longer `inboundId`.
3. With mode `off`, no AI key, or a non-text message: no AI call, go to step 6 without a draft.
4. Ask the AI with the last 10 messages, oldest first, merged by role, starting with a customer message.
5. If `autoSendBlock` returns null, claim with one conditional update: `state = 'sending'` where `wa_id` matches, `last_in_id = inboundId`, `state = 'new'` and `taken_over = false`. No row returned means do not send. Then insert the outgoing row with `reply_to`, send, and save the result. Success: `ai_answered`. Failure: `needs_owner`, message `failed` or `uncertain`, never resent.
6. Otherwise save draft and reason only while `last_in_id = inboundId`. Move to `needs_owner` with a conditional update that excludes rows already in that state; email only when a row changed.

- [ ] **Step 1:** Extend `fakeDb` with `neq`, `delete` and several unique keys per table, keeping current tests green.
- [ ] **Step 2: Write failing tests**, one each, asserting sent messages, emails and final state:
  - same `messageId` twice: one row, one reply;
  - three quick messages: one AI call, one reply;
  - auto mode, safe reply: sent once, first reply starts with `aiIntro(brand)`, second does not;
  - draft mode: nothing sent, draft saved, one email;
  - off mode and missing AI key: `ask` not called, `needs_owner`;
  - sender in `clients`: nothing sent, draft saved;
  - `ask` rejects: `needs_owner`, reason `AI tidak menjawab`, nothing sent;
  - `taken_over` becomes true inside `ask`: nothing sent;
  - a newer message arrives inside `ask`: the older run sends nothing and leaves the draft alone;
  - `send` rejects with `uncertain`: message `uncertain`, one `send` call;
  - chat already `needs_owner` in auto mode: draft refreshed, nothing sent, no second email;
  - the email contains no customer message text, only the name and the `/admin/pesan` link.
- [ ] **Step 3:** Run `npm test`. Expected: FAIL. **Step 4:** Implement. **Step 5:** Run `npm test`. Expected: PASS.

### Task 4: Owner replies and clean-up

**Files:** Modify `lib/inbox-runner.ts`; test `tests/inbox.test.mjs`

**Interfaces, produces:**

```ts
function sendOwnerReply(deps: Pick<InboxDeps, 'db' | 'send' | 'now'>, waId: string, text: string, clientKey: string): Promise<{ ok: boolean; message: string }>;
function sweepInbox(deps: Pick<InboxDeps, 'db' | 'notify' | 'now'>): Promise<{ stuck: number; deleted: number }>;
```

- [ ] **Step 1: Write failing tests:**
  - reply: `taken_over` is true before `send` is called; success gives `done` and clears the draft;
  - same `clientKey` twice: one `send`;
  - closed window, blank text, or more than 4096 characters: `ok: false`, no `send`;
  - uncertain failure: message says to check with the customer first; state `needs_owner`;
  - sweep: `new` or `sending` for over 10 minutes becomes `needs_owner` with one email in total; stale outgoing `sending` becomes `uncertain`; messages and conversations older than 90 days are deleted, newer ones stay.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL. **Step 3:** Implement. **Step 4:** Run `npm test`. Expected: PASS.

### Task 5: Connect the webhook and schedule

**Files:** Modify `app/api/whatsapp/webhook/route.ts`, `app/api/reminders/run/route.ts`, `package.json`

**Interfaces, consumes:** Tasks 2 to 4. **Produces:** `inboxDeps(db): InboxDeps` in `lib/inbox-deps.ts`, the only place that wires real functions.

- [ ] **Step 1:** Install `@vercel/functions`.
- [ ] **Step 2: Webhook.** Set `maxDuration = 60`. Keep signature check and reminder statuses as they are and first. Apply statuses to `wa_messages` too, with the same forward-only map (`uncertain` may move to any later status). For each message: `messageText`, `storeInbound`, then `waitUntil(processInbound(...))` with errors caught and logged without content. A storage error returns 500 so Meta retries. A message without `from` is emailed to the owner. Remove the old email per reply.
- [ ] **Step 3: Schedule.** In `/api/reminders/run`, run `sweepInbox` before the WhatsApp check, inside its own try/catch, so it also runs outside sending hours and can never stop reminders.
- [ ] **Step 4: Verify** with `npm run dev`, a fake Meta server and signed `curl` requests: wrong signature gives 401; a reaction stores nothing; a missing `from` gives 200; without Supabase settings the route gives 503. Use a local or test Supabase if available; otherwise list the stored-message checks as not run.

### Task 6: Admin screens

**Files:** Create `app/admin/pesan/page.tsx`, `app/admin/pesan/[waId]/page.tsx`, `app/admin/pesan/actions.ts`, `components/admin/Inbox.tsx`; modify `components/admin/AdminNav.tsx`

**Interfaces, produces:** server actions `setMode(mode)`, `reply(waId, clientKey, prev, formData)`, `setTakenOver(waId, on)`, `discardDraft(waId)`, `markDone(waId)`, each returning `ActionResult` and calling `requireAdmin()` first. `waId` must match `/^\d{8,15}$/`.

- [ ] **Step 1: List.** Tab "Pesan" after "Tagihan". Filters "Perlu Dibalas" (with count) and "Semua", latest 100. Name order: client, WhatsApp profile, number. State badges: Baru, Perlu dibalas, Dijawab AI, Selesai.
- [ ] **Step 2: Mode switch** Mati, Draf, Otomatis. Choosing Otomatis asks: "AI akan membalas pertanyaan umum tanpa persetujuan Anda. Lanjutkan?"
- [ ] **Step 3: Chat.** Last 100 messages with author, time (WIB) and delivery status; draft reason; reply box; "Kirim", "Buang Draf", "Tandai Selesai", and "Ambil Alih" or "Aktifkan AI Lagi". When the window is closed, show instead: "Sudah lebih dari 24 jam sejak pesan terakhir pelanggan. WhatsApp tidak mengizinkan balasan bebas. Tunggu pelanggan menulis lagi."
- [ ] **Step 4: Refresh** every 20 seconds while the tab is visible, paused while the reply box is focused or edited, so typed text is never replaced. `clientKey` is created once per form and renewed only after a successful send.
- [ ] **Step 5: Setup notices** for missing Supabase, migration 0007, WhatsApp values, `WA_APP_SECRET` and `ANTHROPIC_API_KEY`, in the style of `/admin/sosial`.
- [ ] **Step 6: Verify** `npm run lint && npm run typecheck && npm run build` pass without the new env values. Check both screens in the browser at phone and desktop width, including typing across a refresh. Ask the owner before taking screenshots.

### Task 7: Retire the old assistant and update documents

**Files:** Modify `automation/build.mjs`, `automation/README.md`, `README.md`, `AGENTS.md`, `docs/BILLING-AND-SOCIAL.md`, `docs/ARCHITECTURE.md`, `docs/TODO.md`, `app/kebijakan-privasi/page.tsx`; delete `automation/workflows/04-whatsapp-assistant.json`, `automation/prompts/wa-assistant.md`

- [ ] **Step 1:** Remove workflow 04 and its unused helpers, then run `npm run automation:build`. Expected: three workflows, no problems, no other JSON changed.
- [ ] **Step 2: `AGENTS.md`:** change "Two owner-approved exceptions" to three, adding: "WhatsApp replies to someone who wrote first, only in Otomatis mode and only when `autoSendBlock` in `lib/inbox.ts` allows it."
- [ ] **Step 3: Setup guide:** run 0007 **before** deploying, set the API key and a monthly spend limit, turn off n8n workflow 04 if it was ever imported, start with Draf for two weeks. Remove the "needs its own app" note.
- [ ] **Step 4: Privacy page:** add WhatsApp messages, automated AI replies, Anthropic, Supabase and Meta as processors, and 90 days for chats. Keep the legal review item in `docs/TODO.md`.
- [ ] **Step 5:** Run `npm run lint && npm run typecheck && npm test && npm run build`. Expected: all pass. Search for leftover references to workflow 04.
- [ ] **Step 6:** Stop. Summarise the changes and what was not tested live, then wait for the owner's review.

## Live check (with the owner, after deploy)

Using a Meta test number: a general question is answered in Otomatis, a price question waits, a manual reply arrives, and a payment reminder still shows its delivery status.
