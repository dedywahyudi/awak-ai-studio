import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { Container } from '@/components/ui/Section';
import { ActionButton } from '@/components/admin/fields';
import { BillForm, ClientForm } from '@/components/admin/BillingForms';
import { DueBadge, reminderStatusLabel, SetupNotice } from '@/components/admin/BillingStatus';
import { InvoicePanel, InvoicePdfLink } from '@/components/admin/InvoicePanel';
import { cancelBill, markPaid, resendReminder } from '@/app/admin/tagihan/actions';
import { formatWib } from '@/lib/admin';
import {
  billKinds, buildReminder, formatDate, formatRupiah, nextAmount, nextDueDate, recurrences, settingsComplete, stageLabel, todayWib,
  type Bill, type BillingSettings, type BillReminder, type Client,
} from '@/lib/billing';
import { missingMigration } from '@/lib/inbox-runner';
import type { Invoice, InvoiceSend } from '@/lib/invoices';
import { site } from '@/lib/site';
import { requireAdmin } from '@/lib/supabase/auth';
import { getServiceClient } from '@/lib/supabase/server';

export const maxDuration = 60; // approving makes the PDF, uploads it and waits for Meta and Resend

const summary = 'flex min-h-11 cursor-pointer items-center text-sm font-semibold text-link hover:text-white';

