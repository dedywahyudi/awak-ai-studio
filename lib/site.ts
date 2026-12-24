/**
 * Single source of truth for brand + contact details.
 * Brand name is not final in the brief: rename it here and it propagates everywhere.
 */
export const site = {
  name: 'Awak AI Labs',
  shortName: 'Awak',
  tagline: 'Bangun. Otomatisasi. Lepas Landas.',
  description:
    'Aplikasi custom, otomatisasi kerja admin, dan asisten AI untuk bisnis di Medan dan seluruh Indonesia. Mulai dari audit gratis, ditangani langsung engineer senior.',
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, ''),
  locale: 'id_ID',
  whatsappNumber: (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? '').replace(/\D/g, ''),
  email: process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? '',
  city: 'Medan',
  region: 'Sumatera Utara',
  country: 'ID',
  // Fill the ones you use; empty values are not rendered.
  social: {
    instagram: '',
    linkedin: '',
    youtube: '',
    facebook: '',
  },
  founder: {
    name: 'Dedy Wahyudi',
    role: 'Founder & Senior Engineer',
  },
} as const;

export const nav = [
  { href: '/layanan', label: 'Layanan' },
  { href: '/proyek', label: 'Proyek' },
  { href: '/audit-gratis', label: 'Audit Gratis' },
  { href: '/tentang', label: 'Tentang' },
] as const;

export const footerLinks = {
  layanan: [
    { href: '/audit-gratis', label: 'Audit Gratis' },
    { href: '/layanan#custom', label: 'Aplikasi Custom' },
    { href: '/layanan#otomatisasi', label: 'Otomatisasi Admin' },
    { href: '/layanan#ai-chat', label: 'Asisten AI' },
  ],
  perusahaan: [
    { href: '/tentang', label: 'Tentang' },
    { href: '/proyek', label: 'Proyek' },
  ],
} as const;
