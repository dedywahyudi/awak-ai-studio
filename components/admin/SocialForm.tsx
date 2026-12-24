'use client';

/* eslint-disable @next/next/no-img-element -- previews of local blobs and admin-only images */
import { useEffect, useRef, useState } from 'react';
import { useFormState } from 'react-dom';
import { CalendarClock, FileEdit, Save } from 'lucide-react';
import { saveSocialPost } from '@/app/admin/sosial/actions';
import { btn, Field, field, FormMessage, primary, secondary, Submit, type ActionResult } from '@/components/admin/fields';
import { toWibInput } from '@/lib/admin';
import { channelIds, channels, type SocialPost } from '@/lib/social-posts';
import { cn } from '@/lib/utils';

/** Instagram takes JPEG only, between 4:5 and 1.91:1. Convert here so any phone photo or PNG works. */
async function toJpeg(file: File): Promise<{ blob: Blob; ratio: number }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1440 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const ratio = bitmap.width / bitmap.height;
  bitmap.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.88));
  if (!blob) throw new Error('jpeg');
  return { blob, ratio };
}

export function SocialForm({ post, connected }: { post: SocialPost | null; connected: Record<string, boolean> }) {
  const [state, action] = useFormState<ActionResult, FormData>(saveSocialPost.bind(null, post?.id ?? null), null);
  const [caption, setCaption] = useState(post?.caption ?? '');
  const [preview, setPreview] = useState(post?.image_url ?? null);
  const [note, setNote] = useState('');
  const [removed, setRemoved] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const e = state?.errors ?? {};

  useEffect(() => () => { if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview); }, [preview]);

  // Saved: clear the chosen file so the next save does not upload it again.
  useEffect(() => {
    if (state?.ok && input.current) input.current.value = '';
  }, [state]);

  async function pick(file: File | undefined) {
    if (!file || !input.current) return;
    setBusy(true);
    input.current.value = ''; // never upload the original by accident
    try {
      const { blob, ratio } = await toJpeg(file);
      const files = new DataTransfer();
      files.items.add(new File([blob], 'gambar.jpg', { type: 'image/jpeg' }));
      input.current.files = files.files;
      setPreview(URL.createObjectURL(blob));
      setRemoved(false);
      setNote(ratio < 0.79 || ratio > 1.92 ? 'Instagram bisa menolak gambar ini: rasionya harus antara 4:5 dan 1,91:1.' : '');
    } catch {
      setPreview(null);
      setRemoved(true);
      setNote('Gambar ini tidak bisa dibaca. Coba JPG atau PNG.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form action={action} className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-sm font-medium text-strong">Kanal</legend>
        {channelIds.map((c) => (
          <label key={c} className="flex min-h-11 items-center gap-3 text-sm font-medium text-strong">
            <input type="checkbox" name="channels" value={c} defaultChecked={post ? post.channels.includes(c) : true} className="size-5 accent-[var(--accent)]" />
            {channels[c]}
            {!connected[c] && <span className="font-normal text-danger">Belum terhubung</span>}
          </label>
        ))}
        {e.channels && <span className="text-xs text-danger">{e.channels}</span>}
      </fieldset>

      <div className="flex flex-col gap-3">
        <Field label="Gambar" error={e.image} hint={busy ? 'Menyiapkan gambar...' : 'JPG atau PNG. Wajib untuk Instagram.'}>
          <input ref={input} type="file" name="image" accept="image/*" onChange={(ev) => pick(ev.target.files?.[0])} className={field} />
        </Field>
        <input type="hidden" name="removeImage" value={removed ? '1' : ''} />
        {note && <p role="status" className="text-xs text-danger">{note}</p>}
        {preview && (
          <div className="flex flex-wrap items-end gap-3">
            <img src={preview} alt="Pratinjau gambar posting" className="max-h-72 rounded-[10px] border border-line" />
            <button
              type="button"
              className={cn(btn, secondary)}
              onClick={() => {
                if (input.current) input.current.value = '';
                setPreview(null);
                setNote('');
                setRemoved(true);
              }}
            >
              Hapus Gambar
            </button>
          </div>
        )}
      </div>

      <Field label={`Caption (${caption.length}/2200)`} error={e.caption}>
        <textarea name="caption" value={caption} onChange={(ev) => setCaption(ev.target.value)} rows={10} maxLength={2200} className={field} />
      </Field>

      <fieldset className="flex flex-col gap-4 rounded-card border border-line-featured bg-featured p-5">
        <legend className="px-2 font-display text-lg font-bold text-strong">Jadwal posting</legend>
        <Field label="Tanggal dan jam (WIB)" error={e.scheduledAt} hint="Diposting otomatis dalam sekitar 15 menit setelah waktunya.">
          <input type="datetime-local" name="scheduledAt" defaultValue={toWibInput(post?.scheduled_at ?? null)} className={cn(field, 'md:max-w-xs')} />
        </Field>
        <div className="flex flex-wrap items-center gap-3">
          <Submit intent="schedule" disabled={busy} className={primary}>
            <CalendarClock size={16} aria-hidden="true" /> {post?.status === 'scheduled' ? 'Perbarui Jadwal' : 'Setujui dan Jadwalkan'}
          </Submit>
          {post?.status === 'scheduled' ? (
            <Submit intent="draft" disabled={busy} className={secondary}>
              <FileEdit size={16} aria-hidden="true" /> Kembalikan ke Draf
            </Submit>
          ) : (
            <Submit intent="save" disabled={busy} className={secondary}>
              <Save size={16} aria-hidden="true" /> Simpan Draf
            </Submit>
          )}
        </div>
      </fieldset>
      <FormMessage state={state} />
    </form>
  );
}
