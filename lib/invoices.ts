import { z } from 'zod';
import { daysLate, formatDate, formatRupiah, lineBreaks, oneLine, type Bill, type BillingSettings, type Client } from './billing.ts';
import { addPpn, ppnRule } from './tax.ts';

/** Pure invoice rules: content, checks, wording. No database or network here (tested in tests/invoices.test.mjs). */

export interface InvoiceLine {
  description: string;
  qty: number;
  price: number;
}
/** Everything on the PDF. Frozen in the database at approval, when number and date are added. */
export interface InvoiceContent {
  number?: string;
  date?: string;
  dueDate: string;
  sender: { name: string; address: string; contact: string; npwp: string };
  client: { name: string; businessName: string; npwp: string };
  bank: { name: string; number: string; holder: string };
  lines: InvoiceLine[];
  subtotal: number;
  tax: { rate: number; num: number; den: number; dpp: number; ppn: number } | null;
  total: number;
  note: string;
}
export interface Invoice {
  id: string;
  bill_id: string;
  status: 'draft' | 'approved' | 'cancelled';
  version: number;
  lines: InvoiceLine[];
  note: string;
  number: string | null;
  content: InvoiceContent | null;
  pdf_path: string | null;
  approved_at: string | null;
}
export type InvoiceChannel = 'whatsapp' | 'email';
export interface InvoiceSend {
  id: string;
  created_at: string;
  invoice_id: string;
  channel: InvoiceChannel;
  recipient: string;
  status: 'sending' | 'sent' | 'delivered' | 'read' | 'failed' | 'uncertain';
  error: string | null;
}

/** Bills due within this many days are listed as needing an invoice. */
const INVOICE_DAYS = 14;

export const billPrice = (bill: Pick<Bill, 'price' | 'amount'>) => bill.price ?? bill.amount;
export const defaultLines = (bill: Bill): InvoiceLine[] => [{ description: bill.description, qty: 1, price: billPrice(bill) }];
export const linesTotal = (lines: InvoiceLine[]) => lines.reduce((sum, l) => sum + l.qty * l.price, 0);

export const draftSchema = z.object({
  lines: z
    .array(
      z.object({
        description: z.string().trim().min(1, 'Isi rincian di setiap baris.').max(120, 'Rincian maksimal 120 karakter.'),
        qty: z.number({ message: 'Jumlah harus berupa angka.' }).int('Jumlah harus bilangan bulat.').min(1, 'Jumlah minimal 1.').max(9999, 'Jumlah maksimal 9.999.'),
        price: z.number({ message: 'Harga harus berupa angka.' }).int('Harga harus bilangan bulat.').min(0, 'Harga tidak boleh negatif.').max(100_000_000_000, 'Harga terlalu besar.'),
      }),
    )
    .min(1, 'Isi minimal satu baris.')
    .max(50, 'Maksimal 50 baris.'),
  note: z
    .string()
    .trim()
    .max(500, 'Catatan maksimal 500 karakter.')
    .refine((v) => v.split('\n').length <= 15, 'Catatan maksimal 15 baris.'),
});

const ones = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
function words(n: number): string {
  const join = (head: string, rest: number) => (rest ? `${head} ${words(rest)}` : head);
  if (n < 12) return ones[n] ?? '';
  if (n < 20) return `${ones[n - 10]} belas`;
  if (n < 100) return join(`${ones[Math.floor(n / 10)]} puluh`, n % 10);
  if (n < 200) return join('seratus', n - 100);
  if (n < 1000) return join(`${ones[Math.floor(n / 100)]} ratus`, n % 100);
  if (n < 2000) return join('seribu', n - 1000);
  for (const [size, name] of [[1e12, 'triliun'], [1e9, 'miliar'], [1e6, 'juta'], [1e3, 'ribu']] as const) {
    if (n >= size) return join(`${words(Math.floor(n / size))} ${name}`, n % size);
  }
  return '';
}
/** The amount in words, as Indonesian invoices state it. */
export const terbilang = (n: number) => `${n === 0 ? 'nol' : words(n)} rupiah`;

