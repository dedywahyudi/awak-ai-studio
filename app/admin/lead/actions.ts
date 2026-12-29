'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import type { SupabaseClient } from '@supabase/supabase-js';
import { convertChat, convertLead, saveLeadNotes, setLeadStatus, unlinkLead, type LeadResult } from '@/lib/lead-runner';
import type { Lead } from '@/lib/leads';
import { requireAdmin } from '@/lib/supabase/auth';
import { getServiceClient } from '@/lib/supabase/server';

const uuid = /^[0-9a-f-]{36}$/i;
const statuses: string[] = ['new', 'contacted', 'closed'] satisfies Lead['status'][];
const invalid: LeadResult = { ok: false, message: 'Muat ulang halaman, lalu coba lagi.' };

/** Every action goes through here: admin only, then the database, then fresh pages, then the client's page if there is one. */
async function run(valid: boolean, work: (db: SupabaseClient) => Promise<LeadResult>, open = false): Promise<LeadResult> {
  await requireAdmin();
  const db = getServiceClient();
  if (!db) return { ok: false, message: 'Supabase belum dikonfigurasi.' };
  if (!valid) return invalid;
  const result = await work(db);
  if (result.ok) for (const path of ['/admin/lead', '/admin/pesan', '/admin/tagihan']) revalidatePath(path, 'layout');
  if (open && result.clientId) redirect(`/admin/tagihan/klien/${result.clientId}`);
  return result;
}

export async function markLead(id: string, seen: Lead['status'], next: 'contacted' | 'closed'): Promise<LeadResult> {
  return run(uuid.test(id) && statuses.includes(seen) && ['contacted', 'closed'].includes(next), (db) => setLeadStatus(db, id, seen, next));
}

export async function saveNotes(id: string, _prev: LeadResult | null, formData: FormData): Promise<LeadResult> {
  return run(uuid.test(id), (db) => saveLeadNotes(db, id, String(formData.get('notes') ?? '')));
}

/** The button "Hubungkan ke Klien Ini" sends the existing client as "client". */
export async function makeClient(id: string, seen: Lead['status'], _prev: LeadResult | null, formData: FormData): Promise<LeadResult> {
  const clientId = String(formData.get('client') ?? '');
  return run(
    uuid.test(id) && statuses.includes(seen) && (!clientId || uuid.test(clientId)),
    (db) => convertLead(db, id, seen, { whatsapp: String(formData.get('whatsapp') ?? ''), clientId: clientId || undefined }),
    true,
  );
}

export async function makeClientFromChat(waId: string, _prev: LeadResult | null, formData: FormData): Promise<LeadResult> {
  return run(typeof waId === 'string', (db) => convertChat(db, waId, String(formData.get('name') ?? '')), true);
}

export async function unlink(id: string, clientId: string): Promise<LeadResult> {
  return run(uuid.test(id) && uuid.test(clientId), (db) => unlinkLead(db, id, clientId));
}
