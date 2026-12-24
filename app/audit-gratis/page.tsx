import { Check } from 'lucide-react';
import { pageMeta } from '@/lib/seo';
import { auditProduct } from '@/lib/pricing';
import { waConsultMessage, waLink } from '@/lib/whatsapp';
import { Button } from '@/components/ui/Button';
import { Container, Eyebrow, Hl } from '@/components/ui/Section';
import { StarfieldBackground } from '@/components/ui/StarfieldBackground';
import { LeadForm } from '@/components/forms/LeadForm';
import { needFromQuery } from '@/lib/lead-options';

export const metadata = pageMeta({
  title: 'Audit Gratis',
  description: `${auditProduct.tagline} Hasil tertulis dalam ${auditProduct.turnaroundDays} hari kerja.`,
  path: '/audit-gratis',
});

const steps = [
  { title: 'Sesi konsultasi', when: 'Hari pertama' },
  { title: 'Ringkasan tertulis', when: `1 - ${auditProduct.turnaroundDays} hari kerja` },
  { title: 'Kisaran biaya', when: 'Bila Anda lanjut' },
];

export default function AuditGratisPage({ searchParams }: { searchParams: { kebutuhan?: string | string[] } }) {
  const need = needFromQuery(searchParams.kebutuhan);
  return (
    <section className="relative -mt-16 flex min-h-[100svh] items-center overflow-hidden bg-page pb-12 pt-28 md:pb-10">
      <StarfieldBackground />
      <Container className="relative z-10 grid items-center gap-10 lg:grid-cols-[1fr_1.15fr] lg:gap-14">
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-4">
            <Eyebrow>Audit gratis</Eyebrow>
            <h1 className="font-display text-4xl font-extrabold leading-[1.08] tracking-[-0.03em] text-strong md:text-[48px]">
              Ketahui dulu apa yang <Hl>sebenarnya</Hl> Anda butuhkan.
            </h1>
            <p className="max-w-xl text-lg leading-relaxed text-body">{auditProduct.tagline}</p>
          </div>
          <ul className="flex flex-col gap-3">
            {auditProduct.features.map((f) => (
              <li key={f} className="flex items-start gap-2.5 leading-snug text-body">
                <Check size={18} strokeWidth={2.5} className="mt-0.5 shrink-0 text-link" aria-hidden="true" />
                <span>{f}</span>
              </li>
            ))}
          </ul>
          <div className="rounded-card border border-line bg-card p-5">
            <p className="text-sm text-muted">Ringkasan tertulis dalam</p>
            <p className="mt-1 font-display text-4xl font-extrabold leading-none tracking-[-0.03em] text-strong">
              1 - {auditProduct.turnaroundDays} <Hl>hari kerja</Hl>
            </p>
            <ol className="mt-5 grid grid-cols-3">
              {steps.map((step, i) => (
                <li key={step.title} className="relative">
                  <div className="flex items-center" aria-hidden="true">
                    <span className={`h-0.5 flex-1 rounded-full ${i === 0 ? 'opacity-0' : 'bg-link opacity-60'}`} />
                    <span className="size-2.5 shrink-0 rounded-full bg-link" />
                    <span className={`h-0.5 flex-1 rounded-full ${i === steps.length - 1 ? 'opacity-0' : 'bg-link opacity-60'}`} />
                  </div>
                  <p className="mt-2 text-center text-sm font-semibold text-strong">
                    <span className="sr-only">Langkah {i + 1}: </span>
                    {step.title}
                  </p>
                  <p className="text-center text-xs text-muted">{step.when}</p>
                </li>
              ))}
            </ol>
          </div>
          <Button variant="whatsapp" href={waLink(waConsultMessage(auditProduct.name))} className="self-start">
            Chat WhatsApp
          </Button>
        </div>
        <div className="rounded-pricing border border-line bg-card p-6 md:p-8">
          <LeadForm key={need} defaultNeed={need} />
        </div>
      </Container>
    </section>
  );
}
