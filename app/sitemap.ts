import type { MetadataRoute } from 'next';
import { site } from '@/lib/site';
import { projects } from '@/content/projects';

const staticRoutes = [
  '',
  '/layanan',
  '/proyek',
  '/tentang',
  '/audit-gratis',
  '/keamanan',
  '/kebijakan-privasi',
  '/syarat-ketentuan',
];

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  return [
    ...staticRoutes.map((path) => ({
      url: `${site.url}${path}`,
      lastModified: now,
      changeFrequency: 'monthly' as const,
      priority: path === '' ? 1 : 0.7,
    })),
    ...projects.map((c) => ({
      url: `${site.url}/proyek/${c.slug}`,
      lastModified: now,
      changeFrequency: 'yearly' as const,
      priority: 0.6,
    })),
  ];
}
