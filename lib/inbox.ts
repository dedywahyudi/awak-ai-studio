/** WhatsApp inbox: types, labels and the rules for what AI may send without the owner. Pure, no I/O. */
export const inboxModes = { off: 'Mati', draft: 'Draf', auto: 'Otomatis' } as const;
export type InboxMode = keyof typeof inboxModes;

export const chatStates = { new: 'Baru', sending: 'Mengirim', needs_owner: 'Perlu dibalas', ai_answered: 'Dijawab AI', done: 'Selesai' } as const;
export type ChatState = keyof typeof chatStates;

export const topics = ['umum', 'harga', 'diskon', 'keluhan', 'pembayaran', 'kontrak', 'jadwal', 'minta_orang', 'lain'] as const;
export type Topic = (typeof topics)[number];

export interface AiReply {
  reply: string;
  covered: boolean;
  handoff: boolean;
  topic: Topic;
  reason: string;
}

export interface Conversation {
  wa_id: string;
  profile_name: string;
  state: ChatState;
  taken_over: boolean;
  last_in_id: number | null;
  last_customer_at: string | null;
  last_message_at: string;
  draft: string | null;
  draft_reason: string | null;
  updated_at: string;
}

export const messageStatuses = {
  received: '', sending: 'Mengirim', sent: 'Terkirim', delivered: 'Sampai', read: 'Dibaca', failed: 'Gagal', uncertain: 'Tidak pasti',
} as const;
export type MessageStatus = keyof typeof messageStatuses;

export interface InboxMessage {
  id: number;
  created_at: string;
  wa_id: string;
  author: 'customer' | 'ai' | 'owner';
  kind: string;
  body: string;
  wa_message_id: string | null;
  status: MessageStatus;
  error: string | null;
}

export const MAX_AUTO_PER_DAY = 10;
export const MAX_REPLY = 4096; // WhatsApp text limit
const DAY_MS = 24 * 3_600_000;

export const aiIntro = (brand: string) =>
  `Anda terhubung dengan asisten AI ${brand}. Tulis "pemilik" bila ingin dibalas langsung oleh pemilik.`;

export const isWaId = (value: string) => /^\d{8,15}$/.test(value);

/** WhatsApp allows free-form replies only within 24 hours of the customer's last message. */
export const windowOpen = (lastCustomerAt: string | null, now = new Date()) =>
  lastCustomerAt !== null && now.getTime() - new Date(lastCustomerAt).getTime() < DAY_MS;

const kinds: Record<string, string> = {
  button: 'Tombol', interactive: 'Pilihan', image: 'Pesan foto', video: 'Pesan video', audio: 'Pesan suara', document: 'Pesan berkas', sticker: 'Stiker', location: 'Lokasi', contacts: 'Kontak',
};

export interface WaContent {
  type?: string;
  text?: { body?: string };
  image?: { caption?: string };
  video?: { caption?: string };
  document?: { caption?: string };
  button?: { text?: string };
  interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string } };
}

/** What to store for a message; null = not a message to answer (an emoji reaction). */
export function messageText(m: WaContent): { kind: string; body: string } | null {
  const kind = m.type ?? 'lain';
  if (kind === 'reaction') return null;
  if (kind === 'text') return { kind, body: m.text?.body ?? '' };
  const words =
    m.image?.caption ?? m.video?.caption ?? m.document?.caption ?? m.button?.text ?? m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title;
  const label = kinds[kind] ?? 'Pesan jenis lain';
  return { kind, body: words ? `${label}: ${words}` : label };
}

const count = '(?:\\d+|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|sebelas|belas|puluh|ratus|beberapa)';
const unit = '(?:menit|jam|hari|pekan|minggu|bulan|tahun)';
const month = '(?:januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)';
const any = (...parts: string[]) => new RegExp(parts.join('|'), 'i');

