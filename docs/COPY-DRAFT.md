# Website copy draft

Status: DRAFT for review, 2026-12-24. Nothing here is live and no page has been changed.

**Positioning:** custom systems for business operations, with AI where it helps.
**Main reader:** owner or operations lead of a mid-sized business in Sumatera Utara.
**Main action:** request the free audit.

How to read the markers:

- **[ISI: ...]** = a fact only you know. Do not publish until filled. If you have no answer, delete the line.
- **[KONFIRMASI]** = wording based on what the site already says, but not verified. Confirm or delete.

---

## 1. Homepage (`app/page.tsx`, `lib/site.ts`)

### Hero

| Element | Now | Draft |
|---|---|---|
| Eyebrow | Medan — AI Labs untuk bisnis | Medan — Sistem dan AI untuk operasional bisnis |
| Headline | Maksimalkan potensi AI untuk bisnis Anda. | **Kurangi pekerjaan berulang di bisnis Anda.** |
| Text | AI Chat, Otomatisasi, dan Solusi Custom, dibangun di atas data... | Kami pelajari cara kerja Anda dulu, lalu bangun aplikasi, otomatisasi, atau asisten AI yang memang dibutuhkan. Bila belum perlu AI, kami katakan. |
| Main button | Minta Audit Gratis | Minta Audit Gratis (keep) |
| Second button | Lihat Layanan | Lihat Proyek |

Headline alternatives:

- **Sistem yang mengikuti cara kerja bisnis Anda.** Stronger on custom work.
- **Mulai dari masalah Anda, bukan dari teknologinya.** Stronger on honesty, less concrete.

### Three reasons under the hero

1. **15+ tahun pengalaman**: Dari bisnis lokal sampai perusahaan global, termasuk lewat Topcoder dan Distributed.
2. **Langsung dengan engineer senior**: Orang yang mendengar kebutuhan Anda juga yang membangun sistemnya.
3. **Dibuat sesuai cara kerja Anda**: Bukan template. Sistem mengikuti data dan alur kerja yang sudah berjalan.

### Services section

- Eyebrow: 01 — Layanan
- Headline: Mulai dari audit gratis, lanjut jika Anda setuju. (keep)
- Text: Tiga cara kami membantu. Belum yakin mana yang cocok? Audit gratis membantu Anda memilih.

### Projects section

Remove the second set of service cards ("Layanan untuk bisnis Anda"). The pricing cards directly above already cover them.

- Eyebrow: 02 — Proyek
- Headline: Sistem yang pernah kami bangun.
- Text: Dari usaha kecil sampai perusahaan besar. Lihat cara kerja setiap sistem, langkah demi langkah.
- Cards: ERP, panen kelapa sawit, command center. Fixed, not random.
- Button: Lihat Semua Proyek

### Closing

- Headline: Ceritakan pekerjaan yang paling menyita waktu.
- Text: Kami bantu menilai apa yang perlu dibangun, dan apa yang belum perlu.

### Search and sharing

- Page title: Awak AI Labs: aplikasi custom, otomatisasi, dan asisten AI untuk bisnis
- Site description: Aplikasi custom, otomatisasi kerja admin, dan asisten AI untuk bisnis di Medan dan sekitarnya. Mulai dari audit gratis, ditangani langsung engineer senior.

---

## 2. Services (`content/services.ts`, `lib/pricing.ts`, `ServicesScroll.tsx`)

Suggested order: Aplikasi Custom, Otomatisasi Admin, Asisten AI. This puts the service your projects prove first. Move the "Mulai dari sini" badge from AI Chat to the free audit.

### Page intro

- Headline: Tiga layanan. Satu tujuan: pekerjaan lebih ringan.
- Text: Bangun sistem sesuai bisnis Anda, otomatiskan pekerjaan admin, dan jawab pertanyaan pelanggan.
- Meta description: Aplikasi custom, otomatisasi admin, dan asisten AI untuk bisnis. Lingkup dan estimasi biaya ditulis sebelum Anda membayar.

### Aplikasi Custom (now Solusi Custom)

