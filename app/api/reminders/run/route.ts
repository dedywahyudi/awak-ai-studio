import { authFailureResponse, checkAutomationAuth } from '@/lib/automation-auth';
import { runReminders } from '@/lib/billing-runner';
import { sendOwnerEmail } from '@/lib/email';
import { sweepInbox } from '@/lib/inbox-runner';
import { sendWhatsAppTemplate, whatsappConfigured } from '@/lib/meta';
import { site } from '@/lib/site';
import { getServiceClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Called every 15 minutes by Supabase Cron. Returns counts only, never client data. */
export async function POST(request: Request) {
  const auth = checkAutomationAuth(request);
  if (auth !== 'ok') return authFailureResponse(auth);
  const db = getServiceClient();
  if (db) {
    // Inbox clean-up shares this schedule. It must never stop the reminders.
    try {
      await sweepInbox({ db, notify: sendOwnerEmail });
    } catch (error) {
      console.error('Inbox sweep failed:', error instanceof Error ? error.message : error);
    }
  }
  if (!db || !whatsappConfigured()) return Response.json({ skipped: 'not-configured' });
  try {
    return Response.json(await runReminders({ db, brand: site.name, send: sendWhatsAppTemplate, notify: sendOwnerEmail }));
  } catch (error) {
    console.error('Reminder run failed:', error instanceof Error ? error.message : error);
    return Response.json({ error: 'Run failed' }, { status: 500 });
  }
}
