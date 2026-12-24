'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import type { ZodError } from 'zod';
import type { ActionResult } from '@/components/admin/fields';
import { billSchema, clientSchema, nextDueDate, settingsSchema, type Bill, type Client } from '@/lib/billing';
import { retryReminder } from '@/lib/billing-runner';
import { sendOwnerEmail } from '@/lib/email';
import { sendWhatsAppTemplate, whatsappConfigured } from '@/lib/meta';
import { site } from '@/lib/site';
import { requireAdmin } from '@/lib/supabase/auth';
import { getServiceClient } from '@/lib/supabase/server';

const noDb = { ok: false, message: 'Supabase belum dikonfigurasi.' } as const;
const failed = { ok: false, message: 'Gagal menyimpan. Coba lagi.' } as const;
const invalid = (error: ZodError) => ({
  ok: false,
  message: 'Periksa kolom yang ditandai.',
  errors: Object.fromEntries(error.issues.map((i) => [String(i.path[0]), i.message])),
});
const refresh = () => revalidatePath('/admin/tagihan', 'layout');
const text = (f: FormData, name: string) => String(f.get(name) ?? '');

export async function saveClient(id: string | null, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireAdmin();
  const db = getServiceClient();
  if (!db) return noDb;
  const parsed = clientSchema.safeParse({
    name: text(formData, 'name'),
    businessName: text(formData, 'businessName'),
    whatsapp: text(formData, 'whatsapp'),
    optIn: formData.get('optIn') === 'on',
    paused: formData.get('paused') === 'on',
    notes: text(formData, 'notes'),
  });
  if (!parsed.success) return invalid(parsed.error);
  const v = parsed.data;

  let existing: Client | null = null;
  if (id) {
    const { data } = await db.from('clients').select('*').eq('id', id).maybeSingle();
    existing = data as Client | null;
    if (!existing) return { ok: false, message: 'Klien tidak ditemukan.' };
  }
  const row = {
    name: v.name,
    business_name: v.businessName,
    whatsapp: v.whatsapp,
    // Keep the original consent date.
    wa_opt_in_at: v.optIn ? existing?.wa_opt_in_at ?? new Date().toISOString() : null,
    reminders_paused: v.paused,
    notes: v.notes,
  };
  const { data, error } = await (id ? db.from('clients').update(row).eq('id', id) : db.from('clients').insert(row)).select('id').single();
  if (error) return failed;
  refresh();
  if (!id) redirect(`/admin/tagihan/klien/${data.id}`);
  return { ok: true, message: 'Data klien disimpan.' };
}

export async function saveBill(clientId: string, billId: string | null, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireAdmin();
  const db = getServiceClient();
  if (!db) return noDb;
  const parsed = billSchema.safeParse({
    description: text(formData, 'description'),
    kind: text(formData, 'kind'),
    amount: text(formData, 'amount'),
    dueDate: text(formData, 'dueDate'),
    recurrence: text(formData, 'recurrence'),
  });
  if (!parsed.success) return invalid(parsed.error);
  const v = parsed.data;
  const row = { description: v.description, kind: v.kind, amount: v.amount, due_date: v.dueDate, recurrence: v.recurrence };
  // The day the owner picked. Kept apart from due_date so "31st" survives February.
  const newDate = { anchor_day: Number(v.dueDate.slice(8)), follow_up_alerted_at: null };

  if (!billId) {
    const { error } = await db.from('bills').insert({ ...row, ...newDate, client_id: clientId });
    if (error) return failed;
    refresh();
    return { ok: true, message: 'Tagihan ditambahkan.' };
  }
  const { data } = await db.from('bills').select('*').eq('id', billId).maybeSingle();
  const bill = data as Bill | null;
  if (!bill || bill.status !== 'open') return { ok: false, message: 'Tagihan ini sudah tidak aktif.' };
  const { data: saved, error } = await db
    .from('bills')
    .update({ ...row, ...(bill.due_date === v.dueDate ? {} : newDate) })
    .eq('id', billId)
    .eq('status', 'open')
    .select('id');
  if (error || !saved?.length) return failed;
  refresh();
  return { ok: true, message: 'Tagihan disimpan.' };
}

export async function markPaid(billId: string): Promise<ActionResult> {
  await requireAdmin();
  const db = getServiceClient();
  if (!db) return noDb;
  const { data } = await db.from('bills').select('*').eq('id', billId).maybeSingle();
  const bill = data as Bill | null;
  if (!bill) return { ok: false, message: 'Tagihan tidak ditemukan.' };
  const { data: paid, error } = await db.rpc('pay_bill', {
    p_id: billId,
    p_next_due: nextDueDate(bill.due_date, bill.recurrence, bill.anchor_day),
  });
  if (error) return failed;
  refresh();
  return paid ? { ok: true, message: 'Ditandai lunas.' } : { ok: false, message: 'Tagihan ini sudah tidak aktif.' };
}

export async function cancelBill(billId: string): Promise<ActionResult> {
  await requireAdmin();
  const db = getServiceClient();
  if (!db) return noDb;
  const { error } = await db.from('bills').update({ status: 'cancelled' }).eq('id', billId).eq('status', 'open').select('id');
  if (error) return failed;
  refresh();
  return { ok: true, message: 'Tagihan dihentikan.' };
}

export async function resendReminder(reminderId: string): Promise<ActionResult> {
  await requireAdmin();
  const db = getServiceClient();
  if (!db) return noDb;
  if (!whatsappConfigured()) return { ok: false, message: 'WhatsApp belum terhubung.' };
  try {
    const result = await retryReminder({ db, brand: site.name, send: sendWhatsAppTemplate, notify: sendOwnerEmail }, reminderId);
    refresh();
    return result;
  } catch {
    return { ok: false, message: 'Gagal memproses. Muat ulang halaman untuk melihat statusnya.' };
  }
}

export async function saveSettings(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireAdmin();
  const db = getServiceClient();
  if (!db) return noDb;
  const parsed = settingsSchema.safeParse({
    bankName: text(formData, 'bankName'),
    accountNumber: text(formData, 'accountNumber'),
    accountHolder: text(formData, 'accountHolder'),
  });
  if (!parsed.success) return invalid(parsed.error);
  const v = parsed.data;
  const { error } = await db
    .from('billing_settings')
    .upsert({ id: 1, bank_name: v.bankName, account_number: v.accountNumber, account_holder: v.accountHolder })
    .select('id');
  if (error) return failed;
  refresh();
  return { ok: true, message: 'Rekening disimpan. Periksa sekali lagi: nomor ini dikirim ke klien.' };
}
