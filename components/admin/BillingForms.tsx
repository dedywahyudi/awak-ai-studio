'use client';

import { useState } from 'react';
import { useFormState } from 'react-dom';
import { saveBill, saveClient, saveSender, saveSettings } from '@/app/admin/tagihan/actions';
import { Field, FormMessage, Submit, field, primary, type ActionResult } from '@/components/admin/fields';
import { billKinds, formatRupiah, recurrences, type Bill, type BillingSettings, type Client } from '@/lib/billing';
import { addPpn } from '@/lib/tax';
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
      <div className="grid gap-5 md:grid-cols-2">
        <Field label="Email (opsional)" error={e.email} hint="Untuk mengirim invoice lewat email.">
          <input name="email" type="email" defaultValue={client?.email} className={field} />
        </Field>
        <Field label="NPWP (opsional)" error={e.npwp} hint="15 atau 16 angka. Tampil di invoice.">
          <input name="npwp" inputMode="numeric" defaultValue={client?.npwp} className={field} />
        </Field>
      </div>
      <label className="flex min-h-11 items-center gap-3 text-sm font-medium text-strong">
        <input type="checkbox" name="optIn" defaultChecked={Boolean(client?.wa_opt_in_at)} className="size-5 shrink-0 accent-[var(--accent)]" />
        Klien sudah setuju menerima pengingat tagihan dan invoice lewat WhatsApp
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

/** PPN can be chosen once migration 0008 has added its columns. */
export function BillForm({ clientId, bill, settings }: { clientId: string; bill: Bill | null; settings: BillingSettings | null }) {
  const [price, setPrice] = useState(bill ? (bill.price ?? bill.amount).toLocaleString('id-ID') : '');
  const [ppn, setPpn] = useState(bill ? Boolean(bill.ppn) : Boolean(settings?.npwp));
  const ppnReady = settings?.npwp !== undefined || bill?.ppn !== undefined;
  const value = Number(price.replace(/\D/g, ''));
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
        <Field label={ppnReady ? 'Harga sebelum PPN (Rp)' : 'Jumlah (Rp)'} error={e.price}>
          <input name="price" inputMode="numeric" value={price} onChange={(ev) => setPrice(ev.target.value)} required className={field} />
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
      {ppnReady && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
          <label className="flex min-h-11 items-center gap-3 text-sm font-medium text-strong">
            <input type="checkbox" name="ppn" checked={ppn} onChange={(ev) => setPpn(ev.target.checked)} className="size-5 shrink-0 accent-[var(--accent)]" />
            Kena PPN
          </label>
          <p className="text-sm text-body">
            Total dibayar klien: <strong className="text-strong">{value ? formatRupiah(ppn ? addPpn(value).total : value) : '-'}</strong>
          </p>
        </div>
      )}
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

export function SenderForm({ settings }: { settings: BillingSettings | null }) {
  const [state, action] = useFormState<ActionResult, FormData>(saveSender, null);
  const e = state?.errors ?? {};
  return (
    <form action={action} className="flex flex-col gap-5">
      <div className="grid gap-5 md:grid-cols-2">
        <Field label="Nama pengirim" error={e.name} hint="Nama usaha atau badan hukum Anda.">
          <input name="name" defaultValue={settings?.sender_name} required className={field} />
        </Field>
        <Field label="NPWP" error={e.npwp} hint="15 atau 16 angka. Wajib untuk invoice dengan PPN.">
          <input name="npwp" inputMode="numeric" defaultValue={settings?.npwp} className={field} />
        </Field>
      </div>
      <Field label="Alamat" error={e.address}>
        <textarea name="address" defaultValue={settings?.sender_address} rows={2} required className={field} />
      </Field>
      <Field label="Kontak" error={e.contact} hint="Email atau nomor telepon yang tampil di invoice.">
        <input name="contact" defaultValue={settings?.sender_contact} required className={cn(field, 'md:max-w-sm')} />
      </Field>
      <div className="flex flex-wrap items-center gap-4">
        <Submit className={primary}>Simpan Pengirim</Submit>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
