# Content Studio Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** From one topic, `/admin/sosial` prepares an Instagram carousel and a TikTok script that the owner edits, approves and schedules.

**Architecture:** A topic set is claimed in Postgres before the AI is asked, and its drafts are stored in one
transaction, so double presses and failures never leave half a set. The browser draws the slides on a canvas and uploads
exactly the pictures the owner sees. The existing 15-minute social job posts carousels and sends TikTok reminders.

**Tech Stack:** Next.js 14.2, React 18 `useFormState`, Supabase (service role), Postgres, zod, canvas, node:test. No new packages.

**Spec:** `docs/superpowers/specs/2026-12-29-content-studio-design.md`

## Global Constraints

- **No commits.** The owner reviews first; every task ends with the changes in the working tree. This replaces the
  skill's commit steps. Branch: `content-studio`, from `leads`.
- UI copy: Bahasa Indonesia, "Anda", sentence-case headlines, Title Case buttons, no emoji. 44px targets, labelled inputs.
- `getServiceClient` and `lib/claude.ts` never in a client component. Every page and action calls `requireAdmin()`.
- Nothing is posted without the owner's approval of exactly the pictures and caption that go out.
- Every channel posts at most once; an unclear answer from Meta is shown and never repeated by itself.
- TikTok is never posted by the site, and never shown as posted until the owner marks it.
- Slides: 2 to 10, all 1080 x 1350 JPEG. Title at most 80 characters, text at most 240. Captions at most 2,200.
- Missing AI key, missing Meta settings or a missing migration 0010 must not break the build or today's Media Sosial.
- `lib/*.ts` used by tests import each other with the `.ts` extension, and contain no JSX. No topic or draft text in logs.

## Review Focus

1. A post is edited at the moment the job picks it up: either the approved version goes out, or nothing does (Tasks 1 and 3).
2. The owner edits a draft while Tulis Ulang is running, or in a second tab: the edit is not silently replaced (Tasks 1 and 4).
3. Long words, long titles and empty slides: text never runs off the picture, and approval is refused with a reason (Task 5).
4. The AI answers in the wrong shape, too long, with invented numbers, or not at all: topic and note stay, nothing half-saved (Tasks 2 and 4).
5. Meta fails on the third picture, or does not answer the last request: nothing posted, or shown as uncertain (Task 3).

---

### Task 1: Database

**Files:**
- Create: `supabase/migrations/0010_content_studio.sql`, `tests/sql/content.sql`
- Modify: `tests/sql/run.sh`

**Interfaces — Produces:**
- `content_sets`: `id uuid` (made by the page, no default needed), `created_at`, `updated_at`, `topic text` 3 to 200
  characters, `note text` at most 2,000, `parts text[]` within `instagram, tiktok, article` and not empty,
  `status` `writing | ready | failed`, `claimed_at timestamptz`, `topic_id` → `content_topics`, `article_id` → `posts`
  (both `on delete set null`)
- `social_posts`: add `set_id uuid unique null` → `content_sets`, `slides jsonb null`, `image_urls text[] not null default '{}'`,
  check: scheduled with slides needs as many `image_urls` as slides, 2 to 10
- `tiktok_items`: `id`, timestamps, `set_id uuid unique not null`, `script text` at most 4,000, `caption text` at most
  2,200, `planned_at`, `reminded_at`, `posted_at`, `link text`
- All functions `security definer`, `set search_path = public`, executable by `service_role` only, returning `jsonb`:
  - `claim_content_set(p_id, p_topic, p_note, p_parts, p_topic_id) → {claimed: bool, claimed_at}`: inserts, or takes over a
    `failed` set or one `writing` for more than 3 minutes; never a `ready` one
  - `finish_content_set(p_id, p_claimed_at, p_social jsonb, p_tiktok jsonb, p_article jsonb) → {ok}`: only for the same
    claim. Inserts the chosen parts as drafts, marks the topic `used` with `used_at`, and sets `ready`, in one transaction.
    Article slugs already in use get `-` plus the first 6 characters of the set id
  - `save_carousel(p_id, p_seen timestamptz, p_caption, p_slides, p_image_urls, p_channels, p_status, p_scheduled_at) →
    {result: 'ok' | 'posted' | 'changed', updated_at}`: locks the post (`for update`); `posted` when a result row
    exists, `changed` when `updated_at <> p_seen`

