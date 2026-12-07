/**
 * Selected projects for /proyek and the detail pages. Facts only: what the screens show and what the
 * founder's profile states. No invented results or numbers. The AI block appears only where AI use is evident.
 * Screenshots: public/images/projects/<slug>/NN.jpg (optimised copies; originals stay local in public/projects/).
 */
export type ProcessIcon =
  | 'file' | 'upload' | 'code' | 'award' | 'scan' | 'layers' | 'chart' | 'map' | 'link' | 'rss' | 'message'
  | 'log-in' | 'map-pin' | 'route' | 'car' | 'users' | 'check' | 'sliders' | 'list' | 'play' | 'camera' | 'bell'
  | 'search' | 'building' | 'shield' | 'history' | 'refresh' | 'leaf' | 'trending' | 'briefcase' | 'coins'
  | 'truck' | 'headset' | 'gauge';

export interface ProcessStep {
  icon: ProcessIcon;
  title: string;
  body: string;
}

export interface ProjectImage {
  src: string;
  alt: string;
  width: number;
  height: number;
}

export interface Project {
  slug: string;
  title: string;
  /** Year or years, shown on the card and the page. For some projects inferred from dates visible in the screens. */
  period: string;
  /** Still in beta: listed first and marked. */
  beta?: boolean;
  /** Card text. */
  summary: string;
  tags: string[];
  industry: string;
  /** Which AI the project uses: short label for the card, one line for the detail page. `none` = no AI. */
  aiUsed: { label: string; detail: string; none?: boolean };
  platform: string;
  intro: string;
  /** Key features. */
  points: string[];
  /** The infographic: how the product works, step by step. */
  process: ProcessStep[];
  /** How AI is used. Only where it is evident; otherwise omitted. */
  ai?: { title: string; body: string }[];
  stack: string[];
  gallery: ProjectImage[];
  /** Showcase video. When set, the detail page plays it instead of the gallery (the gallery then only feeds the card cover). */
  video?: { src: string; poster: string; alt: string; /** Phone recording: shown in a narrow device frame. */ portrait?: boolean };
  /** Other cuts of the showcase video (for example 9:16 and 4:5 for social media), offered as downloads under the player. */
  videoCuts?: { label: string; src: string }[];
  /** Index of the gallery image used on the list card (defaults to the first). */
  coverIndex?: number;
}

