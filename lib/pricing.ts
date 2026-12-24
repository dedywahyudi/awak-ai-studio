import { shortIdr } from '@/lib/utils';

/**
 * Single source of truth for prices. Every page (home, /layanan,
 * JSON-LD) reads from here, so a price change is a one-line edit.
 * All amounts are IDR. `setup: null` = no setup fee.
 */
/**
 * Price display switch. false = "Harga sesuai permintaan": no amounts anywhere (cards, pages, FAQ, AI knowledge
 * feed), but every service still says there is a monthly fee after setup. The amounts below stay as the
 * internal reference. Set to true to show "mulai dari" prices again.
 */
export const showPrices = false;

export type ProductId = 'ai-chat' | 'otomatisasi' | 'custom';
export type CategoryId = 'layani-pelanggan' | 'operasional' | 'bangun';

/**
 * Service categories group products by the job the customer wants done, not by technology.
 * Add a new product by giving it a categoryId; add a new category only for a new job.
 */
export const categories: { id: CategoryId; name: string; job: string }[] = [
  { id: 'layani-pelanggan', name: 'Layani Pelanggan', job: 'Balas, catat, dan tindak lanjuti pelanggan Anda.' },
  { id: 'operasional', name: 'Operasional', job: 'Pekerjaan admin yang berulang berjalan sendiri.' },
  { id: 'bangun', name: 'Bangun', job: 'Aplikasi dan sistem khusus yang dibuat dari nol.' },
];

/**
 * Starter packages inside Otomatisasi. Each is one workflow; the Rp 10 jt setup covers up to
 * five workflows, so packages carry no separate price. Only status 'live' is shown on the site.
 */
export const otomatisasiPackages = [
  {
    id: 'follow-up-lead',
    name: 'Follow-up Lead',
    job: 'Lead baru yang tidak dibalas diingatkan otomatis ke tim dan ke calon klien.',
    status: 'live',
  },
  {
    id: 'penawaran-otomatis',
    name: 'Penawaran Otomatis',
    job: 'Penawaran dan invoice dibuat dari data permintaan, siap dikirim setelah Anda setujui.',
    status: 'live',
  },
  {
    id: 'pengingat-ulasan',
    name: 'Pengingat dan Ulasan',
    job: 'Pengingat janji temu atau pembayaran, lalu permintaan ulasan setelah layanan selesai.',
    status: 'live',
  },
] as const;

export interface Product {
  id: ProductId;
  categoryId: CategoryId;
  name: string;
  tagline: string;
  setup: number | null;
  monthly: number;
  features: string[];
  ctaLabel: string;
  featured?: boolean;
  badge?: string;
}

/** Optional add-on for Asisten AI: appointment booking and WhatsApp reminders. Monthly range, IDR. */
export const bookingModule = { name: 'Booking dan pengingat', from: 500_000, to: 1_000_000 } as const;

export const products: Product[] = [
  {
    id: 'custom',
    categoryId: 'bangun',
    name: 'Aplikasi Custom',
    tagline: 'Web dan aplikasi mobile yang mengikuti cara kerja bisnis Anda.',
    setup: 25_000_000,
    monthly: 3_000_000,
    features: [
      'Web, aplikasi mobile, atau keduanya',
      'Terhubung ke sistem yang sudah ada, setelah kami cek kecocokannya',
      'Fitur AI hanya di bagian yang membutuhkannya',
      'Diawali sesi perencanaan berbayar untuk menetapkan lingkup',
      'Dibayar per tahap, dengan perawatan bulanan setelah rilis',
    ],
    ctaLabel: 'Tanya via WhatsApp',
    featured: true,
  },
  {
    id: 'otomatisasi',
    categoryId: 'operasional',
    name: 'Otomatisasi Admin',
    tagline: 'Pekerjaan admin yang berulang berjalan sendiri.',
    setup: 15_000_000,
    monthly: 2_500_000,
    features: [
      'Hingga 5 alur kerja, dimulai dari yang paling mendesak',
      'Follow-up dan pengingat berjalan otomatis sesuai aturan Anda',
      'Penawaran dan invoice menunggu persetujuan Anda',
      'Terhubung ke WhatsApp, email, formulir, dan spreadsheet',
      'Dipantau dan diperbaiki bila ada alur yang gagal',
    ],
    ctaLabel: 'Tanya via WhatsApp',
  },
  {
    id: 'ai-chat',
    categoryId: 'layani-pelanggan',
    name: 'Asisten AI',
    tagline: 'Menjawab pertanyaan berulang dari data bisnis Anda, 24 jam.',
    setup: 10_000_000,
    monthly: 2_000_000,
    features: [
      'Dipasang di WhatsApp, website, atau aplikasi Anda',
      'Menjawab berdasarkan dokumen dan data yang Anda setujui',
      'Diteruskan ke tim saat tidak yakin',
      'Laporan bulanan berisi pertanyaan yang belum terjawab',
    ],
    ctaLabel: 'Tanya via WhatsApp',
  },
];

/** The two products shown as cards. Custom is shown as a separate contact band. */
export const customProduct = products.find((p) => p.id === 'custom') as Product;

export const getProduct = (id: ProductId) => products.find((p) => p.id === id) as Product;

/** Small label above the big price. */
export const priceLabel = showPrices ? 'Mulai dari' : 'Harga';

/** Big line on a card: the first thing the buyer pays, or "Estimasi setelah audit". */
export const headlinePrice = (p: Product) => (showPrices ? shortIdr(p.setup ?? p.monthly) : 'Estimasi setelah audit');

/** Small line under the big price. Always says there is a monthly fee. */
export const priceNote = (p: Product) => {
  if (!showPrices) {
    return p.setup === null
      ? 'Biaya bulanan, tanpa biaya setup'
      : 'Biaya awal sekali, lalu biaya bulanan';
  }
  return p.setup === null
    ? '/ bulan, tanpa biaya setup'
    : `${p.id === 'custom' ? 'build' : 'setup'} + ${shortIdr(p.monthly)} / bulan`;
};

/** Sentence under the price section: how the number is reached. */
export const priceDisclaimer = showPrices
  ? 'Harga di atas adalah titik awal; angka final kami tulis setelah konsultasi.'
  : 'Estimasi ditulis sebelum Anda membayar. Setelah sistem berjalan, ada biaya bulanan untuk perawatan dan pemantauan.';

/** Used in the discovery FAQ. Edit if you change the discovery fee. */
export const discoveryRange = 'Rp 2–5 jt';

/**
 * Free entry offer, shown as a band above the cards (not a card). It is a lead magnet:
 * keep it bounded (one conversation, one short written summary) so it stays cheap to deliver.
 */
export const auditProduct = {
  name: 'Audit Kebutuhan Gratis',
  turnaroundDays: 3,
  tagline: 'Ceritakan pekerjaan yang paling menyita waktu. Kami bantu menilai solusinya, termasuk bila jawabannya belum perlu AI.',
  features: [
    'Satu sesi konsultasi tentang cara kerja dan masalah bisnis Anda',
    'Ringkasan tertulis berisi kebutuhan Anda dan layanan yang paling masuk akal',
    'Estimasi biaya bila Anda ingin lanjut, sebelum membayar apa pun',
  ],
  ctaLabel: 'Minta Audit Gratis',
  href: '/audit-gratis',
} as const;
