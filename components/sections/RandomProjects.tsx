'use client';

import { useEffect, useState } from 'react';
import { projects } from '@/content/projects';
import { ProjectCard } from '@/components/sections/Cards';
import { Reveal } from '@/components/ui/Reveal';

const COUNT = 3;

/**
 * Sneak peek: three projects picked at random on each visit. The server render (and first paint) uses
 * the first three so the page stays static and cacheable; the shuffle happens once after hydration.
 */
export function RandomProjects() {
  const [picked, setPicked] = useState(() => projects.slice(0, COUNT));

  useEffect(() => {
    const pool = [...projects];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j]!, pool[i]!];
    }
    setPicked(pool.slice(0, COUNT));
  }, []);

  // Wider than the page container on large screens so the three cards get more room.
  return (
    <ul className="mx-auto grid max-w-xl gap-6 lg:relative lg:left-1/2 lg:w-[min(1440px,calc(100vw-4rem))] lg:max-w-none lg:-translate-x-1/2 lg:grid-cols-3">
      {picked.map((project, index) => (
        <Reveal as="li" key={project.slug} delay={index * 130} className="flex">
          <div className="w-full">
            <ProjectCard project={project} />
          </div>
        </Reveal>
      ))}
    </ul>
  );
}
