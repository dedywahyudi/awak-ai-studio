import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, BarChart3, Lightbulb, MessageCircle, Play, Sparkles, type LucideIcon } from 'lucide-react';
import { projectCover, type Project } from '@/content/projects';
import { Badge } from '@/components/ui/Badge';
import { Watermark } from '@/components/sections/ProjectShowcase';
import { processIcons } from '@/components/sections/ProcessFlow';
import { categoryLabel, type Post } from '@/lib/types';
import { cn, formatDate } from '@/lib/utils';

export function ProjectCard({ project }: { project: Project }) {
  const cover = projectCover(project);
  const phone = !!cover && cover.width <= 600 && cover.height > cover.width;
  return (
    <Link
      href={`/proyek/${project.slug}`}
      className="group relative flex h-full flex-col overflow-hidden rounded-card border border-line bg-card transition duration-200 hover:-translate-y-0.5 hover:border-accent-ring"
    >
      {/* Year and Beta float over the top corners of the frame. */}
      <span className="pointer-events-none absolute inset-x-2 top-2 z-10 flex items-center justify-between gap-2">
        <span className="rounded-full border border-line-strong bg-card px-3 py-1 font-mono text-xs font-medium uppercase tracking-[0.1em] text-eyebrow shadow-lg">
          {project.period}
        </span>
        {project.beta && (
          <span className="rounded-full bg-card shadow-lg">
            <Badge size="sm">Beta</Badge>
          </span>
        )}
      </span>
      {cover && (
        <span className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden border-b border-line bg-section">
          {phone ? (
            // Phone project: the whole first screen in a device frame, not a cropped slice.
            <span className="absolute bottom-3 left-1/2 top-11 block aspect-[9/19] -translate-x-1/2 rounded-[18px] border border-line-strong bg-black p-1">
              <span className="relative block size-full overflow-hidden rounded-[14px] bg-section">
                <Image
                  src={cover.src}
                  alt={cover.alt}
                  fill
                  sizes="160px"
                  className="object-cover object-top"
                />
              </span>
            </span>
          ) : (
            // Desktop project: the screen in a browser window, as on /proyek.
            <span className="absolute inset-x-3 bottom-3 top-11 flex flex-col overflow-hidden rounded-xl border border-line-strong bg-card">
              <span className="flex shrink-0 items-center gap-2 border-b border-line bg-section px-2.5 py-1.5">
                <span className="flex gap-1">
                  <span className="size-1.5 rounded-full bg-line-strong" />
                  <span className="size-1.5 rounded-full bg-line-strong" />
                  <span className="size-1.5 rounded-full bg-line-strong" />
                </span>
                <span aria-hidden="true" className="min-w-0 flex-1 truncate rounded bg-card px-2 text-center text-[10px] leading-4 text-muted">
                  {project.title}
                </span>
              </span>
              <span className="relative block min-h-0 flex-1 overflow-hidden">
                <Image
                  src={cover.src}
                  alt={cover.alt}
                  fill
                  sizes="(min-width: 1024px) 440px, 90vw"
                  className="object-cover"
                />
                <Watermark logoClass="h-[12%]" />
              </span>
            </span>
          )}
          {phone && <Watermark logoClass="h-[10%]" />}
          {project.video && (
            <span
              aria-hidden="true"
              className={cn(
                'absolute left-1/2 inline-flex size-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-accent text-white shadow-[0_8px_30px_rgba(19,144,251,.5)] ring-4 ring-[rgba(19,144,251,.3)]',
                phone ? 'top-[calc(50%+16px)]' : 'top-[calc(50%+28px)]',
              )}
            >
              <Play size={16} fill="currentColor" className="ml-0.5" />
            </span>
          )}
        </span>
      )}
      {!cover && (
        <span
          aria-hidden="true"
          className="flex aspect-[4/3] w-full items-center justify-center border-b border-line bg-section text-link"
        >
          {(() => {
            const Icon = processIcons[project.process[0]?.icon ?? 'file'];
            return (
              <span className="inline-flex size-16 items-center justify-center rounded-2xl bg-accent-soft">
                <Icon size={30} />
              </span>
            );
          })()}
        </span>
      )}
      <span className="flex flex-1 flex-col gap-4 p-6">
        <span className="flex flex-col gap-2">
          <h3 className="font-display text-lg font-bold leading-snug text-strong">{project.title}</h3>
          <span className="line-clamp-3 text-sm leading-relaxed text-muted">{project.summary}</span>
        </span>
        {!project.aiUsed.none && (
          <span className="flex items-center gap-1.5 text-xs font-medium text-body">
            <Sparkles size={14} className="text-link" aria-hidden="true" />
            {`AI: ${project.aiUsed.label}`}
          </span>
        )}
        <ul className="flex flex-wrap gap-2">
          {project.tags.map((tag) => (
            <li key={tag}>
              <Badge>{tag}</Badge>
            </li>
          ))}
        </ul>
        <span className="mt-auto inline-flex items-center gap-1.5 text-sm font-semibold text-link transition group-hover:text-white">
          Baca Selengkapnya
          <ArrowRight size={16} className="transition group-hover:translate-x-0.5" aria-hidden="true" />
        </span>
      </span>
    </Link>
  );
}

const coverIcons: Record<string, LucideIcon> = {
  'AI untuk UMKM': MessageCircle,
  'Proyek': BarChart3,
  'Tips Digital': Lightbulb,
};

export function PostCard({ post }: { post: Post }) {
  return (
    <Link
      href={`/blog/${post.slug}`}
      className="group flex h-full flex-col overflow-hidden rounded-card border border-line bg-card transition duration-200 hover:-translate-y-0.5 hover:border-accent-ring"
    >
      {post.coverImage ? (
        <div className="relative aspect-square w-full">
          <Image
            src={post.coverImage}
            alt=""
            fill
            sizes="(min-width: 1024px) 380px, (min-width: 640px) 50vw, 100vw"
            className="object-cover"
          />
        </div>
      ) : (
        <div
          aria-hidden="true"
          className="flex aspect-[16/9] w-full items-center justify-center bg-section text-link"
        >
          <span className="inline-flex size-16 items-center justify-center rounded-2xl bg-accent-soft">
            {(() => {
              const Icon = coverIcons[post.category] ?? Lightbulb;
              return <Icon size={32} />;
            })()}
          </span>
        </div>
      )}
      <div className="flex flex-1 flex-col gap-3 p-6">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-mono font-medium uppercase tracking-[0.1em] text-eyebrow">{categoryLabel(post.category)}</span>
          <time dateTime={post.publishedAt} className="text-subtle">
            {formatDate(post.publishedAt)}
          </time>
        </div>
        <h3 className="font-display text-lg font-bold leading-snug text-strong">{post.title}</h3>
        <p className="text-sm leading-relaxed text-muted">{post.excerpt}</p>
      </div>
    </Link>
  );
}
