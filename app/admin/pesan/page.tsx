import Link from 'next/link';
import { Container } from '@/components/ui/Section';
import { Badge } from '@/components/ui/Badge';
import { AutoRefresh, ModeSwitch } from '@/components/admin/Inbox';
import { formatWib } from '@/lib/admin';
import { aiConfigured } from '@/lib/claude';
import { chatStates, type Conversation, type InboxMode } from '@/lib/inbox';
import { whatsappConfigured } from '@/lib/meta';
import { requireAdmin } from '@/lib/supabase/auth';
import { getServiceClient } from '@/lib/supabase/server';
import { cn } from '@/lib/utils';

const notice = 'rounded-card border border-danger bg-card p-5 text-sm text-body';

export default async function InboxPage({ searchParams }: { searchParams: { tampil?: string } }) {
  await requireAdmin();
  const db = getServiceClient();
  const all = searchParams.tampil === 'semua';

  let list = db?.from('wa_conversations').select('*').order('last_message_at', { ascending: false }).limit(100);
  if (list && !all) list = list.eq('state', 'needs_owner');
  const [chatRows, waiting, settings] = await Promise.all([
    list,
    db?.from('wa_conversations').select('wa_id', { count: 'exact', head: true }).eq('state', 'needs_owner'),
    db?.from('inbox_settings').select('mode').eq('id', 1).maybeSingle(),
  ]);
  const error = chatRows?.error || settings?.error;
  const chats = (chatRows?.data ?? []) as Conversation[];
  const mode = ((settings?.data as { mode: InboxMode } | null)?.mode ?? 'off');
  const [clientRows, messageRows] = db && chats.length
    ? await Promise.all([
        db.from('clients').select('name, whatsapp').in('whatsapp', chats.map((c) => c.wa_id)),
        db.from('wa_messages').select('id, body').in('id', chats.flatMap((c) => (c.last_in_id === null ? [] : [c.last_in_id]))),
      ])
    : [null, null];
  const clients = new Map(((clientRows?.data ?? []) as { name: string; whatsapp: string }[]).map((c) => [c.whatsapp, c.name]));
  const bodies = new Map(((messageRows?.data ?? []) as { id: number; body: string }[]).map((m) => [m.id, m.body]));

  const missing = [
    !whatsappConfigured() && 'WA_PHONE_ID dan WA_TOKEN (mengirim balasan)',
    !process.env.WA_APP_SECRET && 'WA_APP_SECRET (menerima pesan)',
    !aiConfigured() && 'ANTHROPIC_API_KEY (balasan AI)',
  ].filter(Boolean);

  return (
    <Container className="flex max-w-5xl flex-col gap-6">
      <AutoRefresh />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-strong">Pesan</h1>
        {db && !error && <ModeSwitch mode={mode} />}
      </div>

      {!db && <p className="text-danger">Supabase belum dikonfigurasi.</p>}
      {error && <p className="text-danger">Data gagal dimuat. Pastikan migrasi 0007_inbox.sql sudah dijalankan.</p>}
      {db && missing.length > 0 && (
        <p className={notice}>Belum diisi: {missing.join(', ')}. Langkahnya ada di docs/BILLING-AND-SOCIAL.md.</p>
      )}

      {db && !error && (
        <>
          <nav aria-label="Saring chat" className="flex gap-2">
            {[
              { href: '/admin/pesan', label: `Perlu Dibalas (${waiting?.count ?? 0})`, active: !all },
              { href: '/admin/pesan?tampil=semua', label: 'Semua', active: all },
            ].map((f) => (
              <Link
                key={f.href}
                href={f.href}
                aria-current={f.active ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-11 items-center rounded-[10px] border px-4 text-sm font-semibold',
                  f.active ? 'border-accent-ring text-strong' : 'border-line text-muted hover:text-strong',
                )}
              >
                {f.label}
              </Link>
            ))}
          </nav>
          {chats.length === 0 && (
            <p className="text-body">{all ? 'Belum ada pesan masuk ke nomor WhatsApp API Anda.' : 'Tidak ada chat yang menunggu balasan Anda.'}</p>
          )}
          <ul className="flex flex-col gap-3">
            {chats.map((c) => {
              const client = clients.get(c.wa_id);
              return (
                <li key={c.wa_id}>
                  <Link href={`/admin/pesan/${c.wa_id}`} className="flex flex-col gap-2 rounded-card border border-line bg-card p-5 transition hover:border-accent-ring md:flex-row md:items-center md:justify-between">
                    <span className="flex min-w-0 flex-col gap-1">
                      <span className="font-bold text-strong [overflow-wrap:anywhere]">
                        {client ?? (c.profile_name || `+${c.wa_id}`)}
                        {client && <span className="font-normal text-muted"> (klien)</span>}
                      </span>
                      <span className="line-clamp-2 text-sm text-body [overflow-wrap:anywhere]">{c.last_in_id !== null && bodies.get(c.last_in_id)}</span>
                      {c.state === 'needs_owner' && c.draft_reason && <span className="text-xs text-muted">{c.draft_reason}</span>}
                    </span>
                    <span className="flex shrink-0 flex-wrap items-center gap-3 text-sm text-body">
                      <Badge size="sm" tone={c.state === 'needs_owner' ? 'popular' : c.state === 'done' ? 'neutral' : 'soft'}>{chatStates[c.state]}</Badge>
                      <span>{formatWib(c.last_message_at)}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Container>
  );
}
