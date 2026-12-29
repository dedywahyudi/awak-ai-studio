import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { aiConfigured, askJson } from '@/lib/claude';
import type { ContentDeps } from '@/lib/content-runner';
import { ownerEmailConfigured } from '@/lib/email';
import { siteSources } from '@/lib/content-source';
import { site } from '@/lib/site';

/** The real functions behind the content studio. Server only. */
export const contentDeps = (db: SupabaseClient): ContentDeps => ({
  db,
  brand: site.name,
  sources: siteSources,
  aiReady: aiConfigured(),
  emailReady: ownerEmailConfigured(),
  ask: askJson,
  // Public bucket: Instagram and Facebook fetch the pictures by address.
  upload: async (jpeg) => {
    const path = `${randomUUID()}.jpg`;
    const { error } = await db.storage.from('social').upload(path, jpeg, { contentType: 'image/jpeg', cacheControl: '31536000' });
    if (error) throw new Error(error.message);
    return db.storage.from('social').getPublicUrl(path).data.publicUrl;
  },
});
