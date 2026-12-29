import { z } from 'zod';
import type { Slide } from './content.ts';

/** Pure rules for social posts written in /admin/sosial. */
export const channels = { instagram: 'Instagram', facebook: 'Facebook Page' } as const;
export type SocialChannel = keyof typeof channels;
export const channelIds = Object.keys(channels) as SocialChannel[];

export interface SocialPost {
  id: string;
  caption: string;
  image_url: string | null;
  channels: SocialChannel[];
  status: 'draft' | 'scheduled';
  scheduled_at: string | null;
  updated_at: string;
  /** Carousels from the content studio (migration 0010). Posts made by hand have none of these. */
  set_id?: string | null;
  slides?: Slide[] | null;
  image_urls?: string[];
}
/** The pictures to post, in order. */
export const postImages = (post: Pick<SocialPost, 'image_url' | 'image_urls'>): string[] =>
  post.image_urls?.length ? post.image_urls : post.image_url ? [post.image_url] : [];

export interface SocialResult {
  id: string;
  post_id: string;
  channel: SocialChannel;
  status: 'publishing' | 'posted' | 'failed';
  external_id: string | null;
  error: string | null;
}

/** A post that could not go out within a day is not posted late; the owner reschedules it. */
export const MAX_LATE_MS = 24 * 3_600_000;

export type PostState = 'draft' | 'scheduled' | 'missed' | 'publishing' | 'posted' | 'failed';
export const postStateLabel: Record<PostState, string> = {
  draft: 'Draf',
  scheduled: 'Terjadwal',
  missed: 'Terlewat',
  publishing: 'Diproses',
  posted: 'Terposting',
  failed: 'Gagal',
};

export function postState(post: Pick<SocialPost, 'status' | 'scheduled_at' | 'channels'>, results: Pick<SocialResult, 'status'>[], now = Date.now()): PostState {
  if (post.status === 'draft') return 'draft';
  if (results.some((r) => r.status === 'failed')) return 'failed';
  if (results.some((r) => r.status === 'publishing')) return 'publishing';
  if (results.length >= post.channels.length) return 'posted';
  return post.scheduled_at && now - Date.parse(post.scheduled_at) > MAX_LATE_MS ? 'missed' : 'scheduled';
}

export const socialSchema = z.object({
  caption: z.string().trim().max(2200, 'Caption maksimal 2.200 karakter.'),
  channels: z.array(z.enum(['instagram', 'facebook'])),
  scheduledAt: z.string().trim(),
});
export type SocialErrors = Partial<Record<'caption' | 'channels' | 'image' | 'scheduledAt', string>>;

/** What must be filled in before a post can be approved. */
export function approvalErrors(input: { caption: string; channels: SocialChannel[]; hasImage: boolean; scheduledAt: Date | null }, now = Date.now()): SocialErrors {
  const errors: SocialErrors = {};
  if (!input.channels.length) errors.channels = 'Pilih minimal satu kanal.';
  if (input.channels.includes('instagram') && !input.hasImage) errors.image = 'Instagram membutuhkan gambar.';
  if (!input.caption && !input.hasImage) errors.caption = 'Isi caption atau tambahkan gambar.';
  const time = input.scheduledAt?.getTime() ?? NaN;
  if (Number.isNaN(time)) errors.scheduledAt = 'Pilih tanggal dan jam posting.';
  else if (time < now - 60_000) errors.scheduledAt = 'Waktu posting harus di masa depan.';
  return errors;
}

export const MAX_IMAGE_BYTES = 3_500_000;
export const isJpeg = (bytes: Uint8Array) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
