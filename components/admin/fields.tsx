'use client';

import { useState, useTransition } from 'react';
import { useFormStatus } from 'react-dom';
import { cn } from '@/lib/utils';

/** Shared form pieces for the admin pages. */
export const field =
  'w-full rounded-[10px] border border-line-strong bg-field px-4 py-3 text-base text-strong placeholder:text-subtle focus:border-accent-ring focus:outline-none focus:ring-[3px] focus:ring-[rgba(19,144,251,.45)]';
export const btn =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] px-5 font-display text-[15px] font-bold transition disabled:cursor-not-allowed disabled:opacity-60';
export const primary = 'bg-accent text-white hover:bg-accent-hover';
export const secondary = 'border border-line-strong text-strong hover:border-accent-ring';

export type ActionResult = { ok: boolean; message: string; errors?: Record<string, string | undefined> } | null;

export function Submit({ intent, disabled, children, className }: { intent?: string; disabled?: boolean; children: React.ReactNode; className: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" name="intent" value={intent} disabled={pending || disabled} className={cn(btn, className)}>
      {children}
    </button>
  );
}

export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-medium text-strong">
      {label}
      {children}
      {hint && !error && <span className="text-xs font-normal text-muted">{hint}</span>}
      {error && <span className="text-xs font-normal text-danger">{error}</span>}
    </label>
  );
}

export function FormMessage({ state }: { state: ActionResult }) {
  return (
    <p role="status" className={cn('text-sm font-medium empty:hidden', state?.ok ? 'text-link' : 'text-danger')}>
      {state?.message}
    </p>
  );
}

/** A button for one server action, with an optional confirmation and its result shown beside it. */
export function ActionButton({ action, confirm, children, className }: { action: () => Promise<ActionResult>; confirm?: string; children: React.ReactNode; className?: string }) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<ActionResult>(null);
  return (
    <span className="inline-flex flex-wrap items-center gap-3">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (confirm && !window.confirm(confirm)) return;
          start(async () => setState(await action()));
        }}
        className={cn(btn, secondary, className)}
      >
        {pending ? 'Memproses...' : children}
      </button>
      <FormMessage state={state} />
    </span>
  );
}
