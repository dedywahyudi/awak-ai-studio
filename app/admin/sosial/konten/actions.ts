'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { contentDeps } from '@/lib/content-deps';
import {
  rewritePart, saveCarousel, saveTikTok, setTikTokPosted, suggestIdeas, writeSet, type CarouselEdit, type StudioResult, type TikTokEdit,
} from '@/lib/content-runner';
import type { ContentSet, Part } from '@/lib/content';
import { requireAdmin } from '@/lib/supabase/auth';
import { getServiceClient } from '@/lib/supabase/server';

const refresh = () => revalidatePath('/admin/sosial', 'layout');
const NO_DB: StudioResult = { ok: false, message: 'Supabase belum dikonfigurasi.' };

async function deps() {
  await requireAdmin();
  const db = getServiceClient();
  return db ? contentDeps(db) : null;
}

/** Ask the AI for all drafts of a topic. The set page then shows them, or offers to try again. */
export async function createSet(_prev: StudioResult | null, form: FormData): Promise<StudioResult> {
  const d = await deps();
  if (!d) return NO_DB;
  const id = String(form.get('id') ?? '');
  const result = await writeSet(d, {
    id, topic: String(form.get('topic') ?? ''), note: String(form.get('note') ?? ''), parts: form.getAll('parts').map(String), topicId: String(form.get('topicId') ?? ''),
  });
  if (!result.created) return result;
  refresh();
  redirect(`/admin/sosial/konten/${id}`);
}

export async function retrySet(id: string): Promise<StudioResult> {
  const d = await deps();
  if (!d) return NO_DB;
  const { data } = await d.db.from('content_sets').select('*').eq('id', id).maybeSingle();
  if (!data) return { ok: false, message: 'Konten tidak ditemukan.' };
  const set = data as ContentSet;
  const result = await writeSet(d, { id, topic: set.topic, note: set.note, parts: set.parts, topicId: set.topic_id });
  refresh();
  return result;
}

/** form: "data" (CarouselEdit as JSON, without images) and "images" (one JPEG per slide, in order). */
export async function saveCarouselForm(form: FormData): Promise<StudioResult> {
  const d = await deps();
  if (!d) return NO_DB;
  const files = form.getAll('images').filter((f): f is File => f instanceof File);
  const images = await Promise.all(files.map(async (f) => new Uint8Array(await f.arrayBuffer())));
  const result = await saveCarousel(d, { ...(JSON.parse(String(form.get('data'))) as Omit<CarouselEdit, 'images'>), images });
  if (result.ok) refresh();
  return result;
}

export async function rewrite(setId: string, part: Exclude<Part, 'article'>, instruction: string, seen: string): Promise<StudioResult> {
  const d = await deps();
  if (!d) return NO_DB;
  const result = await rewritePart(d, { setId, part: part === 'instagram' ? 'instagram' : 'tiktok', instruction: String(instruction), seen });
  if (result.ok) refresh();
  return result;
}

export async function saveTikTokItem(edit: TikTokEdit): Promise<StudioResult> {
  const d = await deps();
  if (!d) return NO_DB;
  const result = await saveTikTok(d, edit);
  if (result.ok) refresh();
  return result;
}

export async function markTikTok(id: string, seen: string, posted: boolean, link: string): Promise<StudioResult> {
  const d = await deps();
  if (!d) return NO_DB;
  const result = await setTikTokPosted(d, id, seen, posted, link);
  if (result.ok) refresh();
  return result;
}

export async function getIdeas(): Promise<{ ok: boolean; message: string; ideas: string[] }> {
  const d = await deps();
  return d ? suggestIdeas(d) : { ...NO_DB, ideas: [] };
}

/** Saved ideas are the same list n8n takes blog topics from. */
export async function saveIdea(topic: string): Promise<StudioResult> {
  const d = await deps();
  if (!d) return NO_DB;
  const text = String(topic).trim();
  if (text.length < 3 || text.length > 200) return { ok: false, message: 'Ide harus 3 sampai 200 karakter.' };
  const { data } = await d.db.from('content_topics').select('id').eq('topic', text).eq('status', 'queued').limit(1);
  if (!data?.length) {
    const { error } = await d.db.from('content_topics').insert({ topic: text });
    if (error) return { ok: false, message: 'Gagal menyimpan. Coba lagi.' };
  }
  refresh();
  return { ok: true, message: 'Ide disimpan.' };
}

export async function deleteIdea(id: string): Promise<StudioResult> {
  const d = await deps();
  if (!d) return NO_DB;
  const { error } = await d.db.from('content_topics').delete().eq('id', id).eq('status', 'queued');
  if (error) return { ok: false, message: 'Gagal menghapus. Coba lagi.' };
  refresh();
  return { ok: true, message: 'Ide dihapus.' };
}
