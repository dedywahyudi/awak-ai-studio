import { getProject, type Project } from '@/content/projects';
import { ProjectCard } from '@/components/sections/Cards';
import { Reveal } from '@/components/ui/Reveal';

/** The three projects on the home page, in this order. */
const FEATURED = ['platform-erp-enterprise', 'aplikasi-mobile-panen-kelapa-sawit', 'dashboard-command-center'];

export function FeaturedProjects() {
  const featured = FEATURED.map(getProject).filter((p): p is Project => p !== null);

  // Wider than the page container on large screens so the three cards get more room.
  return (
    <ul className="mx-auto grid max-w-xl gap-6 lg:relative lg:left-1/2 lg:w-[min(1440px,calc(100vw-4rem))] lg:max-w-none lg:-translate-x-1/2 lg:grid-cols-3">
      {featured.map((project, index) => (
        <Reveal as="li" key={project.slug} delay={index * 130} className="flex">
          <div className="w-full">
            <ProjectCard project={project} />
          </div>
        </Reveal>
      ))}
    </ul>
  );
}