- [x] **Step 1: Write the failing SQL tests** in `tests/sql/content.sql`: each function's results above; a stale claim
  cannot finish; a failing article insert leaves no social post and no TikTok row; an anonymous role cannot execute.
  In `run.sh`: migration 0010 runs twice without error over data from 0006; two claims at once give one `claimed: true`;
  `save_carousel` held open makes a `social_post_results` insert for that post wait, then succeed; an insert held open
  makes `save_carousel` wait and answer `posted`.
- [x] **Step 2: Run** `LC_ALL=C bash tests/sql/run.sh`. Expected: fails, `0010_content_studio.sql` not found.
- [x] **Step 3: Write the migration.** RLS on, no policies, `updated_at` triggers as in 0006. The foreign key check of
  `social_post_results` already takes a key-share lock on the post, which `for update` blocks: no extra lock is needed.
- [x] **Step 4: Run it again.** Expected: `sql ok`. Remove `for update` in a copy: the race test must fail.

### Task 2: Content rules and the AI request

**Files:**
- Create: `lib/content.ts`, `lib/content-prompt.ts`, `lib/content-source.ts`, `tests/content.test.mjs`
- Modify: `lib/claude.ts`, `app/admin/actions.ts` (refuse to schedule an article that has a verification mark)

**Interfaces — Produces:**
- `lib/content.ts`: `Slide {title: string; body: string}`, `Part`, `ContentSet`, `TikTokItem`, zod `topicSchema`,
  `slidesSchema`, `carouselDraftSchema {slides (5 to 7), caption, hashtags}`, `tiktokDraftSchema {script, caption}`,
  `articleDraftSchema {title, slug, excerpt, category, content}`, `ideasSchema` (exactly 5)
  - `hasMark(...texts: string[]): boolean`
  - `unsupportedNumbers(text: string, sources: string): string[]`
  - `carouselErrors(input: {slides, caption, channels, imageCount, scheduledAt, sources, checked: string[]}, now?): Record<string, string>`
  - `tiktokState(item): 'draft' | 'planned' | 'posted'`
- `lib/content-prompt.ts`: `draftPrompt(brand, sources, parts)`, `articlePrompt(brand, sources)`,
  `rewritePrompt(brand, sources, part)`, `ideasPrompt(brand, sources, existing: string[])`
- `lib/content-source.ts`: `siteSources(): string` = `buildKnowledgeBase()` plus title, summary, intro, points and AI
  detail of each project in `content/projects.ts`
- `lib/claude.ts`: `askJson<T>(o: {system, messages, schema: object, parse: (v: unknown) => T, maxTokens, timeoutMs}): Promise<T>`;
  `askAssistant` keeps its signature, limits and behaviour and uses it

- [x] **Step 1: Write the failing tests:**

```js
test('numbers that are not in the sources are listed once', () => {
  const src = 'Buka 24 jam. Rp1.500.000 per bulan. 3 langkah.';
  assert.deepEqual(unsupportedNumbers('Hemat 40% dalam 24 jam, 40% lebih', src), ['40%']);
  assert.deepEqual(unsupportedNumbers('Mulai Rp1,5 juta', src), []);
  assert.deepEqual(unsupportedNumbers('Mulai Rp 2 juta', src), ['Rp 2 juta']);
  assert.deepEqual(unsupportedNumbers('24% lebih cepat', src), ['24%']); // 24 hours does not support 24 percent
  assert.deepEqual(unsupportedNumbers('Tanpa angka', src), []);
});
test('verification marks are found in any spelling the AI may use', () => {
  assert.ok(hasMark('x [PERLU DIVERIFIKASI: sumber]'));
  assert.ok(hasMark('[perlu diverifikasi]'));
  assert.ok(!hasMark('Data sudah diverifikasi'));
});
```

  Also: `carouselErrors` for 1 and 11 slides, an empty title, a title of 81 and text of 241 characters, a mark in a slide
  or caption, `imageCount` other than the slide count, a past time, no channel, and unchecked numbers (accepted only when
  `checked` holds exactly the current list); AI answers with 4 slides, a missing field or a bad slug are refused.
