import { z } from 'zod';

/** Pure billing rules: dates, stages, message text. No database or network here (tested in tests/billing.test.mjs). */

export const billKinds = { langganan: 'Langganan', hosting: 'Hosting', domain: 'Domain', lainnya: 'Lainnya' } as const;
export const recurrences = { monthly: 'Bulanan', yearly: 'Tahunan', none: 'Sekali bayar' } as const;
export type BillKind = keyof typeof billKinds;
export type Recurrence = keyof typeof recurrences;

/** Days relative to the due date. Must match the check constraint in 0005_billing.sql. */
export const stages = [-7, -1, 0, 3, 7] as const;
export type Stage = (typeof stages)[number];
export const stageLabel = (s: number) => (s === 0 ? 'Hari H' : s < 0 ? `H${s}` : `H+${s}`);

export interface Client {
  id: string;
  name: string;
  business_name: string;
  whatsapp: string;
  wa_opt_in_at: string | null;
  reminders_paused: boolean;
  notes: string;
}
export interface Bill {
  id: string;
  client_id: string;
  description: string;
  kind: BillKind;
  amount: number;
  due_date: string;
  recurrence: Recurrence;
  anchor_day: number;
  status: 'open' | 'paid' | 'cancelled';
  paid_at: string | null;
  follow_up_alerted_at: string | null;
}
export interface BillReminder {
  id: string;
  bill_id: string;
  due_date: string;
  stage: number;
  status: 'sending' | 'sent' | 'delivered' | 'read' | 'failed';
  wa_message_id: string | null;
  error: string | null;
  created_at: string;
}
export interface BillingSettings {
  bank_name: string;
  account_number: string;
  account_holder: string;
}

const WIB = 'Asia/Jakarta';
const DAY = 86_400_000;
const parse = (date: string) => {
  const [y = 0, m = 1, d = 1] = date.split('-').map(Number);
  return { y, m, d };
};
const utc = (date: string) => {
  const { y, m, d } = parse(date);
  return Date.UTC(y, m - 1, d);
};

/** Calendar date in Jakarta (YYYY-MM-DD), whatever the server's time zone. */
export const todayWib = (now = new Date()) => now.toLocaleDateString('sv-SE', { timeZone: WIB });
export const hourWib = (now = new Date()) =>
  Number(now.toLocaleTimeString('en-GB', { timeZone: WIB, hour: '2-digit', hourCycle: 'h23' }).slice(0, 2));
/** Reminders go out 09:00-16:59 WIB only. */
export const withinSendingHours = (now = new Date()) => hourWib(now) >= 9 && hourWib(now) < 17;

export const addDays = (date: string, days: number) => new Date(utc(date) + days * DAY).toISOString().slice(0, 10);
/** Positive = days past due, negative = days left. */
export const daysLate = (today: string, due: string) => Math.round((utc(today) - utc(due)) / DAY);

/**
 * The reminder to send today, or null. A missed day is caught up the next day only, so a bill added late
 * never triggers a stale message.
 */
export function dueStage(today: string, due: string): Stage | null {
  const late = daysLate(today, due);
  const stage = [...stages].reverse().find((s) => s <= late);
  return stage !== undefined && late - stage <= 1 ? stage : null;
}

/** Next due date. anchorDay keeps a bill due on the 31st on the last day of short months. */
export function nextDueDate(due: string, recurrence: Recurrence, anchorDay: number): string | null {
  if (recurrence === 'none') return null;
  const { y, m } = parse(due);
  const year = recurrence === 'yearly' ? y + 1 : m === 12 ? y + 1 : y;
  const month = recurrence === 'yearly' ? m : m === 12 ? 1 : m + 1;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1, Math.min(anchorDay, lastDay))).toISOString().slice(0, 10);
}

/** 0812..., +62 812..., 62812... -> 62812... Returns null when it cannot be a WhatsApp number. */
export function normalizeWa(input: string): string | null {
  const plus = input.trim().startsWith('+');
  let digits = input.replace(/\D/g, '');
  if (!plus && digits.startsWith('0')) digits = `62${digits.slice(1)}`;
  else if (!plus && digits.startsWith('8')) digits = `62${digits}`;
  if (digits.startsWith('620')) digits = `62${digits.slice(3)}`;
  return /^[1-9]\d{7,14}$/.test(digits) ? digits : null;
}

