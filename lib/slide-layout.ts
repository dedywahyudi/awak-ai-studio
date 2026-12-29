import type { Slide } from './content.ts';

/** Where the text of a slide goes. Pure, so it can be tested without a browser; components/admin/slide-canvas.ts draws it. */
export const SLIDE = { width: 1080, height: 1350, margin: 80 } as const; // 4:5, the tallest shape Instagram shows in full
export const WIDTH = SLIDE.width - 2 * SLIDE.margin;
/** The text area. Below it are the logo and the page number. */
export const AREA = { top: 160, bottom: 1170 } as const;
const GAP = 48;
const TITLE = { max: 88, min: 52, step: 4, leading: 1.12 };
const BODY = { max: 44, min: 32, leading: 1.4 };

export interface Block {
  lines: string[];
  size: number;
  lineHeight: number;
  y: number;
}
export type Measure = (text: string, font: 'title' | 'body', size: number) => number;

function wrap(text: string, width: (s: string) => number): { lines: string[]; broken: boolean } {
  let broken = false;
  const lines: string[] = [];
  if (!text.trim()) return { lines, broken };
  for (const paragraph of text.trim().split('\n')) {
    let line = '';
    for (let word of paragraph.split(/\s+/).filter(Boolean)) {
      if (width(line ? `${line} ${word}` : word) <= WIDTH) {
        line = line ? `${line} ${word}` : word;
        continue;
      }
      if (line) lines.push(line);
      while (width(word) > WIDTH) {
        broken = true;
        const letters = [...word];
        let n = letters.length - 1;
        while (n > 1 && width(letters.slice(0, n).join('')) > WIDTH) n -= 1;
        lines.push(letters.slice(0, n).join(''));
        word = letters.slice(n).join('');
      }
      line = word;
    }
    lines.push(line);
  }
  return { lines, broken };
}

/** The largest size at which everything fits, without breaking words when that is possible. */
export function layoutSlide(slide: Slide, measure: Measure): { title: Block; body: Block; fits: boolean } {
  const at = (size: number) => {
    const part = (size - TITLE.min) / (TITLE.max - TITLE.min);
    const bodySize = Math.round(BODY.min + part * (BODY.max - BODY.min));
    const title = wrap(slide.title, (s) => measure(s, 'title', size));
    const body = wrap(slide.body, (s) => measure(s, 'body', bodySize));
    const lineHeight = Math.round(size * TITLE.leading);
    const bodyLine = Math.round(bodySize * BODY.leading);
    const titleHeight = title.lines.length * lineHeight;
    const gap = title.lines.length && body.lines.length ? GAP : 0;
    const height = titleHeight + gap + body.lines.length * bodyLine;
    const room = AREA.bottom - AREA.top - height;
    const y = AREA.top + Math.max(0, Math.round(room / 2));
    return {
      broken: title.broken || body.broken,
      fits: room >= 0,
      title: { lines: title.lines, size, lineHeight, y },
      body: { lines: body.lines, size: bodySize, lineHeight: bodyLine, y: y + titleHeight + gap },
    };
  };
  const tries = [];
  for (let size = TITLE.max; size >= TITLE.min; size -= TITLE.step) tries.push(at(size));
  const best = tries.find((t) => t.fits && !t.broken) ?? tries.find((t) => t.fits) ?? at(TITLE.min);
  return { title: best.title, body: best.body, fits: best.fits };
}
