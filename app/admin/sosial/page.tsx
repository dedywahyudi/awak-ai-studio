import Link from 'next/link';
import { Plus } from 'lucide-react';
import { Container } from '@/components/ui/Section';
import { Badge } from '@/components/ui/Badge';
import { formatWib } from '@/lib/admin';
import { channelConfigured } from '@/lib/meta';
import { channelIds, channels, postState, postStateLabel, type SocialPost, type SocialResult } from '@/lib/social-posts';
import { requireAdmin } from '@/lib/supabase/auth';
import { getServiceClient } from '@/lib/supabase/server';

export default async function SocialHome() {
  await requireAdmin();
  const db = getServiceClient();
  const { data, error } = db
    ? await db.from('social_posts').select('*').order('updated_at', { ascending: false }).limit(100)
    : { data: null, error: null };
  const posts = (data ?? []) as SocialPost[];
  const { data: resultRows } = db && posts.length
    ? await db.from('social_post_results').select('*').in('post_id', posts.map((p) => p.id))
    : { data: [] };
  const results = (resultRows ?? []) as SocialResult[];
  const missing = channelIds.filter((c) => !channelConfigured(c));

  return (
    <Container className="flex max-w-5xl flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-strong">Media sosial</h1>
        <Link href="/admin/sosial/new" className="inline-flex min-h-11 items-center gap-2 rounded-[10px] bg-accent px-5 font-display text-[15px] font-bold text-white hover:bg-accent-hover">
          <Plus size={16} aria-hidden="true" /> Posting Baru
        </Link>
      </div>

      {!db && <p className="text-danger">Supabase belum dikonfigurasi.</p>}
      {error && <p className="text-danger">Data gagal dimuat. Pastikan migrasi 0006_social_posts.sql sudah dijalankan.</p>}
      {db && missing.length > 0 && (
        <p className="rounded-card border border-danger bg-card p-5 text-sm text-body">
          Belum terhubung: {missing.map((c) => channels[c]).join(', ')}. Posting untuk kanal itu menunggu, lalu ditandai terlewat setelah 24 jam. Langkahnya ada di docs/BILLING-AND-SOCIAL.md.
        </p>
      )}
      {db && !process.env.AUTOMATION_SECRET && (
        <p className="rounded-card border border-danger bg-card p-5 text-sm text-body">AUTOMATION_SECRET belum diisi, jadi posting otomatis tidak bisa berjalan.</p>
      )}
      {db && !error && posts.length === 0 && <p className="text-body">Belum ada posting. Buat yang pertama, lalu tentukan jadwalnya.</p>}

      <ul className="flex flex-col gap-3">
        {posts.map((p) => {
          const state = postState(p, results.filter((r) => r.post_id === p.id));
          const bad = state === 'failed' || state === 'missed';
          return (
            <li key={p.id}>
              <Link href={`/admin/sosial/${p.id}`} className="flex flex-col gap-2 rounded-card border border-line bg-card p-5 transition hover:border-accent-ring md:flex-row md:items-center md:justify-between">
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="line-clamp-2 font-bold text-strong">{p.caption || 'Tanpa caption'}</span>
                  <span className="text-xs text-muted">{p.channels.map((c) => channels[c]).join(', ') || 'Belum ada kanal'}</span>
                </span>
                <span className="flex shrink-0 flex-wrap items-center gap-3 text-sm text-body">
                  <Badge size="sm" tone={bad ? 'outline' : state === 'posted' ? 'popular' : state === 'draft' ? 'neutral' : 'soft'} className={bad ? 'border-danger text-danger' : undefined}>
                    {postStateLabel[state]}
                  </Badge>
                  <span>{formatWib(p.scheduled_at)}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Container>
  );
}
