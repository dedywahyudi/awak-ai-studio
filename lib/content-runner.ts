import type { SupabaseClient } from '@supabase/supabase-js';
import type { ZodError } from 'zod';
import {
  articleDraftSchema, carouselDraftSchema, carouselErrors, hasMark, ideasSchema, MARK_ERROR, MAX_CAPTION, MAX_SCRIPT, numbersError, slidesSchema,
  timeError, tiktokDraftSchema, topicSchema, unsupportedNumbers, withHashtags, type ContentSet, type Slide, type TikTokItem,
} from './content.ts';
import { articlePrompt, draftPrompt, ideasPrompt, rewritePrompt, topicMessage, type DraftPart } from './content-prompt.ts';
import type { askJson } from './claude.ts';
import { missingMigration } from './inbox-runner.ts';
import { channelIds, isJpeg, MAX_IMAGE_BYTES, type SocialChannel, type SocialPost } from './social-posts.ts';

/** Work behind /admin/sosial/konten. The AI only ever writes drafts; approving is a separate press by the owner. */
export interface ContentDeps {
  db: SupabaseClient;
  now?: () => Date;
  brand: string;
  /** Everything on the site the AI may use. */
  sources: () => string;
  aiReady: boolean;
  /** Whether a reminder can reach the owner. */
  emailReady: boolean;
  ask: typeof askJson;
  upload: (jpeg: Uint8Array) => Promise<string>;
}
export interface StudioResult {
  ok: boolean;
  message: string;
  errors?: Record<string, string | undefined>;
  /** updated_at after saving: the next save sends it back, so an edit made elsewhere is never overwritten. */
  seen?: string;
  /** The new text after a rewrite. */
  text?: { slides?: Slide[]; script?: string; caption: string };
  /** The set exists now, also when writing failed. */
  created?: boolean;
}

export const NO_AI = 'ANTHROPIC_API_KEY belum diisi, jadi AI belum bisa menulis. Posting tetap bisa dibuat sendiri.';
export const NO_MIGRATION = 'Jalankan migrasi 0010_content_studio.sql di Supabase dulu, lalu coba lagi.';
const CHECK = 'Periksa kolom yang ditandai.';
const CHANGED = 'Isinya sudah berubah di tempat lain. Salin tulisan Anda bila perlu, lalu muat ulang halaman.';
const POSTED = 'Sudah diproses atau diposting, jadi tidak bisa diubah lagi.';
const AI_FAILED = 'AI gagal menulis. Topik dan catatan tersimpan, silakan coba lagi.';
const LIMITS = { maxTokens: 8000, timeoutMs: 50_000 }; // the page has 60 seconds

const clock = (deps: ContentDeps) => deps.now?.() ?? new Date();
const refuse = (message: string, errors?: StudioResult['errors']): StudioResult => ({ ok: false, message, ...(errors ? { errors } : {}) });
const dbError = (e: { code?: string }) => refuse(missingMigration(e) || e.code === 'PGRST202' ? NO_MIGRATION : 'Gagal menyimpan. Coba lagi.');
const issues = (error: ZodError) => Object.fromEntries([...error.issues].reverse().map((i) => [String(i.path[0] ?? ''), i.message]));
const fromWib = (value: string) => (value ? new Date(`${value}:00+07:00`) : null);
const isoOrNull = (d: Date | null) => (d && !Number.isNaN(d.getTime()) ? d.toISOString() : null);
/** Our own messages say what went wrong ("Claude answered 401"). Any other message could hold part of the text. */
const logAi = (e: unknown) =>
  console.error('Content AI failed:', !(e instanceof Error) ? 'unknown' : /^Claude (answered|stopped)/.test(e.message) ? e.message : e.name);

const parseCarousel = (v: unknown) => {
  const d = carouselDraftSchema.parse(v);
  return { slides: d.slides, caption: withHashtags(d.caption, d.hashtags) };
};

