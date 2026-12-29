import { authFailureResponse, checkAutomationAuth } from '@/lib/automation-auth';
import { sendOwnerEmail } from '@/lib/email';
import { channelConfigured, publishToChannel } from '@/lib/meta';
import { site } from '@/lib/site';
import { runSocialPosts } from '@/lib/social-runner';
import { getServiceClient } from '@/lib/supabase/server';
import { runTikTokReminders } from '@/lib/tiktok-runner';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Called every 15 minutes by Supabase Cron. Publishes only posts approved in /admin/sosial, and emails TikTok reminders to the owner. */
export async function POST(request: Request) {
  const auth = checkAutomationAuth(request);
  if (auth !== 'ok') return authFailureResponse(auth);
  const db = getServiceClient();
  if (!db) return Response.json({ skipped: 'not-configured' });
  const [posts, reminders] = await Promise.allSettled([
    runSocialPosts({ db, configured: channelConfigured, publish: publishToChannel, notify: sendOwnerEmail }),
    runTikTokReminders({ db, siteUrl: site.url, notify: sendOwnerEmail }),
  ]);
  for (const r of [posts, reminders]) if (r.status === 'rejected') console.error('Social run failed:', r.reason instanceof Error ? r.reason.message : r.reason);
  const result = { ...(posts.status === 'fulfilled' ? posts.value : {}), ...(reminders.status === 'fulfilled' ? reminders.value : {}) };
  const failed = posts.status === 'rejected' || reminders.status === 'rejected';
  return Response.json(failed ? { ...result, error: 'Run failed' } : result, { status: failed ? 500 : 200 });
}