const MONEY = any(
  '\\brp\\b', '\\brp\\.?\\s*\\d', '\\b(?:idr|usd|sgd|myr|eur)\\b', '[$€£¥]', '\\b(?:rupiah|dolar|dollar)\\b',
  '\\d[\\d.,]*\\s*(?:rb|jt|k|m)\\b', '(?:\\b|\\d)(?:puluh|ratus|ribu|juta|miliar|triliun)(?:an)?\\b', '\\bse(?:puluh|ratus|ribu|juta|miliar)(?:an)?\\b',
  '\\d{4,}', '\\d[.,]\\d{3}', '\\d{3}[ -]\\d{3}', '\\b(?:separuh|setengah|potongan|diskon)\\b',
);
const PERCENT = /%|\bpersen\b/i;
const TIME = any(
  `\\b${count}\\s*(?:-\\s*\\d+\\s*)?${unit}(?:an)?\\b`, `\\bse${unit}(?!-)\\b`, `\\b(?:hari|pekan|minggu|bulan|tahun)\\s+(?:ini|depan)\\b`, `\\bakhir\\s+${unit}\\b`,
  '\\b(?:besok|lusa|segera)\\b', '\\bnanti\\s+(?:pagi|siang|sore|malam)\\b', '\\b(?:jam|pukul)\\s*\\d', "\\b(?:senin|selasa|rabu|kamis|jum'?at|sabtu|hari\\s+minggu)\\b",
  `\\b\\d{1,2}\\s+${month}\\b`, `\\b${month}\\s+\\d`, '\\btanggal\\s*\\d', '\\b\\d{1,2}[/-]\\d{1,2}\\b',
);
/** What someone trying to talk the AI into a commitment would aim for. */
const PROMISE = /\b(?:selamanya|setuju|sepakat|garansi|jamin|menjamin|dijamin|terjamin|pasti)\b/i;
const LINK = /(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:[/:@]\S*)?/gi;

function knownLink(link: string, allowed: string[]): boolean {
  try {
    const url = new URL(/^https?:\/\//i.test(link) ? link : `https://${link}`);
    return !url.username && !url.password && allowed.some((a) => new URL(a).host === url.host);
  } catch {
    return false;
  }
}

/** Checks the text itself, whatever the AI says about it. Holding a harmless reply is fine; sending a promise is not. */
export function replyTextBlock(reply: string, allowedLinks: string[]): string | null {
  if (!reply.trim()) return 'Balasan AI kosong';
  if (reply.length > 1000) return 'Balasan AI terlalu panjang';
  for (const link of reply.match(LINK) ?? []) if (!knownLink(link, allowedLinks)) return 'Balasan memuat tautan yang tidak dikenal';
  const text = reply.replace(LINK, ' ');
  if (MONEY.test(text)) return 'Balasan memuat angka atau harga';
  if (PERCENT.test(text)) return 'Balasan memuat persentase';
  if (TIME.test(text)) return 'Balasan memuat janji waktu';
  if (PROMISE.test(text)) return 'Balasan memuat janji';
  return null;
}

const topicReason: Record<Topic, string> = {
  umum: '', harga: 'Menyangkut harga', diskon: 'Menyangkut diskon', keluhan: 'Keluhan', pembayaran: 'Menyangkut pembayaran', kontrak: 'Menyangkut kontrak',
  jadwal: 'Menyangkut jadwal atau tenggat', minta_orang: 'Ingin dibalas pemilik', lain: 'Di luar pertanyaan umum',
};

/** Why this reply must wait for the owner, or null when it may be sent. AGENTS.md allows automatic replies only through here. */
export function autoSendBlock(i: {
  mode: InboxMode;
  kind: string;
  /** What the customer wrote since the last answer. */
  question: string;
  isClient: boolean;
  takenOver: boolean;
  recentAuto: number;
  ai: AiReply;
  allowedLinks: string[];
}): string | null {
  if (i.kind !== 'text') return 'Bukan pesan teks';
  if (i.takenOver) return 'Chat Anda ambil alih';
  if (i.isClient) return 'Pesan dari klien';
  if (/\bpemilik\b/i.test(i.question)) return topicReason.minta_orang; // promised in aiIntro
  if (i.ai.topic !== 'umum') return topicReason[i.ai.topic];
  if (i.ai.handoff) return i.ai.reason.trim().slice(0, 200) || 'AI meminta Anda membalas';
  if (!i.ai.covered) return 'Jawabannya tidak ada di informasi layanan';
  const text = replyTextBlock(i.ai.reply, i.allowedLinks);
  if (text) return text;
  if (i.recentAuto >= MAX_AUTO_PER_DAY) return `Sudah ${MAX_AUTO_PER_DAY} balasan otomatis dalam 24 jam`;
  return i.mode === 'auto' ? null : 'Mode draf';
}
