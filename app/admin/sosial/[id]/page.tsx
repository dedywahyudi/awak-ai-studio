/* eslint-disable @next/next/no-img-element -- admin-only preview of an uploaded image */
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { Container } from '@/components/ui/Section';
import { ActionButton } from '@/components/admin/fields';
import { SocialForm } from '@/components/admin/SocialForm';
import { retryChannel } from '@/app/admin/sosial/actions';
import { formatWib } from '@/lib/admin';
import { channelConfigured } from '@/lib/meta';
import { channels, postState, postStateLabel, type SocialPost, type SocialResult } from '@/lib/social-posts';
import { requireAdmin } from '@/lib/supabase/auth';
import { getServiceClient } from '@/lib/supabase/server';

const resultLabel = { publishing: 'Diproses', posted: 'Terposting', failed: 'Gagal' } as const;

// Retrying an Instagram post waits for the image to be processed.
export const maxDuration = 60;

export default async function SocialPostPage({ params }: { params: { id: string } }) {
  await requireAdmin();
  const db = getServiceClient();
  if (!db || !/^[0-9a-f-]{36}$/i.test(params.id)) notFound();
  const [{ data }, { data: resultRows }] = await Promise.all([
    db.from('social_posts').select('*').eq('id', params.id).maybeSingle(),
    db.from('social_post_results').select('*').eq('post_id', params.id).order('created_at'),
  ]);
  if (!data) notFound();
  const post = data as SocialPost;
  const results = (resultRows ?? []) as SocialResult[];
  const state = postState(post, results);

  return (
    <Container className="flex max-w-4xl flex-col gap-6">
      <Link href="/admin/sosial" className="inline-flex min-h-11 items-center gap-1.5 self-start text-sm text-link hover:text-white">
        <ArrowLeft size={16} aria-hidden="true" /> Semua posting
      </Link>
      <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-strong">Posting</h1>
      <p className="text-sm text-body">
        {postStateLabel[state]}{post.scheduled_at ? `, ${formatWib(post.scheduled_at)}` : ''}
        {state === 'missed' &&
          (results.length
            ? '. Sebagian kanal tidak diposting karena belum terhubung. Buat posting baru untuk kanal itu.'
            : '. Belum diposting karena jadwalnya lewat lebih dari 24 jam. Pilih waktu baru.')}
      </p>
      {results.length === 0 ? (
        <SocialForm post={post} connected={{ instagram: channelConfigured('instagram'), facebook: channelConfigured('facebook') }} />
      ) : (
        <>
          <ul className="flex flex-col gap-3">
            {results.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 rounded-card border border-line bg-card p-5 text-sm text-body">
                <span>
                  {channels[r.channel]}: <strong className={r.status === 'failed' ? 'text-danger' : 'text-strong'}>{resultLabel[r.status]}</strong>
                  {r.error && <span className="text-muted"> ({r.error})</span>}
                </span>
                {r.status === 'failed' && (
                  <ActionButton action={retryChannel.bind(null, r.id)} confirm={`Posting ulang ke ${channels[r.channel]} sekarang?`}>
                    Coba Lagi
                  </ActionButton>
                )}
              </li>
            ))}
          </ul>
          {post.image_url && <img src={post.image_url} alt="Gambar posting" className="max-h-96 self-start rounded-[10px] border border-line" />}
          <p className="whitespace-pre-line text-body">{post.caption}</p>
        </>
      )}
    </Container>
  );
}
