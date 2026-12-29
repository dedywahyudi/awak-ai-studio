import { cancelInvoice, createDraft } from '@/app/admin/tagihan/invoice-actions';
import { ActionButton, btn, secondary } from '@/components/admin/fields';
import { DraftForm, SendButton, type ChannelOption } from '@/components/admin/InvoiceForm';
import { formatWib } from '@/lib/admin';
import type { Bill, BillingSettings, Client } from '@/lib/billing';
import { emailConfigured } from '@/lib/email';
import { STALE_SEND_MS } from '@/lib/invoice-runner';
import type { Invoice, InvoiceSend } from '@/lib/invoices';
import { whatsappConfigured } from '@/lib/meta';
import { cn } from '@/lib/utils';

const statusLabel: Record<InvoiceSend['status'], string> = {
  sending: 'Sedang dikirim',
  sent: 'Terkirim',
  delivered: 'Sampai',
  read: 'Dibaca',
  failed: 'Gagal',
  uncertain: 'Tidak pasti',
};
/** A send that never finished may have gone out. */
const statusOf = (s: InvoiceSend) => (s.status === 'sending' && Date.now() - new Date(s.created_at).getTime() > STALE_SEND_MS ? 'uncertain' : s.status);

const channelsFor = (client: Client): ChannelOption[] => [
  {
    channel: 'whatsapp',
    label: 'WhatsApp',
    to: client.whatsapp,
    shown: `+${client.whatsapp}`,
    blocked: !whatsappConfigured() ? 'belum terhubung' : !client.wa_opt_in_at ? 'klien belum menyetujui' : null,
  },
  { channel: 'email', label: 'Email', to: client.email ?? '', shown: client.email ?? '', blocked: !emailConfigured() ? 'belum terhubung' : !client.email ? 'isi email di Data klien' : null },
];

export function InvoicePdfLink({ invoice }: { invoice: Invoice }) {
  return (
    <a href={`/admin/tagihan/invoice/${invoice.id}/pdf`} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-sm font-semibold text-link hover:text-white">
      {invoice.number}
      {invoice.status === 'cancelled' && ' (dibatalkan)'}
    </a>
  );
}

/** The invoice of one active bill: none yet, a draft, or approved. */
export function InvoicePanel({ bill, client, settings, invoices, sends }: { bill: Bill; client: Client; settings: BillingSettings | null; invoices: Invoice[]; sends: InvoiceSend[] }) {
  const current = invoices.find((i) => i.status !== 'cancelled');
  const cancelled = invoices.filter((i) => i.status === 'cancelled');
  const channels = channelsFor(client);
  return (
    <div className="flex flex-col gap-3 border-t border-line pt-3">
      {!current && (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm text-body">Invoice: belum ada</span>
          <ActionButton action={createDraft.bind(null, bill.id)}>Buat Invoice</ActionButton>
        </div>
      )}
      {current?.status === 'draft' && <DraftForm key={current.id} invoice={current} bill={bill} client={client} settings={settings} channels={channels} />}
      {current?.status === 'approved' && (
        <>
          <p className="font-display font-bold text-strong">Invoice {current.number}</p>
          {channels.map((c) => {
            const mine = sends.filter((s) => s.invoice_id === current.id && s.channel === c.channel);
            const last = mine[0];
            const status = last && statusOf(last);
            const warning = status === 'uncertain' || status === 'sending' ? ' Pengiriman sebelumnya mungkin sudah sampai. Tanyakan ke klien dulu.' : last && status !== 'failed' ? ' Klien sudah pernah menerimanya.' : '';
            return (
              <div key={c.channel} className="flex flex-wrap items-center gap-3 text-sm text-body">
                <span>
                  {c.label}:{' '}
                  {last && status ? (
                    <>
                      <strong className={status === 'failed' || status === 'uncertain' ? 'text-danger' : 'text-strong'}>{statusLabel[status]}</strong>, {formatWib(last.created_at)}
                      {last.error && <span className="text-muted"> ({last.error})</span>}
                    </>
                  ) : (
                    'belum dikirim'
                  )}
                </span>
                {c.blocked ? (
                  <span className="text-muted">({c.blocked})</span>
                ) : (
                  <SendButton invoiceId={current.id} channel={c.channel} to={c.to} confirm={`Kirim ${current.number} ke ${client.name} lewat ${c.label} (${c.shown}) sekarang?${warning}`}>
                    {last ? 'Kirim Ulang' : 'Kirim'}
                    <span className="sr-only"> lewat {c.label}</span>
                  </SendButton>
                )}
              </div>
            );
          })}
          <div className="flex flex-wrap gap-3">
            <a href={`/admin/tagihan/invoice/${current.id}/pdf`} target="_blank" rel="noreferrer" className={cn(btn, secondary)}>
              Unduh PDF
            </a>
            <ActionButton
              action={cancelInvoice.bind(null, current.id)}
              confirm={`Batalkan ${current.number}? Nomornya tetap tercatat dan tidak dipakai lagi. Klien tidak diberi tahu otomatis, jadi hubungi klien jika invoice sudah dikirim.`}
            >
              Batalkan Invoice
            </ActionButton>
          </div>
        </>
      )}
      {cancelled.length > 0 && <div className="flex flex-wrap gap-x-4">{cancelled.map((i) => <InvoicePdfLink key={i.id} invoice={i} />)}</div>}
    </div>
  );
}
