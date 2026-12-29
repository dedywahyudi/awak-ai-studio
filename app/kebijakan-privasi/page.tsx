import { pageMeta } from '@/lib/seo';
import { site } from '@/lib/site';
import { Container, PageHeader } from '@/components/ui/Section';

export const metadata = pageMeta({
  title: 'Kebijakan Privasi',
  description: `Bagaimana ${site.name} mengumpulkan, memakai, dan melindungi data yang Anda kirim lewat formulir, serta hak Anda atas data tersebut.`,
  path: '/kebijakan-privasi',
});

/**
 * TEMPLATE. Have a legal advisor review it against UU PDP (UU No. 27 Tahun 2022)
 * before launch, and update it whenever you add analytics, cookies, or new processors.
 */
export default function PrivacyPage() {
  return (
    <>
      <PageHeader eyebrow="Legal" title="Kebijakan Privasi" description="Terakhir diperbarui: Desember 2026." />
      <section className="bg-page pb-16 pt-0 md:pb-28">
        <Container className="max-w-3xl">
          <div className="prose-awak text-base leading-relaxed">
            <h2>Data yang kami kumpulkan</h2>
            <p>
              Saat Anda mengisi formulir, kami menerima nama, nama bisnis, nomor WhatsApp atau email, jenis
              kebutuhan, alamat (opsional), dan deskripsi yang Anda tulis. Kami juga mencatat
              halaman asal formulir.
            </p>
            <p>
              Saat Anda mengirim pesan ke nomor WhatsApp Business kami, kami menerima nomor, nama profil, isi pesan,
              dan waktunya. Foto dan berkas tidak kami unduh.
            </p>
            <p>
              Jika Anda menjadi klien, kami juga menyimpan email, NPWP (jika Anda berikan), tagihan, dan invoice Anda.
            </p>
            <h2>Untuk apa data dipakai</h2>
            <p>
              Hanya untuk menghubungi Anda terkait permintaan tersebut dan menyiapkan penawaran. Kami tidak
              menjual data Anda.
            </p>
            <p>
              Pesan WhatsApp dipakai untuk menjawab Anda. Sebagian balasan dapat disusun atau dikirim otomatis oleh asisten
              AI. Anda dapat meminta dibalas langsung oleh pemilik kapan saja.
            </p>
            <h2>Siapa yang memprosesnya</h2>
            <p>
              Data dikirim ke email kami lewat Resend, dan situs berjalan di Vercel. Analitik memakai Vercel Analytics tanpa cookie pelacak lintas situs.
            </p>
            <p>
              Data disimpan di Supabase. Invoice dikirim lewat WhatsApp (Meta) atau email (Resend). Pesan WhatsApp melewati Meta, dan isi percakapan dapat dikirim ke Anthropic, penyedia
              model AI, untuk menyusun balasan.
            </p>
            <h2>Berapa lama disimpan</h2>
            <p>
              Selama diperlukan untuk menindaklanjuti permintaan Anda. Anda dapat meminta data Anda dihapus
              kapan saja. Percakapan WhatsApp di sistem kami dihapus setelah 90 hari.
            </p>
            <h2>Hak Anda</h2>
            <p>
              Sesuai UU Pelindungan Data Pribadi, Anda berhak mengakses, memperbaiki, dan meminta penghapusan
              data Anda. Hubungi kami lewat halaman <a href="/audit-gratis">Audit Gratis</a>
              {site.email ? ` atau ${site.email}` : ''}.
            </p>
          </div>
        </Container>
      </section>
    </>
  );
}
