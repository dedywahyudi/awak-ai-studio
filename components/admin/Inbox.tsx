'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useFormState } from 'react-dom';
import { useRouter } from 'next/navigation';
import { Send } from 'lucide-react';
import { reply, setMode } from '@/app/admin/pesan/actions';
import { Field, field, FormMessage, primary, Submit, type ActionResult } from '@/components/admin/fields';
import { inboxModes, MAX_REPLY, type InboxMode } from '@/lib/inbox';
import { cn } from '@/lib/utils';

/** Loads new messages every 20 seconds while the tab is visible. Text being typed is component state and stays. */
export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh();
    }, 20_000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}

export function ModeSwitch({ mode }: { mode: InboxMode }) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<ActionResult>(null);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span id="mode-label" className="text-sm font-medium text-strong">Balasan AI</span>
      <div role="group" aria-labelledby="mode-label" className="inline-flex overflow-hidden rounded-[10px] border border-line-strong">
        {(Object.keys(inboxModes) as InboxMode[]).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={m === mode}
            disabled={pending}
            onClick={() => {
              if (m === mode) return;
              if (m === 'auto' && !window.confirm('AI akan membalas pertanyaan umum tanpa persetujuan Anda. Lanjutkan?')) return;
              start(async () => setState(await setMode(m)));
            }}
            className={cn('min-h-11 px-4 font-display text-[15px] font-bold disabled:opacity-60', m === mode ? 'bg-accent text-white' : 'text-body hover:text-strong')}
          >
            {inboxModes[m]}
          </button>
        ))}
      </div>
      <FormMessage state={state} />
    </div>
  );
}

export function ReplyForm({ waId, draft, lastInId }: { waId: string; draft: string | null; lastInId: number | null }) {
  const lost = useRef(false);
  const [state, dispatch] = useFormState<ActionResult, FormData>(async (prev, formData) => {
    try {
      return await reply(waId, prev, formData);
    } catch (e) {
      if (String((e as { digest?: string })?.digest ?? '').startsWith('NEXT_')) throw e; // redirect to the login page
      lost.current = true;
      return { ok: false, message: 'Koneksi terputus. Periksa percakapan sebelum mengirim lagi.' };
    }
  }, null);
  const [text, setText] = useState(draft ?? '');
  const [edited, setEdited] = useState(false);
  const key = useRef('');
  const sending = useRef(false);

  // Every answer from the server ends this message: the next press of "Kirim" is a new one. When the connection was
  // lost the key stays, so pressing again cannot send the same text twice.
  useEffect(() => {
    if (!lost.current) key.current = '';
    lost.current = false;
    sending.current = false;
    if (state?.ok) {
      setText('');
      setEdited(false);
    }
  }, [state]);

  // A new AI draft replaces the old one, never what the owner typed.
  useEffect(() => {
    if (!edited) setText(draft ?? '');
  }, [draft, edited]);

  return (
    <form
      action={(formData) => {
        if (sending.current) return; // a double press
        sending.current = true;
        key.current ||= crypto.randomUUID();
        formData.set('clientKey', key.current);
        formData.set('seenId', String(lastInId ?? ''));
        dispatch(formData);
      }}
      className="flex flex-col gap-3"
    >
      <Field label={draft && !edited ? 'Draf AI, periksa sebelum mengirim' : 'Balasan Anda'}>
        <textarea
          name="text"
          rows={5}
          required
          maxLength={MAX_REPLY}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setEdited(true);
            if (!sending.current) key.current = ''; // different text is a different message
          }}
          className={field}
        />
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <Submit className={primary}>
          <Send size={16} aria-hidden="true" /> Kirim
        </Submit>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
