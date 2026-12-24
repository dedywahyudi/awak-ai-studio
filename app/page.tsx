import type { Metadata } from 'next';
import Link from 'next/link';
import { ReceiptText, ShieldCheck, Workflow } from 'lucide-react';
import { site } from '@/lib/site';
import { priceDisclaimer } from '@/lib/pricing';
import { Button } from '@/components/ui/Button';
import { Container, Eyebrow, Hl, Section } from '@/components/ui/Section';
import { StarfieldBackground } from '@/components/ui/StarfieldBackground';
import { ClientLogos } from '@/components/sections/ClientLogos';
import { StatsStrip } from '@/components/sections/StatsStrip';
import AwakHeroVisual from '@/components/ui/awak-hero-visual';
import { FeaturedProjects } from '@/components/sections/FeaturedProjects';
import { PricingCards } from '@/components/sections/PricingCards';
import { AuditBand } from '@/components/sections/AuditBand';
import { ClosingCta } from '@/components/sections/ClosingCta';

export const metadata: Metadata = {
  title: { absolute: `${site.name}: aplikasi custom, otomatisasi, dan asisten AI untuk bisnis` },
  description: site.description,
  alternates: { canonical: '/' },
};

const trust = [
  {
    icon: ReceiptText,
    title: 'Biaya tertulis di awal',
    body: 'Kisaran biaya ditulis sebelum Anda membayar.',
  },
  {
    icon: ShieldCheck,
    title: 'Langsung dengan engineer senior',
    body: 'Orang yang mendengar kebutuhan Anda juga yang membangun sistemnya.',
  },
  {
    icon: Workflow,
    title: 'Dibuat sesuai cara kerja Anda',
    body: 'Bukan template. Sistem mengikuti data dan alur kerja yang sudah berjalan.',
  },
];

export default function HomePage() {
  return (
    <>
      <header className="relative -mt-16 flex min-h-[100svh] flex-col overflow-hidden bg-page">
        <StarfieldBackground />
        <div className="relative z-10 flex flex-1 flex-col">
          {/* The text lets pointer events through, so the machine behind it can be dragged and hovered. */}
          <div className="pointer-events-none relative z-10 flex items-center pb-6 pt-2 lg:flex-1 lg:pb-10 lg:pt-28">
            <Container>
              <div className="pointer-events-auto flex flex-col gap-4 lg:max-w-[42%] xl:max-w-[46%]">
                <Eyebrow>
                  <span className="block text-[12px] tracking-[0.04em] sm:text-[13px] sm:tracking-[0.1em]">Berbasis di {site.city}</span>
                  <span className="block text-[12px] tracking-[0.04em] sm:text-[13px] sm:tracking-[0.1em]">Sistem dan AI untuk operasional bisnis</span>
                </Eyebrow>
                <h1 className="max-w-3xl font-display text-4xl font-extrabold leading-[1.08] tracking-[-0.03em] text-strong md:text-[56px]">
                  Kurangi <Hl>pekerjaan berulang</Hl> di bisnis Anda.
                </h1>
                <p className="max-w-2xl text-lg leading-relaxed text-body">
                  Kami pelajari cara kerja Anda dulu, lalu bangun aplikasi, otomatisasi, atau asisten AI yang memang
                  dibutuhkan. Bila belum perlu AI, kami katakan.
                </p>
                <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                  <Button href="/audit-gratis" arrow className="whitespace-nowrap">
                    Minta Audit Gratis
                  </Button>
                  <Button variant="secondary" href="/proyek" className="whitespace-nowrap">
                    Lihat Proyek
                  </Button>
                </div>
              </div>
            </Container>
          </div>
          {/* How it works: a core that opens into five steps. Under the text on small screens, beside it on wide ones.
              The old 3D studio scene (components/ui/studio-machine-3d.tsx) is no longer shown. */}
          <div className="order-first mx-auto mt-16 w-full max-w-[560px] px-5 sm:px-8 lg:absolute lg:right-[1%] lg:top-[calc(50%+60px)] lg:order-none lg:mx-0 lg:mt-0 lg:w-[min(56vw,calc(100svh-180px),860px)] lg:max-w-none lg:-translate-y-1/2 lg:px-0">
            <AwakHeroVisual />
          </div>
        </div>

        {/* Why choose us, along the bottom of the first screen. */}
        <div className="relative z-10 border-t border-line">
          <Container>
            <h2 className="sr-only">Alasan memilih kami</h2>
            <ul className="grid gap-5 py-6 md:grid-cols-3 md:gap-8">
              {trust.map(({ icon: Icon, title, body }) => (
                <li key={title} className="flex gap-3">
                  <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-link">
                    <Icon size={20} aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="font-display text-base font-bold text-strong">{title}</h3>
                    <p className="mt-0.5 text-sm leading-snug text-muted">{body}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Container>
        </div>
      </header>

      <ClientLogos />
      <StatsStrip />

      <Section
        id="layanan"
        tone="section"
        eyebrow="01 — Layanan"
        title={
          <>
            Mulai dari audit gratis, <Hl>lanjut jika Anda setuju</Hl>.
          </>
        }
        description="Tiga cara kami membantu. Belum yakin mana yang cocok? Audit gratis membantu Anda memilih."
      >
        <div className="flex flex-col gap-5">
          <AuditBand />
          <PricingCards />
          <p className="text-sm text-muted">
            {priceDisclaimer}{' '}
            <Link href="/layanan" className="font-semibold text-link hover:text-white">
              Lihat detail layanan dan FAQ
            </Link>
          </p>
        </div>
      </Section>

      <Section
        eyebrow="02 — Proyek"
        title={
          <>
            Sistem yang <Hl>pernah kami bangun</Hl>.
          </>
        }
        description="Dari usaha kecil sampai perusahaan besar. Lihat cara kerja setiap sistem, langkah demi langkah."
      >
        <FeaturedProjects />
        <div className="mt-8">
          <Button variant="secondary" href="/proyek" arrow>
            Lihat Semua Proyek
          </Button>
        </div>
      </Section>

      <ClosingCta
        title="Ada pekerjaan yang menyita waktu?"
        description="Ceritakan cara kerjanya. Kami bantu menilai apa yang perlu dibangun, dan apa yang belum perlu bantuan AI."
      />
    </>
  );
}
