import Link from 'next/link';
import { Container } from '@/components/ui/Section';
import { Badge } from '@/components/ui/Badge';
import { formatWib } from '@/lib/admin';
import { missingMigration } from '@/lib/inbox-runner';
import { leadState, leadStates, splitAddress, type Lead, type LeadState } from '@/lib/leads';
import { requireAdmin } from '@/lib/supabase/auth';
import { getServiceClient } from '@/lib/supabase/server';
import { cn } from '@/lib/utils';

type Tab = LeadState | 'semua';
const tabs: Record<Tab, string> = { ...leadStates, semua: 'Semua' };
const empty: Record<Tab, string> = {
  baru: 'Tidak ada lead baru yang menunggu balasan.',
  dihubungi: 'Tidak ada lead yang sedang Anda hubungi.',
  klien: 'Belum ada lead yang menjadi klien.',
  batal: 'Tidak ada lead yang batal.',
  semua: 'Belum ada lead dari formulir website.',
};

export default async function LeadsPage({ searchParams }: { searchParams: { tampil?: string } }) {
  await requireAdmin();
  const db = getServiceClient();
  const wanted = String(searchParams.tampil);
  const tab: Tab = Object.hasOwn(tabs, wanted) ? (wanted as Tab) : 'baru';

  const list = () => db?.from('leads').select('*').order('created_at', { ascending: false }).limit(100);
  const query = {
    baru: () => list()?.eq('status', 'new'),
    dihubungi: () => list()?.eq('status', 'contacted'),
    klien: () => list()?.not('client_id', 'is', null),
    batal: () => list()?.eq('status', 'closed').is('client_id', null),
    semua: list,
  };
  const [first, fresh] = await Promise.all([query[tab](), db?.from('leads').select('id', { count: 'exact', head: true }).eq('status', 'new')]);
  const old = missingMigration(first?.error);
  // Before migration 0009 no lead has a client, so every closed lead is one that did not work out.
  const rows = old && tab === 'batal' ? await list()?.eq('status', 'closed') : first;
  const leads = (rows?.data ?? []) as Lead[];

  return (
    <Container className="flex max-w-5xl flex-col gap-6">
      <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-strong">Lead</h1>
      {!db && <p className="text-danger">Supabase belum dikonfigurasi.</p>}
      {rows?.error && (
        <p className="text-danger">{old ? 'Jalankan migrasi 0009_leads.sql di Supabase untuk menghubungkan lead ke klien.' : 'Data gagal dimuat. Muat ulang halaman.'}</p>
      )}
      {db && (
        <nav aria-label="Saring lead" className="flex flex-wrap gap-2">
          {(Object.keys(tabs) as Tab[]).map((t) => (
            <Link
              key={t}
              href={t === 'baru' ? '/admin/lead' : `/admin/lead?tampil=${t}`}
              aria-current={t === tab ? 'page' : undefined}
              className={cn(
                'inline-flex min-h-11 items-center rounded-[10px] border px-4 text-sm font-semibold',
                t === tab ? 'border-accent-ring text-strong' : 'border-line text-muted hover:text-strong',
              )}
            >
              {tabs[t]}
              {t === 'baru' && fresh?.count != null && ` (${fresh.count})`}
            </Link>
          ))}
        </nav>
      )}
      {db && !rows?.error && leads.length === 0 && <p className="text-body">{empty[tab]}</p>}
      <ul className="flex flex-col gap-3">
        {leads.map((l) => {
          const state = leadState(l);
          return (
            <li key={l.id}>
              <Link href={`/admin/lead/${l.id}`} className="flex flex-col gap-3 rounded-card border border-line bg-card p-5 transition hover:border-accent-ring md:flex-row md:items-center md:justify-between">
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="font-bold text-strong [overflow-wrap:anywhere]">
                    {l.nama}, {l.nama_bisnis}
                  </span>
                  <span className="text-sm text-muted">{l.jenis_kebutuhan}</span>
                  <span className="line-clamp-2 text-sm text-body [overflow-wrap:anywhere]">{l.ai_summary || splitAddress(l.deskripsi).text}</span>
                </span>
                <span className="flex shrink-0 flex-wrap items-center gap-3 text-sm text-body">
                  {l.ai_priority && <Badge size="sm" tone={l.ai_priority === 'tinggi' ? 'popular' : 'neutral'}>Prioritas {l.ai_priority}</Badge>}
                  {tab === 'semua' && <Badge size="sm" tone={state === 'baru' ? 'soft' : 'neutral'}>{leadStates[state]}</Badge>}
                  <span>{formatWib(l.created_at)}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Container>
  );
}
