# Payment reminders and social posting in /admin

Status: approved in chat on 2026-12-24 ("Automatic WhatsApp").

## Why
Get paid on time without chasing clients, and keep social accounts active without posting by hand.

## Payment reminders (Tagihan)
- Client: name, business, WhatsApp number, WhatsApp consent, pause switch, notes.
- Bill: what for (langganan, hosting, domain, lainnya), amount, due date, monthly / yearly / one-time.
- Automatic WhatsApp at H-7, H-1, H, H+3, H+7, sent 09:00-17:00 WIB, with amount and bank details.
- "Tandai Lunas" stops reminders and creates the next bill. No online payment: the owner confirms.
- Preview, send history, delivery status, manual retry. After H+7 the owner is emailed to follow up.

## Social posts (Media Sosial)
- Caption, image, channels, time, then approve. Posts within about 15 minutes. Failures can be retried.
- Instagram and Facebook Page first (one Meta setup). LinkedIn and TikTok later: separate app approvals.

## Rules
- Never send the same reminder twice, never post twice. When the outcome is unknown, stop and ask the owner.
- Drafts are never posted. Approval is a human action.
- Reminders go only to clients the owner added, with recorded consent. Leads are still never messaged.
- Every integration stays optional. A missing setting shows in admin; it never breaks a page.
- Endpoint responses contain counts only, never client data.

## Approaches
- Reminder channel: email first (free, automatic) or automatic WhatsApp (seen more, needs Meta setup and a fee per
  message). **Picked by owner: automatic WhatsApp.**
- Scheduler: GitHub Actions (pauses after 60 days without activity), Vercel Cron (daily only on the free plan), or
  Supabase Cron calling the site. **Chosen by builder: Supabase Cron**, since the feature needs Supabase anyway.

## Builder's calls
- A reminder missed by more than one day is skipped, so adding a bill late never sends a stale message.
- Replies to the WhatsApp API number are emailed to the owner, because that number has no normal WhatsApp inbox.
- A monthly bill due on the 31st falls on the last day of shorter months, then returns to the 31st.
- Images are converted to JPEG in the browser, because Instagram accepts only JPEG.
