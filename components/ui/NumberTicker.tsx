'use client';

import { useEffect, useRef } from 'react';

const DURATION = 1600;

/**
 * Counts up to the number in `value` ("329+" keeps its "+") the first time it scrolls into view.
 * The server renders the final value, so it is right without JavaScript, for search engines and
 * for visitors who prefer reduced motion. Screen readers always get the final value.
 */
export function NumberTicker({ value }: { value: string }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    const match = value.match(/^(\d+)(.*)$/);
    if (!el || !match || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Already on screen or scrolled past: leave the number alone instead of flashing back to 0.
    if (el.getBoundingClientRect().top < window.innerHeight) return;

    const target = Number(match[1]);
    let frame = 0;
    el.textContent = `0${match[2]}`;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        const start = performance.now();
        const tick = (now: number) => {
          const t = Math.min(Math.max((now - start) / DURATION, 0), 1);
          el.textContent = `${Math.round(target * (1 - (1 - t) ** 3))}${match[2]}`;
          if (t < 1) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
      },
      { threshold: 0.6 },
    );
    observer.observe(el);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      el.textContent = value;
    };
  }, [value]);

  return (
    <>
      <span className="sr-only">{value}</span>
      <span ref={ref} aria-hidden="true">
        {value}
      </span>
    </>
  );
}
