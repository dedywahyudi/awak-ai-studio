import { MAX_BODY, MAX_TITLE } from './content.ts';

/**
 * Instructions and answer shapes for the content studio. The API enforces the shape; lengths and counts are checked
 * afterwards by the schemas in lib/content.ts. Voice rules match automation/prompts/brand-voice.md.
 */
const base = (brand: string, sources: string) => `Anda menulis konten atas nama ${brand}. Pemilik akan memeriksa dan menyunting setiap draf sebelum tayang.

Gaya:
- Bahasa Indonesia yang jelas dan hangat, seperti pekerja profesional yang bicara dengan sesama. Gunakan "Anda", bukan "kamu".
- Kalimat pendek dan spesifik. Tanpa emoji, tanpa seruan berlebihan, tanpa jargon pemasaran ("revolusioner", "terdepan", "solusi terbaik"). Jangan memakai istilah "UMKM".

Fakta:
- Gunakan hanya TOPIK, CATATAN dan SUMBER di bawah. Jangan mengarang angka, statistik, nama klien, testimoni, kutipan, atau hasil.
- Klaim yang tidak didukung sumber itu ditandai "[PERLU DIVERIFIKASI: ...]" di tempatnya, atau lebih baik tidak ditulis.
- Jangan menjanjikan peringkat, penjualan, atau hasil tertentu. Jangan menyebut harga kecuali tertulis di SUMBER, dan hanya sebagai "mulai dari".

SUMBER:
${sources}`;

const text = { type: 'string' };
const object = (properties: Record<string, object>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });

const shapes = {
  instagram: object({ slides: { type: 'array', items: object({ title: text, body: text }) }, caption: text, hashtags: { type: 'array', items: text } }),
  tiktok: object({ script: text, caption: text }),
};
const tasks = {
  instagram: `instagram: carousel 5 sampai 7 slide. Tiap slide berisi "title" (maksimal 8 kata dan ${MAX_TITLE} karakter) dan "body" (maksimal 25 kata dan ${MAX_BODY} karakter), teks biasa tanpa Markdown. Slide pertama adalah pembuka yang membuat orang menggeser. Slide terakhir adalah ajakan ringan. "caption": 60 sampai 120 kata, kalimat pertama berdiri sendiri sebagai pembuka, tanpa hashtag di dalamnya. "hashtags": 5 sampai 8 yang relevan.`,
  tiktok: `tiktok: "script" adalah naskah suara video 30 sampai 45 detik (80 sampai 110 kata): pembuka 3 detik, tiga poin, penutup, dipisah baris kosong, hanya kata yang diucapkan. "caption": satu atau dua kalimat, dengan paling banyak 5 hashtag di akhir.`,
};
export type DraftPart = keyof typeof tasks;

export const draftPrompt = (brand: string, sources: string, parts: DraftPart[]) => ({
  system: `${base(brand, sources)}\n\nTUGAS: tulis draf dari TOPIK dan CATATAN pengguna untuk:\n${parts.map((p) => `- ${tasks[p]}`).join('\n')}`,
  schema: object(Object.fromEntries(parts.map((p) => [p, shapes[p]]))),
});

export const rewritePrompt = (brand: string, sources: string, part: DraftPart) => ({
  system: `${base(brand, sources)}\n\nTUGAS: tulis ulang DRAF SEKARANG sesuai ARAHAN pengguna. Bila tidak ada arahan, buat versi lain yang lebih baik dengan sudut pandang berbeda. Format:\n- ${tasks[part]}`,
  schema: shapes[part],
});

export const articlePrompt = (brand: string, sources: string) => ({
  system: `${base(brand, sources)}

TUGAS: tulis satu draf artikel blog dari TOPIK dan CATATAN pengguna.
- "content": 600 sampai 900 kata, Markdown, mulai dari paragraf pembuka tanpa judul H1. Gunakan H2 untuk bagian. Praktis untuk pemilik dan tim bisnis di Indonesia, dengan langkah yang bisa dikerjakan. Penutup satu kalimat ajakan ringan berkonsultasi.
- "title": maksimal 70 karakter, sentence case. "excerpt": satu sampai dua kalimat, maksimal 180 karakter.
- "slug": huruf kecil, angka, dan tanda hubung saja, maksimal 70 karakter.
- "category": "Proyek" hanya bila topiknya proyek nyata di SUMBER; selain itu "Tips Digital" atau "AI untuk UMKM".`,
  schema: object({ title: text, slug: text, excerpt: text, category: { type: 'string', enum: ['AI untuk UMKM', 'Proyek', 'Tips Digital'] }, content: text }),
});

export const ideasPrompt = (brand: string, sources: string) => ({
  system: `${base(brand, sources)}

TUGAS: usulkan tepat 5 topik konten media sosial yang berbeda, masing-masing satu kalimat pendek (maksimal 100 karakter), berguna bagi pemilik bisnis dan bisa ditulis dari SUMBER. Jangan mengulang topik yang disebut pengguna.`,
  schema: object({ ideas: { type: 'array', items: text } }),
});

export const topicMessage = (topic: string, note: string) => `TOPIK: ${topic}\n\nCATATAN: ${note || '(tidak ada)'}`;
