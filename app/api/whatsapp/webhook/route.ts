import { sendOwnerEmail } from '@/lib/email';
import { verifyMetaSignature } from '@/lib/meta';
import { getServiceClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/**
 * WhatsApp callback from Meta: delivery status of reminders, and client replies (emailed to the owner, because a
 * number on the WhatsApp API has no normal inbox). Nothing is ever answered automatically.
 */
interface WaStatus {
  id?: string;
  status?: string;
  errors?: { code?: number; title?: string; error_data?: { details?: string } }[];
}
interface WaMessage {
  from?: string;
  type?: string;
  text?: { body?: string };
}
interface WaPayload {
  entry?: { changes?: { field?: string; value?: { statuses?: WaStatus[]; messages?: WaMessage[] } }[] }[];
}

/** Statuses can arrive out of order: only ever move forward. */
const from: Record<string, string[]> = {
  sent: ['sending'],
  delivered: ['sending', 'sent'],
  read: ['sending', 'sent', 'delivered'],
  failed: ['sending', 'sent'],
};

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

  for (const value of values) {
    for (const s of value?.statuses ?? []) {
      const allowed = s.status ? from[s.status] : undefined;
      if (!s.id || !allowed) continue;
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
    }
    for (const m of value?.messages ?? []) {
      if (!m.from) continue;
      const { data: client } = await db.from('clients').select('name').eq('whatsapp', m.from).limit(1).maybeSingle();
      const body = m.type === 'text' ? m.text?.body ?? '' : `(pesan ${m.type ?? 'lain'}, tidak bisa ditampilkan di email)`;
      await sendOwnerEmail(
        `Balasan WhatsApp dari ${client?.name ?? `+${m.from}`}`.replace(/\s+/g, ' '),
        `${body.slice(0, 4000)}\n\nBalas lewat https://wa.me/${m.from}`,
      );
    }
  }
  return new Response('OK');
}
