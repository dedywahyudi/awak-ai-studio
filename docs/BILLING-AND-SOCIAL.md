# Leads, payment reminders, invoices, WhatsApp inbox and social posting

All are run from `/admin` (sign-in setup: `docs/SCHEDULING.md`). Supabase Cron calls the site every 15 minutes.

## Setup

1. **Database**: in the Supabase SQL editor run `supabase/migrations/0005_billing.sql`, then `0006_social_posts.sql`,
   then `0007_inbox.sql`, `0008_invoices.sql` and `0009_leads.sql`. Run them **before** deploying: without 0007 customer messages cannot be
   saved, without 0008 there are no invoices, without 0009 leads cannot become clients. 0008 also creates the private `invoices` storage bucket.
2. **Vercel environment**: the Supabase keys, `ADMIN_EMAILS`, `AUTOMATION_SECRET` (`openssl rand -hex 32`) and the
   Meta values below, then redeploy. `RESEND_*` and `LEAD_NOTIFY_EMAIL` are used for alerts to you.
3. **Schedule**: in Supabase enable the `pg_cron`, `pg_net` and `vault` extensions, then run this once with your values:

   ```sql
   select vault.create_secret('https://YOUR-SITE', 'site_url');
   select vault.create_secret('YOUR-AUTOMATION-SECRET', 'automation_secret');

   select cron.schedule('awak-' || job, '*/15 * * * *', format($sql$
     select net.http_post(
       url := (select decrypted_secret from vault.decrypted_secrets where name = 'site_url') || '/api/%s/run',
       headers := jsonb_build_object('x-automation-secret',
         (select decrypted_secret from vault.decrypted_secrets where name = 'automation_secret')),
       timeout_milliseconds := 60000)
   $sql$, job))
   from unnest(array['reminders', 'social']) as job;
   ```

   Check it: `select status_code, content from net._http_response order by created desc limit 5;`

### WhatsApp (payment reminders and inbox)

1. In Meta for Developers, create a Business app with the WhatsApp product and add a phone number. **Use a separate
   number, not the one on your website**: a number on the API stops working as a normal WhatsApp chat.
2. Create a permanent system user token with `whatsapp_business_messaging`. Set `WA_PHONE_ID` and `WA_TOKEN`.
3. In WhatsApp Manager create the three templates shown at `/admin/tagihan/pengaturan` (category Utility, language
   Indonesian, exactly the same text) and wait for approval. `invoice_baru` needs a **document header**; upload a draft
   invoice PDF as its sample. Add a payment method: Meta charges per message.
4. Webhook: callback `<site>/api/whatsapp/webhook`, verify token `WA_VERIFY_TOKEN`, subscribe to `messages`, and set
   `WA_APP_SECRET` (App settings > Basic). Without it reminders still go out, but you will not see "Sampai",
   "Dibaca" or late failures, and no customer message reaches the inbox.
5. AI replies: set `ANTHROPIC_API_KEY` (and a monthly spend limit in the Claude console), then choose the mode in
   `/admin/pesan`. It starts at Mati. Use Draf for the first two weeks, then decide on Otomatis. If n8n workflow 04
   was ever imported, deactivate it.

### Instagram and Facebook Page

An Instagram Business or Creator account linked to your Facebook Page, and a token with `instagram_basic`,
`instagram_content_publish`, `pages_show_list`, `pages_read_engagement` and `pages_manage_posts`. Set `IG_USER_ID`,
`IG_ACCESS_TOKEN`, `FB_PAGE_ID` and `FB_PAGE_ACCESS_TOKEN`. A 60-day token must be renewed before it expires; a
system user token does not expire.

## How leads behave

- **Lead** (`/admin/lead`) lists what visitors sent through the website form. The site never writes to a lead: Buka
  WhatsApp and Buka Email open your own app with the text filled in, and you press send. Mark the lead yourself after that.
- **Jadikan Klien** creates the client from the lead and opens it, ready for the first bill. A lead that only left an email
  needs a WhatsApp number first. If the number already belongs to a client, you can link the lead to that client.
- Consent for WhatsApp reminders and invoices stays off. Ask the client, then tick it on the client page.
- Lepas dari Klien undoes a wrong link: the client stays, the lead returns to Dihubungi.
- A WhatsApp chat from an unknown number has Jadikan Klien too. From then on the AI no longer replies there by itself.
- The AI summary, priority and draft only appear when n8n workflow 01 is running (`automation/README.md`).
- To delete a lead when someone asks for it, delete its row in the Supabase `leads` table.

## How reminders behave

- Sent at H-7, H-1, H, H+3 and H+7 between 09:00 and 17:00 WIB, until the bill is marked paid.
- Only for clients with recorded WhatsApp consent who are not paused.
- "Tandai Lunas" stops them and creates the next monthly or yearly bill. Payments are confirmed by you.
- A reminder missed by more than a day is skipped. Adding a bill late never sends a stale message.
- Failures are shown and emailed, never retried on their own: use "Kirim Ulang". "Tidak pasti" means Meta did not
  answer, so the message may have arrived. Ask the client first.
- After the last reminder you get one email per unpaid bill, to follow up yourself.

## How invoices behave

- On a client's page: Buat Invoice, check the draft and PDF, then Setujui dan Kirim. Nothing is made or sent by itself.
- First fill in "Data pengirim invoice" at `/admin/tagihan/pengaturan`. NPWP is required for bills with PPN.
- Email needs `RESEND_API_KEY` and `RESEND_FROM` with a domain verified in Resend. Replies go to `NEXT_PUBLIC_CONTACT_EMAIL`.
- The number (`INV-2027-0001`) is given at approval. From then on the invoice and its bill's text, price and due date are
  locked. To correct one, cancel it, change the bill and make a new one. Cancelled numbers are never reused.
- Bills made before 0008 have no PPN until you edit them and tick "Kena PPN".
- PPN is 12% of 11/12 of the price (PMK 131/2024), in `lib/tax.ts`. If the rule changes, change it there; repeating bills use
  the new rate from the next one, and an open bill must be saved again before it can be invoiced.
- The invoice is not a faktur pajak: make that in Coretax. PPh 23 withheld by a client is not calculated.
- "Tidak pasti" means there was no answer, so the invoice may have arrived. Ask the client before pressing Kirim Ulang.
- Invoices are not deleted automatically.
- Database tests: `bash tests/sql/run.sh` (needs a local Postgres installation; uses a temporary database).

## How the inbox behaves

- Only chats to the API number appear, not chats to your normal WhatsApp number.
- Mati: messages wait for you. Draf: AI writes, you send. Otomatis: AI answers general service questions itself.
- Always waits for you: existing clients, prices, discounts, complaints, payments, contracts, schedules, photos and
  files, anything outside the service information, any amount, percentage, time or unknown link in the answer, and
  chats with 10 automatic replies in 24 hours. Harmless answers can be held too ("24 jam").
- Answering by hand takes the chat over: AI stays out until "Aktifkan AI Lagi".
- You get one email when a chat starts waiting, without the message text.
- WhatsApp allows replies only within 24 hours of the customer's last message.
- "Tidak pasti" means Meta did not answer, so the message may have arrived. It is never sent again on its own.
- Chats are deleted after 90 days (by the 15-minute schedule).

## How social posts behave

- Only posts you approved go out, within about 15 minutes of the chosen time. Each channel posts once.
- A post more than 24 hours late is not sent; it shows as "Terlewat" and you pick a new time.
- Blog posts keep their own Instagram option (`docs/SCHEDULING.md`). That job runs separately.
- Uploaded images are public (Instagram and Facebook fetch them by URL). Unused images stay in the `social` bucket.