- [x] **Step 2: Run** `node --no-warnings --test tests/content.test.mjs`. Expected: fails, module not found.
- [x] **Step 3: Write the code.** Numbers compare by value and unit (none, percent, rupiah), with `ribu`, `juta`,
  `miliar` expanded and Indonesian separators read. Prompts reuse the voice rules of `automation/prompts/brand-voice.md`
  and `social-captions.md`: "Anda", no emoji, no "UMKM", no invented facts, `[PERLU DIVERIFIKASI: ...]` for doubt, no
  prices unless in the sources. The article keeps the length and metadata rules of `blog-writer.md`. Read the current
  Claude structured output documentation before writing the schemas: length limits are enforced by zod, not by the API.
- [x] **Step 4: Run** `npm test`. Expected: all pass, including the unchanged inbox tests.

### Task 3: Posting carousels and TikTok reminders

**Files:**
- Modify: `lib/social-posts.ts`, `lib/social-runner.ts`, `lib/meta.ts`, `lib/email.ts`, `app/api/social/run/route.ts`, `tests/social.test.mjs`
- Create: `lib/tiktok-runner.ts`, `tests/tiktok-runner.test.mjs`

**Interfaces:**
- Consumes: the columns of Task 1
- Produces: `SocialPost` gains `set_id?`, `slides?`, `image_urls?`; `postImages(post): string[]` (the list, else the
  single picture, else none); `publishToChannel(channel, caption, images: string[], opts?: {pollMs?, prepareMs?})`;
  `sendOwnerEmail(subject, text, key?: string)` passes `key` to Resend as the idempotency key;
  `runTikTokReminders({db, now?, siteUrl, notify}) → {reminded: number}`

- [x] **Step 1: Read Meta's current pages** on carousel publishing and on Page posts with several photos
  (`published=false`, then `attached_media`). Expected: the request shapes below are confirmed; otherwise adjust and note it.
- [x] **Step 2: Write the failing tests.** Against the fake Meta server: Instagram creates one container per picture
  (`is_carousel_item`), waits for each, creates one `CAROUSEL` with the children in slide order, waits, publishes once;
  Facebook uploads each picture unpublished, then makes one feed post; a failure or silence on any picture throws a
  certain error and never reaches the last request; silence on the last request is uncertain; one picture behaves as
  today. Runner: a post changed back to draft or edited after it was picked is not posted and its claim is removed; a
  post without the new columns works. Reminders: one email per planned time; a changed time gives a new one; posted,
  unplanned, future and more than 24 hours late give none; a failed email is tried again with the same key; a missing
  table returns 0.
- [x] **Step 3: Run** `node --no-warnings --test tests/social.test.mjs tests/tiktok-runner.test.mjs`. Expected: the new tests fail.
- [x] **Step 4: Write the code.** Pictures are prepared in parallel. The job has 60 seconds: a carousel starts only in
  the first 10, and preparing gets 25 (`prepareMs`), after which it stops with a certain error, so the last request
  always has its 20 seconds. After claiming, the runner reads the post again and posts only when `status` and
  `updated_at` are unchanged. A reminder claims the row by setting `reminded_at` where it is null, and clears it when the
  email fails; key `tiktok-<id>-<planned_at>`. The route runs both jobs, and one failing does not stop the other.
- [x] **Step 5: Run** `npm test`. Expected: all pass.

