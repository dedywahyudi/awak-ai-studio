import { z } from 'zod';
import { clientSchema, lineBreaks, normalizeWa, oneLine } from './billing.ts';
import { site } from './site.ts';

/** Pure lead rules: states, contact, reply links. No database here (tested in tests/leads.test.mjs). */

export interface Lead {
  id: string;
  created_at: string;
  nama: string;
  nama_bisnis: string;
  kontak: string;
  jenis_kebutuhan: string;
  budget_range: string | null;
  deskripsi: string;
  source_page: string;
  status: 'new' | 'contacted' | 'closed';
  ai_category: string | null;
  ai_priority: 'tinggi' | 'sedang' | 'rendah' | null;
  ai_summary: string | null;
  ai_reply_draft: string | null;
  // Absent until migration 0009 has run.
  client_id?: string | null;
  notes?: string;
}

export const leadStates = { baru: 'Baru', dihubungi: 'Dihubungi', klien: 'Jadi Klien', batal: 'Tidak Jadi' } as const;
export type LeadState = keyof typeof leadStates;

/** The database keeps three statuses, because the n8n reminder reads them. Closed with a client means won. */
export function leadState(lead: Pick<Lead, 'status' | 'client_id'>): LeadState {
  if (lead.status === 'new') return 'baru';
  if (lead.status === 'contacted') return 'dihubungi';
  return lead.client_id ? 'klien' : 'batal';
}

export type Contact = { kind: 'whatsapp'; number: string } | { kind: 'email'; email: string } | { kind: 'other' };

/** The form has one contact field: a phone number or an email. */
export function leadContact(kontak: string): Contact {
  if (kontak.includes('@')) return { kind: 'email', email: kontak.trim() };
  const number = normalizeWa(kontak);
  return number ? { kind: 'whatsapp', number } : { kind: 'other' };
}

/** The form puts the optional address in front as "[Alamat: ...] ". Only for display: a visitor can type this too. */
export function splitAddress(deskripsi: string): { address: string; text: string } {
  const start = '[Alamat: ';
  if (deskripsi.startsWith(start)) {
    let depth = 0;
    for (let i = 0; i < deskripsi.length; i += 1) {
      if (deskripsi[i] === '[') depth += 1;
      else if (deskripsi[i] === ']') depth -= 1;
      if (depth === 0) return { address: deskripsi.slice(start.length, i), text: deskripsi.slice(i + 1).trim() };
    }
  }
  return { address: '', text: deskripsi };
}

/** Opens the owner's own WhatsApp or email with the text filled in. The site itself never writes to a lead. */
export function replyLink(contact: Contact, text: string): string | null {
  const body = text.trim();
  if (contact.kind === 'whatsapp') return `https://wa.me/${contact.number}${body ? `?text=${encodeURIComponent(body)}` : ''}`;
  if (contact.kind === 'email') {
    const subject = encodeURIComponent(`Balasan dari ${site.name}`);
    // Line breaks in a mailto link are CRLF.
    return `mailto:${encodeURIComponent(contact.email).replace(/%40/g, '@')}?subject=${subject}${body ? `&body=${encodeURIComponent(body.replace(/\r?\n/g, '\r\n'))}` : ''}`;
  }
  return null;
}

const line = z.string().transform(oneLine);
/** Client details taken from a lead or chat, under the same rules as the client form. */
export const convertSchema = z.object({
  name: line.pipe(clientSchema.shape.name),
  business: line.pipe(clientSchema.shape.businessName),
  whatsapp: clientSchema.shape.whatsapp,
  email: clientSchema.shape.email,
});

export const notesSchema = z
  .string()
  .transform((v) => lineBreaks(v).trim())
  .pipe(z.string().max(2000, 'Maksimal 2.000 karakter.'));