- **Short:** Web dan aplikasi mobile yang mengikuti cara kerja bisnis Anda.
- **Summary:** Untuk pekerjaan yang tidak pas dengan aplikasi siap pakai. Kami bangun dari alur kerja Anda, lalu merilisnya bertahap.
- **Cocok untuk:** Bisnis yang masih mengandalkan kertas, spreadsheet terpisah, atau beberapa sistem yang tidak saling terhubung.
- **Yang Anda dapat:**
  - Web, aplikasi mobile, atau keduanya
  - Bisa dirancang untuk dipakai tanpa sinyal
  - Terhubung ke sistem yang sudah ada, setelah kami cek kecocokannya
  - Fitur AI hanya di bagian yang membutuhkannya
  - Dibayar per tahap yang disepakati
  - Perawatan bulanan setelah rilis
- **Sebelum mulai:** Sesi perencanaan berbayar untuk menulis spesifikasi, lingkup, dan estimasi biaya.

IoT, CCTV and sensors are left out until you confirm which ones you would take on.

### Otomatisasi Admin (now Otomatisasi)

- **Short:** Pekerjaan admin yang berulang berjalan sendiri.
- **Summary:** Data berpindah, pengingat terkirim, dan draf dokumen tersusun tanpa salin-tempel.
- **Cocok untuk:** Tim yang waktunya habis untuk memindahkan data, membuat invoice, dan menyusun laporan.
- **Yang Anda dapat:**
  - Hingga 5 alur kerja, dimulai dari yang paling mendesak
  - Follow-up calon pelanggan yang belum dibalas
  - Penawaran dan invoice disiapkan otomatis, dikirim setelah Anda setujui
  - Pengingat janji temu, pembayaran, dan permintaan ulasan
  - Terhubung ke WhatsApp, email, formulir, dan spreadsheet
  - Dipantau dan diperbaiki bila ada alur yang gagal

Replace "disetujui Anda sebelum terkirim" everywhere with:

> Follow-up dan pengingat berjalan otomatis sesuai aturan Anda. Penawaran dan invoice menunggu persetujuan Anda.

### Asisten AI (now AI Chat)

- **Short:** Menjawab pertanyaan berulang dari data bisnis Anda, 24 jam.
- **Summary:** Asisten menjawab pertanyaan tentang harga, stok, jam buka, atau prosedur. Bila tidak yakin, percakapan diteruskan ke tim Anda.
- **Cocok untuk:** Bisnis yang sering menerima pertanyaan yang sama dari pelanggan, mitra, atau tim sendiri.
- **Yang Anda dapat:**
  - Dipasang di WhatsApp, website, atau aplikasi Anda
  - Menjawab berdasarkan dokumen dan data yang Anda setujui
  - Diteruskan ke tim saat tidak yakin
  - Laporan bulanan berisi pertanyaan yang belum terjawab
  - Data tidak dipakai melatih model [KONFIRMASI]
  - Pilihan tambahan: booking dan pengingat janji temu

"Jawaban berasal dari data Anda, bukan karangan model" is softened to "berdasarkan". No AI assistant can promise zero wrong answers.

### Price wording

- Price line: Estimasi setelah audit (now "Hubungi untuk penawaran")
- Note: Biaya awal sekali, lalu biaya bulanan
- Under the cards: Estimasi ditulis sebelum Anda membayar. Setelah sistem berjalan, ada biaya bulanan untuk perawatan dan pemantauan.
- Card button: Tanya via WhatsApp (now "Hubungi Kami"; the button already opens WhatsApp)

---

## 3. About (`app/tentang/page.tsx`)

- **Headline:** Satu engineer senior, dibantu AI.
- **Intro:** "Awak" dalam bahasa Medan berarti kita atau orang kita. Kami bekerja seperti itu: dekat, terus terang, dan ikut memikirkan masalah Anda.
- **Why we exist:** Banyak bisnis kehabisan waktu untuk pekerjaan yang sama setiap hari. Alatnya sudah ada. Yang sering kurang adalah orang yang memahami cara kerja Anda, lalu memasangnya dengan benar.
- **Quote:** Anda berbicara langsung dengan engineer yang membangun sistem Anda, dari audit sampai perawatan.

Principles:

1. **Estimasi tertulis di awal**: Lingkup dan biaya ditulis sebelum Anda membayar.
2. **Hal penting tetap Anda putuskan**: Anda menentukan apa yang boleh berjalan sendiri dan apa yang perlu persetujuan.
3. **Data tetap milik Anda**: Akun, data, dan akses tetap atas nama Anda, termasuk bila Anda berhenti. [KONFIRMASI]

