import { waitUntil } from '@vercel/functions';
import { sendOwnerEmail } from '@/lib/email';
import { isWaId, messageText, type WaContent } from '@/lib/inbox';
import { inboxDeps } from '@/lib/inbox-deps';
import { applyDeliveryStatus, missingMigration, processInbound, statusFrom, storeInbound } from '@/lib/inbox-runner';
import { applyInvoiceStatus } from '@/lib/invoice-runner';
import { verifyMetaSignature } from '@/lib/meta';
import { getServiceClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const maxDuration = 60; // covers the AI answer written after Meta has its response

/**
 * WhatsApp callback from Meta: delivery status of reminders, invoices and inbox replies, and customer messages. Messages are
 * saved before Meta gets its answer; the AI part runs afterwards (lib/inbox-runner.ts).
 */
interface WaStatus {
  id?: string;
  status?: string;
  errors?: { code?: number; title?: string; error_data?: { details?: string } }[];
}
interface WaMessage extends WaContent {
  id?: string;
  from?: string;
  timestamp?: string;
}
interface WaPayload {
  entry?: { changes?: { field?: string; value?: { metadata?: { phone_number_id?: string }; statuses?: WaStatus[]; messages?: WaMessage[]; contacts?: { wa_id?: string; profile?: { name?: string } }[] } }[] }[];
}

/** Meta sends seconds since 1970. Never in the future, so a wrong clock cannot block later messages. */
function messageTime(timestamp?: string) {
  const ms = Number(timestamp) * 1000;
  return new Date(ms > 0 ? Math.min(ms, Date.now()) : Date.now());
}

export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const token = process.env.WA_VERIFY_TOKEN;
  if (token && params.get('hub.mode') === 'subscribe' && params.get('hub.verify_token') === token) {
    return new Response(params.get('hub.challenge') ?? '', { headers: { 'content-type': 'text/plain' } });
  }
  return new Response('Forbidden', { status: 403 });
}

export async function POST(request: Request) {
  const secret = process.env.WA_APP_SECRET;
  if (!secret) return new Response('Disabled', { status: 503 });
  const raw = await request.text();
  if (!verifyMetaSignature(raw, request.headers.get('x-hub-signature-256'), secret)) {
    return new Response('Unauthorized', { status: 401 });
  }
  const db = getServiceClient();
  if (!db) return new Response('Disabled', { status: 503 });

  let payload: WaPayload;
  try {
    payload = JSON.parse(raw) as WaPayload;
  } catch {
    return new Response('Bad request', { status: 400 });
  }
  const values = (payload.entry ?? []).flatMap((e) => e.changes ?? []).filter((c) => c.field === 'messages').map((c) => c.value);

  const inbox = inboxDeps(db);
  let retry = false;
  for (const value of values) {
    for (const s of value?.statuses ?? []) {
      const allowed = s.status ? statusFrom[s.status] : undefined;
      if (!s.id || !s.status || !allowed) continue;
      const e = s.errors?.[0];
      const reason = s.status === 'failed' ? `${e?.error_data?.details ?? e?.title ?? 'Tidak terkirim'}${e?.code ? ` (kode ${e.code})` : ''}`.slice(0, 500) : null;
      const { data, error } = await db
        .from('bill_reminders')
        .update({ status: s.status, error: reason })
        .eq('wa_message_id', s.id)
        .in('status', allowed)
        .select('id');
      if (error) return new Response('Retry', { status: 500 }); // Meta retries later
      if (reason && data?.length) {
        await sendOwnerEmail('Pengingat tagihan tidak sampai', `WhatsApp tidak dapat mengirim satu pengingat: ${reason}\n\nBuka /admin/tagihan untuk memeriksa.`);
      }
      if (!data?.length) {
        try {
          const invoice = await applyInvoiceStatus({ db, notify: sendOwnerEmail }, s.id, s.status, reason);
          if (invoice === 'done') continue;
          if (invoice === 'retry') retry = true;
        } catch (e) {
          // Without migration 0008 there are no invoices.
          if (!missingMigration(e)) retry = true;
        }
        try {
          if ((await applyDeliveryStatus(inbox, s.id, s.status, reason)) === 'retry') retry = true;
        } catch (e) {
          // Without migration 0007 there is no inbox, and reminders must keep working.
          if (!missingMigration(e)) retry = true;
        }
      }
    }
    // Another number on the same Meta app is not ours to answer.
    const number = value?.metadata?.phone_number_id;
    if (number && process.env.WA_PHONE_ID && number !== process.env.WA_PHONE_ID.trim()) continue;
    for (const m of value?.messages ?? []) {
      const content = messageText(m);
      if (!content || !m.id) continue;
      const waId = m.from;
      if (!waId || !isWaId(waId)) {
        // Meta can leave the number out. The inbox cannot answer such a chat, but the owner should know.
        await sendOwnerEmail('Pesan WhatsApp tanpa nomor', 'Ada pesan masuk tanpa nomor telepon, jadi tidak tampil di /admin/pesan. Periksa di WhatsApp Manager.');
        continue;
      }
      try {
        const id = await storeInbound(inbox, {
          waId,
          messageId: m.id,
          name: value?.contacts?.find((c) => c.wa_id === waId)?.profile?.name ?? '',
          at: messageTime(m.timestamp),
          ...content,
        });
        if (id !== null) {
          waitUntil(
            processInbound(inbox, waId, id).catch((e) => console.error('Inbox processing failed:', e instanceof Error ? e.message : 'unknown')),
          );
        }
      } catch (e) {
        console.error('Inbox message not saved:', e instanceof Error ? e.message : 'unknown');
        // Nowhere to save it: the owner gets the text by email, as before the inbox existed.
        const told =
          missingMigration(e) &&
          (await sendOwnerEmail(
            `Pesan WhatsApp dari +${waId}`,
            `${content.body.slice(0, 4000)}\n\nBalas lewat https://wa.me/${waId}\n\nKotak pesan belum aktif: jalankan migrasi 0007_inbox.sql.`,
          ));
        if (!told) retry = true;
      }
    }
  }
  // Meta sends everything again; what was handled already is recognised and skipped.
  return retry ? new Response('Retry', { status: 500 }) : new Response('OK');
}
