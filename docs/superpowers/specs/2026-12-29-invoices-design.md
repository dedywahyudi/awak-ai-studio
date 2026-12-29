# Invoices from /admin/tagihan

Status: approved by the owner on 2026-12-29, built the same day. Step 2 of 4.

## Why
Bills are internal records today: the client gets WhatsApp reminders but no document to pay from or file. The site also
promises clients that invoices wait for approval, so the owner's own invoices should work that way.

## Decided by the owner
- A numbered PDF, approved by the owner, sent by WhatsApp. For Awak AI Labs only.
- Invoices charge PPN and show subtotal, PPN and the owner's NPWP.
- Agreed prices are before PPN; PPN is added on top.
- Email as a second channel: the same PDF through Resend. Receiving email stays out.

## What the owner sees
On a client's page, each active bill gets **Buat Invoice**:

```
Langganan Asisten AI   Rp 2.220.000 termasuk PPN   jatuh tempo 10 Jan 2027
Invoice: belum ada                                       [Buat Invoice]

Draf invoice
  Rincian              Jumlah  Harga         Total
  Langganan Januari    1       2.000.000     2.000.000      [Tambah Baris]
                          Subtotal           2.000.000  (sama dengan tagihan)
                          DPP nilai lain     1.833.333  (11/12 x subtotal)
                          PPN 12%              220.000  (12% x DPP nilai lain)
                          Total dibayar      2.220.000
  Catatan  [                                        ]
  [Simpan Draf]  [Lihat PDF]  [Setujui dan Kirim]  [Setujui Saja]
```

- **Lihat PDF** shows the draft, marked "DRAF" and without a number.
- **Setujui dan Kirim** asks once more: "Kirim INV ke Budi (+62 812...) lewat WhatsApp? Invoice tidak bisa diubah setelah
  disetujui." Email can be ticked too, when the client has an address.
- **Setujui Saja** gives the number and PDF without sending, to download or send later.
- After that the bill shows, for example, "INV-2027-0001, WhatsApp: Dibaca, Email: Terkirim", with **Unduh PDF**,
  **Kirim Ulang** and **Batalkan Invoice**.
- The bill form asks for "Harga sebelum PPN", has a "Kena PPN" tick, and shows the total as you type. The tick is on
  for new bills once your NPWP is saved.
- `/admin/tagihan` lists "Perlu invoice": active bills due within 14 days that have none. Nothing is created or sent
  automatically.

## The PDF
One A4 page (more if there are many lines), in Bahasa Indonesia: logo, sender name, address, contact and NPWP; "INVOICE",
number, date and due date; client name, business and NPWP (if filled in); lines, subtotal, DPP nilai lain, PPN, total
and the total in words (terbilang); bank details;
optional note; and "Dokumen ini bukan faktur pajak." Sender details and NPWP are entered in
`/admin/tagihan/pengaturan`, and approval is blocked until they and the bank details are complete. The logo sits on a dark
band because its text is white. Text the PDF font cannot print blocks approval instead of printing wrong letters. NPWP
is required only when the bill has PPN.

## PPN
- **Calculation:** DPP nilai lain = 11/12 x subtotal, PPN = 12% x DPP nilai lain, so 11% in effect. This is the PMK
  131/2024 method for non-luxury goods and services. News from December 2026 reports no rate increase for 2027.
- **Rounding:** each amount to whole rupiah, 0.50 and above up (PER-11/PJ/2025, Pasal 129). DPP is rounded first and PPN
  is calculated from the rounded DPP. The sources do not state that order, so the accountant should confirm it.
- **The rate and the 11/12 factor live in one place in the code** and are copied into each approved invoice, so a later
  change never alters an old one.
- **The bill amount stays the total the client pays, including PPN.** Reminders therefore ask for the invoice total.
- **Existing bills do not change.** They stay without PPN until the owner edits them and ticks "Kena PPN".
- **Repeating bills** keep their price and tick. The next bill's PPN uses the rate at that time.
- **This is not the faktur pajak.** That is still made separately in Coretax. Only a PKP may charge PPN.
- **PPh 23:** a business client may withhold it and transfer less than the total. The invoice does not calculate this;
  the owner checks the payment and presses "Tandai Lunas" as now.

## Rules
- **Number:** `INV-YYYY-NNNN`, starting at 0001 each year (Jakarta time), given only on approval, by the database in the
  same step. No gaps, no duplicates, also when approving twice at once.
- **Frozen on approval:** sender, client, both NPWP, lines, tax amounts, total, due date and bank details are copied
  into the invoice, and the PDF
  is stored. Later changes to the client or settings never alter an old invoice.
- **Subtotal and total equal the bill.** Otherwise the invoice and the reminders would ask for different amounts. To
  charge
  something else, change the bill first.
