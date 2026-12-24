import type { ProductId } from '@/lib/pricing';

export const jenisKebutuhanGeneral = [
  'Audit Kebutuhan Gratis',
  'Aplikasi Custom',
  'Otomatisasi Admin',
  'Asisten AI',
  'Belum tahu, mau konsultasi dulu',
] as const;

export const jenisProyekCustom = [
  'Web App',
  'Mobile App',
  'Web + Mobile',
  'Sistem custom lainnya',
] as const;

export const budgetOptions = [
  '< Rp 25 jt',
  'Rp 25–50 jt',
  'Rp 50 jt+',
  'Belum tahu',
] as const;

type Need = (typeof jenisKebutuhanGeneral)[number];

/** Option preselected on /audit-gratis for each service, sent as ?kebutuhan=<service id>. */
const needByService: Record<ProductId, Need> = {
  custom: 'Aplikasi Custom',
  otomatisasi: 'Otomatisasi Admin',
  'ai-chat': 'Asisten AI',
};

/** Link to the audit form with this service already chosen. */
export const auditHref = (service: ProductId) => `/audit-gratis?kebutuhan=${service}`;

/** Reads ?kebutuhan=. Missing or unknown values fall back to the general audit. */
export function needFromQuery(value: string | string[] | undefined): Need {
  return typeof value === 'string' && Object.hasOwn(needByService, value)
    ? needByService[value as ProductId]
    : 'Audit Kebutuhan Gratis';
}