export default async function ClientPage({ params }: { params: { id: string } }) {
  await requireAdmin();
  const db = getServiceClient();
  if (!db || !/^[0-9a-f-]{36}$/i.test(params.id)) notFound();
  const [{ data: clientRow }, { data: billRows, error: billError }, { data: settingsRow, error: settingsError }] = await Promise.all([
    db.from('clients').select('*').eq('id', params.id).maybeSingle(),
    db.from('bills').select('*').eq('client_id', params.id).order('due_date', { ascending: false }),
    db.from('billing_settings').select('*').eq('id', 1).maybeSingle(),
  ]);
  if (!clientRow) notFound();
  // Never show the forms on half the data: saving them could drop the PPN of a bill.
  if (billError || settingsError) throw new Error('Billing data could not be loaded.');
  const client = clientRow as Client;
  const bills = (billRows ?? []) as Bill[];
  const settings = settingsRow as BillingSettings | null;
  const { data: reminderRows } = bills.length
    ? await db.from('bill_reminders').select('*').in('bill_id', bills.map((b) => b.id)).order('created_at')
    : { data: [] };
  const reminders = (reminderRows ?? []) as BillReminder[];
  const { data: invoiceRows, error: invoiceLoadError } = await db
    .from('invoices')
    .select('*')
    .in('bill_id', bills.map((b) => b.id))
    .order('created_at', { ascending: false });
  const invoices = (invoiceRows ?? []) as Invoice[];
  const { data: sendRows, error: sendError } = invoices.length
    ? await db.from('invoice_sends').select('*').in('invoice_id', invoices.map((i) => i.id)).order('created_at', { ascending: false })
    : { data: [], error: null };
  const invoiceError = invoiceLoadError ?? sendError;
  const sends = (sendRows ?? []) as InvoiceSend[];
  // Fails until migration 0009 has run. Billing never depends on it.
  const { data: leadRows } = await db.from('leads').select('id, created_at').eq('client_id', client.id).order('created_at', { ascending: false });
  const open = bills.filter((b) => b.status === 'open');
  const closed = bills.filter((b) => b.status !== 'open');
  const today = todayWib();

  return (
    <Container className="flex max-w-4xl flex-col gap-8">
      <Link href="/admin/tagihan" className="inline-flex min-h-11 items-center gap-1.5 self-start text-sm text-link hover:text-white">
        <ArrowLeft size={16} aria-hidden="true" /> Semua tagihan
      </Link>
      <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-strong">{client.name}</h1>
      {Boolean(leadRows?.length) && (
        <p className="flex flex-wrap gap-x-4 text-sm">
          {leadRows?.map((l) => (
            <Link key={l.id} href={`/admin/lead/${l.id}`} className="inline-flex min-h-11 items-center text-link hover:text-white">
              Dari formulir, {formatWib(l.created_at)}
            </Link>
          ))}
        </p>
      )}
      <SetupNotice settings={settings} />

      <section className="flex flex-col gap-4">
        <h2 className="font-display text-xl font-bold text-strong">Tagihan aktif</h2>
        {invoiceError && (
          <p className="text-sm text-danger">
            {missingMigration(invoiceError) ? 'Invoice belum aktif: jalankan migrasi 0008_invoices.sql.' : 'Invoice gagal dimuat. Muat ulang halaman.'}
          </p>
        )}
        {open.length === 0 && <p className="text-body">Tidak ada tagihan aktif.</p>}
        {open.map((b) => {
          const next = nextDueDate(b.due_date, b.recurrence, b.anchor_day);
          const mine = invoices.filter((i) => i.bill_id === b.id);
          const approved = mine.find((i) => i.status === 'approved');
          return (
            <article key={b.id} className="flex flex-col gap-3 rounded-card border border-line bg-card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-bold text-strong">{b.description}</h3>
                  <p className="text-sm text-body">
                    {formatRupiah(b.amount)}{b.ppn ? ' termasuk PPN' : ''} / {billKinds[b.kind]} / {recurrences[b.recurrence]} / jatuh tempo {formatDate(b.due_date)}
                  </p>
                </div>
                <DueBadge bill={b} today={today} />
              </div>
              <ReminderList reminders={reminders.filter((r) => r.bill_id === b.id)} active />
              <div className="flex flex-wrap gap-3">
                <ActionButton
                  action={markPaid.bind(null, b.id)}
                  confirm={`Tandai lunas "${b.description}" (${formatRupiah(b.amount)})?${next ? ` Tagihan berikutnya dibuat untuk ${formatDate(next)}, ${formatRupiah(nextAmount(b) ?? b.amount)}.` : ''}`}
                  className="border-accent bg-accent text-white hover:bg-accent-hover"
                >
                  Tandai Lunas
                </ActionButton>
                <ActionButton action={cancelBill.bind(null, b.id)} confirm={`Hentikan "${b.description}"? Pengingat berhenti dan tagihan berikutnya tidak dibuat.${approved ? ` Invoice ${approved.number} juga dibatalkan, dan klien tidak diberi tahu otomatis.` : ''}`}>
                  Hentikan
                </ActionButton>
              </div>
              {!invoiceError && <InvoicePanel bill={b} client={client} settings={settings} invoices={mine} sends={sends} />}
              <details>
                <summary className={summary}>Lihat Pesan</summary>
                {settingsComplete(settings) ? (
                  <p className="whitespace-pre-line rounded-[10px] border border-line bg-raised p-4 text-sm text-body">
                    {buildReminder(b, client, settings, today, site.name).text}
                  </p>
                ) : (
                  <p className="text-sm text-muted">Lengkapi rekening di Pengaturan untuk melihat pesan.</p>
                )}
              </details>
              <details>
                <summary className={summary}>Ubah Tagihan</summary>
                <BillForm clientId={client.id} bill={b} settings={settings} />
              </details>
            </article>
          );
        })}
      </section>

      <section className="flex flex-col gap-4 rounded-card border border-line-featured bg-featured p-5">
        <h2 className="font-display text-xl font-bold text-strong">Tambah tagihan</h2>
        <BillForm key={bills.length} clientId={client.id} bill={null} settings={settings} />
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="font-display text-xl font-bold text-strong">Data klien</h2>
        <ClientForm client={client} />
      </section>

      {closed.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-xl font-bold text-strong">Riwayat</h2>
          {closed.map((b) => (
            <article key={b.id} className="flex flex-col gap-2 rounded-card border border-line bg-card p-5 text-sm text-body">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>
                  {b.description} / {formatRupiah(b.amount)} / {b.paid_at ? `lunas ${formatWib(b.paid_at)}` : `jatuh tempo ${formatDate(b.due_date)}`}
                </span>
                <DueBadge bill={b} today={today} />
              </div>
              {invoices.some((i) => i.bill_id === b.id && i.number) && (
                <div className="flex flex-wrap gap-x-4">
                  {invoices.filter((i) => i.bill_id === b.id && i.number).map((i) => <InvoicePdfLink key={i.id} invoice={i} />)}
                </div>
              )}
              <ReminderList reminders={reminders.filter((r) => r.bill_id === b.id)} active={false} />
            </article>
          ))}
        </section>
      )}
    </Container>
  );
}

function ReminderList({ reminders, active }: { reminders: BillReminder[]; active: boolean }) {
  if (!reminders.length) return active ? <p className="text-sm text-muted">Belum ada pengingat terkirim.</p> : null;
  return (
    <ul className="flex flex-col gap-2 text-sm text-body">
      {reminders.map((r) => (
        <li key={r.id} className="flex flex-wrap items-center gap-3">
          <span>
            {stageLabel(r.stage)}, {formatWib(r.created_at)}:{' '}
            <strong className={r.status === 'failed' ? 'text-danger' : 'text-strong'}>{reminderStatusLabel[r.status]}</strong>
            {r.error && <span className="text-muted"> ({r.error})</span>}
          </span>
          {active && r.status === 'failed' && (
            <ActionButton action={resendReminder.bind(null, r.id)} confirm="Kirim ulang pengingat ini ke klien sekarang?">
              Kirim Ulang
            </ActionButton>
          )}
        </li>
      ))}
    </ul>
  );
}