/** Writes a set once. raw.id comes from the page, so a second press finds the first one's claim and asks nothing. */
export async function writeSet(deps: ContentDeps, raw: unknown): Promise<StudioResult> {
  const parsed = topicSchema.safeParse(raw);
  if (!parsed.success) return refuse(CHECK, issues(parsed.error));
  if (!deps.aiReady) return refuse(NO_AI);
  const i = parsed.data;
  const { data, error } = await deps.db.rpc('claim_content_set', { p_id: i.id, p_topic: i.topic, p_note: i.note, p_parts: i.parts, p_topic_id: i.topicId });
  if (error) return dbError(error);
  const claim = data as { claimed: boolean; claimed_at: string };
  if (!claim.claimed) return { ok: true, created: true, message: 'Draf ini sudah ditulis atau sedang ditulis.' };

  try {
    const sources = deps.sources();
    const messages = [{ role: 'user' as const, content: topicMessage(i.topic, i.note) }];
    const short = i.parts.filter((p): p is DraftPart => p !== 'article');
    // The article is a request of its own: together they would not fit in the time a page has.
    const [drafts, article] = await Promise.all([
      short.length
        ? deps.ask({
            ...draftPrompt(deps.brand, sources, short), messages, ...LIMITS,
            parse: (v) => {
              const d = v as Partial<Record<DraftPart, unknown>>;
              return { instagram: short.includes('instagram') ? parseCarousel(d.instagram) : null, tiktok: short.includes('tiktok') ? tiktokDraftSchema.parse(d.tiktok) : null };
            },
          })
        : null,
      i.parts.includes('article') ? deps.ask({ ...articlePrompt(deps.brand, sources), messages, ...LIMITS, parse: (v) => articleDraftSchema.parse(v) }) : null,
    ]);
    const saved = await deps.db.rpc('finish_content_set', {
      p_id: i.id, p_claimed_at: claim.claimed_at, p_social: drafts?.instagram ?? null, p_tiktok: drafts?.tiktok ?? null, p_article: article,
    });
    if (saved.error) throw new Error('save');
    return { ok: true, created: true, message: 'Draf siap diperiksa.' };
  } catch (e) {
    logAi(e);
    await deps.db.from('content_sets').update({ status: 'failed' }).eq('id', i.id).eq('claimed_at', claim.claimed_at).eq('status', 'writing').select('id');
    return { ok: false, created: true, message: AI_FAILED };
  }
}

const carouselResult = (data: unknown, ok: string): StudioResult => {
  const r = data as { result: 'ok' | 'posted' | 'changed'; updated_at?: string };
  return r.result === 'ok' ? { ok: true, message: ok, seen: r.updated_at } : refuse(r.result === 'posted' ? POSTED : CHANGED);
};

/** Replaces one part with a new version. Refused when the text changed after the owner pressed the button. */
export async function rewritePart(deps: ContentDeps, i: { setId: string; part: DraftPart; instruction: string; seen: string }): Promise<StudioResult> {
  if (!deps.aiReady) return refuse(NO_AI);
  const { db } = deps;
  const instagram = i.part === 'instagram';
  const [set, row] = await Promise.all([
    db.from('content_sets').select('*').eq('id', i.setId).maybeSingle(),
    db.from(instagram ? 'social_posts' : 'tiktok_items').select('*').eq('set_id', i.setId).maybeSingle(),
  ]);
  if (set.error || row.error) return dbError(set.error ?? row.error ?? {});
  if (!set.data || !row.data) return refuse('Konten tidak ditemukan.');
  if (row.data.updated_at !== i.seen) return refuse(CHANGED);
  const results = instagram ? await db.from('social_post_results').select('id').eq('post_id', row.data.id) : null;
  if (results?.error) return dbError(results.error);
  if (instagram ? results?.data?.length : row.data.posted_at) return refuse(POSTED);

  const { topic, note } = set.data as ContentSet;
  const post = row.data as SocialPost & TikTokItem;
  const now = instagram ? { slides: post.slides, caption: post.caption } : { script: post.script, caption: post.caption };
  const content = `${topicMessage(topic, note)}\n\nDRAF SEKARANG: ${JSON.stringify(now)}\n\nARAHAN: ${i.instruction.trim().slice(0, 500) || '(tidak ada)'}`;
  const request = { ...rewritePrompt(deps.brand, deps.sources(), i.part), messages: [{ role: 'user' as const, content }], ...LIMITS };
  try {
    if (instagram) {
      const d = await deps.ask({ ...request, parse: parseCarousel });
      const { data, error } = await db.rpc('save_carousel', {
        p_id: post.id, p_seen: i.seen, p_caption: d.caption, p_slides: d.slides, p_image_urls: [], p_channels: post.channels, p_status: 'draft', p_scheduled_at: post.scheduled_at,
      });
      if (error) return dbError(error);
      const saved = carouselResult(data, 'Ditulis ulang.');
      return saved.ok ? { ...saved, text: d } : saved;
    }
    const d = await deps.ask({ ...request, parse: (v) => tiktokDraftSchema.parse(v) });
    const saved = await updateTikTok(deps, post.id, i.seen, { ...d, planned_at: null, reminded_at: null }, 'Ditulis ulang.');
    return saved.ok ? { ...saved, text: d } : saved;
  } catch (e) {
    logAi(e);
    return refuse('AI gagal menulis. Teks sekarang tidak berubah. Coba lagi.');
  }
}

