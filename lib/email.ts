import { Resend } from 'resend';
import type { LeadInput } from '@/lib/schema';

/** Plain-text only on purpose: user input is never interpolated into HTML. */
export async function sendLeadEmail(lead: LeadInput): Promise<boolean> {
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
    ].join('\n'),
  });
  if (error) throw new Error(error.message);
  return true;
}

/** Plain-text alert to the owner (LEAD_NOTIFY_EMAIL). Never throws: an alert must not break the job that sends it. */
export async function sendOwnerEmail(subject: string, text: string): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM;
  const to = process.env.LEAD_NOTIFY_EMAIL;
  if (!apiKey || !from || !to) return false;
  try {
    const { error } = await new Resend(apiKey).emails.send({ from, to, subject, text });
    if (error) console.error('Owner email failed:', error.message);
    return !error;
  } catch {
    console.error('Owner email failed.');
    return false;
  }
}
