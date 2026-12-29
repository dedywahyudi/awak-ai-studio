# Leads in /admin with one-click conversion to a client

Status: approved by the owner on 2026-12-29, built the same day. Step 3 of 4.

## Why
Form leads are only visible in email and the Supabase dashboard, and turning one into a client means typing everything
again. This gives one place to see who still needs an answer, and makes a client from a lead without retyping.

## Today
- The website form saves to `leads`: name, business, one contact field (WhatsApp **or** email), need, budget,
  description (the optional address is put in front as `[Alamat: ...]`), source page.
- If the n8n lead workflow is running, it adds a category, priority, summary and a draft reply. It emails a reminder
  when a lead is still `new` after 24 hours.
- Status is `new`, `contacted` or `closed`. No screen changes it.
- Clients need a WhatsApp number. The number is not unique in the database.

## Approaches
1. **Lead tab on the existing table, conversion creates the client directly (chosen).** Small, and
   the form and n8n workflow keep working unchanged.
2. **Conversion opens the new-client form with the fields filled in.** Less code, but it is not one click, and the link
   between lead and client is lost when the form is left half done.
3. **One contacts table for leads, chats and clients.** Cleanest on paper, but it rewrites billing, reminders,
   invoices and the inbox for no visible gain at this size.

## What the owner sees
New tab **Lead** (`/admin/lead`), usable on a phone:

```
Lead
[Baru 2] [Dihubungi] [Jadi Klien] [Tidak Jadi] [Semua]
------------------------------------------------------------------
Budi, Klinik Sehat      Asisten AI     Prioritas tinggi    10.42
  "Ingin menjawab pertanyaan harga lewat WhatsApp"
------------------------------------------------------------------

Lead: Budi, Klinik Sehat                               [Baru]
  Kontak, kebutuhan, budget, halaman asal, waktu masuk
  Pesan lengkap
  Ringkasan AI (if there is one)
  Balasan  [editable text, filled with the AI draft]  [Buka WhatsApp]
  Catatan  [internal note]                            [Simpan Catatan]
  [Jadikan Klien]  [Tandai Dihubungi]  [Tidak Jadi]
```

- Newest first, 100 at most per filter. Without the n8n workflow everything still works; the AI parts are left out.
- **Buka WhatsApp** opens the owner's own WhatsApp with the text filled in. The owner presses send there. For an email
  contact the button is **Buka Email**. The site sends nothing.
- Opening WhatsApp does not change the status, because it does not prove that the message was sent.
- The new-lead email from the site gets a link to the lead.

## Jadikan Klien
- **The contact is a WhatsApp number:** one click creates the client with name, business name and number, marks the lead
  as Jadi Klien and opens the client page, ready for the first bill.
- **The contact is an email:** the email is kept, and one field asks for the WhatsApp number first.
- **A client with that number already exists:** nothing is created. The owner sees the client's name and can press
  **Hubungkan ke Klien Ini**. The existing client's details are not changed.
- The client page shows a link back to the lead, so the message is not copied into the client's notes.
- **Consent stays off.** Filling in the form is not consent to receive reminders and invoices on WhatsApp. The client
  page already has that tick, and the owner sets it after asking.
- **Lepas dari Klien** undoes a wrong link: the lead returns to Dihubungi and the client stays.

### From a WhatsApp chat
Many customers write directly and never use the form. A chat in **Pesan** from an unknown number also gets **Jadikan
Klien**, with one field for the name, filled with the WhatsApp profile name. The chat is not added to the Lead tab.
As already decided for the inbox, the AI no longer replies automatically once the number belongs to a client.

## Behaviour that must hold
- Pressing twice, or on two devices, never makes two clients from one lead.
- If any part of the conversion fails, neither the client nor the link is saved.
- A status change or conversion based on an old page is refused with "Muat ulang".
- A converted lead cannot be set to another status without Lepas dari Klien.
- What a visitor typed is shown as plain text only and never followed as an instruction or a link.
- Every page and action requires the admin login. Lead details are not written to logs.
- Before the migration is run, the list, details and status buttons work; notes and conversion say which migration is
  missing. The website form never depends on the migration.

## Data (migration 0009)
- `leads`: add `client_id` (link to `clients`) and `notes` (up to 2,000 characters).
- The three status values stay, because the n8n reminder reads them. **Jadi Klien** is `closed` with a client,
  **Tidak Jadi** is `closed` without one.
- `convert_lead`: one database function that locks the lead, looks for the number, then creates the client and the link
  together. The chat button uses the same number check. Only the server can call them.

## Limits
- A landline typed in the form looks like a WhatsApp number. The owner can correct it on the client page.
- The number check covers these buttons. The existing new-client form can still make a second client with one number.

## Not in this step
Automatic replies or follow-ups to leads, quotations, a sales pipeline or value forecast, importing leads, adding leads
by hand, reports per channel, deleting a lead from the admin (still done in Supabase when someone asks for it).

## Checks before release
- Database tests: double and parallel conversion, existing number, email contact, failed conversion leaves nothing.
- Unit tests: contact parsing, status names, refusal of old pages, behaviour without the migration.
- Local run on a phone-sized screen: form lead to client to first bill, chat to client, wrong link undone.
- `npm run lint`, `typecheck`, `test` and `build`, also without settings, then one independent review.