export interface CarouselEdit {
  postId: string;
  seen: string;
  slides: Slide[];
  caption: string;
  channels: string[];
  scheduledAt: string;
  checked: string[];
  /** true: approve and schedule with these pictures. false: save as a draft without pictures. */
  approve: boolean;
  images: Uint8Array[];
}
export async function saveCarousel(deps: ContentDeps, i: CarouselEdit): Promise<StudioResult> {
  const { db } = deps;
  const slides = slidesSchema.safeParse(i.slides);
  if (!slides.success) return refuse(CHECK, { slides: slides.error.issues[0]?.message ?? 'Slide tidak valid.' });
  const caption = i.caption.trim();
  if (caption.length > MAX_CAPTION) return refuse(CHECK, { caption: 'Caption maksimal 2.200 karakter.' });
  if (i.channels.some((c) => !channelIds.includes(c as SocialChannel))) return refuse(CHECK, { channels: 'Kanal tidak dikenal.' });
  const channels = i.channels as SocialChannel[];
  const time = fromWib(i.scheduledAt);

  let urls: string[] = [];
  if (i.approve) {
    const post = await db.from('social_posts').select('set_id').eq('id', i.postId).maybeSingle();
    if (post.error) return dbError(post.error);
    const set = await db.from('content_sets').select('*').eq('id', post.data?.set_id ?? '').maybeSingle();
    if (set.error) return dbError(set.error);
    if (!set.data) return refuse('Konten tidak ditemukan.');
    const sources = `${set.data.topic}\n${set.data.note}\n${deps.sources()}`;
    const errors = carouselErrors({ slides: slides.data, caption, channels, imageCount: i.images.length, scheduledAt: time, sources, checked: i.checked }, clock(deps).getTime());
    if (!errors.images && i.images.some((b) => !isJpeg(b))) errors.images = 'Gambar slide harus JPEG. Coba lagi.';
    if (i.images.reduce((sum, b) => sum + b.length, 0) > MAX_IMAGE_BYTES) errors.images = 'Gambar slide terlalu besar.';
    if (Object.keys(errors).length) return refuse(CHECK, { ...errors });
    try {
      urls = await Promise.all(i.images.map(deps.upload));
    } catch {
      return refuse('Gambar gagal diunggah. Coba lagi.');
    }
  }
  const { data, error } = await db.rpc('save_carousel', {
    p_id: i.postId, p_seen: i.seen, p_caption: caption, p_slides: slides.data, p_image_urls: urls, p_channels: channels,
    p_status: i.approve ? 'scheduled' : 'draft', p_scheduled_at: isoOrNull(time),
  });
  if (error) return dbError(error);
  return carouselResult(data, i.approve ? 'Disetujui. Akan diposting otomatis pada waktunya.' : 'Draf disimpan. Belum dijadwalkan.');
}

async function updateTikTok(deps: ContentDeps, id: string, seen: string, row: Partial<TikTokItem>, message: string): Promise<StudioResult> {
  const { data, error } = await deps.db.from('tiktok_items').update(row).eq('id', id).eq('updated_at', seen).is('posted_at', null).select('updated_at');
  if (error) return dbError(error);
  return data.length ? { ok: true, message, seen: data[0]?.updated_at } : refuse(CHANGED);
}

