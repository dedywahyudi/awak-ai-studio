import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Clock, Globe, MessageCircle, ShieldCheck, Sparkles, Workflow, Zap, type LucideIcon } from 'lucide-react';
import { site } from '@/lib/site';
import { priceDisclaimer } from '@/lib/pricing';
import { Button } from '@/components/ui/Button';
import { Reveal } from '@/components/ui/Reveal';
import { Container, Eyebrow, Hl, Section } from '@/components/ui/Section';
import { StarfieldBackground } from '@/components/ui/StarfieldBackground';
import { ClientLogos } from '@/components/sections/ClientLogos';
import AwakHeroVisual from '@/components/ui/awak-hero-visual';
import { RandomProjects } from '@/components/sections/RandomProjects';
import { PricingCards } from '@/components/sections/PricingCards';
import { AuditBand } from '@/components/sections/AuditBand';
import { ClosingCta } from '@/components/sections/ClosingCta';

export const metadata: Metadata = {
  title: { absolute: `${site.name}: AI Chat, otomatisasi, dan solusi custom untuk bisnis` },
  description: site.description,
  alternates: { canonical: '/' },
};

const trust = [
  {
    icon: Clock,
    title: '15+ tahun pengalaman',
    body: 'Senior Engineer. Proyek untuk klien lokal dan enterprise di seluruh dunia, termasuk lewat Topcoder dan Distributed.',
  },
  {
    icon: ShieldCheck,
    title: 'Langsung ke engineer senior',
    body: 'Bukan dioper ke tim junior. AI mempercepat pekerjaan, penanggung jawabnya tetap manusia.',
  },
  {
    icon: Zap,
    title: 'AI-native, bukan template',
    body: 'Setiap solusi dibangun khusus untuk alur kerja dan data bisnis Anda.',
  },
];

interface UseCase {
  icon: LucideIcon;
  kind: string;
  title: string;
  body: string;
  href: string;
  /** Small line at the bottom of the card, for example the AI used in a project. */
  meta?: string;
}

/** The three services, each linking to its card on /layanan. */
const forSmallBusiness: UseCase[] = [
  {
    icon: MessageCircle,
    kind: 'Layanan',
    title: 'Menjawab pelanggan',
    body: 'Asisten AI menjawab dari data bisnis Anda di kanal mana pun, lalu meneruskan ke tim saat tidak yakin.',
    href: '/layanan#ai-chat',
  },
  {
    icon: Workflow,
    kind: 'Layanan',
    title: 'Mengurus pekerjaan admin',
    body: 'Follow-up lead, penawaran, dan pengingat berjalan otomatis, disetujui Anda sebelum terkirim.',
    href: '/layanan#otomatisasi',
  },
  {
    icon: Globe,
    kind: 'Layanan',
    title: 'Membangun sistem khusus',
    body: 'Web app, aplikasi mobile, dan integrasi perangkat seperti CCTV dan sensor, dibuat sesuai alur bisnis Anda.',
    href: '/layanan#custom',
  },
];

function UseCaseGroup({ heading, items, columns }: { heading: string; items: UseCase[]; columns: string }) {
  return (
    <div className="flex flex-col gap-5">
      <Reveal>
        <h3 className="font-display text-sm font-bold uppercase tracking-widest text-link">{heading}</h3>
      </Reveal>
      <ul className={`grid gap-5 ${columns}`}>
        {items.map(({ icon: Icon, kind, title, body, href, meta }, index) => (
          <Reveal as="li" key={title} delay={(index % 3) * 130} className="flex">
            <Link
              href={href}
              className="group flex w-full flex-col gap-4 rounded-card border border-line bg-card p-6 transition duration-200 hover:-translate-y-0.5 hover:border-accent-ring"
            >
              <span className="flex items-center justify-between gap-3">
                <span className="inline-flex size-12 items-center justify-center rounded-xl bg-accent-soft text-link">
                  <Icon size={24} aria-hidden="true" />
                </span>
                <span className="font-mono text-xs font-medium uppercase tracking-[0.1em] text-eyebrow">{kind}</span>
              </span>
              <span className="flex flex-col gap-2">
                <h4 className="font-display text-lg font-bold text-strong">{title}</h4>
                <span className="text-sm leading-relaxed text-muted">{body}</span>
              </span>
              <span className="mt-auto flex flex-col gap-3">
                {meta && (
                  <span className="flex items-center gap-1.5 text-xs font-medium text-body">
                    <Sparkles size={14} className="text-link" aria-hidden="true" />
                    {meta}
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-link transition group-hover:text-white">
                  {kind === 'Layanan' ? 'Lihat layanan' : 'Baca selengkapnya'}
                  <ArrowRight size={16} className="transition group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
              </span>
            </Link>
          </Reveal>
        ))}
      </ul>
    </div>
  );
}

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
                <Eyebrow>{`${site.city} — AI Labs untuk bisnis`}</Eyebrow>
                <h1 className="max-w-3xl font-display text-4xl font-extrabold leading-[1.08] tracking-[-0.03em] text-strong md:text-[56px]">
                  Maksimalkan potensi AI <Hl>untuk bisnis</Hl> Anda.
                </h1>
                <p className="max-w-2xl text-lg leading-relaxed text-body">
                  AI Chat, Otomatisasi, dan Solusi Custom, dibangun di atas data dan alur kerja bisnis Anda sendiri, dengan
                  manusia tetap memegang keputusan.
                </p>
                <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                  <Button href="/audit-gratis" arrow className="whitespace-nowrap">
                    Minta Audit Gratis
                  </Button>
                  <Button variant="secondary" href="#layanan" className="whitespace-nowrap">
                    Lihat Layanan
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

      <Section
        id="layanan"
        tone="section"
        eyebrow="01 — Layanan"
        title={
          <>
            Mulai dari audit gratis, <Hl>lanjut jika Anda setuju</Hl>.
          </>
        }
        description="Biaya bulanan menjaga sistem Anda tetap diperbarui dan dipantau oleh engineer yang membangunnya."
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
        eyebrow="02 — AI dalam praktik"
        title={
          <>
            Dari bisnis kecil sampai <Hl>sistem perusahaan besar</Hl>.
          </>
        }
        description="Tiga layanan yang bisa Anda mulai hari ini, dan proyek nyata yang pernah kami bangun. Setiap sistem memakai data dan alur kerja Anda sendiri, dengan manusia tetap memegang keputusan."
      >
        <div className="flex flex-col gap-10">
          <UseCaseGroup heading="Layanan untuk bisnis Anda" items={forSmallBusiness} columns="md:grid-cols-3" />
          <div className="flex flex-col gap-5">
            <Reveal>
              <h3 className="font-display text-sm font-bold uppercase tracking-widest text-link">
                Intip proyek yang kami kerjakan untuk perusahaan dan organisasi
              </h3>
            </Reveal>
            <RandomProjects />
          </div>
        </div>
        <div className="mt-8">
          <Button variant="secondary" href="/proyek" arrow>
            Lihat Semua Proyek
          </Button>
        </div>
      </Section>

      <ClosingCta />
    </>
  );
}
