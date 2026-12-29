'use server';

import { randomUUID } from 'node:crypto';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/components/admin/fields';
import { fromWibInput } from '@/lib/admin';
import { sendOwnerEmail } from '@/lib/email';
import { channelConfigured, publishToChannel } from '@/lib/meta';
import { approvalErrors, isJpeg, MAX_IMAGE_BYTES, socialSchema, type SocialPost } from '@/lib/social-posts';
import { retrySocialPost } from '@/lib/social-runner';
import { requireAdmin } from '@/lib/supabase/auth';
import { getServiceClient } from '@/lib/supabase/server';

const refresh = () => revalidatePath('/admin/sosial', 'layout');

/** Save a draft, approve and schedule, or move back to draft. Approving here is the human step before posting. */
export async function saveSocialPost(id: string | null, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireAdmin();
  const db = getServiceClient();
  if (!db) return { ok: false, message: 'Supabase belum dikonfigurasi.' };

  let existing: SocialPost | null = null;
  if (id) {
    const [{ data }, { data: results }] = await Promise.all([
      db.from('social_posts').select('*').eq('id', id).maybeSingle(),
      db.from('social_post_results').select('id').eq('post_id', id),
    ]);
    existing = data as SocialPost | null;
    if (!existing) return { ok: false, message: 'Posting tidak ditemukan.' };
    if (results?.length) return { ok: false, message: 'Posting ini sudah diproses dan tidak bisa diubah.' };
    if (existing.slides) return { ok: false, message: 'Carousel diubah di halaman kontennya.' };
  }

  const parsed = socialSchema.safeParse({
    caption: String(formData.get('caption') ?? ''),
    channels: formData.getAll('channels').map(String),
    scheduledAt: String(formData.get('scheduledAt') ?? ''),
  });
  if (!parsed.success) {
    return { ok: false, message: 'Periksa kolom yang ditandai.', errors: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])) };
  }
  const input = parsed.data;
  const file = formData.get('image');
  const upload = file instanceof File && file.size > 0 ? file : null;
  const keepImage = formData.get('removeImage') !== '1';
  const scheduledAt = fromWibInput(input.scheduledAt);
  const validTime = scheduledAt && !Number.isNaN(scheduledAt.getTime()) ? scheduledAt : null;

  const intent = formData.get('intent');
  const status = intent === 'schedule' ? 'scheduled' : intent === 'draft' ? 'draft' : existing?.status ?? 'draft';
  if (status === 'scheduled') {
    const errors = approvalErrors({ caption: input.caption, channels: input.channels, hasImage: Boolean(upload || (keepImage && existing?.image_url)), scheduledAt: validTime });
    if (Object.keys(errors).length) return { ok: false, message: 'Periksa kolom yang ditandai.', errors };
  }

  let imageUrl = keepImage ? existing?.image_url ?? null : null;
  if (upload) {
    if (upload.size > MAX_IMAGE_BYTES) return { ok: false, message: 'Gambar terlalu besar.', errors: { image: 'Maksimal 3,5 MB.' } };
    const bytes = new Uint8Array(await upload.arrayBuffer());
    if (!isJpeg(bytes)) return { ok: false, message: 'Gambar harus JPEG.', errors: { image: 'Pilih ulang gambarnya.' } };
    const path = `${randomUUID()}.jpg`;
    const { error } = await db.storage.from('social').upload(path, bytes, { contentType: 'image/jpeg', cacheControl: '31536000' });
    if (error) return { ok: false, message: 'Gambar gagal diunggah. Coba lagi.' };
    imageUrl = db.storage.from('social').getPublicUrl(path).data.publicUrl;
  }

  const row = { caption: input.caption, channels: input.channels, image_url: imageUrl, status, scheduled_at: validTime?.toISOString() ?? null };
  const { data, error } = await (id ? db.from('social_posts').update(row).eq('id', id) : db.from('social_posts').insert(row)).select('id').single();
  if (error) return { ok: false, message: 'Gagal menyimpan. Coba lagi.' };
  refresh();
  if (!id) redirect(`/admin/sosial/${data.id}`);
  return { ok: true, message: status === 'scheduled' ? 'Disetujui. Akan diposting otomatis pada waktunya.' : 'Draf disimpan.' };
}

export async function retryChannel(resultId: string): Promise<ActionResult> {
  await requireAdmin();
  const db = getServiceClient();
  if (!db) return { ok: false, message: 'Supabase belum dikonfigurasi.' };
  try {
    const result = await retrySocialPost({ db, configured: channelConfigured, publish: publishToChannel, notify: sendOwnerEmail }, resultId);
    refresh();
    return result;
  } catch {
    return { ok: false, message: 'Gagal memproses. Muat ulang halaman untuk melihat statusnya.' };
  }
}
