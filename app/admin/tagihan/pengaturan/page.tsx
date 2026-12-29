import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Container } from '@/components/ui/Section';
import { SenderForm, SettingsForm } from '@/components/admin/BillingForms';
import { SetupNotice } from '@/components/admin/BillingStatus';
import { reminderTemplates, stageLabel, stages, type BillingSettings } from '@/lib/billing';
import { INVOICE_TEMPLATE, invoiceTemplate } from '@/lib/invoices';
import { site } from '@/lib/site';
import { requireAdmin } from '@/lib/supabase/auth';
import { getServiceClient } from '@/lib/supabase/server';

export default async function BillingSettingsPage() {
  await requireAdmin();
  const db = getServiceClient();
  const { data } = db ? await db.from('billing_settings').select('*').eq('id', 1).maybeSingle() : { data: null };
  const settings = data as BillingSettings | null;
  return (
    <Container className="flex max-w-4xl flex-col gap-8">
      <Link href="/admin/tagihan" className="inline-flex min-h-11 items-center gap-1.5 self-start text-sm text-link hover:text-white">
        <ArrowLeft size={16} aria-hidden="true" /> Semua tagihan
      </Link>
      <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-strong">Pengaturan tagihan</h1>
      <SetupNotice settings={settings} />
      <section className="flex flex-col gap-4">
        <h2 className="font-display text-xl font-bold text-strong">Rekening pembayaran</h2>
        <p className="text-sm text-body">Tampil di setiap pesan pengingat dan invoice.</p>
        <SettingsForm settings={settings} />
      </section>
      <section className="flex flex-col gap-4">
        <h2 className="font-display text-xl font-bold text-strong">Data pengirim invoice</h2>
        <SenderForm settings={settings} />
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="font-display text-xl font-bold text-strong">Jadwal pengingat</h2>
        <p className="text-sm text-body">
          {stages.map(stageLabel).join(', ')}. Dikirim antara 09.00 dan 17.00 WIB sampai tagihan ditandai lunas. Setelah itu Anda mendapat email untuk menghubungi klien langsung.
        </p>
      </section>
      <section className="flex flex-col gap-4">
        <h2 className="font-display text-xl font-bold text-strong">Template WhatsApp</h2>
        <p className="text-sm text-body">
          Buat tiga template ini di WhatsApp Manager dengan kategori Utility, bahasa Indonesia, dan teks yang sama persis. Pesan baru bisa terkirim setelah Meta menyetujuinya.
        </p>
        {Object.entries({ ...reminderTemplates(site.name), [INVOICE_TEMPLATE]: invoiceTemplate(site.name) }).map(([name, body]) => (
          <div key={name} className="flex flex-col gap-2 rounded-card border border-line bg-card p-5">
            <h3 className="font-mono text-sm font-bold text-strong">{name}</h3>
            {name === INVOICE_TEMPLATE && <p className="text-sm text-muted">Header: Dokumen (PDF). Lampirkan contoh invoice saat mengajukan.</p>}
            <p className="whitespace-pre-line text-sm text-body">{body}</p>
          </div>
        ))}
      </section>
    </Container>
  );
}
