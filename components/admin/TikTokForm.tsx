'use client';

import { useMemo, useState } from 'react';
import { BellRing, Check, Download, Save } from 'lucide-react';
import { markTikTok, rewrite, saveTikTokItem } from '@/app/admin/sosial/konten/actions';
import { btn, Field, field, FormMessage, primary, secondary, type ActionResult } from '@/components/admin/fields';
import { slideJpeg } from '@/components/admin/slide-canvas';
import { CopyButton, FAILED, NumberCheck, RewriteBox } from '@/components/admin/StudioParts';
import { formatWib, toWibInput } from '@/lib/admin';
import { hasMark, MAX_CAPTION, MAX_SCRIPT, slideText, unsupportedNumbers, type Slide, type TikTokItem } from '@/lib/content';
import type { StudioResult } from '@/lib/content-runner';
import { cn } from '@/lib/utils';

/** Phones get their share sheet, so the pictures can go straight to the gallery or TikTok. Computers get downloads. */
async function giveSlides(slides: Slide[]): Promise<string | null> {
  const files: File[] = [];
  if (hasMark(slideText(slides))) return 'Slide masih punya tanda [PERLU DIVERIFIKASI]. Periksa di bagian Instagram, lalu simpan.';
  for (const [i, s] of slides.entries()) {
    const { blob, fits } = await slideJpeg(s, i, slides.length);
    if (!fits) return `Teks slide ${i + 1} tidak muat di gambar. Persingkat di bagian Instagram, lalu simpan.`;
    files.push(new File([blob], `slide-${i + 1}.jpg`, { type: 'image/jpeg' }));
  }
  if (window.matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files })) {
    await navigator.share({ files }).catch((e: Error) => {
      if (e.name !== 'AbortError') throw e;
    });
    return null;
  }
  for (const file of files) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = file.name;
    link.click();
    await new Promise((r) => setTimeout(r, 300)); // browsers drop downloads started at the same moment
    URL.revokeObjectURL(link.href);
  }
  return null;
}

