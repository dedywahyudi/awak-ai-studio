/* eslint-disable @next/next/no-img-element -- admin-only preview of an uploaded image */
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { Container } from '@/components/ui/Section';
import { SocialForm } from '@/components/admin/SocialForm';
import { SocialResults } from '@/components/admin/SocialResults';
import { formatWib } from '@/lib/admin';
import { channelConfigured } from '@/lib/meta';
import { postState, postStateLabel, type SocialPost, type SocialResult } from '@/lib/social-posts';
import { requireAdmin } from '@/lib/supabase/auth';
import { getServiceClient } from '@/lib/supabase/server';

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
  if (post.set_id) redirect(`/admin/sosial/konten/${post.set_id}`);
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
          <SocialResults results={results} />
          {post.image_url && <img src={post.image_url} alt="Gambar posting" className="max-h-96 self-start rounded-[10px] border border-line" />}
          <p className="whitespace-pre-line text-body">{post.caption}</p>
        </>
      )}
    </Container>
  );
}
