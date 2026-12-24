import type { SupabaseClient } from '@supabase/supabase-js';
import {
  addDays,
  buildReminder,
  daysLate,
  dueStage,
  formatDate,
  formatRupiah,
  settingsComplete,
  stageLabel,
  todayWib,
  withinSendingHours,
  type Bill,
  type BillingSettings,
  type Client,
} from './billing.ts';

/**
 * Sends the payment reminders that are due. Safe to run as often as you like: each reminder is claimed with a
 * unique row before it is sent, so two runs at once still send one message.
 */
export interface ReminderDeps {
  db: SupabaseClient;
  brand: string;
  now?: Date;
  send: (to: string, template: string, params: string[]) => Promise<string>;
  /** Emails the owner. Returns false when email is not configured. */
  notify: (subject: string, text: string) => Promise<boolean>;
}

const STALE_MS = 10 * 60_000;
const BUDGET_MS = 35_000;
export const UNCERTAIN = 'Status pengiriman tidak pasti. Tanyakan ke klien sebelum mencoba lagi.';

const must = <T>({ data, error }: { data: T; error: { message: string } | null }): T => {
  if (error) throw new Error(error.message);
  return data;
};

const errorText = (e: unknown) => {
  const message = e instanceof Error ? e.message : 'Gagal mengirim.';
  return ((e as { uncertain?: boolean })?.uncertain ? `${message} ${UNCERTAIN}` : message).slice(0, 500);
};

async function deliver(deps: ReminderDeps, reminderId: string, bill: Bill, client: Client, settings: BillingSettings, today: string) {
  const { template, params } = buildReminder(bill, client, settings, today, deps.brand);
  let row: { status: string; wa_message_id?: string; error: string | null };
  try {
    row = { status: 'sent', wa_message_id: await deps.send(client.whatsapp, template, params), error: null };
  } catch (e) {
    row = { status: 'failed', error: errorText(e) };
  }
  must(await deps.db.from('bill_reminders').update(row).eq('id', reminderId).select('id'));
  return row;
}

export async function runReminders(deps: ReminderDeps) {
  const { db } = deps;
  const now = deps.now ?? new Date();
  const started = Date.now();
  const today = todayWib(now);
  const result = { sent: 0, failed: 0, followUps: 0 };
  if (!withinSendingHours(now)) return { ...result, skipped: 'outside-hours' };

  const problems: string[] = [];

  // A run that died after claiming: the message may have gone out, so never resend it automatically.
  const stale = must(
    await db
      .from('bill_reminders')
      .update({ status: 'failed', error: UNCERTAIN })
      .eq('status', 'sending')
      .lt('updated_at', new Date(now.getTime() - STALE_MS).toISOString())
      .select('id'),
  ) as { id: string }[];
  if (stale.length) problems.push(`${stale.length} pengingat berstatus tidak pasti.`);

  const settings = must(await db.from('billing_settings').select('*').eq('id', 1).maybeSingle()) as BillingSettings | null;
  const bills = must(
    await db.from('bills').select('*').eq('status', 'open').lte('due_date', addDays(today, 7)).order('due_date'),
  ) as Bill[];
  const ids = [...new Set(bills.map((b) => b.client_id))];
  const clients = new Map(
    (ids.length ? (must(await db.from('clients').select('*').in('id', ids)) as Client[]) : []).map((c) => [c.id, c]),
  );

  if (settingsComplete(settings)) {
    for (const bill of bills) {
      if (Date.now() - started > BUDGET_MS) break; // the next run continues
      const client = clients.get(bill.client_id);
      const stage = dueStage(today, bill.due_date);
      if (stage === null || !client || client.reminders_paused || !client.wa_opt_in_at) continue;
      const claim = await db
        .from('bill_reminders')
        .insert({ bill_id: bill.id, due_date: bill.due_date, stage })
        .select('id')
        .single();
      if (claim.error?.code === '23505') continue; // already handled
      const row = await deliver(deps, (must(claim) as { id: string }).id, bill, client, settings, today);
      if (row.status === 'sent') result.sent += 1;
      else {
        result.failed += 1;
        problems.push(`${client.name}, ${bill.description} (${stageLabel(stage)}): ${row.error}`);
      }
    }
  }

  if (problems.length) {
    await deps.notify('Pengingat tagihan gagal terkirim', `${problems.join('\n')}\n\nBuka /admin/tagihan untuk memeriksa.`);
  }

  // All reminders are done and it is still unpaid: time for the owner to step in. Told once per bill.
  // Day 8 is still the catch-up day for H+7.
  const late = bills.filter((b) => daysLate(today, b.due_date) > 8 && !b.follow_up_alerted_at);
  if (late.length) {
    const lines = late.map((b) => {
      const c = clients.get(b.client_id);
      return `${c?.name ?? '-'} (${c?.whatsapp ?? '-'}): ${b.description}, ${formatRupiah(b.amount)}, jatuh tempo ${formatDate(b.due_date)}`;
    });
    const told = await deps.notify('Tagihan perlu ditindaklanjuti', `${lines.join('\n')}\n\nPengingat otomatis sudah selesai. Hubungi klien langsung.`);
    if (told) {
      must(await db.from('bills').update({ follow_up_alerted_at: now.toISOString() }).in('id', late.map((b) => b.id)).select('id'));
      result.followUps = late.length;
    }
  }
  return settingsComplete(settings) ? result : { ...result, skipped: 'bank-settings-missing' };
}

/** Manual retry of one failed reminder from the admin. */
export async function retryReminder(deps: ReminderDeps, reminderId: string): Promise<{ ok: boolean; message: string }> {
  const { db } = deps;
  const today = todayWib(deps.now);
  const reminder = must(await db.from('bill_reminders').select('*').eq('id', reminderId).maybeSingle()) as { bill_id: string } | null;
  const bill = reminder && (must(await db.from('bills').select('*').eq('id', reminder.bill_id).maybeSingle()) as Bill | null);
  if (!bill || bill.status !== 'open') return { ok: false, message: 'Tagihan ini sudah tidak aktif.' };
  const client = must(await db.from('clients').select('*').eq('id', bill.client_id).single()) as Client;
  if (!client.wa_opt_in_at) return { ok: false, message: 'Klien belum menyetujui pengingat WhatsApp.' };
  const settings = must(await db.from('billing_settings').select('*').eq('id', 1).maybeSingle()) as BillingSettings | null;
  if (!settingsComplete(settings)) return { ok: false, message: 'Lengkapi rekening di Pengaturan dulu.' };
  const claimed = must(
    await db.from('bill_reminders').update({ status: 'sending', error: null }).eq('id', reminderId).eq('status', 'failed').select('id'),
  ) as unknown[];
  if (!claimed.length) return { ok: false, message: 'Pengingat ini sudah diproses.' };
  const row = await deliver(deps, reminderId, bill, client, settings, today);
  return row.status === 'sent' ? { ok: true, message: 'Pengingat dikirim.' } : { ok: false, message: row.error ?? 'Gagal mengirim.' };
}