export function buildContent(bill: Bill, client: Client, settings: BillingSettings | null, lines: InvoiceLine[], note: string): InvoiceContent {
  const subtotal = linesTotal(lines);
  const tax = bill.ppn ? addPpn(subtotal) : null;
  return {
    dueDate: bill.due_date,
    sender: {
      name: settings?.sender_name ?? '',
      address: lineBreaks(settings?.sender_address ?? ''),
      contact: settings?.sender_contact ?? '',
      npwp: settings?.npwp ?? '',
    },
    client: { name: client.name, businessName: client.business_name, npwp: client.npwp ?? '' },
    bank: { name: settings?.bank_name ?? '', number: settings?.account_number ?? '', holder: settings?.account_holder ?? '' },
    lines: lines.map(({ description, qty, price }) => ({ description, qty, price })),
    subtotal,
    tax: tax && { ...ppnRule, dpp: tax.dpp, ppn: tax.ppn },
    total: tax?.total ?? subtotal,
    note: lineBreaks(note),
  };
}

/** Everything the owner sees before approving, for comparing the open page with the database. */
export const fingerprint = (content: InvoiceContent) => JSON.stringify(content);

/** The PDF uses a built-in font with Western characters only (Windows-1252). Others would print as wrong letters. */
const printable = /^[\n\x20-\x7E\xA0-\xFF€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]*$/;

/** Why this invoice cannot be approved yet. Empty when it can. */
export function invoiceProblems(content: InvoiceContent, bill: Bill): string[] {
  const { sender, client, bank, lines, note } = content;
  const problems = [
    !sender.name && 'Nama pengirim belum diisi di Pengaturan.',
    !sender.address && 'Alamat pengirim belum diisi di Pengaturan.',
    !sender.contact && 'Kontak pengirim belum diisi di Pengaturan.',
    content.tax && !sender.npwp && 'NPWP Anda belum diisi di Pengaturan.',
    !(bank.name && bank.number && bank.holder) && 'Rekening pembayaran belum lengkap di Pengaturan.',
  ].filter((p): p is string => Boolean(p));
  if (content.subtotal !== billPrice(bill)) {
    problems.push(`Subtotal invoice ${formatRupiah(content.subtotal)} berbeda dari tagihan ${formatRupiah(billPrice(bill))}. Samakan dulu.`);
  } else if (content.total !== bill.amount) {
    problems.push('Total tagihan dihitung dengan tarif PPN lama. Buka Ubah Tagihan, lalu simpan ulang tagihan.');
  }
  const texts = [sender.name, sender.address, sender.contact, client.name, client.businessName, bank.name, bank.number, bank.holder, ...lines.map((l) => l.description), note];
  for (const text of texts) {
    if (!printable.test(text)) problems.push(`Ada karakter yang tidak bisa dicetak di PDF: "${text.slice(0, 60)}". Ganti dengan huruf biasa.`);
  }
  return problems;
}

export const needsInvoice = (bill: Bill, invoices: Pick<Invoice, 'bill_id' | 'status'>[], today: string) =>
  bill.status === 'open' && daysLate(today, bill.due_date) >= -INVOICE_DAYS && !invoices.some((i) => i.bill_id === bill.id && i.status === 'approved');

/** Must be created in WhatsApp Manager exactly like this, with a document as header (see /admin/tagihan/pengaturan). */
export const INVOICE_TEMPLATE = 'invoice_baru';
export const invoiceTemplate = (brand: string) =>
  `Halo {{1}}, berikut invoice {{2}} dari ${brand} untuk {{3}} sebesar {{4}}, jatuh tempo {{5}}. Dokumennya terlampir. Balas pesan ini bila ada pertanyaan. Terima kasih.`;

export const invoiceParams = (content: InvoiceContent, description: string) =>
  [
    content.client.name,
    content.number ?? '',
    description,
    `${formatRupiah(content.total)}${content.tax ? ' (termasuk PPN)' : ''}`,
    formatDate(content.dueDate),
  ].map(oneLine);

export const invoiceText = (brand: string, params: string[]) => invoiceTemplate(brand).replace(/\{\{(\d)\}\}/g, (_, n) => params[Number(n) - 1] ?? '');
