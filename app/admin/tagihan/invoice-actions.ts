'use server';

import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/components/admin/fields';
import type { Bill } from '@/lib/billing';
import { missingMigration } from '@/lib/inbox-runner';
import { invoiceDeps } from '@/lib/invoice-deps';
import { approveInvoice, sendInvoice } from '@/lib/invoice-runner';
import { defaultLines, draftSchema, type InvoiceChannel } from '@/lib/invoices';
import { requireAdmin } from '@/lib/supabase/auth';
import { getServiceClient } from '@/lib/supabase/server';

const noDb = { ok: false, message: 'Supabase belum dikonfigurasi.' };
const unclear = { ok: false, message: 'Gagal memproses. Muat ulang halaman untuk melihat statusnya.' };
const refresh = () => revalidatePath('/admin/tagihan', 'layout');
const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const channelList: InvoiceChannel[] = ['whatsapp', 'email'];

export async function createDraft(billId: string): Promise<ActionResult> {
  await requireAdmin();
  const db = getServiceClient();
  if (!db) return noDb;
  const { data } = await db.from('bills').select('*').eq('id', billId).maybeSingle();
  const bill = data as Bill | null;
  if (!bill || bill.status !== 'open') return { ok: false, message: 'Tagihan ini sudah tidak aktif.' };
  const { error } = await db.from('invoices').insert({ bill_id: billId, lines: defaultLines(bill) }).select('id');
  if (error && error.code !== '23505') {
    return { ok: false, message: missingMigration(error) ? 'Jalankan migrasi 0008_invoices.sql di Supabase dulu.' : 'Gagal menyimpan. Coba lagi.' };
  }
  refresh(); // 23505: there is one already, so show it
  return { ok: true, message: 'Draf dibuat.' };
}

/** version is the draft this form was loaded with, so an older tab never overwrites a newer draft. */
export async function saveDraft(id: string, version: number, lines: unknown, note: string): Promise<ActionResult> {
  await requireAdmin();
  const db = getServiceClient();
  if (!db) return noDb;
  const parsed = draftSchema.safeParse({ lines, note });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? 'Periksa isi invoice.' };
  const { data, error } = await db
    .from('invoices')
    .update({ ...parsed.data, version: version + 1 })
    .eq('id', id)
    .eq('status', 'draft')
    .eq('version', version)
    .select('id');
  if (error) return { ok: false, message: 'Gagal menyimpan. Coba lagi.' };
  if (!data.length) return { ok: false, message: 'Draf ini sudah berubah di tempat lain. Muat ulang halaman.' };
  refresh();
  return { ok: true, message: 'Draf disimpan.' };
}

/** seen and to are what the owner had on screen. Approves, then sends over the chosen channels. A channel that fails does not stop the other. */
export async function approve(id: string, version: number, seen: string, targets: { channel: InvoiceChannel; to: string }[], clientKey: string): Promise<ActionResult> {
  await requireAdmin();
  const db = getServiceClient();
  if (!db) return noDb;
  if (!uuid.test(clientKey)) return unclear;
  const deps = invoiceDeps(db);
  try {
    const approved = await approveInvoice(deps, id, version, seen);
    if (!approved.ok) return approved;
    const chosen = targets.filter((t) => channelList.includes(t.channel));
    const sent = await Promise.all(
      chosen.map((t) => sendInvoice(deps, id, t.channel, t.to, clientKey).catch(() => ({ ok: false, message: 'Satu pengiriman gagal diproses. Periksa statusnya.' }))),
    );
    return { ok: sent.every((r) => r.ok), message: [approved, ...sent].map((r) => r.message).join(' ') };
  } catch (e) {
    console.error('Invoice approval failed:', e instanceof Error ? e.message : 'unknown');
    return unclear;
  } finally {
    refresh();
  }
}

export async function send(id: string, channel: InvoiceChannel, to: string, clientKey: string): Promise<ActionResult> {
  await requireAdmin();
  const db = getServiceClient();
  if (!db) return noDb;
  if (!uuid.test(clientKey) || !channelList.includes(channel)) return unclear;
  try {
    return await sendInvoice(invoiceDeps(db), id, channel, to, clientKey);
  } catch (e) {
    console.error('Invoice send failed:', e instanceof Error ? e.message : 'unknown');
    return unclear;
  } finally {
    refresh();
  }
}

export async function cancelInvoice(id: string): Promise<ActionResult> {
  await requireAdmin();
  const db = getServiceClient();
  if (!db) return noDb;
  const { data, error } = await db.rpc('cancel_invoice', { p_id: id });
  if (error) return { ok: false, message: 'Gagal menyimpan. Coba lagi.' };
  refresh();
  return data ? { ok: true, message: 'Invoice dibatalkan.' } : { ok: false, message: 'Invoice ini tidak bisa dibatalkan lagi.' };
}
