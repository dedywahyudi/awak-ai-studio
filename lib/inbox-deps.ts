import type { SupabaseClient } from '@supabase/supabase-js';
import { aiConfigured, askAssistant } from '@/lib/claude';
import { sendOwnerEmail } from '@/lib/email';
import type { InboxDeps } from '@/lib/inbox-runner';
import { buildKnowledgeBase } from '@/lib/knowledge';
import { sendWhatsAppText } from '@/lib/meta';
import { site } from '@/lib/site';

/** The real functions behind the inbox. Server only. */
export const inboxDeps = (db: SupabaseClient): InboxDeps => ({
  db,
  brand: site.name,
  knowledge: buildKnowledgeBase,
  allowedLinks: [site.url],
  aiReady: aiConfigured(),
  wait: (ms) => new Promise((r) => setTimeout(r, ms)),
  ask: askAssistant,
  send: sendWhatsAppText,
  notify: sendOwnerEmail,
});
