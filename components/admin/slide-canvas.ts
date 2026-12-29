import type { Slide } from '@/lib/content';
import { AREA, layoutSlide, SLIDE } from '@/lib/slide-layout';

/** Draws slides in the browser. The same drawing is the preview, the upload and the TikTok download. Browser only. */
let logo: Promise<HTMLImageElement> | null = null;
const loadLogo = () =>
  (logo ??= new Promise<HTMLImageElement>((ok, bad) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => {
      logo = null; // try again next time
      bad(new Error('logo'));
    };
    img.src = '/images/logo-wordmark.png';
  }));

const css = (name: string) => getComputedStyle(document.body).getPropertyValue(name).trim();

async function fonts() {
  // Only the first family: the second is next/font's stand-in from the device's own Arial. Android has no Arial, and
  // document.fonts.load fails when any family in the list fails.
  const first = (name: string) => css(name).split(',')[0];
  const family = { title: first('--font-display'), body: first('--font-body') };
  const font = (kind: 'title' | 'body', size: number) => `${kind === 'title' ? 800 : 500} ${size}px ${family[kind]}, sans-serif`;
  const loaded = await Promise.all([document.fonts.load(font('title', 88)), document.fonts.load(font('body', 44))]);
  if (loaded.some((f) => !f.length)) throw new Error('font');
  return font;
}

export async function drawSlide(canvas: HTMLCanvasElement, slide: Slide, index: number, total: number): Promise<{ fits: boolean }> {
  const [font, mark] = await Promise.all([fonts(), loadLogo()]);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  canvas.width = SLIDE.width;
  canvas.height = SLIDE.height;

  ctx.fillStyle = '#07080C';
  ctx.fillRect(0, 0, SLIDE.width, SLIDE.height);
  ctx.fillStyle = css('--accent') || '#0560F3';
  ctx.fillRect(SLIDE.margin, 88, 96, 8);

  const layout = layoutSlide(slide, (text, kind, size) => {
    ctx.font = font(kind, size);
    return ctx.measureText(text).width;
  });
  ctx.textBaseline = 'middle';
  for (const kind of ['title', 'body'] as const) {
    const block = layout[kind];
    ctx.font = font(kind, block.size);
    ctx.fillStyle = kind === 'title' ? '#FFFFFF' : '#C9CFDB';
    block.lines.forEach((line, i) => ctx.fillText(line, SLIDE.margin, block.y + (i + 0.5) * block.lineHeight));
  }

  const footer = (AREA.bottom + SLIDE.height) / 2;
  const height = 56;
  const width = (mark.naturalWidth / mark.naturalHeight) * height;
  ctx.drawImage(mark, SLIDE.margin, footer - height / 2, width, height);
  ctx.font = font('body', 32);
  ctx.fillStyle = '#8B93A5';
  ctx.textAlign = 'right';
  ctx.fillText(`${index + 1}/${total}`, SLIDE.width - SLIDE.margin, footer);
  ctx.textAlign = 'left';
  return { fits: layout.fits };
}

export async function slideJpeg(slide: Slide, index: number, total: number): Promise<{ blob: Blob; fits: boolean }> {
  const canvas = document.createElement('canvas');
  const { fits } = await drawSlide(canvas, slide, index, total);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.88));
  if (!blob) throw new Error('jpeg');
  return { blob, fits };
}
