/** @type {import('next').NextConfig} */

// Allow cover images stored in Supabase Storage (host derived from env, if set).
const supabaseHost = (() => {
  try {
    return process.env.NEXT_PUBLIC_SUPABASE_URL
      ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
      : null;
  } catch {
    return null;
  }
})();

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
];

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Social post images are uploaded through a server action (resized to JPEG in the browser first).
  experimental: {
    serverActions: { bodySizeLimit: '4mb' },
    // The invoice PDF reads the logo and its fonts from disk while running. Next cannot see that, so without this
    // list they are missing on Vercel and every PDF fails.
    outputFileTracingIncludes: {
      '/admin/tagihan/**/*': ['./public/images/logo-wordmark.png', './node_modules/pdfkit/js/standard-fonts/**/*', './node_modules/pdfkit/js/data/**/*'],
    },
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    remotePatterns: supabaseHost
      ? [{ protocol: 'https', hostname: supabaseHost, pathname: '/storage/v1/object/public/**' }]
      : [],
  },
  async redirects() {
    return [
      { source: '/harga', destination: '/layanan', permanent: true },
      { source: '/demo', destination: '/proyek', permanent: true },
      // Removed case studies, and the old section name: /studi-kasus is now /proyek.
      { source: '/studi-kasus/analisis-sentimen-media-sosial', destination: '/proyek', permanent: true },
      { source: '/studi-kasus/dashboard-smart-city', destination: '/proyek', permanent: true },
      { source: '/studi-kasus/membangun-awak-ai-studio', destination: '/proyek', permanent: true },
      { source: '/studi-kasus/platform-tantangan-coding-ai', destination: '/proyek', permanent: true },
      { source: '/blog/menambahkan-openai-ke-platform-berjalan', destination: '/blog/menambahkan-ai-ke-sistem-berjalan', permanent: true },
      { source: '/solusi-custom', destination: '/layanan#custom', permanent: true },
      { source: '/studi-kasus/sistem-anggaran-ai', destination: '/proyek', permanent: true },
      { source: '/studi-kasus', destination: '/proyek', permanent: true },
      { source: '/studi-kasus/:slug', destination: '/proyek/:slug', permanent: true },
      // Old audit link (the contact form with ?kebutuhan=audit) now has its own page.
      { source: '/kontak', destination: '/audit-gratis', permanent: true },
    ];
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
