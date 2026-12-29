import Link from 'next/link';
import { Plus, Settings } from 'lucide-react';
import { Container } from '@/components/ui/Section';
import { DueBadge, reminderStatusLabel, SetupNotice } from '@/components/admin/BillingStatus';
import { requireAdmin } from '@/lib/supabase/auth';
import { getServiceClient } from '@/lib/supabase/server';
import { needsInvoice, type Invoice } from '@/lib/invoices';
import { formatDate, formatRupiah, recurrences, stageLabel, todayWib, type Bill, type BillingSettings, type BillReminder, type Client } from '@/lib/billing';

const button = 'inline-flex min-h-11 items-center gap-2 rounded-[10px] px-5 font-display text-[15px] font-bold';
const card = 'flex flex-col gap-2 rounded-card border border-line bg-card p-5 transition hover:border-accent-ring md:flex-row md:items-center md:justify-between';

export default async function BillingHome() {
  await requireAdmin();
  const db = getServiceClient();
  const [clientsRes, billsRes, settingsRes] = db
    ? await Promise.all([
        db.from('clients').select('*').order('name'),
        db.from('bills').select('*').eq('status', 'open').order('due_date'),
        db.from('billing_settings').select('*').eq('id', 1).maybeSingle(),
      ])
    : [null, null, null];
  const loadFailed = Boolean(clientsRes?.error || billsRes?.error);
  const clients = (clientsRes?.data ?? []) as Client[];
  const bills = (billsRes?.data ?? []) as Bill[];
  const { data: reminderRows } = db && bills.length
    ? await db.from('bill_reminders').select('*').in('bill_id', bills.map((b) => b.id)).order('created_at', { ascending: false })
    : { data: [] };
  // Without migration 0008 this fails, and the list is simply not shown.
  const { data: invoiceRows } = db && bills.length ? await db.from('invoices').select('*').in('bill_id', bills.map((b) => b.id)) : { data: null };
  const invoices = (invoiceRows ?? []) as Invoice[];
  const reminders = (reminderRows ?? []) as BillReminder[];
  const byId = new Map(clients.map((c) => [c.id, c]));
  const today = todayWib();
  const uninvoiced = invoiceRows ? bills.filter((b) => needsInvoice(b, invoices, today)) : [];

  return (
    <Container className="flex max-w-5xl flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-strong">Tagihan klien</h1>
        <div className="flex flex-wrap gap-3">
          <Link href="/admin/tagihan/pengaturan" className={`${button} border border-line-strong text-strong hover:border-accent-ring`}>
            <Settings size={16} aria-hidden="true" /> Pengaturan
          </Link>
          <Link href="/admin/tagihan/klien/new" className={`${button} bg-accent text-white hover:bg-accent-hover`}>
            <Plus size={16} aria-hidden="true" /> Klien Baru
          </Link>
        </div>
      </div>

      {!db && <p className="text-danger">Supabase belum dikonfigurasi.</p>}
      {loadFailed && <p className="text-danger">Data gagal dimuat. Pastikan migrasi 0005_billing.sql sudah dijalankan.</p>}
      {db && !loadFailed && <SetupNotice settings={settingsRes?.data as BillingSettings | null} />}

      {uninvoiced.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-xl font-bold text-strong">Perlu invoice</h2>
          <ul className="flex flex-col gap-3">
            {uninvoiced.map((b) => (
              <li key={b.id}>
                <Link href={`/admin/tagihan/klien/${b.client_id}`} className={card}>
                  <span className="text-sm text-body">
                    <strong className="text-strong">{byId.get(b.client_id)?.name ?? '-'}</strong>, {b.description}, {formatRupiah(b.amount)}
                  </span>
                  <span className="text-sm text-muted">
                    {invoices.some((i) => i.bill_id === b.id && i.status === 'draft') ? 'Draf menunggu persetujuan Anda' : 'Belum dibuat'}, jatuh tempo {formatDate(b.due_date)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-xl font-bold text-strong">Belum lunas</h2>
        {bills.length === 0 && <p className="text-body">Belum ada tagihan aktif. Tambahkan dari halaman klien.</p>}
        <ul className="flex flex-col gap-3">
          {bills.map((b) => {
            const c = byId.get(b.client_id);
            const last = reminders.find((r) => r.bill_id === b.id);
            const blocked = c?.reminders_paused ? 'Pengingat dijeda' : !c?.wa_opt_in_at ? 'Belum ada persetujuan WhatsApp' : null;
            return (
              <li key={b.id}>
                <Link href={`/admin/tagihan/klien/${b.client_id}`} className={card}>
                  <span className="flex flex-col gap-1">
                    <span className="font-display text-lg font-bold text-strong">{c?.name ?? '-'}</span>
                    <span className="text-sm text-body">{b.description} / {recurrences[b.recurrence]}</span>
                    <span className={`text-xs ${last?.status === 'failed' || blocked ? 'text-danger' : 'text-muted'}`}>
                      {blocked ?? (last ? `Pengingat ${stageLabel(last.stage)}: ${reminderStatusLabel[last.status]}` : 'Belum ada pengingat')}
                    </span>
                  </span>
                  <span className="flex flex-wrap items-center gap-3 text-sm text-body">
                    <span className="font-bold text-strong">{formatRupiah(b.amount)}</span>
                    <span>{formatDate(b.due_date)}</span>
                    <DueBadge bill={b} today={today} />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-xl font-bold text-strong">Klien</h2>
        {clients.length === 0 && <p className="text-body">Belum ada klien.</p>}
        <ul className="grid gap-3 md:grid-cols-2">
          {clients.map((c) => (
            <li key={c.id}>
              <Link href={`/admin/tagihan/klien/${c.id}`} className={card}>
                <span className="font-bold text-strong">{c.name}</span>
                <span className="text-sm text-muted">{c.business_name || `+${c.whatsapp}`}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </Container>
  );
}
