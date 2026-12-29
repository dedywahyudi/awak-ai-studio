import { z } from 'zod';
import { MAX_LATE_MS, type SocialChannel } from './social-posts.ts';
import { postCategories } from './types.ts';

/** Pure rules for the content studio (/admin/sosial/konten). Used in the browser and on the server. */
export const parts = { instagram: 'Instagram', tiktok: 'TikTok', article: 'Artikel web' } as const;
export type Part = keyof typeof parts;
export interface Slide {
  title: string;
  body: string;
}
export interface ContentSet {
  id: string;
  created_at: string;
  topic: string;
  note: string;
  parts: Part[];
  status: 'writing' | 'ready' | 'failed';
  claimed_at: string;
  topic_id: string | null;
  article_id: string | null;
}
export interface TikTokItem {
  id: string;
  updated_at: string;
  set_id: string;
  script: string;
  caption: string;
  planned_at: string | null;
  reminded_at: string | null;
  posted_at: string | null;
  link: string | null;
}

export const MIN_SLIDES = 2;
export const MAX_SLIDES = 10;
export const MAX_TITLE = 80;
export const MAX_BODY = 240;
export const MAX_CAPTION = 2200;
export const MAX_SCRIPT = 4000;
/** A set still being written after this long was cut off and may be tried again. The same time is in claim_content_set. */
export const STUCK_MS = 3 * 60_000;

export const topicSchema = z.object({
  id: z.string().uuid(),
  topic: z.string().trim().min(3, 'Isi topiknya, minimal 3 huruf.').max(200, 'Topik maksimal 200 karakter.'),
  note: z.string().trim().max(2000, 'Catatan maksimal 2.000 karakter.'),
  parts: z.array(z.enum(['instagram', 'tiktok', 'article'])).min(1, 'Pilih minimal satu.').transform((p) => [...new Set(p)]),
  topicId: z.string().uuid().nullable().or(z.literal('').transform(() => null)),
});
export type TopicInput = z.infer<typeof topicSchema>;

/** Slides as saved in a draft: they may be unfinished, but never too long. */
export const slidesSchema = z
  .array(
    z.object({
      title: z.string().trim().max(MAX_TITLE, `Judul slide maksimal ${MAX_TITLE} karakter.`),
      body: z.string().trim().max(MAX_BODY, `Teks slide maksimal ${MAX_BODY} karakter.`),
    }),
  )
  .min(1, 'Buat minimal satu slide.')
  .max(MAX_SLIDES, `Maksimal ${MAX_SLIDES} slide.`);

// ------------------------------------------------------------ what the AI must answer
export const carouselDraftSchema = z.object({
  slides: z.array(z.object({ title: z.string().trim().min(1).max(MAX_TITLE), body: z.string().trim().min(1).max(MAX_BODY) })).min(5).max(7),
  caption: z.string().trim().min(1).max(MAX_CAPTION),
  hashtags: z.array(z.string()),
});
export const tiktokDraftSchema = z.object({ script: z.string().trim().min(1).max(MAX_SCRIPT), caption: z.string().trim().min(1).max(MAX_CAPTION) });
export const articleDraftSchema = z.object({
  title: z.string().trim().min(5).max(160),
  slug: z.string().trim().max(100).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  excerpt: z.string().trim().max(300),
  category: z.enum(postCategories),
  content: z.string().trim().min(50),
});
export const ideasSchema = z.object({ ideas: z.array(z.string().trim().min(3).max(200)).length(5) });

/** Adds up to 8 clean hashtags. They are left out when the caption has no room for them. */
export function withHashtags(caption: string, hashtags: string[]): string {
  const tags = [...new Set(hashtags.map((h) => h.replace(/[^\p{L}\d_]/gu, '')).filter(Boolean))].slice(0, 8);
  const full = `${caption}\n\n${tags.map((t) => `#${t}`).join(' ')}`;
  return tags.length && full.length <= MAX_CAPTION ? full : caption;
}

