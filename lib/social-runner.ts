import type { SupabaseClient } from '@supabase/supabase-js';
import { channels, MAX_LATE_MS, postImages, type SocialChannel, type SocialPost, type SocialResult } from './social-posts.ts';

/** Publishes approved social posts that are due. Each channel is claimed with a unique row first, so nothing posts twice. */
export interface SocialDeps {
  db: SupabaseClient;
  now?: Date;
  configured: (channel: SocialChannel) => boolean;
  publish: (channel: SocialChannel, caption: string, images: string[]) => Promise<string>;
  notify: (subject: string, text: string) => Promise<boolean>;
}

const STALE_MS = 10 * 60_000;
const BUDGET_MS = 20_000; // one Instagram post can take about 25 s more
const CAROUSEL_BUDGET_MS = 10_000; // a carousel can take 45 s more: 25 to prepare, 20 for the last request
export const UNCERTAIN_POST = 'Status posting tidak pasti. Periksa akun Anda sebelum mencoba lagi.';

const must = <T>({ data, error }: { data: T; error: { message: string } | null }): T => {
  if (error) throw new Error(error.message);
  return data;
};

async function publishOne(deps: SocialDeps, resultId: string, post: SocialPost, channel: SocialChannel) {
  let row: { status: string; external_id?: string; error: string | null };
  try {
    row = { status: 'posted', external_id: await deps.publish(channel, post.caption, postImages(post)), error: null };
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Gagal posting.';
    row = { status: 'failed', error: ((e as { uncertain?: boolean })?.uncertain ? `${message} ${UNCERTAIN_POST}` : message).slice(0, 500) };
  }
  must(await deps.db.from('social_post_results').update(row).eq('id', resultId).select('id'));
  return row;
}

export async function runSocialPosts(deps: SocialDeps) {
  const { db } = deps;
  const now = deps.now ?? new Date();
  const started = Date.now();
  const result = { posted: 0, failed: 0 };
  const problems: string[] = [];

  const stale = must(
    await db
      .from('social_post_results')
      .update({ status: 'failed', error: UNCERTAIN_POST })
      .eq('status', 'publishing')
      .lt('updated_at', new Date(now.getTime() - STALE_MS).toISOString())
      .select('id'),
  ) as unknown[];
  if (stale.length) problems.push(`${stale.length} posting berstatus tidak pasti.`);

  const posts = must(
    await db
      .from('social_posts')
      .select('*')
      .eq('status', 'scheduled')
      .lte('scheduled_at', now.toISOString())
      .gte('scheduled_at', new Date(now.getTime() - MAX_LATE_MS).toISOString())
      .order('scheduled_at'),
  ) as SocialPost[];

  outer: for (const post of posts) {
    for (const channel of post.channels) {
      const elapsed = Date.now() - started;
      if (elapsed > BUDGET_MS) break outer; // the next run continues
      if (elapsed > CAROUSEL_BUDGET_MS && postImages(post).length > 1) continue;
      if (!deps.configured(channel)) continue; // stays scheduled; the admin page shows what is missing
      const claim = await db.from('social_post_results').insert({ post_id: post.id, channel }).select('id').single();
      if (claim.error?.code === '23505') continue;
      const claimId = (must(claim) as { id: string }).id;
      // Post only what was approved: an edit made since this run read the post wins. Later carousel edits are refused, because the row now exists.
      const current = must(await db.from('social_posts').select('*').eq('id', post.id).maybeSingle()) as SocialPost | null;
      if (current?.status !== 'scheduled' || current.updated_at !== post.updated_at) {
        must(await db.from('social_post_results').delete().eq('id', claimId).select('id'));
        continue outer;
      }
      const row = await publishOne(deps, claimId, post, channel);
      if (row.status === 'posted') result.posted += 1;
      else {
        result.failed += 1;
        problems.push(`${channels[channel]}: ${row.error}`);
      }
    }
  }
  if (problems.length) await deps.notify('Posting media sosial gagal', `${problems.join('\n')}\n\nBuka /admin/sosial untuk memeriksa.`);
  return result;
}

/** Manual retry of one failed channel from the admin. */
export async function retrySocialPost(deps: SocialDeps, resultId: string): Promise<{ ok: boolean; message: string }> {
  const { db } = deps;
  const found = must(await db.from('social_post_results').select('*').eq('id', resultId).maybeSingle()) as SocialResult | null;
  if (!found) return { ok: false, message: 'Posting tidak ditemukan.' };
  if (!deps.configured(found.channel)) return { ok: false, message: `${channels[found.channel]} belum terhubung.` };
  const post = must(await db.from('social_posts').select('*').eq('id', found.post_id).single()) as SocialPost;
  const claimed = must(
    await db.from('social_post_results').update({ status: 'publishing', error: null }).eq('id', resultId).eq('status', 'failed').select('id'),
  ) as unknown[];
  if (!claimed.length) return { ok: false, message: 'Posting ini sudah diproses.' };
  const row = await publishOne(deps, resultId, post, found.channel);
  return row.status === 'posted' ? { ok: true, message: 'Berhasil diposting.' } : { ok: false, message: row.error ?? 'Gagal posting.' };
}
