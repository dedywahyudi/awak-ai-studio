import type { SupabaseClient } from '@supabase/supabase-js';
import {
  aiIntro,
  autoSendBlock,
  MAX_REPLY,
  windowOpen,
  type AiReply,
  type ChatState,
  type Conversation,
  type InboxMessage,
  type InboxMode,
} from './inbox.ts';
import { inboxPrompt } from './inbox-prompt.ts';

/**
 * WhatsApp inbox: stores messages, then sends an AI answer or leaves the chat to the owner. Whoever sends first
 * claims the chat with one conditional update, so a message is never answered twice and the owner always wins.
 */
export interface InboxDeps {
  db: SupabaseClient;
  brand: string;
  knowledge: () => string;
  allowedLinks: string[];
  aiReady: boolean;
  now?: () => Date;
  wait: (ms: number) => Promise<void>;
  ask: (system: string, messages: { role: 'user' | 'assistant'; content: string }[]) => Promise<AiReply>;
  send: (to: string, body: string) => Promise<string>;
  /** Emails the owner. Never include message text: email is a second copy that the 90-day clean-up cannot reach. */
  notify: (subject: string, text: string) => Promise<boolean>;
}

export interface Inbound {
  waId: string;
  messageId: string;
  name: string;
  at: Date;
  kind: string;
  body: string;
}

const BURST_MS = 5_000;
const HISTORY = 10;
const STALE_MS = 10 * 60_000;
const DAY_MS = 24 * 3_600_000;
export const RETENTION_DAYS = 90;
const UNCERTAIN = 'Status pengiriman tidak pasti. Tanyakan ke pelanggan sebelum mengirim lagi.';

type Result<T> = { data: T; error: { message: string; code?: string } | null };
const must = <T>({ data, error }: Result<T>): T => {
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return data;
};
/** True when migration 0007 has not been run. */
export const missingMigration = (e: unknown) => ['42703', '42P01', 'PGRST204', 'PGRST205'].includes((e as { code?: string })?.code ?? '');
const clock = (deps: { now?: () => Date }) => deps.now?.() ?? new Date();
const isDuplicate = (r: { error: { code?: string } | null }) => r.error?.code === '23505';

async function getChat(db: SupabaseClient, waId: string) {
  return must(await db.from('wa_conversations').select('*').eq('wa_id', waId).maybeSingle()) as Conversation | null;
}

/** Saves a customer message. Returns its row id, or null when it was already handled (Meta resends). */
export async function storeInbound({ db }: Pick<InboxDeps, 'db'>, m: Inbound): Promise<number | null> {
  const at = m.at.toISOString();
  const inserted = await db
    .from('wa_messages')
    .insert({ wa_id: m.waId, author: 'customer', kind: m.kind, body: m.body.slice(0, 4096), wa_message_id: m.messageId, status: 'received', created_at: at })
    .select('id')
    .single();
  let id: number;
  if (isDuplicate(inserted)) {
    // Normally done already. If the first attempt stopped before saving the chat, finish it now.
    id = (must(await db.from('wa_messages').select('id').eq('wa_message_id', m.messageId).single()) as { id: number }).id;
    const chat = await getChat(db, m.waId);
    if (chat?.last_customer_at && new Date(chat.last_customer_at) >= m.at) return null;
  } else {
    id = (must(inserted) as { id: number }).id;
  }

  const latest = { ...(m.name ? { profile_name: m.name.slice(0, 120) } : {}), last_in_id: id, last_customer_at: at, last_message_at: at };
  const created = await db.from('wa_conversations').insert({ wa_id: m.waId, state: 'new', taken_over: false, ...latest }).select('wa_id');
  if (!isDuplicate(created)) {
    must(created);
    return id;
  }
  // A chat that already waits for the owner keeps waiting. The state can change in between, hence the third try.
  for (const waiting of [false, true, false]) {
    const query = waiting
      ? db.from('wa_conversations').update(latest).eq('state', 'needs_owner')
      : db.from('wa_conversations').update({ ...latest, state: 'new' }).neq('state', 'needs_owner');
    const rows = must(await query.eq('wa_id', m.waId).lte('last_customer_at', at).select('wa_id')) as unknown[];
    if (rows.length) break;
  }
  return id;
}

/** Moves a chat from one state to another. False when something else changed it first. */
async function move(db: SupabaseClient, waId: string, from: ChatState, change: Record<string, unknown>) {
  return (must(await db.from('wa_conversations').update(change).eq('wa_id', waId).eq('state', from).select('wa_id')) as unknown[]).length > 0;
}

