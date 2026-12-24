import type { ProductId } from '@/lib/pricing';

export interface Service {
  id: ProductId;
  icon: 'message-circle' | 'workflow' | 'globe';
  title: string;
  summary: string;
  forWho: string;
  bullets: string[];
}

/** Longer descriptions for /layanan. Prices come from lib/pricing.ts, not from here. */
export const services: Service[] = [
  {
    id: 'custom',
    icon: 'globe',
    title: 'Aplikasi Custom',
    summary:
      'Web dan aplikasi mobile untuk pekerjaan yang tidak pas dengan aplikasi siap pakai. Kami bangun dari alur kerja Anda, lalu merilisnya bertahap.',
    forWho: 'Bisnis yang masih mengandalkan kertas, spreadsheet terpisah, atau beberapa sistem yang tidak saling terhubung.',
    bullets: [
      'Web, aplikasi mobile, atau keduanya',
      'Bisa dirancang untuk dipakai tanpa sinyal',
      'Terhubung ke sistem yang sudah ada, setelah kami cek kecocokannya',
      'Fitur AI hanya di bagian yang membutuhkannya',
      'Diawali sesi perencanaan berbayar untuk menulis spesifikasi, lingkup, dan estimasi biaya',
      'Dibayar per tahap yang disepakati, dengan perawatan bulanan setelah rilis',
    ],
  },
  {
    id: 'otomatisasi',
    icon: 'workflow',
    title: 'Otomatisasi Admin',
    summary:
      'Pekerjaan admin yang berulang berjalan sendiri. Data berpindah, pengingat terkirim, dan draf dokumen tersusun tanpa salin-tempel.',
    forWho: 'Tim yang waktunya habis untuk memindahkan data, membuat invoice, dan menyusun laporan.',
    bullets: [
      'Hingga 5 alur kerja, dimulai dari yang paling mendesak',
      'Follow-up calon pelanggan yang belum dibalas',
      'Penawaran dan invoice disiapkan otomatis, dikirim setelah Anda setujui',
      'Pengingat janji temu, pembayaran, dan permintaan ulasan',
      'Terhubung ke WhatsApp, email, formulir, dan spreadsheet',
      'Dipantau dan diperbaiki bila ada alur yang gagal',
    ],
  },
  {
    id: 'ai-chat',
    icon: 'message-circle',
    title: 'Asisten AI',
    summary:
      'Menjawab pertanyaan berulang dari data bisnis Anda, 24 jam: harga, stok, jam buka, atau prosedur. Bila tidak yakin, percakapan diteruskan ke tim Anda.',
    forWho: 'Bisnis yang sering menerima pertanyaan yang sama dari pelanggan, mitra, atau tim sendiri.',
    bullets: [
      'Dipasang di WhatsApp, website, atau aplikasi Anda',
      'Menjawab berdasarkan dokumen dan data yang Anda setujui',
      'Diteruskan ke tim saat tidak yakin',
      'Laporan bulanan berisi pertanyaan yang belum terjawab',
      'Pilihan tambahan: booking dan pengingat janji temu',
    ],
  },
];