const projectList: Project[] = [
  {
    slug: 'aplikasi-web-ai-bidang-medis',
    title: 'Aplikasi web AI untuk bidang medis',
    period: '2025 – 2026',
    beta: true,
    summary:
      'Aplikasi web yang menganalisis pola aliran darah dan memprediksi hasil pascaprosedur. Kami mengerjakan frontend dan backend-nya.',
    tags: ['React', 'PostgreSQL', 'AI'],
    industry: 'Kesehatan',
    aiUsed: { label: 'Computer vision', detail: 'Computer vision untuk citra medis (DICOM): analisis angiografi dan probabilitas skor mTICI.' },
    platform: 'Aplikasi web',
    intro:
      'Aplikasi web berbasis AI untuk menilai reperfusi pada kasus stroke iskemik (skor mTICI), dengan menganalisis citra angiografi dan pola aliran darah.',
    points: [
      'Mengembangkan dan memelihara frontend dan backend aplikasi.',
      'Alur analisis empat langkah: pilih berkas DICOM, lokalisasi titik masuk, pilih fase kapiler, analisis.',
      'Menampilkan probabilitas skor mTICI serta peta peak height dan AUC.',
      'Hasil menjadi masukan bagi tenaga ahli, bukan keputusan akhir.',
    ],
    process: [
      { icon: 'upload', title: 'Pilih berkas DICOM', body: 'Pengguna memilih citra angiografi satu kasus, tampak lateral dan frontal.' },
      { icon: 'scan', title: 'Lokalisasi titik masuk', body: 'Titik masuk pembuluh darah (inlet) ditandai pada citra.' },
      { icon: 'layers', title: 'Pilih fase kapiler', body: 'Fase kapiler yang akan dianalisis dipilih.' },
      { icon: 'chart', title: 'Analisis hasil', body: 'Sistem menampilkan probabilitas skor mTICI untuk kondisi awal.' },
      { icon: 'map', title: 'Baca peta detail', body: 'Peta peak height dan AUC membantu membaca pola aliran darah.' },
    ],
    ai: [
      { title: 'Analisis citra angiografi', body: 'Citra DICOM dari dua sudut pandang diproses menjadi probabilitas skor mTICI serta peta peak height dan area di bawah kurva (AUC).' },
      { title: 'AI sebagai pendukung keputusan', body: 'Keluaran berupa perkiraan untuk ditinjau tenaga ahli, bukan diagnosis otomatis.' },
    ],
    stack: ['React', 'PostgreSQL'],
    gallery: [
      { src: '/images/projects/aplikasi-web-ai-bidang-medis/01.jpg', alt: 'Memilih berkas DICOM tampak lateral dan frontal', width: 1400, height: 995 },
    ],
    video: { src: '/video/showcase-qas.mp4', poster: '/images/projects/aplikasi-web-ai-bidang-medis/video-poster.jpg', alt: 'Video demo aplikasi web AI untuk bidang medis: mengunggah citra DICOM, lokalisasi titik masuk, dan skor mTICI beserta peta PH, AUC, dan TTP' },
  },
  {
    slug: 'platform-personalisasi-kondisi-diri',
    title: 'Platform personalisasi kondisi diri dan performa',
    period: '2025 – 2026',
    beta: true,
    summary:
      'Platform yang memilih dan menyusun sesi latihan sesuai momen pengguna, lalu mengukur perubahannya untuk personalisasi berikutnya.',
    tags: ['Personalisasi', 'Rekomendasi sesi', 'Beta'],
    industry: 'Kesehatan dan performa',
    aiUsed: { label: 'AI percakapan', detail: 'AI percakapan (large language model) untuk memahami kebutuhan pengguna dan menyusun sesi.' },
    platform: 'Aplikasi web',
    intro:
      'Platform beta yang membantu pengguna bersiap menghadapi momen penting atau pulih setelahnya, lewat sesi yang disusun sesuai kebutuhan mereka.',
    points: [
      'Pengguna menceritakan momen yang sedang dihadapi lewat chat.',
      'Pengguna memilih kondisi yang diinginkan, misalnya tenang atau fokus.',
      'Sistem memilih dan menyusun sesi latihan yang sesuai.',
      'Pengguna mencatat perubahan, supaya pengalaman berikutnya makin personal.',
    ],
    process: [
      { icon: 'message', title: 'Ceritakan momen lewat chat', body: 'Pengguna menjelaskan situasi dan kondisi yang ingin dicapai.' },
      { icon: 'sliders', title: 'Sistem menyusun pengalaman', body: 'Kebutuhan itu diterjemahkan menjadi rangkaian sesi.' },
      { icon: 'list', title: 'Pilih segmen sesi', body: 'Pengguna meninjau dan menambah segmen yang cocok.' },
      { icon: 'play', title: 'Jalankan sesi', body: 'Sesi diputar, lalu pengguna mencatat perubahan yang dirasakan.' },
    ],
    ai: [
      { title: 'Obrolan berbasis AI', body: 'Pengguna menceritakan momen dan kondisi yang diinginkan lewat percakapan, bukan formulir panjang.' },
      { title: 'Penyusunan sesi', body: 'Sistem memilih dan menyusun segmen sesi yang sesuai, lalu belajar dari perubahan yang dicatat pengguna.' },
    ],
    stack: ['Personalisasi', 'Rekomendasi sesi'],
    gallery: [
      { src: '/images/projects/platform-personalisasi-kondisi-diri/video-poster.jpg', alt: 'Obrolan untuk menceritakan momen dan kondisi yang diinginkan', width: 1400, height: 788 },
    ],
    video: { src: '/video/showcase-soul-sanctuary.mp4', poster: '/images/projects/platform-personalisasi-kondisi-diri/video-poster.jpg', alt: 'Video demo platform personalisasi kondisi diri dan performa: check-in singkat, obrolan dengan AI, memilih segmen sesi, menjalankan sesi, dan memantau perkembangan' },
  },
  {
    slug: 'dashboard-command-center',
    title: 'Dashboard command center',
    period: '2023 – 2025',
    summary:
      'Sistem geospasial dengan peta 2D dan 3D untuk manajemen acara: pemantauan lalu lintas, animasi rute, serta prediksi kepadatan dan saran jalur alternatif saat jalan ditutup.',
    tags: ['React', 'Mapbox', 'Prediksi lalu lintas'],
    industry: 'Manajemen acara dan lalu lintas',
    aiUsed: { label: 'Prediksi lalu lintas', detail: 'Prediksi lalu lintas: kepadatan jalan saat penutupan, saran jalur alternatif, dan estimasi waktu tiba.' },
    platform: 'Aplikasi web',
    intro:
      'Sistem geospasial untuk merencanakan dan memantau acara besar di peta 2D dan 3D, lengkap dengan simulasi lalu lintas.',
    points: [
      'Memimpin desain dan pengembangan sistem geospasial dengan Mapbox.',
      'Pemetaan 3D dan 2D untuk visualisasi real-time.',
      'Pemantauan lalu lintas, animasi rute, dan pelacakan dinamis.',
      'Simulasi lalu lintas dan ekspor rencana ke PDF.',
      'Prediksi jalan yang akan padat saat ada jalan ditutup.',
      'Saran jalur alternatif ketika jalan ditutup.',
      'Estimasi waktu tiba dengan memperhitungkan kemacetan.',
    ],
    process: [
      { icon: 'log-in', title: 'Masuk dan pilih proyek', body: 'Pengguna masuk, lalu membuka atau membuat proyek rencana.' },
      { icon: 'map-pin', title: 'Pilih lokasi di peta', body: 'Proyek ditempatkan di peta, dari tingkat nasional sampai jalan.' },
      { icon: 'route', title: 'Susun rencana', body: 'Objek, rute, dan titik penting ditempatkan di peta 2D atau 3D.' },
      { icon: 'car', title: 'Simulasikan lalu lintas', body: 'Pergerakan dan arus lalu lintas disimulasikan sepanjang rute.' },
      { icon: 'trending', title: 'Prediksi dampak penutupan', body: 'Saat jalan ditutup, sistem memprediksi jalan mana yang akan padat dan menyarankan jalur alternatif.' },
      { icon: 'gauge', title: 'Estimasi waktu tiba', body: 'Waktu tiba diperkirakan dengan memperhitungkan kemacetan.' },
      { icon: 'file', title: 'Pantau dan bagikan', body: 'Rencana dipantau dan bisa diekspor ke PDF.' },
    ],
    ai: [
      { title: 'Prediksi jalan padat saat penutupan', body: 'Memperkirakan jalan mana yang akan padat ketika suatu jalan ditutup.' },
      { title: 'Saran jalur alternatif', body: 'Menyarankan rute pengganti ketika jalan ditutup.' },
      { title: 'Estimasi waktu tiba', body: 'Memperkirakan waktu tiba dengan memperhitungkan kemacetan.' },
    ],
    stack: ['React', 'Mapbox', 'PostgreSQL', 'Prediksi lalu lintas'],
    gallery: [
      { src: '/images/projects/dashboard-command-center/04.jpg', alt: 'Perencanaan rute dan titik di peta', width: 1400, height: 787 },
      { src: '/images/projects/dashboard-command-center/05.jpg', alt: 'Rute dan elemen taktis di peta', width: 1400, height: 787 },
      { src: '/images/projects/dashboard-command-center/06.jpg', alt: 'Rincian penugasan di peta', width: 1400, height: 787 },
      { src: '/images/projects/dashboard-command-center/07.jpg', alt: 'Simulasi lalu lintas', width: 1400, height: 787 },
    ],
    video: { src: '/video/showcase-command-center.mp4', poster: '/images/projects/dashboard-command-center/video-poster.jpg', alt: 'Video demo dashboard command center: masuk, memilih proyek dan simulasi, peta 2D dengan rute dan area pengawasan, lalu simulasi lalu lintas di peta 3D' },
  },
  {
    slug: 'platform-ics-koperasi-sawit',
    title: 'Konsol web sistem kendali internal koperasi sawit',
    period: '2026',
    beta: true,
    summary:
      'Konsol web untuk sistem kendali internal (ICS) koperasi petani sawit swadaya: data anggota, kebun, dan periode, peninjauan hasil pemeriksaan lapangan, serta laporan kegiatan kebun.',
    tags: ['ICS', 'Perkebunan', 'Konsol web'],
    industry: 'Perkebunan (koperasi petani swadaya)',
    aiUsed: { label: 'Tanpa AI', detail: 'Proyek ini tidak memakai AI.', none: true },
    platform: 'Aplikasi web',
    intro:
      'Konsol web untuk admin koperasi petani sawit swadaya. Pemeriksaan lapangan direkam di aplikasi mobile; konsol ini dipakai untuk mengelola data induk, meninjau hasil pemeriksaan per kebun, dan menyusun laporan kegiatan kebun.',
    points: [
      'Data induk: anggota, kelompok, persil, periode, dan kredit RSPO.',
      'Kolom bertingkat: pilih kelompok, anggota, lalu persil, dan rincian pemeriksaan tampil di sebelahnya.',
      'Peninjauan hasil pemeriksaan per bagian: batas kebun, kondisi tanaman, hama dan penyakit, dan seterusnya.',
      'Laporan Rekap Kegiatan Kebun dalam tabel lebar yang bisa diatur kolomnya dan diunduh ke Excel.',
      'Peta status pemeriksaan dan potensi kredit RSPO di beranda.',
      'Akses dibatasi menurut peran, diperiksa oleh server.',
    ],
    process: [
      { icon: 'log-in', title: 'Masuk sebagai admin', body: 'Hanya Admin dan Super Admin yang bisa masuk ke konsol web.' },
      { icon: 'map', title: 'Lihat peta dan pilih persil', body: 'Peta menampilkan status pemeriksaan tiap persil; memilih satu persil membuka rincian singkatnya.' },
      { icon: 'check', title: 'Tinjau pemeriksaan', body: 'Hasil pemeriksaan lapangan ditinjau per bagian, lengkap dengan status selesai.' },
      { icon: 'list', title: 'Kelola data induk', body: 'Anggota, persil, periode, dan kredit RSPO dikelola di satu tempat.' },
      { icon: 'file', title: 'Susun laporan', body: 'Rekap Kegiatan Kebun disaring, diatur kolomnya, dan diunduh ke Excel.' },
    ],
    stack: ['React', 'TypeScript', 'Ant Design', 'Google Maps'],
    gallery: [
      { src: '/images/projects/platform-ics-koperasi-sawit/01.jpg', alt: 'Beranda: peta status pemeriksaan dan ringkasan periode', width: 1400, height: 788 },
      { src: '/images/projects/platform-ics-koperasi-sawit/02.jpg', alt: 'Persil terpilih di peta dengan rincian singkat', width: 1400, height: 788 },
      { src: '/images/projects/platform-ics-koperasi-sawit/03.jpg', alt: 'Rincian hasil pemeriksaan persil dengan peta lokasi', width: 1400, height: 788 },
      { src: '/images/projects/platform-ics-koperasi-sawit/04.jpg', alt: 'Daftar anggota', width: 1400, height: 788 },
      { src: '/images/projects/platform-ics-koperasi-sawit/05.jpg', alt: 'Informasi persil', width: 1400, height: 788 },
      { src: '/images/projects/platform-ics-koperasi-sawit/06.jpg', alt: 'Kredit RSPO per periode', width: 1400, height: 788 },
      { src: '/images/projects/platform-ics-koperasi-sawit/07.jpg', alt: 'Masa periode', width: 1400, height: 788 },
      { src: '/images/projects/platform-ics-koperasi-sawit/08.jpg', alt: 'Laporan Rekap Kegiatan Kebun', width: 1400, height: 788 },
    ],
    video: { src: '/video/showcase-rumpun-dashboard.mp4', poster: '/images/projects/platform-ics-koperasi-sawit/video-poster.jpg', alt: 'Video demo konsol web sistem kendali internal koperasi sawit: masuk, peta status pemeriksaan, memilih persil, meninjau hasil pemeriksaan, data induk, dan laporan' },
  },
  {
    slug: 'aplikasi-mobile-inspeksi-kebun-rumpun',
    title: 'Aplikasi mobile inspeksi kebun untuk koperasi sawit',
    period: '2026',
    beta: true,
    summary:
      'Aplikasi Android bagi Ketua Kelompok untuk memeriksa kebun setiap anggota lewat 12 bagian daftar periksa, tetap bisa dipakai tanpa sinyal, lalu mengirim hasilnya ke server koperasi.',
    tags: ['Mobile', 'Offline', 'Inspeksi kebun'],
    industry: 'Perkebunan sawit rakyat (koperasi)',
    aiUsed: { label: 'Tanpa AI', detail: 'Proyek ini tidak memakai AI.', none: true },
    platform: 'Aplikasi mobile (Android)',
    intro:
      'Aplikasi lapangan bernama Rumpun untuk Ketua Kelompok sebuah koperasi petani sawit. Aplikasi ini membantu menjalankan pemeriksaan kebun berkala (Periksa Kebun) pada setiap persil anggota, dengan data yang tetap aman di perangkat saat sinyal hilang.',
    points: [
      'Masuk dengan nomor HP atau surel; akses dibatasi untuk Ketua Kelompok.',
      'Dokumen kerja per periode dan kelompok: jumlah anggota, persil, luas lahan, produksi, dan status dokumen dalam satu layar.',
      'Daftar anggota dengan pencarian dan penanda status pemeriksaan tiap persil.',
      'Rincian anggota, persil (data legal, data tanam, titik koordinat), dan koperasi lengkap dengan sertifikasi RSPO.',
      'Peta persil yang menampilkan batas lahan dan posisinya.',
      'Formulir Periksa Kebun 12 bagian: batas kebun, kondisi tanaman, hama dan penyakit, catatan panen, perawatan, pupuk dan racun, alat pelindung diri, kecelakaan kerja, serta catatan dan foto.',
      'Penanda bagian yang belum lengkap dan lompat cepat antarbagian.',
      'Foto dokumentasi dengan lokasi yang dicetak pada gambar.',
      'Mode offline: draf tersimpan di perangkat, login dan data tetap tersedia tanpa sinyal.',
      'Pengiriman dengan konfirmasi dan kunci anti-ganda, sehingga satu pemeriksaan tidak terkirim dua kali.',
    ],
    process: [
      { icon: 'log-in', title: 'Masuk sebagai Ketua Kelompok', body: 'Ketua masuk dengan akun dari pengurus koperasi, dan data kelompoknya dimuat.' },
      { icon: 'list', title: 'Buka dokumen kerja', body: 'Periode, kelompok, jumlah anggota dan persil, luas lahan, serta status dokumen terlihat dalam satu layar.' },
      { icon: 'users', title: 'Pilih anggota dan persil', body: 'Setiap anggota menampilkan persilnya beserta status pemeriksaan: belum selesai, draf, atau selesai.' },
      { icon: 'map-pin', title: 'Cek rincian dan peta persil', body: 'Data legal, data tanam, titik koordinat, dan peta persil dilihat sebelum memeriksa.' },
      { icon: 'check', title: 'Isi 12 bagian Periksa Kebun', body: 'Nilai diisi langsung di baris, dengan keyboard sesuai jenis isian dan penanda bagian yang belum lengkap.' },
      { icon: 'camera', title: 'Foto dengan lokasi', body: 'Foto dokumentasi diambil di kebun dengan lokasi tercetak pada gambar.' },
      { icon: 'refresh', title: 'Simpan sebagai draf', body: 'Isian tersimpan di perangkat dan berstatus menunggu kirim, jadi pekerjaan tidak hilang saat sinyal putus.' },
      { icon: 'shield', title: 'Kirim dan kunci', body: 'Setelah dikonfirmasi, pemeriksaan terkirim satu kali saja dan menjadi hanya-baca.' },
    ],
    stack: ['Aplikasi mobile', 'React Native', 'Mode offline', 'Peta persil', 'Go', 'PostgreSQL'],
    gallery: [
      { src: '/images/projects/aplikasi-mobile-inspeksi-kebun-rumpun/video-poster.jpg', alt: 'Dokumen kerja Ketua Kelompok di aplikasi Rumpun', width: 540, height: 1200 },
    ],
    video: { src: '/video/showcase-rumpun-app.mp4', poster: '/images/projects/aplikasi-mobile-inspeksi-kebun-rumpun/video-poster.jpg', alt: 'Video demo aplikasi Rumpun: masuk, dokumen kerja, rincian persil, mengisi formulir Periksa Kebun yang tersimpan sebagai draf, dan pemeriksaan yang sudah selesai', portrait: true },
  },
  {
    slug: 'platform-erp-enterprise',
    title: 'Platform ERP untuk grup perusahaan',
    period: '2026',
    beta: true,
    summary:
      'ERP satu pintu dari penjualan sampai dasbor direksi, dengan AI untuk prakiraan anggaran dan penjualan, tanya-jawab data, dan ringkasan otomatis.',
    tags: ['ERP', 'Enterprise', 'Prakiraan AI'],
    industry: 'Grup perusahaan (enterprise)',
    aiUsed: { label: 'Prakiraan dan asisten data', detail: 'Prakiraan anggaran dan penjualan, tanya-jawab bahasa biasa atas data ERP, dan ringkasan otomatis untuk direksi.' },
    platform: 'Aplikasi web',
    intro:
      'Platform manajemen bisnis enterprise yang menyatukan penjualan, proyek, anggaran, pengadaan, layanan purnajual, dan SDM dalam satu sistem.',
    points: [
      'Dasbor direksi, anggaran eksekutif, dan pipeline penjualan.',
      'Model proyek dari kontrak sampai penagihan.',
      'Rantai pasok dan pengadaan, layanan purnajual dengan SLA, dan dasbor SDM.',
      'Prakiraan realisasi anggaran dengan peringatan bila akan melampaui batas.',
      'Prediksi penjualan atau skor peluang untuk pipeline.',
      'Tanya-jawab bahasa biasa atas data ERP dan ringkasan otomatis untuk direksi.',
    ],
    process: [
      { icon: 'trending', title: 'Pipeline penjualan', body: 'Peluang penjualan dipantau dari prospek sampai kontrak.' },
      { icon: 'briefcase', title: 'Kontrak dan model proyek', body: 'Kontrak menjadi proyek dengan pelacakan tahap dan penagihan.' },
      { icon: 'coins', title: 'Anggaran proyek', body: 'Anggaran kerja eksekutif dipantau terhadap realisasi.' },
      { icon: 'truck', title: 'Pengadaan dan rantai pasok', body: 'Permintaan, persetujuan, dan pengiriman barang dilacak.' },
      { icon: 'headset', title: 'Layanan purnajual dan SLA', body: 'Tiket layanan dan target SLA dipantau.' },
      { icon: 'gauge', title: 'Dasbor direksi dan SDM', body: 'Angka utama perusahaan dan SDM dirangkum dalam satu layar.' },
      { icon: 'search', title: 'Prakiraan dan tanya-jawab AI', body: 'AI memprakirakan anggaran dan penjualan, menjawab pertanyaan atas data, dan meringkas untuk direksi.' },
    ],
    ai: [
      { title: 'Prakiraan anggaran', body: 'Memperkirakan realisasi anggaran sampai akhir periode dan memberi peringatan sebelum suatu pos melampaui batas.' },
      { title: 'Prediksi penjualan', body: 'Memperkirakan penjualan dan peluang menang untuk membantu tim memprioritaskan pipeline.' },
      { title: 'Tanya-jawab atas data ERP', body: 'Pengguna bertanya dalam bahasa biasa, misalnya penjualan bulan ini, dan dijawab dari data ERP.' },
      { title: 'Ringkasan untuk direksi', body: 'Ringkasan otomatis tentang apa yang berubah dan perlu perhatian. AI membantu, keputusan tetap pada manusia.' },
    ],
    stack: ['ERP', 'Aplikasi web', 'Dasbor', 'Prakiraan AI'],
    gallery: [
      { src: '/images/projects/platform-erp-enterprise/01.jpg', alt: 'Dasbor direksi', width: 1400, height: 938 },
    ],
    video: { src: '/video/showcase-erp.mp4', poster: '/images/projects/platform-erp-enterprise/video-poster.jpg', alt: 'Video demo platform ERP: anggaran RKA dari draft sampai terkunci, Management Summary, dan arus kas' },
  },
  {
    slug: 'platform-komunitas-liga-beyblade',
    title: 'Platform komunitas dan liga Beyblade X',
    period: '2026',
    summary:
      'Pendaftaran anggota, kartu cetak, jadwal turnamen, hasil, dan peringkat poin, dikelola panitia lewat satu panel admin.',
    tags: ['Komunitas', 'Liga', 'Panel admin'],
    industry: 'Komunitas hobi dan esports',
    aiUsed: { label: 'Prediksi dan tanya-jawab', detail: 'Prediksi performa anggota, ringkasan turnamen otomatis, dan tanya-jawab atas data liga.' },
    platform: 'Aplikasi web',
    intro:
      'Pendaftaran anggota, kartu cetak, jadwal turnamen, hasil, dan peringkat poin, dikelola panitia lewat satu panel admin.',
    points: [
      'Pendaftaran anggota dan kartu dengan QR.',
      'Peringkat poin dan riwayat tiap anggota.',
      'Turnamen berjenjang dan arsip hasil.',
      'Panel admin untuk anggota, hasil, dan sponsor.',
    ],
    process: [
      { icon: 'users', title: 'Pendaftaran', body: 'Formulir, bukti bayar, verifikasi panitia, lalu ID anggota (BOM-xxx).' },
      { icon: 'file', title: 'Kartu anggota', body: 'Kartu 85,60 × 53,98 mm dengan QR, bisa diunduh resolusi tinggi.' },
      { icon: 'award', title: 'Turnamen', body: 'Jenjang Ranked, Cup, Championship, tiket level, dan tautan bracket.' },
      { icon: 'list', title: 'Hasil', body: 'Panitia menempel daftar peringkat, sistem membacanya jadi data.' },
      { icon: 'trending', title: 'Poin dan peringkat', body: 'Poin dihitung otomatis dengan bobot jenis turnamen.' },
      { icon: 'history', title: 'Arsip', body: 'Podium, delapan besar, dan combo pemenang tiap turnamen.' },
    ],
    ai: [
      { title: 'Prediksi performa', body: 'Memperkirakan peluang menang dan tren poin tiap anggota dari riwayat turnamen.' },
      { title: 'Ringkasan turnamen', body: 'Membuat ringkasan hasil otomatis untuk dibagikan di WhatsApp dan media sosial.' },
      { title: 'Tanya-jawab data liga', body: 'Anggota bertanya dalam bahasa biasa, misalnya "siapa juara terbanyak bulan ini", dan dijawab dari data liga.' },
      { title: 'Rekomendasi combo', body: 'Menyarankan combo dari pola combo pemenang sebelumnya.' },
    ],
    stack: ['Aplikasi web', 'Next.js', 'Supabase', 'Dasbor admin'],
    gallery: [
      { src: '/images/projects/platform-komunitas-liga-beyblade/video-poster.jpg', alt: 'Beranda komunitas Beyblade of Medan', width: 1400, height: 788 },
    ],
    video: { src: '/video/showcase-bom-flow.mp4', poster: '/images/projects/platform-komunitas-liga-beyblade/video-poster.jpg', alt: 'Video demo platform komunitas dan liga Beyblade X: situs publik, peringkat, dan panel admin' },
  },
  {
    slug: 'marketplace-bisnis-skala-kecil',
    title: 'Marketplace jual beli bisnis skala kecil',
    period: '2023',
    summary:
      'Marketplace untuk mencari, menilai, dan memulai transaksi jual beli bisnis manufaktur skala kecil, dengan estimasi valuasi berbasis AI.',
    tags: ['Marketplace', 'Valuasi', 'Web app'],
    industry: 'Jual beli bisnis manufaktur',
    aiUsed: { label: 'Estimasi valuasi', detail: 'AI menghitung estimasi valuasi perusahaan berdasarkan data publik perusahaan.' },
    platform: 'Aplikasi web',
    intro:
      'Marketplace yang mempertemukan pemilik dan calon pembeli bisnis manufaktur skala kecil, dilengkapi alat untuk menilai nilai bisnis.',
    points: [
      'Pencarian perusahaan dan halaman profil yang lengkap.',
      'Verifikasi identitas pemilik dengan kode yang dikirim ke email.',
      'Estimasi valuasi perusahaan dari data publik, ditambah penilaian berdasarkan beberapa faktor dan riwayat valuasi.',
    ],
    process: [
      { icon: 'search', title: 'Cari perusahaan', body: 'Pembeli mencari bisnis berdasarkan nama atau lokasi.' },
      { icon: 'building', title: 'Buka profil perusahaan', body: 'Profil menampilkan ringkasan, kontak, dan estimasi valuasi dari AI.' },
      { icon: 'shield', title: 'Verifikasi kepemilikan', body: 'Pemilik membuktikan identitasnya lewat kode keamanan.' },
      { icon: 'chart', title: 'Nilai bisnis', body: 'Pemilik menjawab beberapa faktor untuk menghasilkan perkiraan nilai.' },
      { icon: 'history', title: 'Lihat riwayat valuasi', body: 'Hasil tiap penilaian tersimpan dan bisa diunduh.' },
    ],
    ai: [
      { title: 'Estimasi valuasi perusahaan', body: 'AI menghitung estimasi valuasi perusahaan berdasarkan data publik perusahaan.' },
    ],
    stack: ['Marketplace', 'Valuasi', 'AI', 'Aplikasi web'],
    gallery: [
      { src: '/images/projects/marketplace-bisnis-skala-kecil/04.jpg', alt: 'Profil perusahaan setelah masuk', width: 1400, height: 1993 },
      { src: '/images/projects/marketplace-bisnis-skala-kecil/05.jpg', alt: 'Formulir penilaian bisnis', width: 1400, height: 2457 },
      { src: '/images/projects/marketplace-bisnis-skala-kecil/06.jpg', alt: 'Riwayat valuasi dengan grafik radar', width: 1400, height: 1579 },
    ],
    video: { src: '/video/showcase-marketplace.mp4', poster: '/images/projects/marketplace-bisnis-skala-kecil/video-poster.jpg', alt: 'Video demo marketplace jual beli bisnis skala kecil: mencari perusahaan, membuka profil, verifikasi pemilik, dan menilai bisnis sampai hasil valuasi' },
  },
  {
    slug: 'aplikasi-mobile-panen-kelapa-sawit',
    title: 'Aplikasi mobile panen kelapa sawit',
    period: '2022',
    summary:
      'Aplikasi mobile untuk merekam hasil panen di kebun, bisa dipakai offline, dengan AI yang menghitung janjang, membaca plat truk, dan memprediksi panen per bulan.',
    tags: ['Mobile', 'Peta GPS', 'Prediksi panen'],
    industry: 'Perkebunan',
    aiUsed: { label: 'Computer vision dan prediksi', detail: 'Computer vision untuk menghitung janjang dan membaca plat truk, serta prediksi jumlah panen per bulan.' },
    platform: 'Aplikasi mobile',
    intro:
      'Aplikasi mobile untuk mandor panen yang merekam hasil panen langsung di kebun, dengan lokasi dari peta GPS, deteksi janjang dan plat truk berbasis AI, serta prediksi panen.',
    points: [
      'Akses multi-peran: setiap pengguna masuk dengan perannya, dan menu serta fitur menyesuaikan hak akses.',
      'Pilih lokasi panen dari peta satelit dengan GPS.',
      'Catat kehadiran pekerja panen.',
      'Rekam jumlah janjang dan mutu buah, lalu konfirmasi dokumen.',
      'Deteksi jumlah janjang sawit.',
      'Deteksi otomatis plat nomor truk pengangkut.',
      'Prediksi jumlah panen dan peta prediksi panen per bulan.',
      'Dukungan offline: data tetap bisa dicatat di kebun tanpa sinyal.',
      'Sinkronisasi data ke sistem pusat saat perangkat kembali online.',
    ],
    process: [
      { icon: 'log-in', title: 'Masuk sesuai peran', body: 'Pengguna masuk dengan akunnya, lalu menu dan fitur menyesuaikan perannya.' },
      { icon: 'refresh', title: 'Sinkronisasi data', body: 'Data kebun dan pekerja disimpan di perangkat supaya aplikasi tetap jalan tanpa sinyal, lalu disinkronkan saat online.' },
      { icon: 'users', title: 'Catat kehadiran', body: 'Kehadiran pekerja panen dicatat setiap hari.' },
      { icon: 'map-pin', title: 'Pilih lokasi di peta', body: 'Blok dan titik panen dipilih dari peta satelit dengan GPS.' },
      { icon: 'leaf', title: 'Rekam hasil panen', body: 'Jumlah janjang dan mutu buah dicatat per pekerja.' },
      { icon: 'scan', title: 'Deteksi janjang dan plat truk', body: 'AI mendeteksi jumlah janjang sawit dan membaca plat nomor truk pengangkut.' },
      { icon: 'check', title: 'Konfirmasi dokumen', body: 'Dokumen potong buah dikonfirmasi dan disimpan di perangkat, termasuk saat offline.' },
      { icon: 'trending', title: 'Prediksi dan peta panen', body: 'Data panen dipakai untuk memprediksi hasil per bulan, lalu ditampilkan di peta.' },
    ],
    ai: [
      { title: 'Deteksi jumlah janjang', body: 'Computer vision mendeteksi dan menghitung jumlah janjang sawit.' },
      { title: 'Deteksi plat nomor truk', body: 'Plat nomor truk pengangkut terdeteksi otomatis tanpa input manual.' },
      { title: 'Prediksi jumlah panen', body: 'Data panen dipakai untuk memperkirakan jumlah panen berikutnya.' },
      { title: 'Peta prediksi per bulan', body: 'Prediksi panen ditampilkan di peta untuk setiap bulan, untuk membantu perencanaan.' },
    ],
    stack: ['Aplikasi mobile', 'Peta GPS', 'Computer vision', 'Prediksi', 'Multi-peran', 'Mode offline'],
    gallery: [
      { src: '/images/projects/aplikasi-mobile-panen-kelapa-sawit/video-poster.jpg', alt: 'Menu kerja mandor di aplikasi panen', width: 540, height: 1200 },
    ],
    video: { src: '/video/showcase-harvest.mp4', poster: '/images/projects/aplikasi-mobile-panen-kelapa-sawit/video-poster.jpg', alt: 'Video demo aplikasi mobile panen kelapa sawit: masuk, menu kerja, dan peta TPH', portrait: true },
  },
  {
    slug: 'pemberitahuan-lalu-lintas-dan-acara',
    title: 'Pemberitahuan lalu lintas dan acara: poster, kode QR, dan peta sematan',
    period: '2026',
    beta: true,
    summary:
      'Rencana penutupan dan pengalihan jalan digambar di peta, lalu jadi poster A4 dengan kode QR, halaman peta langsung di ponsel, dan peta yang bisa dipasang di situs web lain.',
    tags: ['Peta', 'Poster', 'Kode QR', 'Sematan'],
    industry: 'Lalu lintas, acara, dan pemerintahan daerah',
    aiUsed: { label: 'Tanpa AI', detail: 'Proyek ini belum memakai AI.', none: true },
    platform: 'Aplikasi web',
    intro:
      'Alat untuk menyampaikan perubahan arus jalan kepada warga: gambar rencana di peta, isi waktu dan arahan, terbitkan, lalu cetak posternya, bagikan ke media sosial, atau pasang petanya di situs web.',
    points: [
      'Editor peta untuk penutupan jalan, jalur pengalihan, zona, jalan satu arah, area, teks, dan penanda seperti parkir, petugas, dan barikade.',
      'Dua skenario dalam satu rencana, normal dan acara, dengan pratinjau poster saat Anda mengisi teks.',
      'Poster A4 siap cetak (PDF dan PNG) dengan kode QR, plus format lain untuk media sosial.',
      'Panel Bagikan setelah terbit: unduh poster, salin tautan halaman dan gambar, serta salin kode untuk memasang gambar atau peta langsung di situs web.',
      'Peta sematan yang selalu menampilkan versi terbitan terbaru, lengkap dengan arahan dan tautan rute ke Google Maps.',
      'Halaman langsung di ponsel dengan peta, arahan pengalihan, dan tautan rute ke Google Maps.',
      'Teks pengumuman dalam Bahasa Indonesia atau English, dengan waktu dalam WIB, WITA, atau WIT.',
      'Masuk dengan tautan email, anggota tim dengan peran editor dan pemirsa.',
    ],
    process: [
      { icon: 'map-pin', title: 'Buat rencana', body: 'Beri nama rencana dan cari lokasinya di peta.' },
      { icon: 'route', title: 'Gambar rute', body: 'Gambar penutupan, pengalihan, dan penanda langsung di peta.' },
      { icon: 'file', title: 'Isi pengumuman', body: 'Tulis waktu, lokasi, dan arahan untuk pengendara. Poster berubah sambil Anda mengetik.' },
      { icon: 'check', title: 'Terbitkan', body: 'Versi yang terbit dibekukan, lalu poster dan halaman langsung dibuat.' },
      { icon: 'scan', title: 'Cetak dan bagikan', body: 'Poster A4 dicetak, kode QR-nya membuka peta langsung di ponsel, dan peta bisa dipasang di situs web lain.' },
    ],
    stack: ['Aplikasi web', 'Peta', 'Poster PDF', 'Kode QR', 'Sematan (iframe)'],
    gallery: [
      { src: '/images/projects/pemberitahuan-lalu-lintas-dan-acara/01.jpg', alt: 'Editor: mengisi teks pengumuman dengan pratinjau poster A4', width: 1400, height: 788 },
      { src: '/images/projects/pemberitahuan-lalu-lintas-dan-acara/02.jpg', alt: 'Pratinjau poster A4 dengan peta rute dan kode QR', width: 1400, height: 788 },
    ],
    video: { src: '/video/showcase-arus-lalin.mp4', poster: '/images/projects/pemberitahuan-lalu-lintas-dan-acara/video-poster.jpg', alt: 'Video demo pemberitahuan lalu lintas: membuat rencana, menggambar penutupan dan pengalihan di peta, mengisi pengumuman, poster A4 dengan kode QR, panel bagikan dan kode sematan, peta yang dipasang di situs lain, dan halaman langsung di ponsel' },
    videoCuts: [
      { label: 'Story 9:16', src: '/video/showcase-arus-lalin-story.mp4' },
      { label: 'Feed 4:5', src: '/video/showcase-arus-lalin-feed.mp4' },
    ],
  },
];