export const formatRupiah = (n: number) => `Rp ${Math.round(n).toLocaleString('id-ID')}`;
export const formatDate = (date: string) =>
  new Date(utc(date)).toLocaleDateString('id-ID', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });

export const settingsComplete = (s: BillingSettings | null): s is BillingSettings =>
  Boolean(s?.bank_name && s.account_number && s.account_holder);

/**
 * WhatsApp only allows approved templates for messages a business starts. These texts must be created in
 * WhatsApp Manager exactly as shown in /admin/tagihan/pengaturan (category Utility, language Indonesian).
 */
export const reminderTemplates = (brand: string) => ({
  pengingat_tagihan: `Halo {{1}}, ini pengingat tagihan dari ${brand}.

Tagihan: {{2}}
Jumlah: {{3}}
Jatuh tempo: {{4}}

Pembayaran melalui transfer ke {{5}}.

Jika Anda sudah membayar, abaikan pesan ini. Terima kasih.`,
  tagihan_lewat_tempo: `Halo {{1}}, tagihan dari ${brand} berikut sudah melewati jatuh tempo.

Tagihan: {{2}}
Jumlah: {{3}}
Jatuh tempo: {{4}}

Pembayaran melalui transfer ke {{5}}.

Jika Anda sudah membayar, balas pesan ini agar kami dapat memeriksanya. Terima kasih.`,
});
export type ReminderTemplate = keyof ReturnType<typeof reminderTemplates>;

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

export function buildReminder(
  bill: Pick<Bill, 'description' | 'amount' | 'due_date'>,
  client: Pick<Client, 'name'>,
  settings: BillingSettings,
  today: string,
  brand: string,
): { template: ReminderTemplate; params: string[]; text: string } {
  const template: ReminderTemplate = daysLate(today, bill.due_date) > 0 ? 'tagihan_lewat_tempo' : 'pengingat_tagihan';
  const params = [
    client.name,
    bill.description,
    formatRupiah(bill.amount),
    formatDate(bill.due_date),
    `${settings.bank_name} ${settings.account_number} a.n. ${settings.account_holder}`,
  ].map(oneLine);
  const text = reminderTemplates(brand)[template].replace(/\{\{(\d)\}\}/g, (_, n) => params[Number(n) - 1] ?? '');
  return { template, params, text };
}

const realDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Pilih tanggal.')
  .refine((d) => !Number.isNaN(utc(d)) && new Date(utc(d)).toISOString().slice(0, 10) === d, 'Tanggal tidak valid.');

export const clientSchema = z.object({
  name: z.string().trim().min(2, 'Nama minimal 2 huruf.').max(80, 'Nama maksimal 80 karakter.'),
  businessName: z.string().trim().max(120, 'Maksimal 120 karakter.'),
  whatsapp: z.string().transform((v, ctx) => {
    const n = normalizeWa(v);
    if (!n) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Nomor WhatsApp tidak valid. Contoh: 081234567890.' });
    return n ?? '';
  }),
  optIn: z.boolean(),
  paused: z.boolean(),
  notes: z.string().trim().max(2000, 'Maksimal 2.000 karakter.'),
});

export const billSchema = z.object({
  description: z.string().trim().min(3, 'Minimal 3 huruf.').max(120, 'Maksimal 120 karakter.'),
  kind: z.enum(['langganan', 'hosting', 'domain', 'lainnya']),
  // "1.500.000" and "Rp 1500000" are both fine; decimals are not used for rupiah.
  amount: z
    .string()
    .transform((v) => Number(v.replace(/[^\d]/g, '')))
    .pipe(z.number().int().min(1000, 'Jumlah minimal Rp 1.000.').max(100_000_000_000, 'Jumlah terlalu besar.')),
  dueDate: realDate,
  recurrence: z.enum(['none', 'monthly', 'yearly']),
});

export const settingsSchema = z.object({
  bankName: z.string().trim().min(2, 'Isi nama bank.').max(40, 'Maksimal 40 karakter.'),
  accountNumber: z.string().trim().regex(/^[\d\s-]{5,30}$/, 'Isi nomor rekening dengan angka.'),
  accountHolder: z.string().trim().min(2, 'Isi nama pemilik rekening.').max(80, 'Maksimal 80 karakter.'),
});
