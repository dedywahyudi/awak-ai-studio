import { projects } from '@/content/projects';
import { buildKnowledgeBase } from '@/lib/knowledge';

/** Everything on the public site the studio may write about, as plain text. Numbers in a draft are checked against it. */
export function siteSources(): string {
  const work = projects.map((p) =>
    [`### ${p.title}`, p.summary, p.intro, ...p.points.map((x) => `- ${x}`), p.aiUsed.none ? '' : `AI: ${p.aiUsed.detail}`].filter(Boolean).join('\n'),
  );
  return `${buildKnowledgeBase()}\n\n## Proyek yang pernah dibuat\n${work.join('\n\n')}`;
}