/** Sends a saved outgoing message and records the outcome. */
async function deliver(deps: Pick<InboxDeps, 'db' | 'send'>, rowId: number, waId: string, body: string) {
  let row: { status: 'sent' | 'failed' | 'uncertain'; wa_message_id?: string; error: string | null };
  try {
    row = { status: 'sent', wa_message_id: await deps.send(waId, body), error: null };
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Gagal mengirim.';
    const uncertain = Boolean((e as { uncertain?: boolean })?.uncertain);
    row = { status: uncertain ? 'uncertain' : 'failed', error: (uncertain ? `${message} ${UNCERTAIN}` : message).slice(0, 500) };
  }
  must(await deps.db.from('wa_messages').update(row).eq('id', rowId).select('id'));
  return row;
}

const readMode = async (db: SupabaseClient) =>
  ((must(await db.from('inbox_settings').select('mode').eq('id', 1).maybeSingle()) as { mode: InboxMode } | null)?.mode ?? 'off');

export async function processInbound(deps: InboxDeps, waId: string, inboundId: number): Promise<'skipped' | 'sent' | 'needs_owner'> {
  const { db } = deps;
  await deps.wait(BURST_MS); // several messages in a row get one answer, from the run of the last one
  const chat = await getChat(db, waId);
  if (!chat || chat.last_in_id !== inboundId) return 'skipped';

  const client = must(await db.from('clients').select('name').eq('whatsapp', waId).limit(1).maybeSingle()) as { name: string } | null;
  // By arrival (id), ending at this message: Claude needs the customer's message last.
  const recent = (must(
    await db.from('wa_messages').select('*').eq('wa_id', waId).lte('id', inboundId).order('id', { ascending: false }).limit(HISTORY),
  ) as InboxMessage[]).reverse();
  const latestKind = recent.at(-1)?.kind ?? 'text';
  // A photo sent just before the question belongs to it.
  const unanswered = recent.slice(recent.findLastIndex((m) => m.author !== 'customer') + 1);
  const kind = unanswered.find((m) => m.kind !== 'text')?.kind ?? 'text';

  const toOwner = async (reason: string, draft: string | null, from: ChatState = 'new') => {
    const note = { draft, draft_reason: reason };
    const alerted = await move(db, waId, from, { ...note, state: 'needs_owner' });
    if (alerted) {
      const name = (client?.name || chat.profile_name || `+${waId}`).replace(/\s+/g, ' ');
      await deps.notify(`WhatsApp perlu dibalas: ${name}`, `${name} menunggu balasan Anda.\nAlasan: ${reason}\n\nBuka /admin/pesan untuk membalas.`);
      return 'needs_owner' as const;
    }
    // Already waiting: refresh the draft, unless a newer message or an answer came in.
    const rows = must(
      await db.from('wa_conversations').update(note).eq('wa_id', waId).eq('state', 'needs_owner').eq('last_in_id', inboundId).select('wa_id'),
    ) as unknown[];
    return rows.length ? ('needs_owner' as const) : ('skipped' as const);
  };

  if (chat.taken_over) return toOwner('Chat Anda ambil alih', null);
  if ((await readMode(db)) === 'off') return toOwner('Balasan AI mati', null);
  if (!deps.aiReady) return toOwner('AI belum terhubung', null);
  if (latestKind !== 'text') return toOwner('Bukan pesan teks', null);

  const messages: { role: 'user' | 'assistant'; content: string }[] = [];
  for (const m of recent) {
    if (m.status === 'failed') continue; // the customer never saw it
    const role = m.author === 'customer' ? 'user' : 'assistant';
    const last = messages.at(-1);
    if (last?.role === role) last.content += `\n${m.body}`;
    else if (last || role === 'user') messages.push({ role, content: m.body });
  }

  let ai: AiReply;
  try {
    ai = await deps.ask(inboxPrompt(deps.brand, deps.knowledge()), messages);
  } catch (e) {
    console.error('Inbox AI failed:', e instanceof Error ? e.name : 'unknown');
    return (await isLatest()) ? toOwner('AI tidak menjawab', null) : 'skipped';
  }
  if (!(await isLatest())) return 'skipped';

  const now = clock(deps);
  const sentByAi = must(await db.from('wa_messages').select('id, created_at, status').eq('wa_id', waId).eq('author', 'ai')) as Pick<InboxMessage, 'created_at' | 'status'>[];
  const block = autoSendBlock({
    mode: await readMode(db), // the owner may have switched it off meanwhile
    kind,
    question: messages.at(-1)?.content ?? '',
    isClient: client !== null,
    takenOver: false, // checked by the claim below
    recentAuto: sentByAi.filter((m) => now.getTime() - new Date(m.created_at).getTime() < DAY_MS).length,
    ai,
    allowedLinks: deps.allowedLinks,
  });
  const draft = ai.reply.trim() || null;
  if (block) return toOwner(block, draft);

  const claimed = must(
    await db
      .from('wa_conversations')
      .update({ state: 'sending' })
      .eq('wa_id', waId)
      .eq('last_in_id', inboundId)
      .eq('state', 'new')
      .eq('taken_over', false)
      .select('wa_id'),
  ) as unknown[];
  if (!claimed.length) return (await isLatest()) ? toOwner('Chat menunggu balasan Anda', draft) : 'skipped';

  const introduced = sentByAi.some((m) => ['sent', 'delivered', 'read'].includes(m.status));
  const body = introduced ? ai.reply.trim() : `${aiIntro(deps.brand)}\n\n${ai.reply.trim()}`;
  const outgoing = await db
    .from('wa_messages')
    .insert({ wa_id: waId, author: 'ai', kind: 'text', body, status: 'sending', reply_to: inboundId, created_at: now.toISOString() })
    .select('id')
    .single();
  if (isDuplicate(outgoing)) return 'skipped';
  const row = await deliver(deps, (must(outgoing) as { id: number }).id, waId, body);
  if (row.status !== 'sent') return toOwner(row.error ?? 'Gagal mengirim', draft, 'sending');
  await move(db, waId, 'sending', { state: 'ai_answered', draft: null, draft_reason: null, last_message_at: now.toISOString() });
  return (await reopenIfFailed(deps, waId, (outgoing.data as { id: number }).id)) ? 'needs_owner' : 'sent';

  async function isLatest() {
    return (await getChat(db, waId))?.last_in_id === inboundId;
  }
}

