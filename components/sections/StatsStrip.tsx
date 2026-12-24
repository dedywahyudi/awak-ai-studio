import { homeStats } from '@/content/profile';
import { NumberTicker } from '@/components/ui/NumberTicker';
import { Container } from '@/components/ui/Section';

/** Track record under the client logos. */
export function StatsStrip() {
  return (
    <section aria-labelledby="rekam-jejak" className="border-b border-line bg-page py-10 md:py-14">
      <Container>
        <h2 id="rekam-jejak" className="sr-only">
          Rekam jejak
        </h2>
        <dl className="grid gap-6 sm:grid-cols-3 sm:gap-8">
          {homeStats.map((s) => (
            <div key={s.label} className="flex flex-col-reverse justify-end gap-1">
              <dt className="text-sm leading-snug text-muted">{s.label}</dt>
              <dd className="font-display text-4xl font-extrabold tracking-[-0.02em] text-highlight tabular-nums md:text-5xl">
                <NumberTicker value={s.value} />
              </dd>
            </div>
          ))}
        </dl>
      </Container>
    </section>
  );
}
