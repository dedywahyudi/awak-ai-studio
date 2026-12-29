'use client';

import { useEffect, useState } from 'react';
import { useFormState, useFormStatus } from 'react-dom';
import { Lightbulb, PenLine } from 'lucide-react';
import { createSet, deleteIdea, getIdeas, saveIdea } from '@/app/admin/sosial/konten/actions';
import { ActionButton, btn, Field, field, FormMessage, primary, secondary, type ActionResult } from '@/components/admin/fields';
import type { StudioResult } from '@/lib/content-runner';
import { cn } from '@/lib/utils';

function Write() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={cn(btn, primary)}>
      <PenLine size={16} aria-hidden="true" /> {pending ? 'AI menulis, sampai 1 menit...' : 'Tulis Draf'}
    </button>
  );
}

const choices = [
  { id: 'instagram', label: 'Instagram', hint: 'Carousel dan caption', on: true },
  { id: 'tiktok', label: 'TikTok', hint: 'Naskah dan caption', on: true },
  { id: 'article', label: 'Artikel web', hint: 'Draf di Tulisan. Blog sedang tidak ditampilkan di website.', on: false },
];

export function TopicForm({ id: firstId, saved }: { id: string; saved: { id: string; topic: string }[] }) {
  const [state, action] = useFormState<StudioResult | null, FormData>(createSet, null);
  const [topic, setTopic] = useState('');
  // A new id for every visit. The browser may show this page again from memory, and an old id would open the old set.
  const [id, setId] = useState(firstId);
  useEffect(() => setId(crypto.randomUUID()), []);
  // The idea counts as used only while its text is unchanged and it still exists.
  const topicId = saved.find((t) => t.topic === topic)?.id ?? '';
  const [ideas, setIdeas] = useState<string[]>([]);
  const [asking, setAsking] = useState(false);
  const [ideaState, setIdeaState] = useState<ActionResult>(null);
  const e = state?.errors ?? {};
  const pick = (text: string) => {
    setTopic(text);
    document.getElementById('topik')?.focus();
  };
  const row = 'flex flex-col gap-3 rounded-card border border-line bg-card p-4 sm:flex-row sm:items-center sm:justify-between';

  return (
    <div className="flex flex-col gap-8">
      <form action={action} className="flex flex-col gap-6">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="topicId" value={topicId} />
        <Field label="Topik" error={e.topic}>
          <input id="topik" name="topic" value={topic} onChange={(ev) => setTopic(ev.target.value)} required minLength={3} maxLength={200} className={field} />
        </Field>
        <Field label="Catatan (opsional)" error={e.note} hint="Fakta, contoh, atau penawaran yang boleh dipakai. AI tidak boleh menambah fakta lain.">
          <textarea name="note" rows={4} maxLength={2000} className={field} />
        </Field>
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 text-sm font-medium text-strong">Buat</legend>
          {choices.map((c) => (
            <label key={c.id} className="flex min-h-11 items-center gap-3 text-sm font-medium text-strong">
              <input type="checkbox" name="parts" value={c.id} defaultChecked={c.on} className="size-5 shrink-0 accent-[var(--accent)]" />
              <span>
                {c.label} <span className="font-normal text-muted">{c.hint}</span>
              </span>
            </label>
          ))}
          {e.parts && <span className="text-xs text-danger">{e.parts}</span>}
        </fieldset>
        <div className="flex flex-wrap items-center gap-3">
          <Write />
          <FormMessage state={state} />
        </div>
      </form>

      <section className="flex flex-col gap-4">
        <h2 className="font-display text-xl font-bold text-strong">Ide</h2>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={asking}
            className={cn(btn, secondary)}
            onClick={async () => {
              setAsking(true);
              const r = await getIdeas().catch(() => ({ ok: false, message: 'Tidak ada jawaban dari server. Coba lagi.', ideas: [] as string[] }));
              if (r.ideas.length) setIdeas(r.ideas);
              setIdeaState(r);
              setAsking(false);
            }}
          >
            <Lightbulb size={16} aria-hidden="true" /> {asking ? 'Mencari ide...' : 'Sarankan 5 Ide'}
          </button>
          <FormMessage state={ideaState} />
        </div>
        {ideas.length > 0 && (
          <ul className="flex flex-col gap-3" aria-label="Saran ide">
            {ideas.map((idea) => (
              <li key={idea} className={row}>
                <span className="text-sm text-body">{idea}</span>
                <span className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => pick(idea)} className={cn(btn, secondary)}>
                    Pakai
                  </button>
                  <ActionButton action={saveIdea.bind(null, idea)}>Simpan Ide</ActionButton>
                </span>
              </li>
            ))}
          </ul>
        )}
        {saved.length > 0 && (
          <>
            <h3 className="text-sm font-medium text-strong">Ide tersimpan</h3>
            <p className="text-xs text-muted">Daftar ini juga dipakai alur kerja draf blog di n8n, bila aktif.</p>
            <ul className="flex flex-col gap-3">
              {saved.map((t) => (
                <li key={t.id} className={row}>
                  <span className="text-sm text-body">{t.topic}</span>
                  <span className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => pick(t.topic)} className={cn(btn, secondary)}>
                      Pakai
                    </button>
                    <ActionButton action={deleteIdea.bind(null, t.id)} confirm="Hapus ide ini?">
                      Hapus
                    </ActionButton>
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
