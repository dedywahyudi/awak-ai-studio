import { createHmac, timingSafeEqual } from 'node:crypto';

/** Meta Graph API calls: WhatsApp messages, Instagram and Facebook Page posts. Server only. */

/** `uncertain` = Meta may have accepted the request (timeout, 5xx). Never retry those without a human check. */
export class MetaError extends Error {
  readonly uncertain: boolean;
  constructor(message: string, uncertain = false) {
    super(message);
    this.uncertain = uncertain;
  }
}

const env = (name: string) => process.env[name]?.trim() ?? '';
const base = () => env('META_GRAPH_BASE') || 'https://graph.facebook.com/v26.0';

export const whatsappConfigured = () => Boolean(env('WA_PHONE_ID') && env('WA_TOKEN'));
export const channelConfigured = (channel: 'instagram' | 'facebook') =>
  channel === 'instagram'
    ? Boolean(env('IG_USER_ID') && env('IG_ACCESS_TOKEN'))
    : Boolean(env('FB_PAGE_ID') && env('FB_PAGE_ACCESS_TOKEN'));

async function graph(path: string, token: string, body?: Record<string, unknown>): Promise<Record<string, unknown>> {
  let res: Response;
  try {
    res = await fetch(`${base()}/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20_000),
      cache: 'no-store',
    });
  } catch {
    throw new MetaError('Tidak ada jawaban dari Meta.', true);
  }
  const json = (await res.json().catch(() => null)) as { error?: { message?: string; code?: number } } | null;
  if (!res.ok || !json || json.error) {
    const detail = json?.error?.message ?? `Meta menjawab ${res.status}`;
    throw new MetaError(`${detail}${json?.error?.code ? ` (kode ${json.error.code})` : ''}`, res.status >= 500 || (res.ok && !json));
  }
  return json as Record<string, unknown>;
}

const idOf = (value: unknown) => {
  if (typeof value !== 'string' || !value) throw new MetaError('Jawaban Meta tidak memuat ID.', true);
  return value;
};

/** Sends an approved template with positional body parameters. Returns the WhatsApp message id. */
export async function sendWhatsAppTemplate(to: string, template: string, params: string[]): Promise<string> {
  const json = await graph(`${env('WA_PHONE_ID')}/messages`, env('WA_TOKEN'), {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: 'template',
    template: {
      name: template,
      language: { code: 'id' },
      components: [{ type: 'body', parameters: params.map((text) => ({ type: 'text', text })) }],
    },
  });
  return idOf((json.messages as { id?: string }[] | undefined)?.[0]?.id);
}

/** Sends a free-form text. WhatsApp accepts it only within 24 hours of the customer's last message. */
export async function sendWhatsAppText(to: string, body: string): Promise<string> {
  const json = await graph(`${env('WA_PHONE_ID')}/messages`, env('WA_TOKEN'), {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: 'text',
    text: { body },
  });
  return idOf((json.messages as { id?: string }[] | undefined)?.[0]?.id);
}

export type Channel = 'instagram' | 'facebook';

async function publishInstagram(caption: string, imageUrl: string | null, pollMs: number): Promise<string> {
  if (!imageUrl) throw new MetaError('Instagram membutuhkan gambar.');
  const user = env('IG_USER_ID');
  const token = env('IG_ACCESS_TOKEN');
  // Nothing is public until media_publish, so a failure before it is always safe to retry.
  const safe = (e: unknown) => {
    throw new MetaError(e instanceof Error ? e.message : 'Gagal menyiapkan gambar.');
  };
  const container = idOf((await graph(`${user}/media`, token, { image_url: imageUrl, caption }).catch(safe)).id);
  for (let i = 0; ; i += 1) {
    const { status_code: status } = await graph(`${container}?fields=status_code`, token).catch(safe);
    if (status === 'FINISHED') break;
    if (status === 'ERROR' || status === 'EXPIRED') throw new MetaError('Instagram menolak gambar ini. Coba gambar lain.');
    if (i >= 5) throw new MetaError('Instagram belum selesai memproses gambar. Coba lagi.');
    await new Promise((r) => setTimeout(r, pollMs));
  }
  return idOf((await graph(`${user}/media_publish`, token, { creation_id: container })).id);
}

async function publishFacebook(caption: string, imageUrl: string | null): Promise<string> {
  const page = env('FB_PAGE_ID');
  const token = env('FB_PAGE_ACCESS_TOKEN');
  const json = imageUrl
    ? await graph(`${page}/photos`, token, { url: imageUrl, caption })
    : await graph(`${page}/feed`, token, { message: caption });
  return idOf(json.post_id ?? json.id);
}

export const publishToChannel = (channel: Channel, caption: string, imageUrl: string | null, pollMs = 4000) =>
  channel === 'instagram' ? publishInstagram(caption, imageUrl, pollMs) : publishFacebook(caption, imageUrl);

/** Checks X-Hub-Signature-256 (HMAC-SHA256 of the raw body with the app secret). */
export function verifyMetaSignature(raw: string, header: string | null, appSecret: string): boolean {
  if (!header || !appSecret) return false;
  const expected = Buffer.from(`sha256=${createHmac('sha256', appSecret).update(raw, 'utf8').digest('hex')}`);
  const given = Buffer.from(header);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
