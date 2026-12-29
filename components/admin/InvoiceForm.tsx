'use client';

import { useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { Trash2 } from 'lucide-react';
import { approve, saveDraft, send } from '@/app/admin/tagihan/invoice-actions';
import { btn, field, Field, FormMessage, primary, secondary, type ActionResult } from '@/components/admin/fields';
import { formatRupiah, type Bill, type BillingSettings, type Client } from '@/lib/billing';
import { billPrice, buildContent, fingerprint, invoiceProblems, type Invoice, type InvoiceChannel, type InvoiceLine } from '@/lib/invoices';
import { cn } from '@/lib/utils';

const lost: ActionResult = { ok: false, message: 'Koneksi terputus. Muat ulang halaman untuk melihat statusnya sebelum mencoba lagi.' };

/**
 * One press, one key. The key is kept when the connection drops, because the server may have finished: pressing again
 * is then recognised and does not send twice.
 */
function usePress() {
  const key = useRef<string | null>(null);
  const [pending, start] = useTransition();
  const [state, setState] = useState<ActionResult>(null);
  const press = (action: (key: string) => Promise<ActionResult>) => {
    if (pending) return;
    key.current ??= crypto.randomUUID();
    const current = key.current;
    start(async () => {
      try {
        const result = await action(current);
        key.current = null;
        setState(result);
      } catch (e) {
        if (String((e as { digest?: string })?.digest ?? '').startsWith('NEXT_')) throw e; // redirect to the login page
        setState(lost);
      }
    });
  };
  return { pending, state, press };
}

/** Digits with optional dots only. Anything else, such as "-5" or "1,5", is not a number here. */
const parse = (v: string) => (/^\s*\d[\d.\s]*$/.test(v) ? Number(v.replace(/\D/g, '')) : NaN);
type Row = { id: number; description: string; qty: string; price: string };
const toRows = (lines: InvoiceLine[]): Row[] => lines.map((l, id) => ({ id, description: l.description, qty: String(l.qty), price: l.price.toLocaleString('id-ID') }));
const toLines = (rows: Row[]): InvoiceLine[] => rows.map((r) => ({ description: r.description.trim(), qty: parse(r.qty), price: parse(r.price) }));

export interface ChannelOption {
  channel: InvoiceChannel;
  label: string;
  /** The number or address, exactly as stored. */
  to: string;
  /** The same, as shown. */
  shown: string;
  /** Why it cannot be used, or null. */
  blocked: string | null;
}

export function DraftForm({ invoice, bill, client, settings, channels }: { invoice: Invoice; bill: Bill; client: Client; settings: BillingSettings | null; channels: ChannelOption[] }) {
  const [rows, setRows] = useState(() => toRows(invoice.lines));
  const [note, setNote] = useState(invoice.note);
  const [chosen, setChosen] = useState<InvoiceChannel[]>(() => channels.filter((c) => c.channel === 'whatsapp' && !c.blocked).map((c) => c.channel));
  const nextId = useRef(rows.length);
  const { pending, state, press } = usePress();

  const lines = toLines(rows);
  const valid = lines.every((l) => !Number.isNaN(l.qty + l.price));
  const content = valid ? buildContent(bill, client, settings, lines, note.trim()) : null;
  const problems = content ? invoiceProblems(content, bill) : ['Isi jumlah dan harga di setiap baris dengan angka.'];
  const dirty = JSON.stringify([lines, note.trim()]) !== JSON.stringify([invoice.lines.map(({ description, qty, price }) => ({ description, qty, price })), invoice.note]);
  const ready = !dirty && !problems.length && !pending;
  const target = channels.filter((c) => !c.blocked && chosen.includes(c.channel));

  const change = (id: number, part: Partial<Row>) => setRows((all) => all.map((r) => (r.id === id ? { ...r, ...part } : r)));
  const approveWith = (list: ChannelOption[]) => {
    if (!content) return;
    const total = formatRupiah(content.total);
    const question = list.length
      ? `Setujui dan kirim invoice ${total} ke ${client.name} lewat ${list.map((c) => `${c.label} (${c.shown})`).join(' dan ')}?`
      : `Setujui invoice ${total} untuk ${client.name} tanpa mengirim?`;
    if (window.confirm(`${question} Invoice tidak bisa diubah setelah disetujui.`)) {
      press((key) => approve(invoice.id, invoice.version, fingerprint(content), list.map(({ channel, to }) => ({ channel, to })), key));
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <p className="font-display font-bold text-strong">Draf invoice</p>
      <ul className="flex flex-col gap-5">
        {rows.map((r, i) => (
          <li key={r.id} className="grid items-end gap-3 border-b border-line pb-5 sm:grid-cols-[1fr_5.5rem_9rem_auto]">
            <Field label={`Rincian ${i + 1}`}>
              <input value={r.description} maxLength={120} onChange={(e) => change(r.id, { description: e.target.value })} className={field} />
            </Field>
            <Field label="Jumlah">
              <input value={r.qty} inputMode="numeric" onChange={(e) => change(r.id, { qty: e.target.value })} className={field} />
            </Field>
            <Field label="Harga (Rp)">
              <input value={r.price} inputMode="numeric" onChange={(e) => change(r.id, { price: e.target.value })} className={field} />
            </Field>
            <button
              type="button"
              aria-label={`Hapus baris ${i + 1}`}
              disabled={rows.length === 1}
              onClick={() => setRows((all) => all.filter((x) => x.id !== r.id))}
              className={cn(btn, secondary, 'min-w-11 justify-self-start px-3')}
            >
              <Trash2 size={18} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        disabled={rows.length >= 50}
        onClick={() => setRows((all) => [...all, { id: nextId.current++, description: '', qty: '1', price: '' }])}
        className={cn(btn, secondary, 'self-start')}
      >
        Tambah Baris
      </button>

      <dl className="grid max-w-md grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-sm text-body">
        <dt>Subtotal</dt>
        <dd className="text-right">{content ? formatRupiah(content.subtotal) : '-'}</dd>
        {content && (
          <dd className={cn('col-span-2 text-xs', content.subtotal === billPrice(bill) ? 'text-muted' : 'text-danger')}>
            {content.subtotal === billPrice(bill) ? 'Sama dengan tagihan' : `Tagihan: ${formatRupiah(billPrice(bill))}`}
          </dd>
        )}
        {content?.tax && (
          <>
            <dt>DPP nilai lain ({content.tax.num}/{content.tax.den} x subtotal)</dt>
            <dd className="text-right">{formatRupiah(content.tax.dpp)}</dd>
            <dt>PPN {content.tax.rate}% x DPP nilai lain</dt>
            <dd className="text-right">{formatRupiah(content.tax.ppn)}</dd>
          </>
        )}
        <dt className="font-bold text-strong">Total dibayar{content && !content.tax ? ' (tanpa PPN)' : ''}</dt>
        <dd className="text-right font-bold text-strong">{content ? formatRupiah(content.total) : '-'}</dd>
      </dl>

      <Field label="Catatan (opsional)" hint="Tampil di invoice.">
        <textarea value={note} rows={2} maxLength={500} onChange={(e) => setNote(e.target.value)} className={field} />
      </Field>

      {problems.length > 0 && (
        <div className="flex flex-col gap-1 rounded-[10px] border border-danger p-4 text-sm text-body">
          <p className="font-bold text-strong">Belum bisa disetujui</p>
          <ul className="list-disc pl-5">
            {problems.map((p) => <li key={p}>{p}</li>)}
          </ul>
          {problems.some((p) => p.includes('Pengaturan')) && (
            <Link href="/admin/tagihan/pengaturan" className="inline-flex min-h-11 items-center self-start font-semibold text-link hover:text-white">
              Buka Pengaturan
            </Link>
          )}
        </div>
      )}

      <fieldset className="flex flex-col">
        <legend className="text-sm font-medium text-strong">Kirim lewat</legend>
        {channels.map((c) => (
          <label key={c.channel} className="flex min-h-11 items-center gap-3 text-sm text-body">
            <input
              type="checkbox"
              checked={!c.blocked && chosen.includes(c.channel)}
              disabled={Boolean(c.blocked)}
              onChange={(e) => setChosen((all) => (e.target.checked ? [...all, c.channel] : all.filter((x) => x !== c.channel)))}
              className="size-5 shrink-0 accent-[var(--accent)]"
            />
            {c.label} {c.blocked ? `(${c.blocked})` : `ke ${c.shown}`}
          </label>
        ))}
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={!dirty || pending} onClick={() => press(() => saveDraft(invoice.id, invoice.version, lines, note))} className={cn(btn, dirty ? primary : secondary)}>
          Simpan Draf
        </button>
        {dirty ? (
          <span className="text-sm text-muted">Simpan draf dulu untuk melihat PDF atau menyetujui.</span>
        ) : (
          <>
            <a href={`/admin/tagihan/invoice/${invoice.id}/pdf`} target="_blank" rel="noreferrer" className={cn(btn, secondary)}>
              Lihat PDF
            </a>
            <button type="button" disabled={!ready || !target.length} onClick={() => approveWith(target)} className={cn(btn, primary)}>
              Setujui dan Kirim
            </button>
            <button type="button" disabled={!ready} onClick={() => approveWith([])} className={cn(btn, secondary)}>
              Setujui Saja
            </button>
          </>
        )}
      </div>
      <FormMessage state={pending ? { ok: true, message: 'Memproses...' } : state} />
    </div>
  );
}

export function SendButton({ invoiceId, channel, to, confirm, children }: { invoiceId: string; channel: InvoiceChannel; to: string; confirm: string; children: React.ReactNode }) {
  const { pending, state, press } = usePress();
  return (
    <span className="inline-flex flex-wrap items-center gap-3">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (window.confirm(confirm)) press((key) => send(invoiceId, channel, to, key));
        }}
        className={cn(btn, secondary)}
      >
        {pending ? 'Memproses...' : children}
      </button>
      <FormMessage state={state} />
    </span>
  );
}
