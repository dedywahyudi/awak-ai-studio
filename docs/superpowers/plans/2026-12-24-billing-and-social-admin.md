# Payment reminders and social posting: implementation plan

**Goal:** Automatic WhatsApp payment reminders and approved social posting, both run from `/admin`.
**Architecture:** Pure rules in `lib/billing.ts` and `lib/social-posts.ts`; runners take a Supabase client and call Meta
through `lib/meta.ts`. Supabase Cron calls two secret-protected endpoints. Rows are claimed before sending.
**Spec:** `docs/superpowers/specs/2026-12-24-billing-and-social-admin-design.md`
**Execution:** native, in this session. No commits until the owner has reviewed.

## Global constraints
Copy in Bahasa Indonesia with "Anda"; no emoji; tokens from `app/globals.css`; 44px targets; no new npm packages;
integrations optional; `checkAutomationAuth` on automation routes; Graph API v26.0 (v21.0 ends 2027-01-21).

## Review focus
1. The runner fires twice at once: one message, one post.
2. The process dies between sending and saving: marked failed as uncertain, never resent on its own.
3. Due date on the 31st or 29 February: next date is valid and returns to the original day.
4. Around midnight WIB: "today" follows Jakarta, not UTC.
5. "Tandai Lunas" clicked twice: one next bill.

## Tasks
- [x] 1. `supabase/migrations/0005_billing.sql`, `0006_social_posts.sql`: tables, RLS without policies, `pay_bill()`.
- [x] 2. `lib/billing.ts` + `tests/billing.test.mjs`: `todayWib`, `dueStage`, `nextDueDate`, `normalizeWa`, message text.
- [x] 3. `lib/meta.ts`, `lib/billing-runner.ts` + tests with a fake Meta server; `/api/reminders/run`.
- [x] 4. `/api/whatsapp/webhook`: signature check, delivery status, forwarded replies.
- [x] 5. `/admin/tagihan`: list, client form, bills, history, retry, bank settings.
- [x] 6. `lib/social-posts.ts`, `lib/social-runner.ts` + tests; `/api/social/run`.
- [x] 7. `/admin/sosial`: list, form with image upload, approve, retry.
- [x] 8. Docs, `.env.example`, `AGENTS.md`, CI test step; lint, types, build, browser check.
