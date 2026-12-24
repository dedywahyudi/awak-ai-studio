import { authFailureResponse, checkAutomationAuth } from '@/lib/automation-auth';
import { sendOwnerEmail } from '@/lib/email';
import { channelConfigured, publishToChannel } from '@/lib/meta';
import { runSocialPosts } from '@/lib/social-runner';
import { getServiceClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Called every 15 minutes by Supabase Cron. Only posts approved in /admin/sosial are published. */
export async function POST(request: Request) {
  const auth = checkAutomationAuth(request);
  if (auth !== 'ok') return authFailureResponse(auth);
  const db = getServiceClient();
  if (!db) return Response.json({ skipped: 'not-configured' });
  try {
    return Response.json(
      await runSocialPosts({ db, configured: channelConfigured, publish: publishToChannel, notify: sendOwnerEmail }),
    );
  } catch (error) {
    console.error('Social run failed:', error instanceof Error ? error.message : error);
    return Response.json({ error: 'Run failed' }, { status: 500 });
  }
}