- **One active invoice per bill.** While it exists the bill's description, price, PPN tick and due date are locked.
  "Hentikan" asks
  to cancel the invoice too.
- **Cancelled invoices keep their number**, show "Dibatalkan", and are never reused or deleted. A corrected invoice gets a
  new number. The client is not told automatically; the page says so.
- **Sending is always a press by the owner.** WhatsApp only to clients with recorded consent.
- **Never sent twice by accident:** one press, one message. If Meta does not answer, show "Tidak pasti" and leave
  "Kirim Ulang" to the owner. WhatsApp and email succeed or fail separately.
- "Tandai Lunas" and the reminders work as they do now. Reminder texts do not change, so no new approval for them.
- Client replies to the invoice arrive in "Pesan" and wait for the owner, as for any client.

## WhatsApp constraint
Outside 24 hours after a client's message, WhatsApp only accepts approved templates. Invoices therefore need one new
template with a document header, `invoice_baru` (Utility, Indonesian), created once in WhatsApp Manager:

> Halo {{1}}, berikut invoice {{2}} dari Awak AI Labs untuk {{3}} sebesar {{4}}, jatuh tempo {{5}}. Dokumennya terlampir.
> Balas pesan ini bila ada pertanyaan. Terima kasih.

`{{4}}` is the total, with "(termasuk PPN)" when PPN applies.

Until Meta approves it, WhatsApp sending shows an error, while approving, downloading and email still work.

## Non-goals
Online payment and automatic payment checks, making or sending the faktur pajak, PPh 23, quotations (penawaran),
receipts (kwitansi),
partial payments, other currencies, automatic invoices, and AI. Amounts and wording come from the bill, not from AI.
For work paid in stages, make one bill and invoice per stage.

## Approaches
- **A. PDF made by the site, from the existing bills (recommended).** One place for bill, invoice, reminder and delivery
  status. Costs one PDF package and one template approval.
- **B. A printable page, saved as PDF by the owner.** Least code, but every invoice means saving and attaching a file by
  hand, and there is no frozen copy.
- **C. An invoicing or payment service.** Brings payment links and automatic "lunas", but adds fees, a second client list,
  and its own reminders beside the ones already built. Worth another look once online payment is wanted.

## How it is built (builder's calls)
- Migration `0008_invoices.sql`: `invoices` (bill, status draft / approved / cancelled, number, frozen content, file
  path),
  `invoice_sends` (one row per press and channel, with delivery status), a yearly counter, and `approve_invoice()`, which
  numbers and freezes in one transaction. Adds `email` and `npwp` to `clients`,
  sender fields and `npwp` to `billing_settings`, and the price before tax and PPN tick to `bills`. `pay_bill()` is
  updated so the next repeating bill carries them over.
- PDFs go in a **private** storage bucket and are downloaded through an admin route that checks the login. For WhatsApp
  the file is uploaded to Meta directly, so an invoice never has a public link.
- If making or storing the PDF fails after numbering, the invoice stays approved and the PDF is made again from the
  frozen content.
- PDF with `@react-pdf/renderer`, the actively maintained option that fits the project's React code.
- Tax calculation in `lib/tax.ts`. NPWP is checked for 15 or 16 digits only, not looked up. Rules in `lib/invoices.ts`,
  sending in `lib/invoice-runner.ts`, tested like the billing and inbox runners.
- Delivery statuses use the existing WhatsApp webhook.
- The privacy page gains the client's email address, NPWP and stored invoices. Invoices are not part of the 90-day
  clean-up.

## Done when
- Tests cover numbering under simultaneous approval and across a year change, frozen content, PPN and rounding, repeating
  bills with PPN, unchanged existing bills, total mismatch, locked
  bills, cancelling, double presses, uncertain sends, one channel failing, and terbilang.
- Without the new migration, storage, WhatsApp or email settings, `/admin/tagihan` and the reminders still work.
- Lint, types, tests and build pass, and a real PDF is checked by eye.
- With a Meta test number: one invoice arrives with its PDF and shows "Dibaca".

## Sources for the tax rules
- PMK 131/2024 method: https://pajak.go.id/index.php/en/node/113453
- No increase for 2027: https://ekonomi.bisnis.com/read/20261222/259/2031296/target-ppn-ppnbm-2027-tembus-rp1000-triliun-pertama-kalinya-tapi-tanpa-kenaikan-tarif
- Rounding: https://ortax.org/pahami-ketentuan-pembulatan-dalam-administrasi-pajak-era-coretax

## Needed from the owner
Sender name, address and NPWP for the invoice, an accountant's check of the PPN lines and wording, approval of
`invoice_baru` in WhatsApp Manager, a verified
sender domain in Resend for email, and migration 0008 run in Supabase after 0007.