const NOT_DELIVERED = 'Balasan terakhir tidak sampai';

/** Gives a closed chat back to the owner because the answer never arrived. */
async function reopen(deps: Pick<InboxDeps, 'db'> & Partial<Pick<InboxDeps, 'notify'>>, waId: string) {
  const rows = must(
    await deps.db.from('wa_conversations').update({ state: 'needs_owner', draft_reason: NOT_DELIVERED }).eq('wa_id', waId).in('state', ['ai_answered', 'done']).select('wa_id'),
  ) as unknown[];
  if (rows.length) await deps.notify?.('Balasan WhatsApp tidak sampai', 'Satu balasan tidak dapat dikirim oleh WhatsApp.\n\nBuka /admin/pesan untuk memeriksa.');
}

/** Meta can report a failure while the chat is still being closed. */
async function reopenIfFailed(deps: Parameters<typeof reopen>[0], waId: string, rowId: number) {
  const row = must(await deps.db.from('wa_messages').select('status').eq('id', rowId).maybeSingle()) as { status: string } | null;
  if (row?.status !== 'failed') return false;
  await reopen(deps, waId);
  return true;
}

/**
 * The owner's own reply. Takes the chat over before sending, so AI cannot answer at the same time.
 * seenId is the newest customer message on the owner's screen: a chat with a newer one stays open.
 */
