'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, CalendarClock, Plus, Save, Trash2 } from 'lucide-react';
import { rewrite, saveCarouselForm } from '@/app/admin/sosial/konten/actions';
import { btn, Field, field, FormMessage, primary, secondary } from '@/components/admin/fields';
import { drawSlide, slideJpeg } from '@/components/admin/slide-canvas';
import { FAILED, NumberCheck, RewriteBox } from '@/components/admin/StudioParts';
import { toWibInput } from '@/lib/admin';
import { MAX_BODY, MAX_CAPTION, MAX_SLIDES, MAX_TITLE, slideText, unsupportedNumbers, type Slide } from '@/lib/content';
import type { StudioResult } from '@/lib/content-runner';
import { channelIds, channels as channelNames, type SocialPost } from '@/lib/social-posts';
import { cn } from '@/lib/utils';

export function SlidePreview({ slide, index, total }: { slide: Slide; index: number; total: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [problem, setProblem] = useState('');
  const { title, body } = slide;
  useEffect(() => {
    let current = true;
    if (canvas.current)
      drawSlide(canvas.current, { title, body }, index, total).then(
        ({ fits }) => current && setProblem(fits ? '' : 'Teks tidak muat di gambar. Persingkat.'),
        () => current && setProblem('Gambar gagal dibuat. Muat ulang halaman.'),
      );
    return () => {
      current = false;
    };
  }, [title, body, index, total]);
  return (
    <div className="flex w-full max-w-60 shrink-0 flex-col gap-1">
      <canvas ref={canvas} role="img" aria-label={`Gambar slide ${index + 1}: ${title}. ${body}`} className="aspect-[4/5] w-full rounded-[10px] border border-line" />
      {problem && <p className="text-xs text-danger">{problem}</p>}
    </div>
  );
}

const iconBtn = 'inline-flex size-11 items-center justify-center rounded-[10px] border border-line-strong text-strong hover:border-accent-ring disabled:opacity-40';
let nextKey = 0;
const withKey = (s: Slide) => ({ ...s, key: (nextKey += 1) });

export function CarouselForm({ post, setId, sources, connected, aiReady }: { post: SocialPost; setId: string; sources: string; connected: Record<string, boolean>; aiReady: boolean }) {
  const [slides, setSlides] = useState(() => (post.slides ?? []).map(withKey));
  const [caption, setCaption] = useState(post.caption);
  const [picked, setPicked] = useState<string[]>(post.channels);
  const [time, setTime] = useState(toWibInput(post.scheduled_at));
  const [checkedFor, setCheckedFor] = useState('');
  // Kept from when this text was loaded or saved, never from newer props: an edit made elsewhere must be noticed.
  const [seen, setSeen] = useState(post.updated_at);
  const [status, setStatus] = useState(post.status);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState('');
  const [state, setState] = useState<StudioResult | null>(null);
  const e = state?.errors ?? {};

  const numbers = useMemo(() => unsupportedNumbers(`${slideText(slides)}\n${caption}`, sources), [slides, caption, sources]);
  const checked = numbers.length > 0 && checkedFor === numbers.join('|');

  const edit = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setDirty(true);
  };
  const change = edit(setSlides);
  const update = (i: number, part: Partial<Slide>) => change(slides.map((s, n) => (n === i ? { ...s, ...part } : s)));
  const move = (i: number, by: number) => {
    const next = [...slides];
    const [s] = next.splice(i, 1);
    if (s) next.splice(i + by, 0, s);
    change(next);
  };

  async function save(approve: boolean) {
    setState(null);
    setBusy(approve ? 'Menyiapkan gambar...' : 'Menyimpan...');
    try {
      const plain = slides.map(({ title, body }) => ({ title: title.trim(), body: body.trim() }));
      const form = new FormData();
      form.set('data', JSON.stringify({ postId: post.id, seen, slides: plain, caption, channels: picked, scheduledAt: time, checked: checked ? numbers : [], approve }));
      if (approve) {
        for (const [i, s] of plain.entries()) {
          const { blob, fits } = await slideJpeg(s, i, plain.length);
          if (!fits) return setState({ ok: false, message: 'Periksa kolom yang ditandai.', errors: { slides: `Teks slide ${i + 1} tidak muat di gambar. Persingkat.` } });
          form.append('images', blob, `slide-${i + 1}.jpg`);
        }
      }
      const result = await saveCarouselForm(form).catch(() => FAILED as StudioResult);
      setState(result);
      if (result.ok && result.seen) {
        setSeen(result.seen);
        setStatus(approve ? 'scheduled' : 'draft');
        setDirty(false);
      }
    } catch {
      setState({ ok: false, message: 'Gambar gagal dibuat. Muat ulang halaman, lalu coba lagi.' });
    } finally {
      setBusy('');
    }
  }

  async function run(instruction: string) {
    setBusy('Menulis...');
    const result = await rewrite(setId, 'instagram', instruction, seen).catch(() => FAILED as StudioResult);
    if (result.ok && result.seen && result.text?.slides) {
      setSlides(result.text.slides.map(withKey));
      setCaption(result.text.caption);
      setSeen(result.seen);
      setStatus('draft');
      setState(null);
    }
    setBusy('');
    return result;
  }

  // Nothing can be typed while saving or rewriting: what is on the screen afterwards is what was stored.
  return (
    <fieldset disabled={Boolean(busy)} className="flex min-w-0 flex-col gap-6">
      <ol className="flex flex-col gap-4">
        {slides.map((s, i) => (
          <li key={s.key} className="flex flex-col gap-4 rounded-card border border-line bg-card p-4 sm:flex-row">
            <SlidePreview slide={s} index={i} total={slides.length} />
            <div className="flex min-w-0 grow flex-col gap-3">
              <Field label={`Judul slide ${i + 1} (${s.title.length}/${MAX_TITLE})`}>
                <textarea value={s.title} maxLength={MAX_TITLE} rows={2} onChange={(ev) => update(i, { title: ev.target.value.replace(/\n/g, ' ') })} className={field} />
              </Field>
              <Field label={`Teks slide ${i + 1} (${s.body.length}/${MAX_BODY})`}>
                <textarea value={s.body} maxLength={MAX_BODY} rows={4} onChange={(ev) => update(i, { body: ev.target.value })} className={field} />
              </Field>
              <div className="flex gap-2">
                <button type="button" aria-label={`Naikkan slide ${i + 1}`} disabled={i === 0} onClick={() => move(i, -1)} className={iconBtn}>
                  <ArrowUp size={16} aria-hidden="true" />
                </button>
                <button type="button" aria-label={`Turunkan slide ${i + 1}`} disabled={i === slides.length - 1} onClick={() => move(i, 1)} className={iconBtn}>
                  <ArrowDown size={16} aria-hidden="true" />
                </button>
                <button type="button" aria-label={`Hapus slide ${i + 1}`} disabled={slides.length === 1} onClick={() => change(slides.filter((_, n) => n !== i))} className={iconBtn}>
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
          </li>
        ))}
      </ol>
      {e.slides && <p className="text-xs text-danger">{e.slides}</p>}
      {e.images && <p className="text-xs text-danger">{e.images}</p>}
      <button type="button" disabled={slides.length >= MAX_SLIDES} onClick={() => change([...slides, withKey({ title: '', body: '' })])} className={cn(btn, secondary, 'self-start')}>
        <Plus size={16} aria-hidden="true" /> Tambah Slide
      </button>

      <Field label={`Caption (${caption.length}/${MAX_CAPTION})`} error={e.caption}>
        <textarea value={caption} onChange={(ev) => edit(setCaption)(ev.target.value)} rows={10} maxLength={MAX_CAPTION} className={field} />
      </Field>

      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-sm font-medium text-strong">Kanal</legend>
        {channelIds.map((c) => (
          <label key={c} className="flex min-h-11 items-center gap-3 text-sm font-medium text-strong">
            <input
              type="checkbox"
              checked={picked.includes(c)}
              onChange={(ev) => edit(setPicked)(ev.target.checked ? [...picked, c] : picked.filter((p) => p !== c))}
              className="size-5 accent-[var(--accent)]"
            />
            {channelNames[c]}
            {!connected[c] && <span className="font-normal text-danger">Belum terhubung</span>}
          </label>
        ))}
        {e.channels && <span className="text-xs text-danger">{e.channels}</span>}
      </fieldset>

      <NumberCheck numbers={numbers} checked={checked} onChange={(v) => setCheckedFor(v ? numbers.join('|') : '')} error={checked ? undefined : e.numbers} />

      <fieldset className="flex flex-col gap-4 rounded-card border border-line-featured bg-featured p-5">
        <legend className="px-2 font-display text-lg font-bold text-strong">Jadwal posting</legend>
        <Field label="Tanggal dan jam (WIB)" error={e.scheduledAt} hint="Diposting otomatis dalam sekitar 15 menit setelah waktunya.">
          <input type="datetime-local" value={time} onChange={(ev) => edit(setTime)(ev.target.value)} className={cn(field, 'md:max-w-xs')} />
        </Field>
        {status === 'scheduled' && (
          <p className="text-sm text-body">
            {dirty
              ? 'Perubahan ini belum disetujui. Versi lama tetap terjadwal sampai Anda menyetujui yang baru atau menyimpan draf.'
              : 'Sudah disetujui dan terjadwal. Menyimpan perubahan sebagai draf membatalkan jadwalnya.'}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => save(true)} className={cn(btn, primary)}>
            <CalendarClock size={16} aria-hidden="true" /> {busy || 'Setujui dan Jadwalkan'}
          </button>
          <button type="button" onClick={() => save(false)} className={cn(btn, secondary)}>
            <Save size={16} aria-hidden="true" /> {status === 'scheduled' ? 'Kembalikan ke Draf' : 'Simpan Draf'}
          </button>
        </div>
        <FormMessage state={state} />
      </fieldset>

      {aiReady && <RewriteBox run={run} dirty={dirty} />}
    </fieldset>
  );
}