// ------------------------------------------------------------ checks before anything goes out
/** The AI marks what it could not verify with [PERLU DIVERIFIKASI: ...]. */
export const hasMark = (...texts: string[]) => texts.some((t) => /\[\s*perlu\s+diverifikasi/i.test(t));
export const MARK_ERROR = 'Masih ada tanda [PERLU DIVERIFIKASI]. Periksa, lalu ganti atau hapus bagian itu.';

const scale: Record<string, number> = {
  ribu: 1e3, ribuan: 1e3, rb: 1e3, juta: 1e6, jutaan: 1e6, jt: 1e6, miliar: 1e9, miliaran: 1e9, milyar: 1e9, milyaran: 1e9, miliyar: 1e9, triliun: 1e12, triliunan: 1e12, trilyun: 1e12,
};
const numberPattern =
  /(?<![\p{L}\d])(rp\.?[ \u00a0]*)?(\d(?:[\d.,]*\d)?)(?:[ \u00a0]*((?:rib|jut|mili?y?ar|trili?y?un)(?:u|a)?(?:an)?|rb|jt)(?!\p{L}))?(?:[ \u00a0]*(%|×|(?:persen|prosen|rupiah|kali|x)(?!\p{L})))?/giu;

/** Every number with its meaning, so "24 jam" does not support "24%". */
function numbers(text: string) {
  return [...text.matchAll(numberPattern)].map((m) => {
    const digits = m[2] ?? '';
    const plain = /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(digits)
      ? digits.replace(/\./g, '').replace(',', '.')
      : /^\d{1,3}(,\d{3})+$/.test(digits)
        ? digits.replace(/,/g, '')
        : digits.replace(',', '.');
    const value = Number(plain) * (scale[(m[3] ?? '').toLowerCase()] ?? 1);
    const unit = (m[4] ?? '').toLowerCase();
    const kind = m[1] || unit === 'rupiah' ? 'rp' : unit === '%' || unit === 'persen' || unit === 'prosen' ? '%' : unit ? 'x' : '';
    // A date or version such as 1.2.3 has no value: compare it as written.
    const amount = Number.isNaN(value) ? digits : Math.round(value * 1e6) / 1e6;
    // A note may say "50 ribu" and mean money, so large plain numbers support an amount in rupiah.
    return { text: m[0].trim(), key: `${kind}${amount}`, also: !kind && value >= 1000 ? `rp${amount}` : null };
  });
}

/** Numbers in the text that appear nowhere in the sources, as written, each once. Numbers written as words are not seen. */
export function unsupportedNumbers(text: string, sources: string): string[] {
  const known = new Set(numbers(sources).flatMap((n) => [n.key, n.also]));
  const found = new Map<string, string>();
  for (const n of numbers(text)) if (!known.has(n.key) && !found.has(n.key)) found.set(n.key, n.text);
  return [...found.values()];
}
export const slideText = (slides: Slide[]) => slides.map((s) => `${s.title}\n${s.body}`).join('\n');
export const numbersError = (list: string[], checked: string[]) =>
  list.length === checked.length && list.every((n) => checked.includes(n)) ? null : `Periksa angka ini dulu: ${list.join(', ')}.`;

export function timeError(time: Date | null, now = Date.now()): string | null {
  const t = time?.getTime() ?? NaN;
  if (Number.isNaN(t)) return 'Pilih tanggal dan jam.';
  return t < now - 60_000 ? 'Waktunya harus di masa depan.' : null;
}

export interface CarouselInput {
  slides: Slide[];
  caption: string;
  channels: SocialChannel[];
  imageCount: number;
  scheduledAt: Date | null;
  /** Everything the texts may be based on: topic, note and site content. */
  sources: string;
  /** The numbers the owner ticked as checked. */
  checked: string[];
}
export type CarouselErrors = Partial<Record<'slides' | 'caption' | 'channels' | 'images' | 'numbers' | 'scheduledAt', string>>;

/** What must be right before a carousel can be approved. */
export function carouselErrors(i: CarouselInput, now = Date.now()): CarouselErrors {
  const errors: CarouselErrors = {};
  const empty = i.slides.findIndex((s) => !s.title.trim());
  const long = i.slides.findIndex((s) => s.title.length > MAX_TITLE || s.body.length > MAX_BODY);
  if (i.slides.length < MIN_SLIDES || i.slides.length > MAX_SLIDES) errors.slides = `Carousel berisi ${MIN_SLIDES} sampai ${MAX_SLIDES} slide.`;
  else if (empty >= 0) errors.slides = `Judul slide ${empty + 1} masih kosong.`;
  else if (long >= 0) errors.slides = `Teks slide ${long + 1} terlalu panjang.`;
  else if (hasMark(slideText(i.slides))) errors.slides = MARK_ERROR;
  else if (i.imageCount !== i.slides.length) errors.images = 'Gambar slide belum lengkap. Coba lagi.';
  if (!i.caption.trim()) errors.caption = 'Isi caption.';
  else if (i.caption.length > MAX_CAPTION) errors.caption = 'Caption maksimal 2.200 karakter.';
  else if (hasMark(i.caption)) errors.caption = MARK_ERROR;
  if (!i.channels.length) errors.channels = 'Pilih minimal satu kanal.';
  const numbersProblem = numbersError(unsupportedNumbers(`${slideText(i.slides)}\n${i.caption}`, i.sources), i.checked);
  if (numbersProblem) errors.numbers = numbersProblem;
  const time = timeError(i.scheduledAt, now);
  if (time) errors.scheduledAt = time;
  return errors;
}

export function tiktokState(i: Pick<TikTokItem, 'planned_at' | 'posted_at' | 'reminded_at'>, now = Date.now()) {
  if (i.posted_at) return 'posted';
  if (!i.planned_at) return 'draft';
  return !i.reminded_at && now - Date.parse(i.planned_at) > MAX_LATE_MS ? 'missed' : 'planned';
}
export const tiktokStateLabel = { draft: 'Draf', planned: 'Dijadwalkan', missed: 'Terlewat', posted: 'Terposting' } as const;