Team section:

- Headline: Satu penanggung jawab dari awal sampai akhir.
- Text: Dedy Wahyudi menangani desain, pengembangan, dan pengujian, dengan bantuan AI di setiap tahap. Lebih sedikit serah terima, dan Anda selalu tahu harus bertanya kepada siapa.

This drops "kru" and the comparison with a six-person team, which invites the question "what if you are unavailable?". Prepare an honest answer to that: **[ISI: rencana cadangan bila Anda berhalangan]**

---

## 4. Projects (`content/projects.ts`)

Projects page intro: **Sistem yang pernah kami bangun.** Pilih proyek untuk melihat masalahnya, cara kerjanya, dan peran AI bila ada.

New structure for every project page: **Masalah → Yang kami bangun → Peran kami → Hasil**. The existing step-by-step process stays below it.

The AI sentences are kept separate so each description still works without them.

### 1. ERP untuk grup perusahaan (featured)

- **Summary:** Penjualan, proyek, anggaran, pengadaan, layanan purnajual, dan SDM dalam satu sistem.
- **Masalah:** [ISI: apa yang terjadi sebelum ada sistem ini?]
- **Yang kami bangun:** ERP yang mengikuti proyek dari peluang penjualan, kontrak, dan anggaran sampai penagihan, dengan dasbor untuk direksi.
- **AI:** Prakiraan anggaran dan penjualan, tanya-jawab atas data, dan ringkasan untuk direksi. [KONFIRMASI: hapus yang belum benar-benar ada]
- **Peran kami:** [ISI]
- **Hasil:** [ISI]

### 2. Aplikasi panen kelapa sawit (featured)

- **Summary:** Mandor mencatat kehadiran, lokasi, dan hasil panen langsung di kebun, juga saat tidak ada sinyal.
- **Masalah:** Pencatatan harus tetap berjalan di kebun yang tidak selalu punya sinyal. [KONFIRMASI] [ISI: cara pencatatan sebelumnya]
- **Yang kami bangun:** Aplikasi mobile dengan peta GPS, akses sesuai peran, dan sinkronisasi saat perangkat kembali online.
- **AI:** Menghitung janjang, membaca plat truk, dan memprediksi panen bulanan. [KONFIRMASI]
- **Peran kami:** [ISI]
- **Hasil:** [ISI]

### 3. Command center acara dan lalu lintas (featured)

- **Summary:** Rencanakan acara besar di peta 2D dan 3D, simulasikan lalu lintas, lalu bagikan rencananya sebagai PDF.
- **Masalah:** Penutupan jalan untuk acara besar berdampak ke jalan di sekitarnya, dan dampaknya perlu dilihat sebelum hari acara. [KONFIRMASI]
- **Yang kami bangun:** Sistem peta untuk menyusun objek dan rute, menjalankan simulasi, dan memantau pergerakan.
- **AI:** Memprediksi jalan yang akan padat, menyarankan jalur alternatif, dan memperkirakan waktu tiba. [KONFIRMASI]
- **Peran kami:** Memimpin desain dan pengembangan.
- **Hasil:** [ISI]

### 4. Sistem pemeriksaan kebun koperasi sawit (merges two entries)

Combines "Konsol web sistem kendali internal" and "Aplikasi mobile inspeksi kebun". Redirect the removed page to the one you keep.

- **Summary:** Ketua Kelompok memeriksa kebun lewat ponsel, juga tanpa sinyal. Admin koperasi meninjau hasilnya dan menyusun laporan di web.
- **Masalah:** Pemeriksaan setiap persil perlu tercatat rapi untuk kendali internal koperasi. [KONFIRMASI] [ISI: cara sebelumnya]
- **Yang kami bangun:** Aplikasi Android dengan 12 bagian pemeriksaan dan foto berlokasi, terhubung ke konsol web untuk data anggota, peta, dan laporan Excel.
- **AI:** Tanpa AI.
- **Peran kami:** [ISI]
- **Hasil:** [ISI]

### 5. Aplikasi analisis citra medis

