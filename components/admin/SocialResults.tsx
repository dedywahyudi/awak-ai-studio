import { retryChannel } from '@/app/admin/sosial/actions';
import { ActionButton } from '@/components/admin/fields';
import { channels, type SocialResult } from '@/lib/social-posts';

const label = { publishing: 'Diproses', posted: 'Terposting', failed: 'Gagal' } as const;

/** What happened on each channel, with a manual retry for failures. */
export function SocialResults({ results }: { results: SocialResult[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {results.map((r) => (
        <li key={r.id} className="flex flex-wrap items-center gap-3 rounded-card border border-line bg-card p-5 text-sm text-body">
          <span>
            {channels[r.channel]}: <strong className={r.status === 'failed' ? 'text-danger' : 'text-strong'}>{label[r.status]}</strong>
            {r.error && <span className="text-muted"> ({r.error})</span>}
          </span>
          {r.status === 'failed' && (
            <ActionButton action={retryChannel.bind(null, r.id)} confirm={`Posting ulang ke ${channels[r.channel]} sekarang?`}>
              Coba Lagi
            </ActionButton>
          )}
        </li>
      ))}
    </ul>
  );
}
