import type { SupabaseClient } from '@supabase/supabase-js';
import type { ZodError } from 'zod';
import { normalizeWa } from './billing.ts';
import { missingMigration } from './inbox-runner.ts';
import { convertSchema, leadContact, notesSchema, type Lead } from './leads.ts';

/** Database work for /admin/lead. Conversions run inside Postgres functions, so double presses are settled there. */

export interface LeadResult {
  ok: boolean;
  message: string;
  errors?: Record<string, string>;
  /** The client to open. */
  clientId?: string;
  /** The number already belongs to this client; the owner may link the lead to it. */
  existing?: { id: string; name: string };
}
type DbError = { code?: string; message: string };
type Converted = { result: 'created' | 'linked' | 'already' | 'exists' | 'stale'; client_id: string | null; name: string | null };

const stale: LeadResult = { ok: false, message: 'Lead ini sudah berubah. Muat ulang dan periksa lagi.' };
const firstIssue = (error: ZodError) => error.issues[0] ?? { message: 'Isian tidak valid.', path: [] };
function saveError(error: DbError): LeadResult {
  // The database refuses to reopen a lead that has a client.
  if (error.code === '23514') return stale;
  // PGRST202: the function does not exist. Not in missingMigration, which also decides whether the webhook retries.
  if (missingMigration(error) || error.code === 'PGRST202') return { ok: false, message: 'Jalankan migrasi 0009_leads.sql di Supabase dulu, lalu coba lagi.' };
  return { ok: false, message: 'Gagal menyimpan. Coba lagi.' };
}

/** seen is the status on the owner's screen. */
export async function setLeadStatus(db: SupabaseClient, id: string, seen: Lead['status'], next: 'contacted' | 'closed'): Promise<LeadResult> {
  const { data, error } = await db.from('leads').update({ status: next }).eq('id', id).eq('status', seen).select('id');
  if (error) return saveError(error);
  return data.length ? { ok: true, message: 'Status disimpan.' } : stale;
}

export async function saveLeadNotes(db: SupabaseClient, id: string, notes: string): Promise<LeadResult> {
  const parsed = notesSchema.safeParse(notes);
  if (!parsed.success) return { ok: false, message: 'Catatan belum disimpan.', errors: { notes: firstIssue(parsed.error).message } };
  const { data, error } = await db.from('leads').update({ notes: parsed.data }).eq('id', id).select('id');
  if (error) return saveError(error);
  return data.length ? { ok: true, message: 'Catatan disimpan.' } : stale;
}

/** whatsapp is only used when the lead left no number. clientId links the lead to that existing client instead. */
export async function convertLead(db: SupabaseClient, id: string, seen: Lead['status'], input: { whatsapp: string; clientId?: string }): Promise<LeadResult> {
  const { data, error } = await db.from('leads').select('*').eq('id', id).maybeSingle();
  if (error) return saveError(error);
  const lead = data as Lead | null;
  if (!lead) return stale;
  const contact = leadContact(lead.kontak);
  const email = convertSchema.shape.email.safeParse(contact.kind === 'email' ? contact.email : '');
  const parsed = convertSchema.safeParse({
    name: lead.nama,
    business: lead.nama_bisnis,
    whatsapp: contact.kind === 'whatsapp' ? `+${contact.number}` : input.whatsapp,
    email: email.success ? email.data : '',
  });
  if (!parsed.success) {
    const issue = firstIssue(parsed.error);
    return issue.path[0] === 'whatsapp'
      ? { ok: false, message: 'Isi nomor WhatsApp klien.', errors: { whatsapp: issue.message } }
      : { ok: false, message: `Data lead belum bisa dipakai: ${issue.message}` };
  }
  const v = parsed.data;
  const answer = await db.rpc('convert_lead', {
    p_id: id, p_status: seen, p_name: v.name, p_business: v.business, p_whatsapp: v.whatsapp, p_email: v.email, p_client: input.clientId ?? null,
  });
  if (answer.error) return saveError(answer.error);
  const r = answer.data as Converted;
  if (r.result === 'stale' || !r.client_id) return stale;
  if (r.result === 'exists') return { ok: false, message: `Nomor ini sudah dipakai klien ${r.name}.`, existing: { id: r.client_id, name: r.name ?? '' } };
  return { ok: true, message: r.result === 'created' ? 'Klien dibuat.' : 'Lead terhubung ke klien.', clientId: r.client_id };
}

export async function convertChat(db: SupabaseClient, waId: string, name: string): Promise<LeadResult> {
  if (normalizeWa(`+${waId}`) !== waId) return { ok: false, message: 'Nomor chat ini tidak bisa dipakai untuk klien.' };
  const parsed = convertSchema.shape.name.safeParse(name);
  if (!parsed.success) return { ok: false, message: 'Isi nama klien.', errors: { name: firstIssue(parsed.error).message } };
  const { data, error } = await db.rpc('convert_chat', { p_whatsapp: waId, p_name: parsed.data });
  if (error) return saveError(error);
  return { ok: true, message: 'Klien dibuat.', clientId: (data as Converted).client_id ?? undefined };
}

/** The client stays; the lead goes back to Dihubungi. */
export async function unlinkLead(db: SupabaseClient, id: string, clientId: string): Promise<LeadResult> {
  const { data, error } = await db.from('leads').update({ client_id: null, status: 'contacted' }).eq('id', id).eq('client_id', clientId).select('id');
  if (error) return saveError(error);
  return data.length ? { ok: true, message: 'Lead dilepas dari klien.' } : stale;
}
