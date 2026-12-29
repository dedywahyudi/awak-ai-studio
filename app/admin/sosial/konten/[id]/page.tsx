/* eslint-disable @next/next/no-img-element -- admin-only view of uploaded pictures */
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { Container } from '@/components/ui/Section';
import { retrySet } from '@/app/admin/sosial/konten/actions';
import { CarouselForm } from '@/components/admin/CarouselForm';
import { ActionButton } from '@/components/admin/fields';
import { SocialResults } from '@/components/admin/SocialResults';
import { TikTokForm } from '@/components/admin/TikTokForm';
import { formatWib } from '@/lib/admin';
import { aiConfigured } from '@/lib/claude';
import { STUCK_MS, tiktokState, tiktokStateLabel, type ContentSet, type TikTokItem } from '@/lib/content';
import { siteSources } from '@/lib/content-source';
import { ownerEmailConfigured } from '@/lib/email';
import { channelConfigured } from '@/lib/meta';
import { postImages, postState, postStateLabel, type SocialPost, type SocialResult } from '@/lib/social-posts';
import { requireAdmin } from '@/lib/supabase/auth';
import { getServiceClient } from '@/lib/supabase/server';

export const maxDuration = 60; // waits for the AI, or for Meta when retrying a post

export default async function ContentSetPage({ params }: { params: { id: string } }) {
  await requireAdmin();
  const db = getServiceClient();
  if (!db || !/^[0-9a-f-]{36}$/i.test(params.id)) notFound();
  const [{ data: setRow }, { data: postRow }, { data: itemRow }] = await Promise.all([
    db.from('content_sets').select('*').eq('id', params.id).maybeSingle(),
    db.from('social_posts').select('*').eq('set_id', params.id).maybeSingle(),
    db.from('tiktok_items').select('*').eq('set_id', params.id).maybeSingle(),
  ]);
  if (!setRow) notFound();
  const set = setRow as ContentSet;
  const post = postRow as SocialPost | null;
  const item = itemRow as TikTokItem | null;
  const { data: resultRows } = post ? await db.from('social_post_results').select('*').eq('post_id', post.id).order('created_at') : { data: [] };
  const results = (resultRows ?? []) as SocialResult[];
  const state = post && postState(post, results);
  const failed = set.status === 'failed' || (set.status === 'writing' && Date.now() - Date.parse(set.claimed_at) > STUCK_MS);
  const sources = `${set.topic}\n${set.note}\n${siteSources()}`;
  const aiReady = aiConfigured();
  const h2 = 'font-display text-xl font-bold text-strong';

  return (
    <Container className="flex max-w-6xl flex-col gap-6">
      <Link href="/admin/sosial" className="inline-flex min-h-11 items-center gap-1.5 self-start text-sm text-link hover:text-white">
        <ArrowLeft size={16} aria-hidden="true" /> Media sosial
      </Link>
      <h1 className="break-words font-display text-3xl font-extrabold tracking-[-0.03em] text-strong">{set.topic}</h1>
      {set.note && <p className="whitespace-pre-line break-words text-sm text-body">{set.note}</p>}

      {set.status !== 'ready' && (
        <div className="flex flex-col gap-3">
          <p className={failed ? 'text-danger' : 'text-body'}>
            {failed ? 'AI gagal menulis draf ini. Topik dan catatan tetap tersimpan.' : 'AI sedang menulis. Muat ulang halaman sebentar lagi.'}
          </p>
          {failed && <ActionButton action={retrySet.bind(null, set.id)}>Coba Lagi</ActionButton>}
        </div>
      )}
      {set.article_id && (
        <Link href={`/admin/posts/${set.article_id}`} className="inline-flex min-h-11 items-center self-start text-sm text-link hover:text-white">
          Buka draf artikel web
        </Link>
      )}

      <div className="grid items-start gap-8 lg:grid-cols-2">
        {post && state && (
          <section className="flex min-w-0 flex-col gap-4">
            <h2 className={h2}>Instagram dan Facebook</h2>
            <p className="text-sm text-body">
              {postStateLabel[state]}
              {post.scheduled_at && state !== 'draft' ? `, ${formatWib(post.scheduled_at)}` : ''}
              {state === 'missed' &&
                (results.length
                  ? '. Sebagian kanal tidak diposting karena belum terhubung.'
                  : '. Jadwalnya lewat lebih dari 24 jam. Pilih waktu baru.')}
            </p>
            {results.length ? (
              <>
                <SocialResults results={results} />
                <ul className="flex gap-3 overflow-x-auto">
                  {postImages(post).map((url, i) => (
                    <li key={url} className="shrink-0">
                      <img src={url} alt={`Slide ${i + 1}: ${post.slides?.[i]?.title ?? ''}`} className="w-48 rounded-[10px] border border-line" />
                    </li>
                  ))}
                </ul>
                <p className="whitespace-pre-line break-words text-body">{post.caption}</p>
              </>
            ) : (
              <CarouselForm
                post={post}
                setId={set.id}
                sources={sources}
                connected={{ instagram: channelConfigured('instagram'), facebook: channelConfigured('facebook') }}
                aiReady={aiReady}
              />
            )}
          </section>
        )}
        {item && (
          <section className="flex min-w-0 flex-col gap-4">
            <h2 className={h2}>TikTok</h2>
            <p className="text-sm text-body">
              {tiktokStateLabel[tiktokState(item)]}
              {!item.posted_at && item.planned_at ? `, ${formatWib(item.planned_at)}${item.reminded_at ? '. Email pengingat sudah dikirim.' : ''}` : ''}
            </p>
            <TikTokForm item={item} slides={post?.slides ?? []} sources={sources} aiReady={aiReady} emailReady={ownerEmailConfigured()} />
          </section>
        )}
      </div>
    </Container>
  );
}
