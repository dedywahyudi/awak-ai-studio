'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useFormState } from 'react-dom';
import { makeClient, makeClientFromChat, saveNotes } from '@/app/admin/lead/actions';
import { btn, Field, field, FormMessage, primary, secondary, Submit } from '@/components/admin/fields';
import type { LeadResult } from '@/lib/lead-runner';
import { replyLink, type Contact, type Lead } from '@/lib/leads';
import { cn } from '@/lib/utils';

/** The link opens the owner's own WhatsApp or email; nothing is sent from here. */
export function ReplyBox({ contact, draft }: { contact: Contact; draft: string }) {
  const [text, setText] = useState(draft);
  const href = replyLink(contact, text);
  if (!href) return <p className="text-sm text-body">Kontak ini bukan nomor WhatsApp atau email yang bisa dibuka.</p>;
  const wa = contact.kind === 'whatsapp';
  return (
    <div className="flex flex-col gap-4">
      <Field label="Balasan" hint={`Terbuka di ${wa ? 'WhatsApp' : 'email'} Anda. Anda yang menekan kirim.`}>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={6} className={field} />
      </Field>
      <a href={href} target="_blank" rel="noopener noreferrer" className={cn(btn, primary, 'self-start')}>
        {wa ? 'Buka WhatsApp' : 'Buka Email'}
      </a>
    </div>
  );
}

export function NotesForm({ id, notes }: { id: string; notes: string }) {
  const [state, action] = useFormState<LeadResult | null, FormData>(saveNotes.bind(null, id), null);
  return (
    <form action={action} className="flex flex-col gap-4">
      <Field label="Catatan" error={state?.errors?.notes} hint="Hanya terlihat di sini.">
        <textarea name="notes" defaultValue={notes} rows={3} className={field} />
      </Field>
      <div className="flex flex-wrap items-center gap-4">
        <Submit className={secondary}>Simpan Catatan</Submit>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

export function ConvertForm({ id, seen, contact }: { id: string; seen: Lead['status']; contact: Contact }) {
  const [state, action] = useFormState<LeadResult | null, FormData>(makeClient.bind(null, id, seen), null);
  // The answer is about the number that was sent, so it disappears once the number changes.
  const [edited, setEdited] = useState(false);
  const existing = edited ? undefined : state?.existing;
  return (
    <form
      action={action}
      onSubmit={(e) => {
        // Converting opens the client page, which would drop a note that is still being typed.
        const notes = document.querySelector<HTMLTextAreaElement>('textarea[name="notes"]');
        if (notes && notes.value !== notes.defaultValue && !window.confirm('Catatan belum disimpan. Lanjutkan tanpa menyimpan catatan?')) e.preventDefault();
        else setEdited(false);
      }}
      className="flex flex-col gap-4"
    >
      {contact.kind !== 'whatsapp' && (
        <Field label="Nomor WhatsApp" error={state?.errors?.whatsapp} hint="Klien membutuhkan nomor WhatsApp. Contoh: 081234567890.">
          <input name="whatsapp" type="tel" required onChange={() => setEdited(true)} className={cn(field, 'md:max-w-sm')} />
        </Field>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <Submit className={primary}>Jadikan Klien</Submit>
        <FormMessage state={edited ? null : state} />
      </div>
      {existing && (
        <div className="flex flex-wrap items-center gap-4">
          <SubmitExisting id={existing.id} />
          <Link href={`/admin/tagihan/klien/${existing.id}`} className="inline-flex min-h-11 items-center text-sm text-link hover:text-white">
            Lihat {existing.name}
          </Link>
        </div>
      )}
    </form>
  );
}

/** Sends which client to link; the server checks again that it has this lead's number. */
function SubmitExisting({ id }: { id: string }) {
  return (
    <button type="submit" name="client" value={id} className={cn(btn, secondary)}>
      Hubungkan ke Klien Ini
    </button>
  );
}

export function ConvertChatForm({ waId, name }: { waId: string; name: string }) {
  const [state, action] = useFormState<LeadResult | null, FormData>(makeClientFromChat.bind(null, waId), null);
  return (
    <form action={action} className="flex flex-col gap-4 pb-4 pt-2">
      <Field label="Nama klien" error={state?.errors?.name} hint="Dipakai sebagai sapaan di pesan.">
        <input name="name" defaultValue={name} required className={cn(field, 'md:max-w-sm')} />
      </Field>
      <p className="text-sm text-body">Setelah jadi klien, AI tidak lagi membalas otomatis di chat ini.</p>
      <div className="flex flex-wrap items-center gap-4">
        <Submit className={primary}>Jadikan Klien</Submit>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
