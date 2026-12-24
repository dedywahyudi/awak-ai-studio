'use client';

import { useFormState } from 'react-dom';
import { saveBill, saveClient, saveSettings } from '@/app/admin/tagihan/actions';
import { Field, FormMessage, Submit, field, primary, type ActionResult } from '@/components/admin/fields';
import { billKinds, recurrences, type Bill, type BillingSettings, type Client } from '@/lib/billing';
import { cn } from '@/lib/utils';

export function ClientForm({ client }: { client: Client | null }) {
  const [state, action] = useFormState<ActionResult, FormData>(saveClient.bind(null, client?.id ?? null), null);
  const e = state?.errors ?? {};
  return (
    <form action={action} className="flex flex-col gap-5">
      <div className="grid gap-5 md:grid-cols-2">
        <Field label="Nama" error={e.name} hint="Dipakai sebagai sapaan di pesan.">
          <input name="name" defaultValue={client?.name} required className={field} />
        </Field>
        <Field label="Nama bisnis" error={e.businessName}>
          <input name="businessName" defaultValue={client?.business_name} className={field} />
        </Field>
      </div>
      <Field label="Nomor WhatsApp" error={e.whatsapp} hint="Contoh: 081234567890. Untuk nomor luar negeri, awali dengan + dan kode negara.">
        <input name="whatsapp" type="tel" defaultValue={client ? `+${client.whatsapp}` : ''} required className={cn(field, 'md:max-w-sm')} />
      </Field>
      <label className="flex min-h-11 items-center gap-3 text-sm font-medium text-strong">
        <input type="checkbox" name="optIn" defaultChecked={Boolean(client?.wa_opt_in_at)} className="size-5 shrink-0 accent-[var(--accent)]" />
        Klien sudah setuju menerima pengingat tagihan lewat WhatsApp
      </label>
      <label className="flex min-h-11 items-center gap-3 text-sm font-medium text-strong">
        <input type="checkbox" name="paused" defaultChecked={client?.reminders_paused} className="size-5 shrink-0 accent-[var(--accent)]" />
        Jeda semua pengingat untuk klien ini
      </label>
      <Field label="Catatan" error={e.notes} hint="Hanya terlihat di sini.">
        <textarea name="notes" defaultValue={client?.notes} rows={3} className={field} />
      </Field>
      <div className="flex flex-wrap items-center gap-4">
        <Submit className={primary}>Simpan Klien</Submit>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

export function BillForm({ clientId, bill }: { clientId: string; bill: Bill | null }) {
  const [state, action] = useFormState<ActionResult, FormData>(saveBill.bind(null, clientId, bill?.id ?? null), null);
  const e = state?.errors ?? {};
  return (
    <form action={action} className="flex flex-col gap-5">
      <div className="grid gap-5 md:grid-cols-2">
        <Field label="Untuk apa" error={e.description} hint="Tampil di pesan. Contoh: Langganan chatbot Januari.">
          <input name="description" defaultValue={bill?.description} required className={field} />
        </Field>
        <Field label="Jenis" error={e.kind}>
          <select name="kind" defaultValue={bill?.kind ?? 'langganan'} className={cn(field, 'select-field')}>
            {Object.entries(billKinds).map(([k, label]) => (
              <option key={k} value={k}>{label}</option>
            ))}
          </select>
        </Field>
      </div>
      <div className="grid gap-5 md:grid-cols-3">
        <Field label="Jumlah (Rp)" error={e.amount}>
          <input name="amount" inputMode="numeric" defaultValue={bill?.amount.toLocaleString('id-ID')} required className={field} />
        </Field>
        <Field label="Jatuh tempo" error={e.dueDate}>
          <input name="dueDate" type="date" defaultValue={bill?.due_date} required className={field} />
        </Field>
        <Field label="Berulang" error={e.recurrence}>
          <select name="recurrence" defaultValue={bill?.recurrence ?? 'monthly'} className={cn(field, 'select-field')}>
            {Object.entries(recurrences).map(([k, label]) => (
              <option key={k} value={k}>{label}</option>
            ))}
          </select>
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Submit className={primary}>{bill ? 'Simpan Tagihan' : 'Tambah Tagihan'}</Submit>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

export function SettingsForm({ settings }: { settings: BillingSettings | null }) {
  const [state, action] = useFormState<ActionResult, FormData>(saveSettings, null);
  const e = state?.errors ?? {};
  return (
    <form action={action} className="flex flex-col gap-5">
      <div className="grid gap-5 md:grid-cols-3">
        <Field label="Nama bank" error={e.bankName}>
          <input name="bankName" defaultValue={settings?.bank_name} required className={field} />
        </Field>
        <Field label="Nomor rekening" error={e.accountNumber}>
          <input name="accountNumber" inputMode="numeric" defaultValue={settings?.account_number} required className={field} />
        </Field>
        <Field label="Atas nama" error={e.accountHolder}>
          <input name="accountHolder" defaultValue={settings?.account_holder} required className={field} />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Submit className={primary}>Simpan Rekening</Submit>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