export async function sendOwnerReply(
  deps: Pick<InboxDeps, 'db' | 'send' | 'now'>,
  waId: string,
  text: string,
  clientKey: string,
  seenId: number | null,
): Promise<{ ok: boolean; message: string }> {
  const { db } = deps;
  const body = text.trim();
  if (!body) return { ok: false, message: 'Tulis balasan dulu.' };
  if (body.length > MAX_REPLY) return { ok: false, message: 'Balasan maksimal 4.096 karakter.' };
  const chat = await getChat(db, waId);
  if (!chat) return { ok: false, message: 'Chat tidak ditemukan.' };
  const now = clock(deps);
  if (!windowOpen(chat.last_customer_at, now)) return { ok: false, message: 'Sudah lebih dari 24 jam sejak pesan terakhir pelanggan.' };

  const inserted = await db
    .from('wa_messages')
    .insert({ wa_id: waId, author: 'owner', kind: 'text', body, status: 'sending', client_key: clientKey, created_at: now.toISOString() })
    .select('id')
    .single();
  if (isDuplicate(inserted)) {
    const { status } = must(await db.from('wa_messages').select('status').eq('client_key', clientKey).single()) as { status: string };
    return ['sent', 'delivered', 'read'].includes(status)
      ? { ok: true, message: 'Balasan sudah dikirim.' }
      : { ok: false, message: 'Pesan ini sudah diproses. Lihat statusnya di percakapan.' };
  }
  const id = (must(inserted) as { id: number }).id;
  must(await db.from('wa_conversations').update({ taken_over: true, state: 'sending' }).eq('wa_id', waId).select('wa_id'));

  const row = await deliver(deps, id, waId, body);
  if (row.status !== 'sent') {
    await move(db, waId, 'sending', { state: 'needs_owner' });
    return { ok: false, message: row.error ?? 'Gagal mengirim.' };
  }
  const closed = { draft: null, last_message_at: now.toISOString() };
  if (seenId !== null) {
    must(
      await db.from('wa_conversations').update({ ...closed, state: 'done', draft_reason: null }).eq('wa_id', waId).eq('state', 'sending').eq('last_in_id', seenId).select('wa_id'),
    );
  }
  const newer = await move(db, waId, 'sending', { ...closed, state: 'needs_owner', draft_reason: 'Ada pesan baru' });
  if (await reopenIfFailed({ db }, waId, id)) return { ok: false, message: `${NOT_DELIVERED}.` };
  return { ok: true, message: newer ? 'Balasan dikirim. Ada pesan baru dari pelanggan.' : 'Balasan dikirim.' };
}

/** Statuses can arrive out of order: only ever move forward. */
export const statusFrom: Record<string, string[]> = {
  sent: ['sending'],
  delivered: ['sending', 'sent'],
  read: ['sending', 'sent', 'delivered'],
  failed: ['sending', 'sent'],
};

/**
 * Delivery status from Meta for a message sent from the inbox. Unknown ids and statuses are ignored, except a failure
 * that may belong to a message whose id is still being saved: 'retry' asks Meta to report it again.
 */
export async function applyDeliveryStatus(
  deps: Pick<InboxDeps, 'db' | 'notify'>,
  messageId: string,
  status: string,
  error: string | null,
): Promise<'done' | 'retry'> {
  const { db } = deps;
  const allowed = statusFrom[status];
  if (!allowed) return 'done';
  // Asked first, so a message saved in between is found by the update below.
  const pending = status === 'failed' ? (must(await db.from('wa_messages').select('id').eq('status', 'sending').limit(1)) as unknown[]) : [];
  const rows = must(
    await db.from('wa_messages').update({ status, error }).eq('wa_message_id', messageId).in('status', allowed).select('wa_id'),
  ) as { wa_id: string }[];
  if (status !== 'failed') return 'done';
  if (rows[0]) await reopen(deps, rows[0].wa_id);
  else if (pending.length) return 'retry';
  return 'done';
}

/** Every 15 minutes: hands chats whose processing died to the owner, and deletes old messages. */
export async function sweepInbox(deps: Pick<InboxDeps, 'db' | 'notify' | 'now'>): Promise<{ stuck: number; deleted: number }> {
  const { db } = deps;
  const now = clock(deps).getTime();
  const stale = new Date(now - STALE_MS).toISOString();
  const old = new Date(now - RETENTION_DAYS * DAY_MS).toISOString();

  must(await db.from('wa_messages').update({ status: 'uncertain', error: UNCERTAIN }).eq('status', 'sending').lt('created_at', stale).select('id'));
  const stuck = must(
    await db
      .from('wa_conversations')
      .update({ state: 'needs_owner', draft_reason: 'Pemrosesan terhenti' })
      .in('state', ['new', 'sending'])
      .lt('updated_at', stale)
      .select('wa_id'),
  ) as unknown[];
  if (stuck.length) await deps.notify('WhatsApp perlu dibalas', `${stuck.length} chat belum terjawab.\n\nBuka /admin/pesan untuk membalas.`);

  const deleted = must(await db.from('wa_messages').delete().lt('created_at', old).select('id')) as unknown[];
  must(await db.from('wa_conversations').delete().lt('last_message_at', old).select('wa_id'));
  return { stuck: stuck.length, deleted: deleted.length };
}
