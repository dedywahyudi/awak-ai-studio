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

async function graph(path: string, token: string, body?: Record<string, unknown> | FormData): Promise<Record<string, unknown>> {
  const json = body && !(body instanceof FormData); // fetch sets the header for a form itself
  let res: Response;
  try {
    res = await fetch(`${base()}/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${token}`, ...(json ? { 'content-type': 'application/json' } : {}) },
      body: body instanceof FormData ? body : body && JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
      cache: 'no-store',
    });
  } catch {
    throw new MetaError('Tidak ada jawaban dari Meta.', true);
  }
  const answer = (await res.json().catch(() => null)) as { error?: { message?: string; code?: number } } | null;
  if (!res.ok || !answer || answer.error) {
    const detail = answer?.error?.message ?? `Meta menjawab ${res.status}`;
    throw new MetaError(`${detail}${answer?.error?.code ? ` (kode ${answer.error.code})` : ''}`, res.status >= 500 || (res.ok && !answer));
  }
  return answer as Record<string, unknown>;
}

const idOf = (value: unknown) => {
  if (typeof value !== 'string' || !value) throw new MetaError('Jawaban Meta tidak memuat ID.', true);
  return value;
};

/** Sends an approved template with positional body parameters. Returns the WhatsApp message id. */
export const sendWhatsAppTemplate = (to: string, template: string, params: string[]) => sendTemplate(to, template, params, []);

/** Sends an approved template with a PDF as header. The file goes to Meta directly and never gets a public link. */
export async function sendWhatsAppDocument(to: string, template: string, params: string[], file: { bytes: Uint8Array; filename: string }): Promise<string> {
  const form = new FormData();
  form.append('messaging_product', 'whatsapp');
  form.append('type', 'application/pdf');
  form.append('file', new Blob([new Uint8Array(file.bytes)], { type: 'application/pdf' }), file.filename);
  // Nothing is sent until the message itself, so a failed upload is always safe to retry.
  const id = await graph(`${env('WA_PHONE_ID')}/media`, env('WA_TOKEN'), form)
    .then((r) => idOf(r.id))
    .catch((e) => {
      throw new MetaError(`PDF gagal diunggah ke WhatsApp. ${e instanceof Error ? e.message : ''}`.trim());
    });
  return sendTemplate(to, template, params, [{ type: 'header', parameters: [{ type: 'document', document: { id, filename: file.filename } }] }]);
}

async function sendTemplate(to: string, template: string, params: string[], header: Record<string, unknown>[]): Promise<string> {
  const json = await graph(`${env('WA_PHONE_ID')}/messages`, env('WA_TOKEN'), {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: 'template',
    template: {
      name: template,
      language: { code: 'id' },
      components: [...header, { type: 'body', parameters: params.map((text) => ({ type: 'text', text })) }],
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

/** Nothing is public until the last request, so a failure before it is always safe to retry. */
const safe = (e: unknown): never => {
  throw new MetaError(e instanceof Error ? e.message : 'Gagal menyiapkan gambar.');
};
/** Stops preparing in time for the last request to get its full 20 seconds. */
const beforeDeadline = <T>(work: Promise<T>, ms: number): Promise<T> => {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new MetaError('Meta terlalu lama memproses gambar. Coba lagi.')), ms);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
};

interface PublishOptions {
  pollMs?: number;
  prepareMs?: number;
}

async function publishInstagram(caption: string, images: string[], { pollMs = 4000, prepareMs = 25_000 }: PublishOptions): Promise<string> {
  if (!images.length) throw new MetaError('Instagram membutuhkan gambar.');
  const user = env('IG_USER_ID');
  const token = env('IG_ACCESS_TOKEN');
  const container = async (body: Record<string, unknown>) => {
    const id = idOf((await graph(`${user}/media`, token, body)).id);
    for (let i = 0; ; i += 1) {
      const { status_code: status } = await graph(`${id}?fields=status_code`, token);
      if (status === 'FINISHED') return id;
      if (status === 'ERROR' || status === 'EXPIRED') throw new MetaError('Instagram menolak gambar ini. Coba gambar lain.');
      if (i >= 5) throw new MetaError('Instagram belum selesai memproses gambar. Coba lagi.');
      await new Promise((r) => setTimeout(r, pollMs));
    }
  };
  const prepare = async () => {
    if (images.length === 1) return container({ image_url: images[0], caption });
    const children = await Promise.all(images.map((image_url) => container({ image_url, is_carousel_item: true })));
    return container({ media_type: 'CAROUSEL', children: children.join(','), caption });
  };
  const ready = await (images.length === 1 ? prepare() : beforeDeadline(prepare(), prepareMs)).catch(safe);
  return idOf((await graph(`${user}/media_publish`, token, { creation_id: ready })).id);
}

async function publishFacebook(caption: string, images: string[], { prepareMs = 25_000 }: PublishOptions): Promise<string> {
  const page = env('FB_PAGE_ID');
  const token = env('FB_PAGE_ACCESS_TOKEN');
  if (images.length > 1) {
    const upload = Promise.all(images.map(async (url) => idOf((await graph(`${page}/photos`, token, { url, published: false })).id)));
    const photos = await beforeDeadline(upload, prepareMs).catch(safe);
    const post = await graph(`${page}/feed`, token, { message: caption, attached_media: photos.map((id) => ({ media_fbid: id })) });
    return idOf(post.id);
  }
  const json = images.length
    ? await graph(`${page}/photos`, token, { url: images[0], caption })
    : await graph(`${page}/feed`, token, { message: caption });
  return idOf(json.post_id ?? json.id);
}

export const publishToChannel = (channel: Channel, caption: string, images: string[], options: PublishOptions = {}) =>
  channel === 'instagram' ? publishInstagram(caption, images, options) : publishFacebook(caption, images, options);

/** Checks X-Hub-Signature-256 (HMAC-SHA256 of the raw body with the app secret). */
export function verifyMetaSignature(raw: string, header: string | null, appSecret: string): boolean {
  if (!header || !appSecret) return false;
  const expected = Buffer.from(`sha256=${createHmac('sha256', appSecret).update(raw, 'utf8').digest('hex')}`);
  const given = Buffer.from(header);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