export function TikTokForm({ item, slides, sources, aiReady, emailReady }: { item: TikTokItem; slides: Slide[]; sources: string; aiReady: boolean; emailReady: boolean }) {
  const [script, setScript] = useState(item.script);
  const [caption, setCaption] = useState(item.caption);
  const [time, setTime] = useState(toWibInput(item.planned_at));
  const [checkedFor, setCheckedFor] = useState('');
  const [seen, setSeen] = useState(item.updated_at); // see CarouselForm
  const [dirty, setDirty] = useState(false);
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<StudioResult | null>(null);
  const [marked, setMarked] = useState<ActionResult>(null);
  const [download, setDownload] = useState<ActionResult>(null);
  const e = state?.errors ?? {};
  const numbers = useMemo(() => unsupportedNumbers(`${script}\n${caption}`, sources), [script, caption, sources]);
  const checked = numbers.length > 0 && checkedFor === numbers.join('|');

  async function save(plan: boolean) {
    setBusy(true);
    const result = await saveTikTokItem({ id: item.id, seen, script, caption, plannedAt: time, checked: checked ? numbers : [], plan }).catch(() => FAILED as StudioResult);
    setState(result);
    if (result.ok && result.seen) {
      setSeen(result.seen);
      setDirty(false);
    }
    setBusy(false);
  }
  async function mark(posted: boolean) {
    setBusy(true);
    const result = await markTikTok(item.id, seen, posted, link).catch(() => FAILED as StudioResult);
    if (result.ok && result.seen) setSeen(result.seen);
    setMarked(result.ok ? null : result); // the page itself shows the new state
    setBusy(false);
  }
  async function run(instruction: string) {
    setBusy(true);
    const result = await rewrite(item.set_id, 'tiktok', instruction, seen).catch(() => FAILED as StudioResult);
    if (result.ok && result.seen && result.text?.script) {
      setScript(result.text.script);
      setCaption(result.text.caption);
      setTime('');
      setSeen(result.seen);
      setState(null);
    }
    setBusy(false);
    return result;
  }
  const edit = (set: (v: string) => void) => (ev: { target: { value: string } }) => {
    set(ev.target.value);
    setDirty(true);
  };

  const copy = (
    <div className="flex flex-wrap gap-3">
      <CopyButton text={script}>Salin Naskah</CopyButton>
      <CopyButton text={caption}>Salin Caption</CopyButton>
      {slides.length > 0 && (
        <button
          type="button"
          className={cn(btn, secondary)}
          onClick={() => giveSlides(slides).then((problem) => setDownload(problem ? { ok: false, message: problem } : null), () => setDownload({ ok: false, message: 'Gambar gagal disiapkan. Coba lagi.' }))}
        >
          <Download size={16} aria-hidden="true" /> Unduh Gambar Slide
        </button>
      )}
      <FormMessage state={download} />
    </div>
  );
  const byHand = <p className="text-sm text-body">TikTok diposting sendiri dari aplikasi TikTok. {slides.length > 0 && 'Gambar slide memakai versi Instagram yang tersimpan.'}</p>;

  if (item.posted_at)
    return (
      <div className="flex flex-col gap-4">
        {byHand}
        <p className="text-sm font-medium text-link">Anda menandai ini terposting, {formatWib(item.posted_at)}.</p>
        {item.link && (
          <a href={item.link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center self-start text-sm text-link hover:text-white">
            Buka di TikTok
          </a>
        )}
        <p className="whitespace-pre-line text-body">{item.script}</p>
        <p className="whitespace-pre-line border-t border-line pt-4 text-sm text-body">{item.caption}</p>
        {copy}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={busy} onClick={() => mark(false)} className={cn(btn, secondary)}>
            Batalkan Tanda
          </button>
          <FormMessage state={marked} />
        </div>
      </div>
    );

  return (
    <fieldset disabled={busy} className="flex min-w-0 flex-col gap-6">
      {byHand}
      <Field label={`Naskah (${script.length}/${MAX_SCRIPT})`} error={e.script}>
        <textarea value={script} onChange={edit(setScript)} rows={14} maxLength={MAX_SCRIPT} className={field} />
      </Field>
      <Field label={`Caption TikTok (${caption.length}/${MAX_CAPTION})`} error={e.caption}>
        <textarea value={caption} onChange={edit(setCaption)} rows={4} maxLength={MAX_CAPTION} className={field} />
      </Field>
      {copy}
      <NumberCheck numbers={numbers} checked={checked} onChange={(v) => setCheckedFor(v ? numbers.join('|') : '')} error={checked ? undefined : e.numbers} />
      <fieldset className="flex flex-col gap-4 rounded-card border border-line-featured bg-featured p-5">
        <legend className="px-2 font-display text-lg font-bold text-strong">Pengingat</legend>
        {!emailReady && <p className="text-sm text-danger">Email belum terhubung (RESEND_API_KEY, RESEND_FROM, LEAD_NOTIFY_EMAIL), jadi pengingat tidak terkirim.</p>}
        <Field label="Rencana posting (WIB)" error={e.plannedAt} hint="Anda mendapat satu email sekitar 15 menit setelah waktunya.">
          <input type="datetime-local" value={time} onChange={edit(setTime)} className={cn(field, 'md:max-w-xs')} />
        </Field>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={busy} onClick={() => save(true)} className={cn(btn, primary)}>
            <BellRing size={16} aria-hidden="true" /> Jadwalkan Pengingat
          </button>
          <button type="button" disabled={busy} onClick={() => save(false)} className={cn(btn, secondary)}>
            <Save size={16} aria-hidden="true" /> Simpan Draf
          </button>
        </div>
        <FormMessage state={state} />
      </fieldset>
      <div className="flex flex-col gap-3">
        <Field label="Link TikTok (opsional)">
          <input type="url" value={link} onChange={(ev) => setLink(ev.target.value)} placeholder="https://www.tiktok.com/..." className={field} />
        </Field>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={dirty} onClick={() => mark(true)} className={cn(btn, secondary)}>
            <Check size={16} aria-hidden="true" /> Tandai Terposting
          </button>
          {dirty && <p className="text-sm text-body">Simpan perubahan Anda dulu.</p>}
          <FormMessage state={marked} />
        </div>
      </div>
      {aiReady && <RewriteBox run={run} dirty={dirty} />}
    </fieldset>
  );
}