### Task 4: Writing and saving

**Files:**
- Create: `lib/content-runner.ts`, `app/admin/sosial/konten/actions.ts`, `tests/content-runner.test.mjs`
- Modify: `app/admin/sosial/actions.ts` (`saveSocialPost` refuses a post with `set_id`, so a carousel is only changed through `save_carousel`)

**Interfaces:**
- Consumes: Tasks 1 and 2
- Produces (`lib/content-runner.ts`, database, AI and sources passed in as `ContentDeps`):
  - `writeSet(deps, input: {id, topic, note, parts, topicId}): Promise<{ok, message}>`
  - `rewritePart(deps, input: {setId, part: 'instagram' | 'tiktok', instruction, seen}): Promise<{ok, message}>`
  - `saveTikTok(deps, input: {id, seen, script, caption, plannedAt}): Promise<{ok, message}>`
  - `suggestIdeas(deps): Promise<{ok, message, ideas: string[]}>`
- Produces (actions): `createSet`, `retrySet`, `saveCarousel`, `rewrite`, `saveTikTokItem`, `markTikTokPosted`,
  `undoTikTokPosted`, `getIdeas`, `saveIdea`, `deleteIdea`

- [x] **Step 1: Write the failing tests:** a second `writeSet` with the same id asks the AI nothing; an AI error, wrong
  shape or cut-off answer gives `failed`, keeps topic and note, stores no draft; with Artikel web, one failing request
  fails the whole set; a rewrite gives slides without pictures and status draft; a rewrite is refused when the post was
  posted or edited meanwhile, and the current text stays; a new planned time clears `reminded_at`, the same time does
  not; planning is refused with a mark, a past time, or unchecked numbers; no AI key and no migration give their own messages.
- [x] **Step 2: Run** `node --no-warnings --test tests/content-runner.test.mjs`. Expected: fails, module not found.
- [x] **Step 3: Write the runner and actions.** Instagram and TikTok are one AI request; the article is a second one at
  the same time, because it is too long to share the 60 seconds. Timeout 50 seconds. `saveCarousel` checks
  `carouselErrors` again on the server, uploads the pictures (`isJpeg`, at most 3.5 MB together), then calls
  `save_carousel`. "Simpan Draf" stores no pictures and always gives a draft; only "Setujui dan Jadwalkan" stores them.
  Suggested ideas are shown, not saved: "Simpan Ide" adds one to `content_topics`, where n8n may also pick it up.
  `link` accepts only `https://` addresses on `tiktok.com` or its subdomains.
- [x] **Step 4: Run** `npm test && npm run typecheck`. Expected: all pass.

### Task 5: Slide pictures

**Files:**
- Create: `lib/slide-layout.ts`, `components/admin/slide-canvas.ts`, `tests/slide-layout.test.mjs`

**Interfaces — Produces:**
- `layoutSlide(slide, measure: (text, font: 'title' | 'body', size) => number): {title: Block, body: Block, fits: boolean}`,
  `Block {lines: string[], size: number, lineHeight: number, y: number}`
- `drawSlide(canvas, slide, index, total): Promise<{fits: boolean}>`, `slideJpeg(slide, index, total): Promise<Blob>`

- [x] **Step 1: Write the failing tests** with a measure of `text.length * size * 0.5`: every line is at most 920 wide
  (80px margins); a word longer than a line is broken; the largest size that fits is used, title 88 down to 52, body 44
  down to 32; the blocks never overlap each other, the logo or the page number; the longest allowed title and text made
  of ordinary words fit; what cannot fit gives `fits: false`.
- [x] **Step 2: Run** `node --no-warnings --test tests/slide-layout.test.mjs`. Expected: fails, module not found.
- [x] **Step 3: Write both files.** Background `#07080C` with the site's blue accent, `logo-wordmark.png` at the bottom
  left, "2/6" at the bottom right. Fonts come from `--font-display` and `--font-body`, loaded with `document.fonts.load`
  before drawing. JPEG quality 0.88. A failed logo or font is an error, not a picture without it.
