import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { markLead, unlink } from '@/app/admin/lead/actions';
import { ActionButton, btn, secondary } from '@/components/admin/fields';
import { ConvertForm, NotesForm, ReplyBox } from '@/components/admin/LeadForms';
import { Badge } from '@/components/ui/Badge';
import { Container } from '@/components/ui/Section';
import { formatWib } from '@/lib/admin';
import { leadContact, leadState, leadStates, splitAddress, type Lead } from '@/lib/leads';
import { requireAdmin } from '@/lib/supabase/auth';
import { getServiceClient } from '@/lib/supabase/server';
import { cn } from '@/lib/utils';

const card = 'flex flex-col gap-4 rounded-card border border-line bg-card p-5';
const heading = 'font-display text-xl font-bold text-strong';

export default async function LeadPage({ params }: { params: { id: string } }) {
  await requireAdmin();
  const db = getServiceClient();
  if (!db || !/^[0-9a-f-]{36}$/i.test(params.id)) notFound();
  const { data, error } = await db.from('leads').select('*').eq('id', params.id).maybeSingle();
  if (error) throw new Error('The lead could not be loaded.');
  if (!data) notFound();
  const lead = data as Lead;
  const state = leadState(lead);
  const contact = leadContact(lead.kontak);
  const { address, text } = splitAddress(lead.deskripsi);
  const ready = lead.client_id !== undefined; // migration 0009 has run
  const details = [
    ['Kontak', lead.kontak],
    ['Kebutuhan', lead.jenis_kebutuhan],
    ['Budget', lead.budget_range],
    ['Alamat', address],
    ['Halaman asal', lead.source_page],
    ['Masuk', formatWib(lead.created_at)],
  ].filter((d): d is [string, string] => Boolean(d[1]));

  return (
    <Container className="flex max-w-3xl flex-col gap-6">
      <Link href="/admin/lead" className="inline-flex min-h-11 items-center gap-1.5 self-start text-sm text-link hover:text-white">
        <ArrowLeft size={16} aria-hidden="true" /> Semua lead
      </Link>
      <div className="flex min-w-0 flex-col gap-3">
        <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-strong [overflow-wrap:anywhere]">
          {lead.nama}, {lead.nama_bisnis}
        </h1>
        <p className="flex flex-wrap gap-2">
          <Badge size="sm" tone={state === 'baru' ? 'popular' : 'neutral'}>{leadStates[state]}</Badge>
          {lead.ai_priority && <Badge size="sm" tone="neutral">Prioritas {lead.ai_priority}</Badge>}
        </p>
      </div>

      <section aria-label="Isi formulir" className={card}>
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[max-content_1fr]">
          {details.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted">{label}</dt>
              <dd className="text-strong [overflow-wrap:anywhere]">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="whitespace-pre-wrap text-body [overflow-wrap:anywhere]">{text}</p>
      </section>

      {lead.ai_summary && (
        <section className={card}>
          <h2 className={heading}>Ringkasan AI</h2>
          <p className="text-body [overflow-wrap:anywhere]">
            {lead.ai_category && <strong className="text-strong">{lead.ai_category}: </strong>}
            {lead.ai_summary}
          </p>
        </section>
      )}

      <section className={card}>
        <h2 className={heading}>Balas</h2>
        <ReplyBox contact={contact} draft={lead.ai_reply_draft ?? ''} />
      </section>

      {ready && (
        <section aria-label="Catatan" className={card}>
          <NotesForm id={lead.id} notes={lead.notes ?? ''} />
        </section>
      )}

      <section className={card}>
        <h2 className={heading}>Tindak lanjut</h2>
        {!ready && <p className="text-sm text-body">Catatan dan Jadikan Klien aktif setelah migrasi 0009_leads.sql dijalankan di Supabase.</p>}
        {ready && !lead.client_id && <ConvertForm id={lead.id} seen={lead.status} contact={contact} />}
        <div className="flex flex-wrap gap-3">
          {lead.client_id && (
            <>
              <Link href={`/admin/tagihan/klien/${lead.client_id}`} className={cn(btn, secondary)}>Lihat Klien</Link>
              <ActionButton action={unlink.bind(null, lead.id, lead.client_id)} confirm="Lepas lead ini dari kliennya? Data klien tetap ada, dan lead kembali ke Dihubungi.">
                Lepas dari Klien
              </ActionButton>
            </>
          )}
          {state === 'baru' && <ActionButton action={markLead.bind(null, lead.id, lead.status, 'contacted')}>Tandai Dihubungi</ActionButton>}
          {(state === 'baru' || state === 'dihubungi') && <ActionButton action={markLead.bind(null, lead.id, lead.status, 'closed')}>Tidak Jadi</ActionButton>}
          {state === 'batal' && <ActionButton action={markLead.bind(null, lead.id, lead.status, 'contacted')}>Buka Lagi</ActionButton>}
        </div>
      </section>
    </Container>
  );
}
