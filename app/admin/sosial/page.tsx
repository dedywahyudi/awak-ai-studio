import Link from 'next/link';
import { Plus, Sparkles } from 'lucide-react';
import { Container } from '@/components/ui/Section';
import { Badge } from '@/components/ui/Badge';
import { formatWib } from '@/lib/admin';
import { parts, tiktokState, tiktokStateLabel, type ContentSet, type TikTokItem } from '@/lib/content';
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
  const all = (data ?? []) as SocialPost[];
  const { data: resultRows } = db && all.length
    ? await db.from('social_post_results').select('*').in('post_id', all.map((p) => p.id))
    : { data: [] };
  const results = (resultRows ?? []) as SocialResult[];
  // Both stay empty until migration 0010 has run. The rest of the page does not depend on them.
  const { data: setRows, error: setError } = db
    ? await db.from('content_sets').select('*').order('created_at', { ascending: false }).limit(50)
    : { data: null, error: null };
  const sets = (setRows ?? []) as ContentSet[];
  const { data: itemRows } = db && sets.length ? await db.from('tiktok_items').select('*').in('set_id', sets.map((s) => s.id)) : { data: [] };
  const items = (itemRows ?? []) as TikTokItem[];
  const posts = all.filter((p) => !p.set_id);
  const partState = (set: ContentSet, part: ContentSet['parts'][number]) => {
    if (set.status !== 'ready') return set.status === 'failed' ? 'Gagal' : 'Ditulis AI';
    const post = all.find((p) => p.set_id === set.id);
    const item = items.find((t) => t.set_id === set.id);
    if (part === 'instagram') return post ? postStateLabel[postState(post, results.filter((r) => r.post_id === post.id))] : '-';
    if (part === 'tiktok') return item ? tiktokStateLabel[tiktokState(item)] : '-';
    return 'Draf dibuat';
  };
  const missing = channelIds.filter((c) => !channelConfigured(c));

  return (
    <Container className="flex max-w-5xl flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-strong">Media sosial</h1>
        <div className="flex flex-wrap gap-3">
        <Link href="/admin/sosial/konten/new" className="inline-flex min-h-11 items-center gap-2 rounded-[10px] border border-line-strong px-5 font-display text-[15px] font-bold text-strong hover:border-accent-ring">
          <Sparkles size={16} aria-hidden="true" /> Buat dengan AI
        </Link>
        <Link href="/admin/sosial/new" className="inline-flex min-h-11 items-center gap-2 rounded-[10px] bg-accent px-5 font-display text-[15px] font-bold text-white hover:bg-accent-hover">
          <Plus size={16} aria-hidden="true" /> Posting Baru
        </Link>
        </div>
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
      {setError && <p className="text-sm text-body">Pembuat konten AI belum aktif: jalankan migrasi 0010_content_studio.sql di Supabase.</p>}

      {sets.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-xl font-bold text-strong">Konten dari AI</h2>
          <ul className="flex flex-col gap-3">
            {sets.map((s) => (
              <li key={s.id}>
                <Link href={`/admin/sosial/konten/${s.id}`} className="flex flex-col gap-2 rounded-card border border-line bg-card p-5 transition hover:border-accent-ring">
                  <span className="break-words font-bold text-strong">{s.topic}</span>
                  <span className="text-sm text-body">{s.parts.map((p) => `${parts[p]}: ${partState(s, p)}`).join(', ')}</span>
                </Link>
              </li>
            ))}
          </ul>
          {posts.length > 0 && <h2 className="mt-3 font-display text-xl font-bold text-strong">Posting buatan sendiri</h2>}
        </section>
      )}
      {db && !error && posts.length === 0 && sets.length === 0 && <p className="text-body">Belum ada posting. Buat yang pertama, lalu tentukan jadwalnya.</p>}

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