export interface TikTokEdit {
  id: string;
  seen: string;
  script: string;
  caption: string;
  plannedAt: string;
  checked: string[];
  /** true: remind the owner at plannedAt. false: save as a draft without a reminder. */
  plan: boolean;
}
export async function saveTikTok(deps: ContentDeps, i: TikTokEdit): Promise<StudioResult> {
  const { db } = deps;
  const script = i.script.trim();
  const caption = i.caption.trim();
  const errors: Record<string, string> = {};
  if (script.length > MAX_SCRIPT) errors.script = 'Naskah maksimal 4.000 karakter.';
  if (caption.length > MAX_CAPTION) errors.caption = 'Caption maksimal 2.200 karakter.';
  if (Object.keys(errors).length) return refuse(CHECK, errors);
  if (!i.plan) return updateTikTok(deps, i.id, i.seen, { script, caption, planned_at: null, reminded_at: null }, 'Draf disimpan. Belum ada pengingat.');

  const item = await db.from('tiktok_items').select('*').eq('id', i.id).maybeSingle();
  if (item.error) return dbError(item.error);
  if (!item.data) return refuse('Konten tidak ditemukan.');
  const old = item.data as TikTokItem;
  if (old.posted_at) return refuse(POSTED);
  const set = await db.from('content_sets').select('*').eq('id', old.set_id).maybeSingle();
  if (set.error) return dbError(set.error);
  const time = fromWib(i.plannedAt);
  const same = Boolean(old.planned_at) && time?.getTime() === Date.parse(old.planned_at ?? '');
  if (!script) errors.script = 'Isi naskahnya.';
  else if (hasMark(script)) errors.script = MARK_ERROR;
  if (hasMark(caption)) errors.caption = MARK_ERROR;
  const wrongTime = same ? null : timeError(time, clock(deps).getTime());
  if (wrongTime) errors.plannedAt = wrongTime;
  const sources = `${set.data?.topic}\n${set.data?.note}\n${deps.sources()}`;
  const wrongNumbers = numbersError(unsupportedNumbers(`${script}\n${caption}`, sources), i.checked);
  if (wrongNumbers) errors.numbers = wrongNumbers;
  if (Object.keys(errors).length) return refuse(CHECK, errors);
  return updateTikTok(deps, i.id, i.seen, { script, caption, ...(same ? {} : { planned_at: isoOrNull(time), reminded_at: null }) },
    deps.emailReady ? 'Dijadwalkan. Anda mendapat email pengingat pada waktunya.' : 'Dijadwalkan, tetapi email belum terhubung, jadi tidak ada pengingat.');
}

function isTikTokLink(link: string): boolean {
  try {
    const url = new URL(link);
    return url.protocol === 'https:' && /(^|\.)tiktok\.com$/.test(url.hostname);
  } catch {
    return false;
  }
}

/** Only the owner knows whether it was posted. */
export async function setTikTokPosted(deps: ContentDeps, id: string, seen: string, posted: boolean, link: string): Promise<StudioResult> {
  const url = link.trim();
  if (url && !isTikTokLink(url)) return refuse('Link harus alamat https di tiktok.com.');
  const { data, error } = await deps.db
    .from('tiktok_items')
    .update({ posted_at: posted ? clock(deps).toISOString() : null, link: posted && url ? url : null })
    .eq('id', id)
    .eq('updated_at', seen)
    .select('updated_at');
  if (error) return dbError(error);
  return data.length ? { ok: true, message: posted ? 'Ditandai terposting.' : 'Tanda dibatalkan.', seen: data[0]?.updated_at } : refuse(CHANGED);
}

export async function suggestIdeas(deps: ContentDeps): Promise<{ ok: boolean; message: string; ideas: string[] }> {
  if (!deps.aiReady) return { ok: false, message: NO_AI, ideas: [] };
  const [saved, used] = await Promise.all([
    deps.db.from('content_topics').select('topic').order('created_at', { ascending: false }).limit(50),
    deps.db.from('content_sets').select('topic').order('created_at', { ascending: false }).limit(50),
  ]);
  const known = [...(saved.data ?? []), ...(used.data ?? [])].map((t) => `- ${t.topic}`);
  try {
    const { ideas } = await deps.ask({
      ...ideasPrompt(deps.brand, deps.sources()), ...LIMITS,
      messages: [{ role: 'user', content: `Topik yang sudah ada:\n${known.join('\n') || '(belum ada)'}` }],
      parse: (v) => ideasSchema.parse(v),
    });
    return { ok: true, message: '', ideas };
  } catch (e) {
    logAi(e);
    return { ok: false, message: 'AI gagal membuat ide. Coba lagi.', ideas: [] };
  }
}
