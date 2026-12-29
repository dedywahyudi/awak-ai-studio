import type { SupabaseClient } from '@supabase/supabase-js';
import type { Bill, BillingSettings, Client } from './billing.ts';
import { UNCERTAIN } from './billing-runner.ts';
import { statusFrom } from './inbox-runner.ts';
import {
  buildContent,
  fingerprint,
  INVOICE_TEMPLATE,
  invoiceParams,
  invoiceProblems,
  invoiceText,
  type Invoice,
  type InvoiceChannel,
  type InvoiceContent,
} from './invoices.ts';

/**
 * Approves, stores and sends invoices. Everything here starts from a press by the owner in /admin/tagihan; nothing is
 * sent on a schedule. Numbers and locks are settled in the database (0008_invoices.sql).
 */
interface PdfFile {
  bytes: Uint8Array;
  filename: string;
}
export interface InvoiceDeps {
  db: SupabaseClient;
  brand: string;
  render: (content: InvoiceContent, mark: 'DRAF' | 'DIBATALKAN' | null) => Promise<Uint8Array>;
  /** Private file storage. Never throws: null or false when the file is not there or cannot be saved. */
  store: { get: (path: string) => Promise<Uint8Array | null>; put: (path: string, bytes: Uint8Array) => Promise<boolean> };
  sendWhatsApp: (to: string, template: string, params: string[], file: PdfFile) => Promise<string>;
  sendEmail: (mail: { to: string; subject: string; text: string; file: PdfFile; key: string }) => Promise<void>;
  whatsappReady: boolean;
  emailReady: boolean;
  notify: (subject: string, text: string) => Promise<boolean>;
  now?: () => Date;
}
type Result = { ok: boolean; message: string };

/** A send still running after this long has died. */
export const STALE_SEND_MS = 10 * 60_000;
const CHANGED = 'Draf atau tagihan berubah. Muat ulang dan periksa lagi.';
const refuse = (message: string): Result => ({ ok: false, message });

const must = <T>({ data, error }: { data: T; error: { message: string; code?: string } | null }): T => {
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return data;
};

/** The invoice with everything it is made from. Null when it does not exist. */
export async function loadInvoice(db: SupabaseClient, id: string) {
  const invoice = must(await db.from('invoices').select('*').eq('id', id).maybeSingle()) as Invoice | null;
  if (!invoice) return null;
  const bill = must(await db.from('bills').select('*').eq('id', invoice.bill_id).single()) as Bill;
  const [client, settings] = await Promise.all([
    db.from('clients').select('*').eq('id', bill.client_id).single(),
    db.from('billing_settings').select('*').eq('id', 1).maybeSingle(),
  ]);
  return { invoice, bill, client: must(client) as Client, settings: must(settings) as BillingSettings | null };
}

/** Gives the invoice its number and freezes it. version and seen (its fingerprint) are what the owner was looking at. */
export async function approveInvoice(deps: Pick<InvoiceDeps, 'db'>, id: string, version: number, seen: string): Promise<Result> {
  const found = await loadInvoice(deps.db, id);
  if (!found) return refuse('Invoice tidak ditemukan.');
  const { invoice, bill, client, settings } = found;
  if (invoice.status === 'approved') return refuse('Invoice ini sudah disetujui.');
  if (invoice.status === 'cancelled') return refuse('Invoice ini sudah dibatalkan.');
  if (bill.status !== 'open') return refuse('Tagihan ini sudah tidak aktif.');
  const content = buildContent(bill, client, settings, invoice.lines, invoice.note);
  if (fingerprint(content) !== seen) return refuse(CHANGED);
  const problems = invoiceProblems(content, bill);
  if (problems.length) return refuse(problems.join(' '));
  const number = must(await deps.db.rpc('approve_invoice', { p_id: id, p_version: version, p_content: content })) as string | null;
  return number ? { ok: true, message: `${number} disetujui.` } : refuse(CHANGED);
}

/** The PDF of an approved or cancelled invoice. Made once, then always the stored file. */
export async function invoicePdf(deps: Pick<InvoiceDeps, 'db' | 'render' | 'store'>, invoice: Invoice): Promise<Uint8Array> {
  if (!invoice.content) throw new Error('Invoice has no frozen content.');
  if (invoice.status === 'cancelled') return deps.render(invoice.content, 'DIBATALKAN');
  const path = `${invoice.id}.pdf`;
  const stored = invoice.pdf_path ? await deps.store.get(path) : null;
  if (stored) return stored;
  const bytes = await deps.render(invoice.content, null);
  // Refused when another request stored it first: use that one.
  const saved = (await deps.store.put(path, bytes)) ? bytes : await deps.store.get(path);
  if (saved && !invoice.pdf_path) await deps.db.from('invoices').update({ pdf_path: path }).eq('id', invoice.id).select('id');
  return saved ?? bytes;
}

/**
 * Sends an approved invoice over one channel. to is the number or address the owner confirmed. clientKey belongs to one
 * press, so the same press never sends twice.
 */
