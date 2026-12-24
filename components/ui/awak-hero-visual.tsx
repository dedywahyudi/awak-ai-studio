'use client';

/**
 * Hero visual: the Awak AI Labs "core". Three stacked slabs with the logo on top that, on hover (or tap),
 * part into five plates, one per step: Kanal, Data Bisnis, Asisten AI, Otomatisasi, Persetujuan. Cards beside each plate
 * explain the step. Adapted from the Syntra core hero: no page background of its own (the site starfield shows
 * through), colours from the site's dark theme (blue accent), Indonesian copy, Lucide icons only.
 */

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { CSSProperties, MouseEvent, PointerEvent as ReactPointerEvent, ReactNode, SVGProps } from 'react';
import {
  LazyMotion,
  animate,
  domAnimation,
  m,
  useInView,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'motion/react';
import type { MotionValue } from 'motion/react';
import { Inbox, MessagesSquare, MousePointer2, Puzzle, UserCheck, Workflow, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

// ───── Palette: the site's dark tokens (app/globals.css), as literals because SVG gradients need them ─────
const C = {
  accent: '#1390fb',
  accentLight: '#2ab2fc',
  accentDeep: '#0560f3',
  edge: '#3a4156',
  edgeSoft: '#323748',
  mark: '#4b5268',
};

// ───── Copy ─────
const COPY = {
  hint: 'Arahkan kursor untuk melihat cara kerja',
  hintTouch: 'Ketuk untuk melihat cara kerja',
  openLabel: 'Tampilkan cara kerja Awak AI Labs',
  listLabel: 'Cara kerja Awak AI Labs',
};

type Stage = {
  title: string;
  items: string[];
  icon?: LucideIcon;
  side: 'left' | 'right';
  main?: boolean;
};

/** Bottom to top: a customer message enters at the bottom plate and leaves approved at the top. */
const STAGES: Stage[] = [
  { title: 'Kanal', items: ['Pesan', 'Pertanyaan', 'Formulir'], icon: Inbox, side: 'right' },
  { title: 'Asisten AI', items: ['Memahami', 'Menjawab', 'Dari data Anda'], icon: MessagesSquare, side: 'left' },
  { title: 'Otomatisasi Admin', items: ['Menyiapkan draf', 'Pencatatan', 'Pengingat'], icon: Workflow, side: 'right', main: true },
  { title: 'Aplikasi Custom', items: ['Alur khusus', 'Terhubung', 'Tercatat'], icon: Puzzle, side: 'left' },
  { title: 'Persetujuan', items: ['Ditinjau', 'Disetujui', 'Terkirim'], icon: UserCheck, side: 'right' },
];

const EASE = [0.22, 1, 0.36, 1] as const;

const MOTION = {
  floatDistance: 10,
  floatSeconds: 6.5,
  tiltDegrees: 3.5,
  ringParallax: 12,
  orbitSeconds: [70, 95],
  orbitOpenOpacity: 0.15,
};

const ARTBOARD = 1000;

const EXPLODE = {
  spring: { stiffness: 105, damping: 25, mass: 1 },
  gap: 94,
  aiLift: 12,
  topPlateY: 230,
  stagger: 0.05,
  scales: [0.63, 0.62, 0.7, 1.07, 1.06],
};

const STAGE_CARDS = {
  left: { edge: -2, width: 31 },
  right: { edge: 0, width: 29 },
  restInset: 10,
  outward: 2,
  beadSeconds: 1.6,
};

// ───── Geometry: isometric rounded squares ─────
const ISO_X = 0.866;
const ISO_Y = 0.5;
const CX = 500;
const CY = 500;
const RING_FLATTEN = 0.57;
const RING_RX = [400, 530] as const;

type SlabType = { half: number; radius: number; top: number; depth: number };

const BASE: SlabType = { half: 168, radius: 40, top: 475, depth: 34 };
const SEAM_GAP = 9;
const MID: SlabType = { half: 151, radius: 36, top: BASE.top - SEAM_GAP - 28, depth: 28 };
const CAP: SlabType = { half: 101, radius: 28, top: MID.top - 14, depth: 14 };

type Point = [number, number];

const round = (n: number) => Math.round(n * 100) / 100;
const project = (x: number, y: number, cx = CX, cy = CY): Point => [cx + (x - y) * ISO_X, cy + (x + y) * ISO_Y];

const footprint = (half: number, radius: number, steps = 14): Point[] => {
  const r = Math.min(radius, half);
  const c = half - r;
  const corners: [number, number, number][] = [
    [c, c, 0],
    [-c, c, 90],
    [-c, -c, 180],
    [c, -c, 270],
  ];
  const pts: Point[] = [];
  for (const [ox, oy, start] of corners) {
    for (let i = 0; i <= steps; i++) {
      const a = ((start + (90 * i) / steps) * Math.PI) / 180;
      pts.push([ox + r * Math.cos(a), oy + r * Math.sin(a)]);
    }
  }
  return pts;
};

const toPath = (pts: Point[]) => `M${pts.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join('L')}Z`;

const topPath = (slab: SlabType, inset = 0, cx = CX, dy = 0) => {
  const half = slab.half - inset;
  const radius = Math.max(slab.radius - inset, 1);
  return toPath(footprint(half, radius).map(([x, y]) => project(x, y, cx, slab.top + dy)));
};

const hull = (points: Point[]): Point[] => {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: Point, a: Point, b: Point) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const build = (list: Point[]) => {
    const out: Point[] = [];
    for (const p of list) {
      while (out.length >= 2 && cross(out[out.length - 2]!, out[out.length - 1]!, p) <= 0) out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...build(pts), ...build([...pts].reverse())];
};

const bodyPath = (slab: SlabType, inset = 0) => {
  const half = slab.half - inset;
  const radius = Math.max(slab.radius - inset, 1);
  const outline = footprint(half, radius);
  const upper = outline.map(([x, y]) => project(x, y, CX, slab.top));
  const lower = outline.map(([x, y]) => project(x, y, CX, slab.top + slab.depth));
  return toPath(hull([...upper, ...lower]));
};

const facePoint = (slab: SlabType, side: 'left' | 'right', u: number, v: number): Point => {
  const { half, top, depth } = slab;
  if (side === 'left') {
    const [x, y] = project(-half + 2 * half * u, half, CX, top);
    return [x, y + depth * v];
  }
  const [x, y] = project(half, half - 2 * half * u, CX, top);
  return [x, y + depth * v];
};

const FACE_MATRIX = {
  left: `${ISO_X} ${ISO_Y} 0 1`,
  right: `${ISO_X} ${-ISO_Y} 0 1`,
  top: `${ISO_X} ${ISO_Y} ${-ISO_X} ${ISO_Y}`,
};

const ringPoint = (rx: number, angleDeg: number): Point => {
  const a = (angleDeg * Math.PI) / 180;
  return [round(CX + rx * Math.cos(a)), round(CY + rx * RING_FLATTEN * Math.sin(a))];
};

const ringPath = (rx: number) => {
  const ry = rx * RING_FLATTEN;
  return `M${CX + rx} ${CY}A${rx} ${ry} 0 1 1 ${CX - rx} ${CY}A${rx} ${ry} 0 1 1 ${CX + rx} ${CY}Z`;
};

// ───── Plates (the stack cut into five) ─────
const PLATE_SLABS: SlabType[] = [
  { ...BASE, top: BASE.top + 17, depth: 17 },
  { ...BASE, top: BASE.top, depth: 17 },
  MID,
  { ...CAP, top: CAP.top + 7, depth: 7 },
  { ...CAP, top: CAP.top, depth: 7 },
];

const AI_PLATE = 2;

const TARGET_TOPS = PLATE_SLABS.map(
  (_, i) => EXPLODE.topPlateY + (PLATE_SLABS.length - 1 - i) * EXPLODE.gap - (i === AI_PLATE ? EXPLODE.aiLift : 0),
);
const TRAVEL = PLATE_SLABS.map((slab, i) => TARGET_TOPS[i]! - slab.top);

const clamp = (v: number) => Math.min(1, Math.max(0, v));

const plateProgress = (i: number, p: number) => {
  const delay = Math.abs(i - AI_PLATE) * EXPLODE.stagger;
  return clamp((p - delay) / (1 - delay));
};
const plateY = (i: number, p: number) => TRAVEL[i]! * plateProgress(i, p);
const plateScale = (i: number, p: number) => 1 + (EXPLODE.scales[i]! - 1) * plateProgress(i, p);

const tipOffset = (i: number) => {
  const { half, radius } = PLATE_SLABS[i]!;
  return 0.866 * (2 * half - 0.586 * radius) * EXPLODE.scales[i]!;
};
const tipX = (i: number, side: 'left' | 'right') => CX + (side === 'right' ? 1 : -1) * tipOffset(i);
const cornerY = (i: number) => TARGET_TOPS[i]! + PLATE_SLABS[i]!.depth / 2;

// ───── Parts ─────
const FaceMark = ({
  slab,
  side,
  u,
  v,
  w,
  h,
  fill,
  glow,
}: {
  slab: SlabType;
  side: 'left' | 'right';
  u: number;
  v: number;
  w: number;
  h: number;
  fill: string;
  glow?: boolean;
}) => {
  const [x, y] = facePoint(slab, side, u, v);
  return (
    <g transform={`translate(${x.toFixed(2)} ${y.toFixed(2)}) matrix(${FACE_MATRIX[side]} 0 0)`}>
      {glow && (
        <rect
          x={-w / 2 - 2}
          y={-h / 2 - 3}
          width={w + 4}
          height={h + 6}
          rx={h}
          fill={fill}
          filter="url(#awk-blur-sm)"
          opacity="0.75"
        />
      )}
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={h / 2} fill={fill} />
    </g>
  );
};

const PanelLine = ({ slab, side, v, from = 0.14, to = 0.86 }: { slab: SlabType; side: 'left' | 'right'; v: number; from?: number; to?: number }) => {
  const [x1, y1] = facePoint(slab, side, from, v);
  const [x2, y2] = facePoint(slab, side, to, v);
  return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={C.mark} strokeWidth="0.9" opacity="0.55" />;
};

const Fastener = ({ slab, x, y }: { slab: SlabType; x: number; y: number }) => {
  const [px, py] = project(x, y, CX, slab.top);
  return (
    <g transform={`translate(${px.toFixed(2)} ${py.toFixed(2)}) matrix(${FACE_MATRIX.top} 0 0)`}>
      <circle r="6.5" fill="url(#awk-hole)" stroke={C.edge} strokeWidth="1" />
    </g>
  );
};

const SlabBody = ({ slab }: { slab: SlabType }) => (
  <g>
    <path d={bodyPath(slab)} fill="url(#awk-side)" />
    <path d={bodyPath(slab)} fill="url(#awk-side-shade)" />
    <path d={bodyPath(slab)} fill="none" stroke={C.edge} strokeWidth="1" opacity="0.85" />
  </g>
);

const SlabTop = ({ slab, groove }: { slab: SlabType; groove?: number }) => (
  <g>
    <path d={topPath(slab)} fill="url(#awk-bevel)" stroke={C.edge} strokeWidth="1" />
    <path d={topPath(slab, 4.5)} fill="url(#awk-top)" stroke="#ffffff" strokeOpacity="0.1" strokeWidth="1" />
    {groove !== undefined && <path d={topPath(slab, groove)} fill="none" stroke="#0a0b10" strokeOpacity="0.55" strokeWidth="1.2" />}
  </g>
);

const InlayRing = ({ slab }: { slab: SlabType }) => (
  <>
    <path d={topPath(slab, 19)} fill="url(#awk-inlay)" stroke={C.edgeSoft} strokeWidth="1.2" />
    <path d={topPath(slab, 20.5)} fill="none" stroke="#ffffff" strokeOpacity="0.08" strokeWidth="1" />
  </>
);

// The mark stands upright on the cap plate, facing the viewer. Its box is LOGO_W wide; the rocket's tail sits at 80% of its height.
const LOGO_W = 150;
const LOGO_H = 152;
const LOGO_LIFT = 16;
const WORD_W = 130; // the "Awak AI Labs" wordmark under the rocket (900x298 source)

/**
 * The Awak AI Labs mark, upright on the cap plate with a soft blue glow on the plate under it. With `progress`
 * (the exploded view), once the plates are apart the engine ignites under the rocket cutout and the mark lifts,
 * the same boost as the logo on /tentang (LaunchLogo).
 */
const CoreLogo = ({ progress }: { progress?: MotionValue<number> }) => {
  const zero = useMotionValue(0);
  const lift = useTransform(progress ?? zero, [0.75, 1], [0, -LOGO_LIFT]);
  const burn = useTransform(progress ?? zero, [0.8, 1], [0, 1]);
  const x = CX - LOGO_W / 2;
  const y = CAP.top + 6 - LOGO_H;
  const flameW = LOGO_W * 0.11;
  const flameH = LOGO_H * 0.22;
  const tailY = y + LOGO_H * 0.8;

  return (
    <g>
      <g transform={`translate(${CX} ${CAP.top - 1}) matrix(${FACE_MATRIX.top} 0 0)`}>
        <circle r="58" fill={C.accent} opacity="0.28" filter="url(#awk-blur-glow)" />
      </g>
      <image href="/images/logo-wordmark.png" x={CX - WORD_W / 2} y={CAP.top + 14} width={WORD_W} height={WORD_W * 0.331} />
      <m.g style={{ y: lift }}>
        <image href="/images/logo-mark.png" x={x} y={y} width={LOGO_W} height={LOGO_H} />
        {progress && (
          <m.g style={{ opacity: burn }}>
            <g className="awk-flame" style={{ transformBox: 'fill-box', transformOrigin: 'top center' }}>
              <path d={flamePath(CX - flameW / 2, tailY, flameW, flameH)} fill={C.accentLight} />
              <path d={flamePath(CX - flameW * 0.24, tailY, flameW * 0.48, flameH * 0.62)} fill="#ffffff" />
            </g>
          </m.g>
        )}
      </m.g>
    </g>
  );
};

/** A flat-topped teardrop: wide at the top, rounded to a point at the bottom. */
const flamePath = (x: number, y: number, w: number, h: number) =>
  `M${x} ${y}H${x + w}C${x + w} ${y + h * 0.55} ${x + w * 0.62} ${y + h} ${x + w / 2} ${y + h}C${x + w * 0.38} ${y + h} ${x} ${y + h * 0.55} ${x} ${y}Z`;

const CoreDefs = () => (
  <defs>
    <linearGradient id="awk-side" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stopColor="#2e3445" />
      <stop offset="0.46" stopColor="#252a38" />
      <stop offset="0.5" stopColor="#181b25" />
      <stop offset="1" stopColor="#1e222d" />
    </linearGradient>
    <linearGradient id="awk-side-shade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0.45" stopColor="#000" stopOpacity="0" />
      <stop offset="1" stopColor="#000" stopOpacity="0.35" />
    </linearGradient>
    <linearGradient id="awk-bevel" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stopColor="#3f465b" />
      <stop offset="1" stopColor="#232736" />
    </linearGradient>
    <linearGradient id="awk-top" x1="0.1" y1="0" x2="0.9" y2="1">
      <stop offset="0" stopColor="#2c3142" />
      <stop offset="1" stopColor="#1a1d28" />
    </linearGradient>
    <linearGradient id="awk-inlay" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stopColor="#12141c" />
      <stop offset="1" stopColor="#242938" />
    </linearGradient>
    <linearGradient id="awk-seam" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stopColor={C.accentLight} />
      <stop offset="0.5" stopColor={C.accent} />
      <stop offset="1" stopColor="#47cffb" />
    </linearGradient>
    <linearGradient id="awk-slot" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#05060a" />
      <stop offset="1" stopColor="#1a1d27" />
    </linearGradient>
    <radialGradient id="awk-hole" cx="0.5" cy="0.4" r="0.7">
      <stop offset="0" stopColor="#0a0b10" />
      <stop offset="1" stopColor="#242836" />
    </radialGradient>
    <filter id="awk-blur-sm" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="3.5" />
    </filter>
    <filter id="awk-blur-glow" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="9" />
    </filter>
    <filter id="awk-blur-spill" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="18" />
    </filter>
  </defs>
);

// ───── The core at rest ─────
const SEAM: SlabType = { half: MID.half - 2, radius: MID.radius - 2, top: MID.top + MID.depth - 1, depth: SEAM_GAP + 1 };

const MidDetails = () => (
  <>
    <PanelLine slab={MID} side="left" v={0.78} />
    <PanelLine slab={MID} side="right" v={0.78} />
    <FaceMark slab={MID} side="left" u={0.62} v={0.42} w={34} h={7.5} fill="url(#awk-slot)" />
    <FaceMark slab={MID} side="left" u={0.34} v={0.42} w={5} h={5} fill="url(#awk-slot)" />
    <FaceMark slab={MID} side="left" u={0.42} v={0.42} w={5} h={5} fill="url(#awk-slot)" />
    <FaceMark slab={MID} side="right" u={0.44} v={0.42} w={5} h={5} fill="url(#awk-slot)" />
    <FaceMark slab={MID} side="right" u={0.52} v={0.42} w={5} h={5} fill="url(#awk-slot)" />
    <FaceMark slab={MID} side="right" u={0.68} v={0.42} w={22} h={4.5} fill="url(#awk-slot)" />
    <g className="awk-seam-pulse">
      <FaceMark slab={MID} side="left" u={0.2} v={0.42} w={7} h={2.6} fill={C.accentLight} glow />
    </g>
    <Fastener slab={MID} x={0} y={-MID.half + 28} />
    <Fastener slab={MID} x={-MID.half + 28} y={0} />
    <Fastener slab={MID} x={MID.half - 28} y={0} />
    <Fastener slab={MID} x={0} y={MID.half - 28} />
  </>
);

const BaseDetails = () => (
  <>
    <FaceMark slab={BASE} side="right" u={0.5} v={0.62} w={4.5} h={4.5} fill="url(#awk-slot)" />
    <FaceMark slab={BASE} side="right" u={0.58} v={0.62} w={4.5} h={4.5} fill="url(#awk-slot)" />
    <FaceMark slab={BASE} side="right" u={0.66} v={0.62} w={4.5} h={4.5} fill="url(#awk-slot)" />
    <FaceMark slab={BASE} side="left" u={0.32} v={0.62} w={4.5} h={4.5} fill="url(#awk-slot)" />
    <FaceMark slab={BASE} side="left" u={0.4} v={0.62} w={4.5} h={4.5} fill="url(#awk-slot)" />
  </>
);

const CoreObject = (props: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 1000 1000" role="img" aria-label="Inti Awak AI Labs" {...props}>
    <CoreDefs />
    <SlabBody slab={BASE} />
    <SlabTop slab={BASE} groove={10} />
    <PanelLine slab={BASE} side="left" v={0.3} />
    <PanelLine slab={BASE} side="right" v={0.3} />
    <BaseDetails />

    <g className="awk-seam-pulse">
      <path d={topPath(MID, 4, CX, BASE.top - MID.top)} fill={C.accent} opacity="0.22" filter="url(#awk-blur-spill)" />
      <path d={bodyPath(SEAM)} fill={C.accent} opacity="0.6" filter="url(#awk-blur-glow)" />
    </g>
    <path d={bodyPath(SEAM)} fill="url(#awk-seam)" />

    <SlabBody slab={MID} />
    <SlabTop slab={MID} groove={11} />
    <MidDetails />

    <SlabBody slab={CAP} />
    <SlabTop slab={CAP} />
    <InlayRing slab={CAP} />
    <CoreLogo />
  </svg>
);

const CoreShadow = (props: SVGProps<SVGSVGElement>) => {
  const floor = { ...BASE, top: BASE.top + BASE.depth + 30 };
  return (
    <svg viewBox="0 0 1000 1000" aria-hidden {...props}>
      <defs>
        <filter id="awk-blur-lg" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="26" />
        </filter>
        <filter id="awk-blur-md" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
      </defs>
      <path d={topPath(floor, -14)} fill={C.accent} opacity="0.1" filter="url(#awk-blur-lg)" />
      <path d={topPath(floor, 6)} fill="#000" opacity="0.5" filter="url(#awk-blur-md)" />
    </svg>
  );
};

// ───── The exploded core ─────
const SKIRT = [0, 4, 0, 10, 10];

const Plate = ({ index, progress, children }: { index: number; progress: MotionValue<number>; children: ReactNode }) => {
  const y = useTransform(progress, (v) => plateY(index, v));
  const scale = useTransform(progress, (v) => plateScale(index, v));
  const apart = useTransform(progress, (v) => plateProgress(index, v));
  const shadow = useTransform(apart, (v) => v * 0.4);
  const slab = PLATE_SLABS[index]!;
  const skirt = SKIRT[index]!;

  return (
    <m.g style={{ y, scale }}>
      {index > 0 && (
        <m.path d={topPath(slab, -6, CX, slab.depth + 34)} fill="#000" filter="url(#awk-blur-spill)" style={{ opacity: shadow }} />
      )}
      {skirt > 0 && (
        <m.g style={{ opacity: apart }}>
          <SlabBody slab={{ ...slab, top: slab.top + slab.depth - 1, depth: skirt + 1 }} />
        </m.g>
      )}
      {children}
    </m.g>
  );
};

/** The step number engraved into a plate's top face near its front corner. */
const PlateNumber = ({ slab, n, main = false }: { slab: SlabType; n: number; main?: boolean }) => {
  const k = slab.half * 0.56;
  const [x, y] = project(k, k, CX, slab.top);
  const plane = `matrix(${FACE_MATRIX.top} 0 0) rotate(-45)`;
  const label = String(n).padStart(2, '0');
  const text = { textAnchor: 'middle' as const, dominantBaseline: 'central' as const, fontSize: 25, fontWeight: 500, letterSpacing: 2.5 };

  return (
    <g transform={`translate(${x.toFixed(2)} ${y.toFixed(2)})`} aria-hidden>
      <text {...text} transform={`translate(0 0.9) ${plane}`} fill="#ffffff" opacity="0.08">
        {label}
      </text>
      <text {...text} transform={plane} fill={main ? C.accentLight : C.mark}>
        {label}
      </text>
    </g>
  );
};

const AiEmphasis = ({ progress }: { progress: MotionValue<number> }) => {
  const on = useTransform(progress, (v) => clamp((v - 0.5) / 0.4));
  const rim = useTransform(on, (v) => v * 0.9);
  const halo = useTransform(on, (v) => v * 0.55);
  const spill = useTransform(halo, (v) => v * 0.35);

  return (
    <g transform={`translate(${CX} ${MID.top}) matrix(${FACE_MATRIX.top} 0 0)`}>
      <m.circle r="86" fill={C.accent} filter="url(#awk-blur-spill)" style={{ opacity: spill }} />
      <m.circle r="56" fill="none" stroke={C.accentLight} strokeWidth="1.4" style={{ opacity: rim }} />
      <m.circle r="38" fill="none" stroke={C.accentLight} strokeWidth="1" strokeDasharray="3 6" style={{ opacity: halo }} />
      <m.circle r="9" fill={C.accentLight} style={{ opacity: rim }} />
    </g>
  );
};

const ExplodedCore = ({ progress, ...props }: SVGProps<SVGSVGElement> & { progress: MotionValue<number> }) => {
  const strongGlow = useTransform(progress, (v) => clamp((v - 0.4) / 0.5) * 0.6);

  return (
    <svg viewBox="0 0 1000 1000" aria-hidden {...props}>
      <CoreDefs />

      <Plate index={0} progress={progress}>
        <SlabBody slab={PLATE_SLABS[0]!} />
        <SlabTop slab={PLATE_SLABS[0]!} groove={10} />
        <PlateNumber slab={PLATE_SLABS[0]!} n={1} />
        <BaseDetails />
      </Plate>

      <Plate index={1} progress={progress}>
        <SlabBody slab={PLATE_SLABS[1]!} />
        <SlabTop slab={PLATE_SLABS[1]!} groove={10} />
        <PlateNumber slab={PLATE_SLABS[1]!} n={2} />
        <PanelLine slab={BASE} side="left" v={0.3} />
        <PanelLine slab={BASE} side="right" v={0.3} />
      </Plate>

      <Plate index={AI_PLATE} progress={progress}>
        <g className="awk-seam-pulse">
          <path d={topPath(MID, 4, CX, BASE.top - MID.top)} fill={C.accent} opacity="0.22" filter="url(#awk-blur-spill)" />
          <path d={bodyPath(SEAM)} fill={C.accent} opacity="0.6" filter="url(#awk-blur-glow)" />
        </g>
        <m.path d={bodyPath(SEAM)} fill={C.accent} filter="url(#awk-blur-glow)" style={{ opacity: strongGlow }} />
        <path d={bodyPath(SEAM)} fill="url(#awk-seam)" />
        <SlabBody slab={MID} />
        <SlabTop slab={MID} groove={11} />
        <PlateNumber slab={MID} n={3} main />
        <MidDetails />
        <AiEmphasis progress={progress} />
      </Plate>

      <Plate index={3} progress={progress}>
        <SlabBody slab={PLATE_SLABS[3]!} />
        <SlabTop slab={PLATE_SLABS[3]!} />
        <InlayRing slab={PLATE_SLABS[3]!} />
        <PlateNumber slab={PLATE_SLABS[3]!} n={4} />
      </Plate>

      <Plate index={4} progress={progress}>
        <SlabBody slab={PLATE_SLABS[4]!} />
        <SlabTop slab={PLATE_SLABS[4]!} />
        <InlayRing slab={CAP} />
        <CoreLogo progress={progress} />
      </Plate>
    </svg>
  );
};

// ───── Orbits and beads ─────
const OrbitalSystem = (props: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 1000 1000" aria-hidden {...props}>
    <g fill="none" stroke={C.edgeSoft} strokeWidth="1">
      <ellipse cx={CX} cy={CY} rx={RING_RX[0]} ry={RING_RX[0] * RING_FLATTEN} opacity="0.9" />
      <ellipse cx={CX} cy={CY} rx={RING_RX[1]} ry={RING_RX[1] * RING_FLATTEN} opacity="0.7" />
    </g>
  </svg>
);

type BeadType = { ring: 0 | 1; angle: number; size: number };

const BEADS: BeadType[] = [
  { ring: 0, angle: 20, size: 7 },
  { ring: 0, angle: 110, size: 5.5 },
  { ring: 0, angle: 200, size: 8 },
  { ring: 0, angle: 290, size: 6 },
  { ring: 1, angle: 60, size: 6 },
  { ring: 1, angle: 132, size: 8 },
  { ring: 1, angle: 204, size: 5.5 },
  { ring: 1, angle: 276, size: 7 },
  { ring: 1, angle: 348, size: 6.5 },
];

/** A small sphere of blue glass with a specular highlight. */
const Crystal = ({ size }: { size: number }) => (
  <g filter="url(#awk-crystal-shadow)">
    <circle r={size * 1.55} fill="url(#awk-crystal-halo)" />
    <circle r={size} fill="url(#awk-crystal-body)" />
    <circle r={size} fill="url(#awk-crystal-refract)" />
    <circle r={size - 0.5} fill="none" stroke="url(#awk-crystal-rim)" strokeWidth="1" />
    <ellipse
      cx={-size * 0.32}
      cy={-size * 0.4}
      rx={size * 0.36}
      ry={size * 0.2}
      transform={`rotate(-30 ${-size * 0.32} ${-size * 0.4})`}
      fill="#FFFFFF"
      opacity="0.95"
    />
  </g>
);

/** Drawn twice, once behind the core and once in front, so a bead passing the back slips behind the object. */
const Particles = ({
  half,
  animate: run,
  paused = false,
  ...props
}: SVGProps<SVGSVGElement> & { half: 'back' | 'front'; animate: boolean; paused?: boolean }) => {
  const ref = useRef<SVGSVGElement>(null);
  const clipId = `awk-clip-${half}`;

  useEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    if (paused) svg.pauseAnimations();
    else svg.unpauseAnimations();
  }, [paused]);

  return (
    <svg ref={ref} viewBox="0 0 1000 1000" aria-hidden {...props}>
      <defs>
        <clipPath id={clipId}>
          {half === 'back' ? (
            <rect x="-200" y="-200" width="1400" height={CY + 200} />
          ) : (
            <rect x="-200" y={CY} width="1400" height="700" />
          )}
        </clipPath>
        <linearGradient id="awk-crystal-body" x1="0.15" y1="0.1" x2="0.85" y2="0.95">
          <stop offset="0" stopColor="#d6f2ff" stopOpacity="0.9" />
          <stop offset="0.5" stopColor="#47cffb" stopOpacity="0.88" />
          <stop offset="1" stopColor="#0560f3" stopOpacity="0.95" />
        </linearGradient>
        <radialGradient id="awk-crystal-refract" cx="0.6" cy="0.78" r="0.45">
          <stop offset="0" stopColor="#eaf8ff" stopOpacity="0.8" />
          <stop offset="1" stopColor="#eaf8ff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="awk-crystal-rim" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.95" />
          <stop offset="1" stopColor="#0342e6" stopOpacity="0.55" />
        </linearGradient>
        <radialGradient id="awk-crystal-halo" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0.5" stopColor="#1390fb" stopOpacity="0.2" />
          <stop offset="1" stopColor="#1390fb" stopOpacity="0" />
        </radialGradient>
        <filter id="awk-crystal-shadow" x="-80%" y="-80%" width="260%" height="260%">
          <feDropShadow dx="0" dy="2.5" stdDeviation="2.5" floodColor="#000" floodOpacity="0.4" />
        </filter>
      </defs>

      <g clipPath={`url(#${clipId})`}>
        {BEADS.map((node, i) => {
          const rx = RING_RX[node.ring];
          const [x, y] = ringPoint(rx, node.angle);
          const dur = MOTION.orbitSeconds[node.ring]!;
          const reverse = node.ring === 1;
          const start = node.angle / 360;
          const begin = -dur * (reverse ? 1 - start : start);

          return (
            <g key={i} transform={run ? undefined : `translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
              <Crystal size={node.size} />
              {run && (
                <animateMotion
                  dur={`${dur}s`}
                  begin={`${begin}s`}
                  repeatCount="indefinite"
                  path={ringPath(rx)}
                  {...(reverse && { keyPoints: '1;0', keyTimes: '0;1', calcMode: 'linear' })}
                />
              )}
            </g>
          );
        })}
      </g>
    </svg>
  );
};

// ───── Step cards ─────
const pct = (n: number) => `${(n / ARTBOARD) * 100}%`;
const cardDirection = (index: number) => (STAGES[index]!.side === 'left' ? -1 : 1);

const StageCardBody = ({ index }: { index: number }) => {
  const stage = STAGES[index]!;
  const Icon = stage.icon;

  return (
    <div className="grid grid-cols-[1.35em_minmax(0,1fr)] items-start gap-x-[0.5em]">
      <span className="col-start-1 row-start-1 flex h-[1.64em] items-center text-[0.8em] font-medium tabular-nums text-muted">
        {String(index + 1).padStart(2, '0')}
      </span>
      <div className="col-start-2 row-start-1 flex flex-wrap items-baseline justify-between gap-x-[0.6em]">
        <p className="text-[1.05em] font-semibold leading-[1.25] tracking-[-0.015em] text-strong md:whitespace-nowrap">{stage.title}</p>
      </div>
      {Icon && (
        <span className="col-start-1 row-start-2 mt-[0.4em] flex h-[1.276em] items-center">
          <Icon className="size-[1.25em] text-link" strokeWidth={1.7} aria-hidden />
        </span>
      )}
      <p className="col-start-2 row-start-2 mt-[0.4em] text-[0.88em] leading-[1.45] text-muted">{stage.items.join(' · ')}</p>
    </div>
  );
};

const StageCard = ({
  index,
  progress,
  open,
  lit,
  onHover,
}: {
  index: number;
  progress: MotionValue<number>;
  open: boolean;
  lit: boolean;
  onHover: (index: number | null) => void;
}) => {
  const opacity = useTransform(progress, [0.35, 0.9], [0, 1]);
  const x = useTransform(progress, [0, 1], [-cardDirection(index) * STAGE_CARDS.restInset, cardDirection(index) * STAGE_CARDS.outward]);
  const stage = STAGES[index]!;
  const { edge, width } = STAGE_CARDS[stage.side];
  const left = stage.side === 'left' ? edge : 100 - edge - width;

  return (
    <li style={{ top: pct(cornerY(index)), left: `${left}%`, width: `${width}%` }} className="absolute -translate-y-1/2">
      <m.div
        style={{ opacity, x }}
        onPointerEnter={(e: ReactPointerEvent) => {
          if (e.pointerType === 'mouse') onHover(index);
        }}
        onPointerLeave={() => onHover(null)}
        className={cn('awk-card px-[0.9em] py-[0.85em]', open && 'pointer-events-auto', lit && 'awk-card-lit')}
      >
        <StageCardBody index={index} />
      </m.div>
    </li>
  );
};

/** The five steps as floating cards beside their plates, from tablet up. Font size follows the visual's width. */
const StageCards = ({
  progress,
  open,
  hovered,
  onHover,
}: {
  progress: MotionValue<number>;
  open: boolean;
  hovered: number | null;
  onHover: (index: number | null) => void;
}) => (
  <ul
    aria-label={COPY.listLabel}
    aria-hidden={!open}
    style={{ fontSize: 'clamp(10px, 1.7cqw, 15px)' }}
    className="pointer-events-none absolute inset-0 m-0 hidden list-none p-0 md:block"
  >
    {STAGES.map((stage, i) => (
      <StageCard key={stage.title} index={i} progress={progress} open={open} lit={hovered === i} onHover={onHover} />
    ))}
  </ul>
);

const StageConnector = ({
  index,
  progress,
  active,
  lit,
}: {
  index: number;
  progress: MotionValue<number>;
  active: boolean;
  lit: boolean;
}) => {
  const stage = STAGES[index]!;
  const { edge, width } = STAGE_CARDS[stage.side];
  const card = stage.side === 'left' ? (edge + width) * 10 : (100 - edge - width) * 10;
  const plate = tipX(index, stage.side);
  const y = cornerY(index);
  const dir = stage.side === 'right' ? 1 : -1;
  const plateX = plate + dir * 7;
  const nodeX = card - dir * 10;

  const show = useTransform(progress, [0.55, 0.9], [0, 1]);
  const t = useMotionValue(0);
  const beadX = useTransform(t, (k) => nodeX + (plateX - nodeX) * k);
  const beadOpacity = useTransform([t, show], ([k, s]: number[]) => s! * Math.sin(Math.PI * k!));

  useEffect(() => {
    if (!active) return;
    const controls = animate(t, [0, 1], {
      duration: STAGE_CARDS.beadSeconds,
      ease: 'easeInOut',
      repeat: Infinity,
      repeatDelay: 1.4,
      delay: 0.5 + index * 0.25,
    });
    return () => {
      controls.stop();
      t.set(0);
    };
  }, [active, index, t]);

  return (
    <m.svg
      aria-hidden
      viewBox={`0 0 ${ARTBOARD} ${ARTBOARD}`}
      style={{ opacity: show }}
      className="pointer-events-none absolute inset-0 size-full overflow-visible"
    >
      <line x1={plateX} x2={nodeX} y1={y} y2={y} stroke={C.edge} strokeWidth="1" />
      <m.line
        x1={plateX}
        x2={nodeX}
        y1={y}
        y2={y}
        stroke={C.accentLight}
        strokeWidth="1.2"
        initial={false}
        animate={{ opacity: lit ? 0.9 : 0 }}
        transition={{ duration: 0.25 }}
      />
      <circle cx={plateX} cy={y} r="2.6" fill={C.mark} />
      <m.circle
        cx={nodeX}
        cy={y}
        r={stage.main ? 10 : 8}
        fill={C.accent}
        initial={false}
        animate={{ opacity: lit || stage.main ? 0.3 : 0.16 }}
        transition={{ duration: 0.25 }}
      />
      <circle cx={nodeX} cy={y} r="3.6" fill={C.accentLight} />
      <m.circle cx={beadX} cy={y} r="2.6" fill={C.accentLight} style={{ opacity: beadOpacity }} />
    </m.svg>
  );
};

const StageConnectors = ({ progress, active, hovered }: { progress: MotionValue<number>; active: boolean; hovered: number | null }) => (
  <div className="pointer-events-none absolute inset-0 hidden md:block">
    {STAGES.map((stage, i) => (
      <StageConnector key={stage.title} index={i} progress={progress} active={active} lit={hovered === i} />
    ))}
  </div>
);

/** On a phone the visual is too narrow for cards beside it, so they sit below it as a grid. */
const StageList = ({ reduce }: { reduce: boolean }) => (
  <m.ul
    initial={reduce ? false : { opacity: 0, y: 12 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.9, delay: 0.5, ease: EASE }}
    aria-label={COPY.listLabel}
    className="m-0 grid list-none grid-cols-1 gap-2.5 p-0 text-[13px] sm:grid-cols-2 md:hidden"
  >
    {STAGES.map((stage, i) => (
      <li key={stage.title} className="awk-card px-[1.05em] py-[0.95em]">
        <StageCardBody index={i} />
      </li>
    ))}
  </m.ul>
);

// ───── The visual ─────
const subscribeToVisibility = (onChange: () => void) => {
  document.addEventListener('visibilitychange', onChange);
  return () => document.removeEventListener('visibilitychange', onChange);
};
const isPageVisible = () => !document.hidden;
const isPageVisibleOnServer = () => true;

const ParallaxLayer = ({ x, y, reach, children }: { x: MotionValue<number>; y: MotionValue<number>; reach: number; children: ReactNode }) => {
  const tx = useTransform(x, (v) => v * reach);
  const ty = useTransform(y, (v) => v * reach);
  return (
    <m.div style={{ x: tx, y: ty }} className="pointer-events-none absolute inset-0">
      {children}
    </m.div>
  );
};

const Tilted = ({ rotateX, rotateY, children }: { rotateX: MotionValue<number>; rotateY: MotionValue<number>; children: ReactNode }) => (
  <div className="pointer-events-none absolute inset-0 [perspective:1400px]">
    <m.div style={{ rotateX, rotateY }} className="absolute inset-0">
      <div className="awk-float absolute inset-0">{children}</div>
    </m.div>
  </div>
);

const CSS = `
.awk-enter { animation: awk-enter 1100ms cubic-bezier(0.22, 1, 0.36, 1) 250ms backwards; }
@keyframes awk-enter { from { opacity: 0; scale: 0.97; } }
@keyframes awk-float { from { transform: translateY(0); } to { transform: translateY(calc(var(--awk-float, 6) * -1px)); } }
.awk-float { animation: awk-float var(--awk-float-seconds, 6.5s) ease-in-out infinite alternate; }
@keyframes awk-flame { 0%, 100% { transform: scaleY(1); } 50% { transform: scaleY(0.82); } }
.awk-flame { animation: awk-flame 0.14s ease-in-out infinite; }
@keyframes awk-seam { from { opacity: 0.78; } to { opacity: 1; } }
.awk-seam-pulse { animation: awk-seam 4.8s ease-in-out infinite alternate; }
.awk-halo { border-radius: 9999px; background: radial-gradient(closest-side, rgb(19 144 251 / 0.14), rgb(19 144 251 / 0)); }
.awk-card {
  border: 1px solid var(--border-default);
  border-radius: 18px;
  background: rgb(18 20 28 / 0.88);
  box-shadow: 0 14px 34px -18px rgb(0 0 0 / 0.7), inset 0 1px 0 rgb(255 255 255 / 0.04);
  -webkit-backdrop-filter: blur(12px);
  backdrop-filter: blur(12px);
  transition: border-color 300ms ease, box-shadow 300ms ease;
}
.awk-card-lit {
  border-color: var(--blue-400);
  box-shadow: 0 18px 38px -18px rgb(19 144 251 / 0.55), inset 0 1px 0 rgb(255 255 255 / 0.06);
}
@media (prefers-reduced-motion: reduce) {
  .awk-enter, .awk-float, .awk-seam-pulse, .awk-flame { animation: none; }
}
`;

const motionVars = {
  '--awk-float': MOTION.floatDistance,
  '--awk-float-seconds': `${MOTION.floatSeconds}s`,
} as CSSProperties;

export default function AwakHeroVisual({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState<number | null>(null);

  const pointerType = useRef('mouse');
  const visualRef = useRef<HTMLDivElement>(null);

  const reduce = useReducedMotion() ?? false;
  const onScreen = useInView(visualRef, { initial: true, margin: '40px' });
  const pageVisible = useSyncExternalStore(subscribeToVisibility, isPageVisible, isPageVisibleOnServer);

  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const x = useSpring(px, { stiffness: 55, damping: 18, mass: 0.9 });
  const y = useSpring(py, { stiffness: 55, damping: 18, mass: 0.9 });
  const rotateY = useTransform(x, (v) => v * MOTION.tiltDegrees);

  // 0 = stacked, 1 = apart. One spring drives plates, connectors, cards and shadow together.
  const target = useMotionValue(0);
  const progress = useSpring(target, reduce ? { duration: 0.01 } : EXPLODE.spring);

  const rotateX = useTransform([y, progress], ([v, p]: number[]) => v! * -MOTION.tiltDegrees + p! * 4);
  const restOpacity = useTransform(progress, [0, 0.04], [1, 0]);
  const explodedOpacity = useTransform(progress, [0, 0.03], [0, 1]);
  const shadowOpacity = useTransform(progress, [0, 1], [1, 0.55]);
  const orbitOpacity = useTransform(progress, [0, 0.6], [1, MOTION.orbitOpenOpacity]);
  const hintOpacity = useTransform(progress, [0, 0.25], [1, 0]);

  const beadsPaused = open || !onScreen || !pageVisible;

  useEffect(() => {
    target.set(open ? 1 : 0);
  }, [open, target]);

  // Same as the logo on /tentang: tell the starfield behind the hero to rush down while the boost is on.
  useEffect(() => {
    visualRef.current?.dispatchEvent(new CustomEvent('liftoff', { bubbles: true, detail: open && !reduce }));
  }, [open, reduce]);

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (reduce || e.pointerType !== 'mouse') return;
    const box = e.currentTarget.getBoundingClientRect();
    px.set(((e.clientX - box.left) / box.width - 0.5) * 2);
    py.set(((e.clientY - box.top) / box.height - 0.5) * 2);
  };

  const handlePointerLeave = () => {
    px.set(0);
    py.set(0);
    setOpen(false);
  };

  const handleCardHover = (index: number | null) => {
    setHovered(index);
    if (index !== null && !reduce) setOpen(true);
  };

  const handleCoreClick = (e: MouseEvent<HTMLButtonElement>) => {
    if (e.detail === 0 || pointerType.current !== 'mouse') setOpen((v) => !v);
  };

  return (
    <LazyMotion features={domAnimation}>
      <style>{CSS}</style>
      <div className={cn('flex flex-col gap-4', className)} style={motionVars}>
        <div
          ref={visualRef}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          style={{ containerType: 'inline-size' }}
          className="awk-enter relative aspect-square w-full"
        >
          <div className="absolute inset-0">
            <div aria-hidden className="awk-halo pointer-events-none absolute inset-[6%]" />

            <ParallaxLayer x={x} y={y} reach={MOTION.ringParallax}>
              <m.div style={{ opacity: orbitOpacity }} className="absolute inset-0">
                <OrbitalSystem className="absolute inset-0 size-full overflow-visible" />
                <Particles half="back" animate={!reduce} paused={beadsPaused} className="absolute inset-0 size-full overflow-visible" />
              </m.div>
            </ParallaxLayer>

            <m.div style={{ opacity: shadowOpacity }} className="absolute inset-0">
              <CoreShadow className="pointer-events-none absolute inset-0 size-full overflow-visible" />
            </m.div>

            <Tilted rotateX={rotateX} rotateY={rotateY}>
              <m.div style={{ opacity: restOpacity }} className="absolute inset-0">
                <CoreObject className="absolute inset-0 size-full overflow-visible" />
              </m.div>
              <m.div style={{ opacity: explodedOpacity }} className="absolute inset-0">
                <ExplodedCore progress={progress} className="absolute inset-0 size-full overflow-visible" />
              </m.div>
              <StageConnectors progress={progress} active={open && !reduce} hovered={hovered} />
            </Tilted>

            <ParallaxLayer x={x} y={y} reach={MOTION.ringParallax}>
              <m.div style={{ opacity: orbitOpacity }} className="absolute inset-0">
                <Particles half="front" animate={!reduce} paused={beadsPaused} className="absolute inset-0 size-full overflow-visible" />
              </m.div>
            </ParallaxLayer>

            <Tilted rotateX={rotateX} rotateY={rotateY}>
              <StageCards progress={progress} open={open} hovered={hovered} onHover={handleCardHover} />
            </Tilted>
          </div>

          {/* A quiet invitation under the core. Touch screens have no hover, so they are told to tap. */}
          <m.p
            aria-hidden
            style={{ opacity: hintOpacity }}
            className="pointer-events-none absolute left-1/2 top-[84%] m-0 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap text-[12.5px] text-muted"
          >
            <MousePointer2 className="size-3.5 text-link" strokeWidth={1.8} />
            <span className="[@media(hover:none)]:hidden">{COPY.hint}</span>
            <span className="hidden [@media(hover:none)]:inline">{COPY.hintTouch}</span>
          </m.p>

          <button
            type="button"
            aria-expanded={open}
            aria-label={COPY.openLabel}
            onPointerDown={(e) => {
              pointerType.current = e.pointerType;
            }}
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse' && !reduce) setOpen(true);
            }}
            onClick={handleCoreClick}
            onBlur={() => setOpen(false)}
            className="absolute left-[22%] top-[30%] h-[44%] w-[56%] cursor-default rounded-[3rem]"
          />
        </div>
        <StageList reduce={reduce} />
      </div>
    </LazyMotion>
  );
}
