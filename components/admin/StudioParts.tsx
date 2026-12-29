'use client';

import { useState } from 'react';
import { Copy, RefreshCw } from 'lucide-react';
import { btn, Field, field, FormMessage, secondary, type ActionResult } from '@/components/admin/fields';
import { cn } from '@/lib/utils';

/** Pieces shared by the Instagram and TikTok parts of a set. */
export const FAILED = { ok: false, message: 'Tidak ada jawaban dari server. Muat ulang halaman untuk melihat hasilnya.' };

/** run asks the AI and shows the new text. The AI rewrites the saved text, so unsaved edits must be saved first. */
export function RewriteBox({ run, dirty }: { run: (instruction: string) => Promise<ActionResult>; dirty: boolean }) {
  const [instruction, setInstruction] = useState('');
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<ActionResult>(null);
  return (
    <div className="flex flex-col gap-3 border-t border-line pt-4">
      <Field label="Arahan tulis ulang (opsional)" hint="Misalnya: lebih santai, atau fokus ke klinik.">
        <input value={instruction} onChange={(e) => setInstruction(e.target.value)} maxLength={500} className={field} />
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={busy || dirty}
          className={cn(btn, secondary)}
          onClick={async () => {
            if (!window.confirm('Teks sekarang akan diganti dan kembali menjadi draf. Lanjutkan?')) return;
            setBusy(true);
            setState(await run(instruction));
            setBusy(false);
          }}
        >
          <RefreshCw size={16} aria-hidden="true" /> {busy ? 'Menulis...' : 'Tulis Ulang'}
        </button>
        {dirty && <p className="text-sm text-body">Simpan perubahan Anda dulu, baru tulis ulang.</p>}
        <FormMessage state={dirty ? null : state} />
      </div>
    </div>
  );
}

export function NumberCheck({ numbers, checked, onChange, error }: { numbers: string[]; checked: boolean; onChange: (v: boolean) => void; error?: string }) {
  if (!numbers.length) return null;
  return (
    <div className="flex flex-col gap-1 rounded-card border border-danger p-4 text-sm text-body">
      <p>
        Angka ini tidak ada di topik, catatan, atau website Anda: <strong className="text-strong">{numbers.join(', ')}</strong>
      </p>
      <label className="flex min-h-11 items-center gap-3 font-medium text-strong">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-5 accent-[var(--accent)]" />
        Sudah saya periksa
      </label>
      {error && <span className="text-xs text-danger">{error}</span>}
    </div>
  );
}

export function CopyButton({ text, children }: { text: string; children: React.ReactNode }) {
  const [state, setState] = useState<ActionResult>(null);
  return (
    <span className="inline-flex flex-wrap items-center gap-3">
      <button
        type="button"
        className={cn(btn, secondary)}
        onClick={() =>
          navigator.clipboard.writeText(text).then(
            () => setState({ ok: true, message: 'Disalin.' }),
            () => setState({ ok: false, message: 'Gagal menyalin. Pilih teksnya lalu salin sendiri.' }),
          )
        }
      >
        <Copy size={16} aria-hidden="true" /> {children}
      </button>
      <FormMessage state={state} />
    </span>
  );
}