export async function sendInvoice(deps: InvoiceDeps, id: string, channel: InvoiceChannel, to: string, clientKey: string): Promise<Result> {
  const { db } = deps;
  const found = await loadInvoice(db, id);
  if (!found) return refuse('Invoice tidak ditemukan.');
  const { invoice, bill, client } = found;
  if (invoice.status === 'cancelled') return refuse('Invoice ini sudah dibatalkan.');
  if (invoice.status !== 'approved' || !invoice.content) return refuse('Invoice ini belum disetujui.');
  if (bill.status !== 'open') return refuse('Tagihan ini sudah tidak aktif.');
  const whatsapp = channel === 'whatsapp';
  if (whatsapp && !deps.whatsappReady) return refuse('WhatsApp belum terhubung.');
  if (whatsapp && !client.wa_opt_in_at) return refuse('Klien belum menyetujui pesan WhatsApp.');
  if (!whatsapp && !deps.emailReady) return refuse('Email belum terhubung.');
  if (!whatsapp && !client.email) return refuse('Isi email klien di Data klien dulu.');

  const recipient = (whatsapp ? client.whatsapp : client.email) ?? '';
  if (recipient !== to) return refuse('Nomor atau email klien berubah. Muat ulang dan periksa lagi.');

  const file = { bytes: await invoicePdf(deps, invoice), filename: `${invoice.number}.pdf` };
  const now = deps.now?.() ?? new Date();
  must(
    await db
      .from('invoice_sends')
      .update({ status: 'uncertain', error: UNCERTAIN })
      .eq('invoice_id', id)
      .eq('status', 'sending')
      .lt('updated_at', new Date(now.getTime() - STALE_SEND_MS).toISOString())
      .select('id'),
  );
  const claim = await db.from('invoice_sends').insert({ invoice_id: id, channel, recipient, client_key: clientKey, status: 'sending' }).select('id').single();
  if (claim.error?.code === '23505') return refuse('Pengiriman ini sudah diproses. Muat ulang untuk melihat statusnya.');
  const sendId = (must(claim) as { id: string }).id;

  const params = invoiceParams(invoice.content, bill.description);
  let row: { status: 'sent' | 'failed' | 'uncertain'; wa_message_id?: string; error: string | null } = { status: 'sent', error: null };
  try {
    if (whatsapp) row.wa_message_id = await deps.sendWhatsApp(recipient, INVOICE_TEMPLATE, params, file);
    else {
      const text = `${invoiceText(deps.brand, params).replace('Balas pesan ini bila ada pertanyaan.', `Bila ada pertanyaan, hubungi ${invoice.content.sender.contact}.`)}\n\n${invoice.content.sender.name}`;
      await deps.sendEmail({ to: recipient, subject: `Invoice ${invoice.number} dari ${deps.brand}`, text, file, key: sendId });
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Gagal mengirim.';
    const uncertain = Boolean((e as { uncertain?: boolean })?.uncertain);
    row = { status: uncertain ? 'uncertain' : 'failed', error: (uncertain ? `${message.replace(/\.$/, '')}. ${UNCERTAIN}` : message).slice(0, 500) };
  }
  must(await db.from('invoice_sends').update(row).eq('id', sendId).select('id'));
  const name = whatsapp ? 'WhatsApp' : 'Email';
  return row.status === 'sent' ? { ok: true, message: `${name} terkirim.` } : refuse(`${name}${row.status === 'failed' ? ' gagal' : ''}: ${row.error}`);
}

/**
 * Delivery status from Meta. 'unknown' = not an invoice. 'retry' = a failure that may belong to a message whose id is
 * still being saved, so Meta should report it again.
 */
export async function applyInvoiceStatus(
  deps: Pick<InvoiceDeps, 'db' | 'notify' | 'now'>,
  messageId: string,
  status: string,
  error: string | null,
): Promise<'done' | 'unknown' | 'retry'> {
  const { db } = deps;
  const allowed = statusFrom[status];
  if (!allowed) return 'unknown';
  // Asked first, so a message saved in between is found by the update below.
  const alive = new Date((deps.now?.() ?? new Date()).getTime() - STALE_SEND_MS).toISOString();
  const pending =
    status === 'failed' ? (must(await db.from('invoice_sends').select('id').eq('channel', 'whatsapp').eq('status', 'sending').gte('updated_at', alive).limit(1)) as unknown[]) : [];
  const rows = must(await db.from('invoice_sends').update({ status, error }).eq('wa_message_id', messageId).in('status', allowed).select('id')) as unknown[];
  if (rows.length) {
    if (status === 'failed') await deps.notify('Invoice tidak sampai', `WhatsApp tidak dapat mengirim satu invoice: ${error}\n\nBuka /admin/tagihan untuk memeriksa.`);
    return 'done';
  }
  const known = must(await db.from('invoice_sends').select('id').eq('wa_message_id', messageId).limit(1)) as unknown[];
  if (known.length) return 'done';
  return pending.length ? 'retry' : 'unknown';
}
