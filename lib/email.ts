import { Resend } from 'resend';
import { site } from './site.ts';
import type { LeadInput } from '@/lib/schema';

/** Plain-text only on purpose: user input is never interpolated into HTML. */
export async function sendLeadEmail(lead: LeadInput, leadId: string | null): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM;
  const to = process.env.LEAD_NOTIFY_EMAIL;
  if (!apiKey || !from || !to) return false;

  const resend = new Resend(apiKey);
  // When the visitor left an email, replying to the notification answers them directly.
  const replyTo = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.kontak) ? lead.kontak : undefined;
  const { error } = await resend.emails.send({
    from,
    to,
    ...(replyTo ? { replyTo } : {}),
    subject: `Lead baru: ${lead.nama} (${lead.namaBisnis})`,
    text: [
      `Nama: ${lead.nama}`,
      `Bisnis: ${lead.namaBisnis}`,
      `Kontak: ${lead.kontak}`,
      `Kebutuhan: ${lead.jenisKebutuhan}`,
      `Budget: ${lead.budgetRange || '-'}`,
      `Halaman: ${lead.sourcePage}`,
      '',
      lead.deskripsi,
      ...(leadId ? ['', `Buka di admin: ${site.url}/admin/lead/${leadId}`] : []),
    ].join('\n'),
  });
  if (error) throw new Error(error.message);
  return true;
}

export const ownerEmailConfigured = () => Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM && process.env.LEAD_NOTIFY_EMAIL);

/**
 * Plain-text alert to the owner (LEAD_NOTIFY_EMAIL). Never throws: an alert must not break the job that sends it.
 * Resend sends the same key only once in 24 hours.
 */
export async function sendOwnerEmail(subject: string, text: string, key?: string): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM;
  const to = process.env.LEAD_NOTIFY_EMAIL;
  if (!apiKey || !from || !to) return false;
  try {
    const { error } = await new Resend(apiKey).emails.send({ from, to, subject, text }, key ? { idempotencyKey: key } : undefined);
    if (error) console.error('Owner email failed:', error.message);
    return !error;
  } catch {
    console.error('Owner email failed.');
    return false;
  }
}

export const emailConfigured = () => Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM);

/**
 * Sends a client an email with a PDF. Throws with uncertain = true when Resend gave no clear answer, so the email may
 * have gone out. The same key never sends twice.
 */
export async function sendClientEmail(mail: { to: string; subject: string; text: string; file: { bytes: Uint8Array; filename: string }; key: string; replyTo: string }): Promise<void> {
  const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send(
    {
      from: process.env.RESEND_FROM ?? '',
      to: mail.to,
      ...(mail.replyTo ? { replyTo: mail.replyTo } : {}),
      subject: mail.subject,
      text: mail.text,
      attachments: [{ filename: mail.file.filename, content: Buffer.from(mail.file.bytes) }],
    },
    { idempotencyKey: mail.key },
  );
  if (error) throw Object.assign(new Error(error.message), { uncertain: ['application_error', 'internal_server_error'].includes(error.name) });
}