- [x] **Step 4: Run** `npm test`. Expected: all pass.

### Task 6: Pages

**Files:**
- Create: `app/admin/sosial/konten/new/page.tsx`, `app/admin/sosial/konten/[id]/page.tsx`,
  `components/admin/{TopicForm,CarouselForm,TikTokForm}.tsx`
- Modify: `app/admin/sosial/page.tsx` ("Buat dengan AI" button, list of sets with the state of each part),
  `app/admin/sosial/[id]/page.tsx` (a post with `set_id` goes to its set)

**Interfaces — Consumes:** the actions of Task 4 and `drawSlide`, `slideJpeg` of Task 5.

- [x] **Step 1: Topic page.** Fields Topik, Catatan, and Instagram, TikTok (both ticked), Artikel web (unticked, with
  "Blog sedang tidak ditampilkan di website"). The set id is made when the page is rendered. Saved ideas with Pakai and
  Hapus, and Sarankan 5 Ide. Without an AI key: "ANTHROPIC_API_KEY belum diisi", with a link to Posting Baru.
- [x] **Step 2: Set page, `maxDuration = 60`.** While writing: "AI sedang menulis. Muat ulang sebentar lagi." Failed:
  topic, note and Coba Lagi. Ready: the parts side by side on wide screens, stacked on a phone.
- [x] **Step 3: Instagram part.** A canvas per slide drawn from the fields, with alternative text; buttons to move up and
  down, add and remove; caption with counter; channels; schedule. Numbers to check are listed next to "Sudah saya
  periksa". Approval draws the pictures, uploads those, and is blocked while `fits` is false. A changed scheduled post
  says it returns to draft on saving. After posting: read-only, with results and Coba Lagi as in today's page.
- [x] **Step 4: TikTok part.** Script, caption, planned time (WIB), Salin Naskah, Salin Caption, Tandai Terposting (with
  an optional link) and Batalkan Tanda. Unduh Gambar Slide uses the phone's share sheet when it accepts files, otherwise
  a download per slide. "TikTok diposting sendiri dari aplikasi TikTok" is always visible.
- [x] **Step 5: Tulis Ulang** in both parts: optional instruction, always "Teks sekarang akan diganti. Lanjutkan?".
- [x] **Step 6: Run** `npm run lint && npm run typecheck && npm test`. Expected: all pass.

### Task 7: Documents and full check

**Files:**
- Modify: `docs/BILLING-AND-SOCIAL.md`, `docs/ARCHITECTURE.md`, `docs/LAUNCH-CHECKLIST.md`, `automation/README.md`
  (workflow 02 and the studio share the topic list), `.env.example` only if it lacks a setting used here

- [x] **Step 1: Write the documents,** including the real test carousel on Instagram and Facebook before relying on the schedule.
- [x] **Step 2: Run everything, in parallel where independent:** lint, typecheck, `npm test`,
  `LC_ALL=C bash tests/sql/run.sh`, then `npm run build` without settings. Expected: all pass.
- [x] **Step 3: Production build against local stand-ins** for Supabase, Claude, Meta and Resend: topic to scheduled
  carousel, the job posts it once with the pictures seen on screen; edit after approval; edit in two tabs; AI failure and
  Coba Lagi; double Tulis Draf; TikTok reminder, copy, mark; hand-made posts as before. Then with the database at
  migration 9: Media Sosial works as today and the studio names the missing migration.
- [x] **Step 4: Look at two slide pictures,** shortest and longest text, for legibility and logo. Phone check at 375px
  by page text and script: no sideways scroll, 44px targets, labels, no console errors except Vercel's analytics scripts.

## After the tasks

One independent review by a fresh reviewer on the most capable model, given the diff including new files, this plan, the
spec and Review Focus. Fix what it finds, tests first, and repeat Task 7 step 2. Then stop, with everything uncommitted.
