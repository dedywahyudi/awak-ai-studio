import { site } from '@/lib/site';
import { auditProduct, bookingModule, categories, otomatisasiPackages, products, showPrices } from '@/lib/pricing';
import { shortIdr } from '@/lib/utils';
import { services } from '@/content/services';
import { pricingFaq } from '@/content/faq';
import { waLink } from '@/lib/whatsapp';

/**
 * Plain-text knowledge base for the AI assistants (lead qualifier, WhatsApp assistant,
 * blog writer). Built from the same files that render the website, so prices and
 * services quoted by automation can never drift from what the site says.
 */
export function buildKnowledgeBase(): string {
  const out: string[] = [];

  out.push(`# ${site.name}`);
  out.push(`${site.description}`);
  out.push(`Tagline: ${site.tagline}`);
  out.push(`Lokasi: ${site.city}, ${site.region}. Kontak WhatsApp: ${waLink()}`);
  out.push('');

  out.push(showPrices ? '## Layanan dan harga (mulai dari)' : '## Layanan (harga sesuai permintaan)');
  for (const p of products) {
    const service = services.find((s) => s.id === p.id);
    const price = !showPrices
      ? p.setup === null
        ? 'harga sesuai permintaan, biaya bulanan tanpa biaya setup'
        : `harga sesuai permintaan, ${p.id === 'custom' ? 'biaya build' : 'biaya setup'} sekali lalu biaya bulanan`
      : p.setup === null
        ? `${shortIdr(p.monthly)} per bulan, tanpa biaya setup`
        : `${shortIdr(p.setup)} ${p.id === 'custom' ? 'build' : 'setup'} + ${shortIdr(p.monthly)} per bulan`;
    out.push(`### ${p.name}: ${price}`);
    out.push(service?.summary ?? p.tagline);
    if (service) out.push(`Cocok untuk: ${service.forWho}`);
    const cat = categories.find((c) => c.id === p.categoryId);
    if (cat) out.push(`Kategori: ${cat.name} (${cat.job})`);
    out.push(...p.features.map((f) => `- ${f}`));
    if (p.id === 'otomatisasi') {
      out.push('Paket awal (satu alur kerja per paket, termasuk dalam biaya setup):');
      out.push(...otomatisasiPackages.filter((k) => k.status === 'live').map((k) => `- ${k.name}: ${k.job}`));
    }
    out.push('');
  }

  out.push(`### ${auditProduct.name}: gratis, tanpa kewajiban (penawaran awal)`);
  out.push(auditProduct.tagline);
  out.push(...auditProduct.features.map((f) => `- ${f}`));
  out.push('- Setelah tes, estimasi biaya perbaikan ditulis sebelum klien membayar apa pun');
  out.push('');
  out.push(
    showPrices
      ? `### Modul tambahan Asisten AI: ${bookingModule.name}, ${shortIdr(bookingModule.from)} sampai ${shortIdr(bookingModule.to)} per bulan`
      : `### Modul tambahan Asisten AI: ${bookingModule.name}, biaya bulanan tambahan (harga sesuai permintaan)`,
  );
  out.push('Pemesanan janji temu lewat WhatsApp dan pengingat otomatis. Cocok untuk klinik, salon, bengkel, kursus.');
  out.push('');

  out.push('## Aturan harga');
  out.push(
    showPrices
      ? '- Semua harga adalah titik awal. Angka final ditulis setelah konsultasi, sebelum klien membayar.'
      : '- Harga tidak dipublikasikan: semua harga sesuai permintaan. Jangan menyebut atau memperkirakan angka. Arahkan calon klien ke konsultasi atau Audit Gratis, tulis estimasi hanya oleh pemilik.',
  );
  out.push('- Semua layanan berbayar punya biaya bulanan setelah setup selesai.');
  out.push('- Biaya WhatsApp Business API dibayar langsung oleh klien ke penyedia.');
  out.push('');

  out.push('## Syarat WhatsApp Business API');
  out.push('Umumnya dibutuhkan NIB, NPWP, nomor +62 yang belum terdaftar di WhatsApp, halaman bisnis, dan website; akta pendirian untuk PT. Syarat bisa berbeda per penyedia, jadi minta calon klien memastikannya bersama kami.');
  out.push('');

  out.push('## FAQ');
  for (const f of pricingFaq) {
    out.push(`Q: ${f.q}`);
    out.push(`A: ${f.a}`);
    out.push('');
  }

  out.push('## Cara kerja');
  out.push('1. Konsultasi gratis. 2. Proposal dan estimasi tertulis. 3. Pengembangan bertahap. 4. Launch dan pelatihan, lalu pemantauan bulanan.');
  out.push('');

  out.push('## Batasan (jangan dijanjikan)');
  out.push('- Tidak menjanjikan peringkat Google, jumlah penjualan, atau angka hasil tertentu.');
  out.push('- Tidak menjual jasa backlink otomatis, follower, atau spam.');
  out.push('- Tidak ada diskon atau harga khusus tanpa persetujuan pemilik.');

  return out.join('\n');
}
