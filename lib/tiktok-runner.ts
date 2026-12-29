import type { SupabaseClient } from '@supabase/supabase-js';
import type { TikTokItem } from './content.ts';
import { missingMigration } from './inbox-runner.ts';
import { MAX_LATE_MS } from './social-posts.ts';

/** TikTok is posted by hand: this only emails the owner at the planned time, once per planned time. */
export interface ReminderDeps {
  db: SupabaseClient;
  now?: Date;
  siteUrl: string;
  notify: (subject: string, text: string, key: string) => Promise<boolean>;
}

export async function runTikTokReminders({ db, now = new Date(), siteUrl, notify }: ReminderDeps): Promise<{ reminded: number }> {
  const { data, error } = await db
    .from('tiktok_items')
    .select('*')
    .is('posted_at', null)
    .is('reminded_at', null)
    .lte('planned_at', now.toISOString())
    .gte('planned_at', new Date(now.getTime() - MAX_LATE_MS).toISOString())
    .order('planned_at')
    .limit(10);
  if (error && missingMigration(error)) return { reminded: 0 };
  if (error) throw new Error(error.message);

  let reminded = 0;
  for (const item of data as TikTokItem[]) {
    // Claiming with the planned time keeps a second run, or a time changed a moment ago, from sending an old reminder.
    const claim = await db
      .from('tiktok_items')
      .update({ reminded_at: now.toISOString() })
      .eq('id', item.id)
      .eq('planned_at', item.planned_at)
      .is('reminded_at', null)
      .is('posted_at', null)
      .select('id');
    if (claim.error) throw new Error(claim.error.message);
    if (!claim.data.length) continue;
    const text = `Waktunya posting ke TikTok.\n\nBuka naskah, caption dan gambarnya di:\n${siteUrl}/admin/sosial/konten/${item.set_id}\n\nSetelah diposting, tekan "Tandai Terposting" di halaman itu.`;
    if (await notify('Waktunya posting ke TikTok', text, `tiktok-${item.id}-${Date.parse(item.planned_at ?? '')}`)) reminded += 1;
    else await db.from('tiktok_items').update({ reminded_at: null }).eq('id', item.id).eq('planned_at', item.planned_at).select('id'); // the next run tries again
  }
  return { reminded };
}