- **Summary:** Aplikasi web yang membantu tenaga ahli menilai aliran darah pada citra angiografi kasus stroke iskemik.
- **Masalah:** [ISI: bagaimana penilaian dilakukan sebelumnya?]
- **Yang kami bangun:** Alur empat langkah dari pemilihan berkas DICOM sampai probabilitas skor mTICI dan peta aliran darah.
- **AI:** Computer vision memperkirakan skor untuk ditinjau tenaga ahli. Hasilnya bukan diagnosis.
- **Peran kami:** Mengembangkan dan memelihara frontend dan backend.
- **Hasil:** [ISI]

The current summary says the app predicts post-procedure results, while its process says it scores the initial condition. This draft claims neither. **[ISI: mana yang benar?]**

### 6. Pengumuman penutupan dan pengalihan jalan

- **Summary:** Gambar pengalihan jalan di peta sekali, lalu terbitkan sebagai poster, halaman ponsel, dan peta untuk situs web.
- **Masalah:** Warga perlu tahu jalan mana yang ditutup, kapan, dan harus lewat mana.
- **Yang kami bangun:** Editor peta yang menghasilkan poster A4 dengan kode QR dan peta yang selalu menampilkan versi terbitan terbaru.
- **AI:** Tanpa AI.
- **Peran kami:** [ISI]
- **Hasil:** [ISI]

### 7. Marketplace jual beli bisnis manufaktur

- **Summary:** Calon pembeli mencari bisnis manufaktur kecil, dan pemilik mendapat perkiraan nilai bisnisnya.
- **Masalah:** Pemilik dan calon pembeli membutuhkan titik awal yang sama untuk membicarakan nilai bisnis. [KONFIRMASI]
- **Yang kami bangun:** Pencarian dan profil perusahaan, verifikasi pemilik, penilaian bisnis, dan riwayat valuasi.
- **AI:** Memperkirakan valuasi dari data publik perusahaan.
- **Peran kami:** [ISI]
- **Hasil:** [ISI]

### 8. Asisten sesi persiapan dan pemulihan

- **Summary:** Pengguna menceritakan momen yang dihadapi lewat chat, lalu mendapat rangkaian sesi latihan yang sesuai.
- **Masalah:** [ISI: untuk siapa, dan pada momen apa?]
- **Yang kami bangun:** Platform web yang menyusun sesi, memutarnya, dan mencatat perubahan yang dirasakan pengguna.
- **AI:** Memahami kebutuhan lewat percakapan dan membantu menyusun sesi.
- **Peran kami:** [ISI]
- **Hasil:** [ISI]

This is your closest proof for Asisten AI, so link to it from that service.

### 9. Platform liga Beyblade X

- **Summary:** Panitia mengelola pendaftaran, kartu anggota, turnamen, dan peringkat lewat satu panel.
- **Masalah:** [ISI: cara panitia mengelola liga sebelumnya]
- **Yang kami bangun:** Pendaftaran dengan verifikasi, kartu QR, arsip hasil, dan perhitungan poin otomatis.
- **AI:** Prediksi performa, ringkasan turnamen, tanya-jawab, dan rekomendasi combo. [KONFIRMASI: hapus yang belum benar-benar ada]
- **Peran kami:** [ISI]
- **Hasil:** [ISI]

---

## 5. Free audit (`app/audit-gratis/page.tsx`, `lib/pricing.ts`)

- **Headline:** Ketahui dulu apa yang sebenarnya Anda butuhkan. (keep)
- **Text:** Ceritakan pekerjaan yang paling menyita waktu. Kami bantu menilai solusinya, termasuk bila jawabannya belum perlu AI.
- **Yang Anda dapat:**
  - Satu sesi konsultasi tentang cara kerja dan masalah bisnis Anda
  - Ringkasan tertulis dalam 3 hari kerja
  - Estimasi biaya bila Anda ingin lanjut, sebelum membayar apa pun

In code, the number of days keeps coming from `auditProduct.turnaroundDays`.

---

## 6. What I need from you

1. Is the positioning right: custom systems first, AI second?
2. Do you approve the three new service names?
3. Which AI features really exist in ERP, Beyblade, harvest and command center?
4. For the three featured projects: the problem, your role and one real result each.
5. May you show the client names, logos and screenshots now on the site?

Renaming services also affects the FAQ, footer, hero illustration, lead form options and automation categories (`automation/build.mjs`), so they should change together.
