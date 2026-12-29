import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { discardDraft, markDone, setTakenOver } from '@/app/admin/pesan/actions';
import { ActionButton } from '@/components/admin/fields';
import { AutoRefresh, ReplyForm } from '@/components/admin/Inbox';
import { ConvertChatForm } from '@/components/admin/LeadForms';
import { Badge } from '@/components/ui/Badge';
import { Container } from '@/components/ui/Section';
import { formatWib } from '@/lib/admin';
import { chatStates, isWaId, messageStatuses, windowOpen, type Conversation, type InboxMessage } from '@/lib/inbox';
import { requireAdmin } from '@/lib/supabase/auth';
import { getServiceClient } from '@/lib/supabase/server';
import { cn } from '@/lib/utils';

const authors = { customer: 'Pelanggan', ai: 'Asisten AI', owner: 'Anda' } as const;

export default async function ChatPage({ params }: { params: { waId: string } }) {
  await requireAdmin();
  const db = getServiceClient();
  const { waId } = params;
  if (!db || !isWaId(waId)) notFound();
  const [{ data: chatRow }, { data: messageRows }, { data: clientRow, error: clientError }] = await Promise.all([
    db.from('wa_conversations').select('*').eq('wa_id', waId).maybeSingle(),
    db.from('wa_messages').select('*').eq('wa_id', waId).order('id', { ascending: false }).limit(100),
    db.from('clients').select('id, name').eq('whatsapp', waId).limit(1).maybeSingle(),
  ]);
  if (!chatRow) notFound();
  const chat = chatRow as Conversation;
  const messages = ((messageRows ?? []) as InboxMessage[]).reverse();
  const client = clientRow as { id: string; name: string } | null;
  const name = client?.name ?? (chat.profile_name || `+${waId}`);

  return (
    <Container className="flex max-w-3xl flex-col gap-6">
      <AutoRefresh />
      <Link href="/admin/pesan" className="inline-flex min-h-11 items-center gap-1.5 self-start text-sm text-link hover:text-white">
        <ArrowLeft size={16} aria-hidden="true" /> Semua pesan
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-strong [overflow-wrap:anywhere]">{name}</h1>
          <p className="flex flex-wrap items-center gap-3 text-sm text-muted">
            <span>+{waId}</span>
            <Badge size="sm" tone={chat.state === 'needs_owner' ? 'popular' : 'neutral'}>{chatStates[chat.state]}</Badge>
            {client && <Link href={`/admin/tagihan/klien/${client.id}`} className="inline-flex min-h-11 items-center text-link hover:text-white">Lihat klien</Link>}
          </p>
        </div>
        <ActionButton action={setTakenOver.bind(null, waId, !chat.taken_over)}>{chat.taken_over ? 'Aktifkan AI Lagi' : 'Ambil Alih'}</ActionButton>
      </div>

      {!client && !clientError && (
        <details className="rounded-card border border-line bg-card px-5 py-2">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-link hover:text-white">Jadikan Klien</summary>
          <ConvertChatForm waId={waId} name={chat.profile_name} />
        </details>
      )}

      <ol aria-label="Percakapan" className="flex flex-col gap-3">
        {messages.map((m) => {
          const bad = m.status === 'failed' || m.status === 'uncertain';
          return (
            <li
              key={m.id}
              className={cn('flex max-w-[85%] flex-col gap-1 rounded-card border p-4', m.author === 'customer' ? 'self-start border-line bg-card' : 'self-end border-line-strong bg-raised')}
            >
              <span className="text-xs font-semibold text-muted">{authors[m.author]}</span>
              <span className={cn('whitespace-pre-wrap text-strong [overflow-wrap:anywhere]', m.kind !== 'text' && 'italic text-body')}>{m.body}</span>
              <span className={cn('text-xs', bad ? 'text-danger' : 'text-muted')}>
                {[formatWib(m.created_at), messageStatuses[m.status], bad && m.error].filter(Boolean).join(' · ')}
              </span>
            </li>
          );
        })}
      </ol>

      <section aria-label="Balas" className="flex flex-col gap-4 rounded-card border border-line bg-card p-5">
        {chat.draft_reason && <p className="text-sm text-body">Menunggu Anda: {chat.draft_reason}</p>}
        {windowOpen(chat.last_customer_at) ? (
          <ReplyForm waId={waId} draft={chat.draft} lastInId={chat.last_in_id} />
        ) : (
          <p className="text-sm text-body">
            Sudah lebih dari 24 jam sejak pesan terakhir pelanggan. WhatsApp tidak mengizinkan balasan bebas. Tunggu pelanggan menulis lagi.
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          {chat.draft && <ActionButton action={discardDraft.bind(null, waId, chat.last_in_id)}>Buang Draf</ActionButton>}
          {chat.state !== 'done' && <ActionButton action={markDone.bind(null, waId, chat.last_in_id)}>Tandai Selesai</ActionButton>}
        </div>
      </section>
    </Container>
  );
}