/** Latest year in a period such as "2025 – 2026" (or a single year). */
const endYear = (period: string) => Math.max(...(period.match(/\d{4}/g) ?? ['0']).map(Number));
const startYear = (period: string) => Math.min(...(period.match(/\d{4}/g) ?? ['0']).map(Number));

/** Beta projects first, then newest year first (end year, then start year). Ties keep the order written above. */
export const projects: Project[] = [...projectList].sort(
  (a, b) =>
    Number(Boolean(b.beta)) - Number(Boolean(a.beta)) ||
    endYear(b.period) - endYear(a.period) ||
    startYear(b.period) - startYear(a.period),
);

export const getProject = (slug: string) => projects.find((p) => p.slug === slug) ?? null;

/**
 * Thumbnail for cards and the slider: the video's title screen when the project has a video,
 * otherwise the first gallery image.
 */
export function projectCover(project: Project): ProjectImage | undefined {
  const first = project.gallery[project.coverIndex ?? 0];
  if (!project.video) return first;
  const portrait = project.gallery.length > 0 && project.gallery.every((s) => s.width <= 600 && s.height > s.width);
  return {
    src: `/images/projects/${project.slug}/title.jpg`,
    alt: project.title,
    width: portrait ? 540 : 1400,
    height: portrait ? 1200 : 788,
  };
}
