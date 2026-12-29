'use server';

import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/components/admin/fields';
import { inboxModes, isWaId, type InboxMode } from '@/lib/inbox';
import { sendOwnerReply } from '@/lib/inbox-runner';
import { sendWhatsAppText, whatsappConfigured } from '@/lib/meta';
import { requireAdmin } from '@/lib/supabase/auth';
import { getServiceClient } from '@/lib/supabase/server';

const noDb = { ok: false, message: 'Supabase belum dikonfigurasi.' } as const;
const failed = { ok: false, message: 'Gagal menyimpan. Coba lagi.' } as const;
const notFound = { ok: false, message: 'Chat tidak ditemukan.' } as const;
const refresh = () => revalidatePath('/admin/pesan', 'layout');

export async function setMode(mode: InboxMode): Promise<ActionResult> {
  await requireAdmin();
  const db = getServiceClient();
  if (!db) return noDb;
  if (!Object.keys(inboxModes).includes(mode)) return failed;
  const { error } = await db.from('inbox_settings').upsert({ id: 1, mode });
  if (error) return failed;
  refresh();
  return { ok: true, message: `Balasan AI: ${inboxModes[mode]}.` };
}

export async function reply(waId: string, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireAdmin();
  const db = getServiceClient();
  if (!db) return noDb;
  if (!isWaId(waId)) return notFound;
  if (!whatsappConfigured()) return { ok: false, message: 'WhatsApp belum terhubung.' };
  const clientKey = String(formData.get('clientKey') ?? '');
  const seen = String(formData.get('seenId') ?? '');
  if (!/^[0-9a-f-]{36}$/i.test(clientKey) || !/^\d*$/.test(seen)) return { ok: false, message: 'Muat ulang halaman, lalu coba lagi.' };
  try {
    // Browsers submit line breaks as CRLF.
    const text = String(formData.get('text') ?? '').replace(/\r\n/g, '\n');
    return await sendOwnerReply({ db, send: sendWhatsAppText }, waId, text, clientKey, seen ? Number(seen) : null);
  } catch {
    return { ok: false, message: 'Status tidak pasti. Periksa percakapan sebelum mengirim lagi.' };
  } finally {
    refresh();
  }
}

async function change(waId: string, values: Record<string, unknown>, message: string, lastInId?: number | null): Promise<ActionResult> {
  await requireAdmin();
  const db = getServiceClient();
  if (!db) return noDb;
  if (!isWaId(waId)) return notFound;
  let query = db.from('wa_conversations').update(values).eq('wa_id', waId);
  if (lastInId !== undefined) query = lastInId === null ? query.is('last_in_id', null) : query.eq('last_in_id', lastInId);
  const { data, error } = await query.select('wa_id');
  if (error) return failed;
  refresh();
  if (!data.length) return { ok: false, message: 'Ada pesan baru. Periksa dulu percakapannya.' };
  return { ok: true, message };
}

export async function setTakenOver(waId: string, on: boolean): Promise<ActionResult> {
  return change(waId, { taken_over: on === true }, on ? 'Chat Anda ambil alih.' : 'AI aktif lagi di chat ini.');
}

/** lastInId: the newest message the owner has seen, so a message that just arrived is never dismissed unread. */
export async function discardDraft(waId: string, lastInId: number | null): Promise<ActionResult> {
  return change(waId, { draft: null }, 'Draf dibuang.', lastInId);
}

export async function markDone(waId: string, lastInId: number | null): Promise<ActionResult> {
  return change(waId, { state: 'done', draft: null, draft_reason: null }, 'Chat selesai.', lastInId);
}
