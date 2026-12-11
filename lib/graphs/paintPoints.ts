import type { Cloud2D } from "./points";

// Drawing a 2D points graph's points on a canvas (components/GraphView.tsx on screen, lib/graphs/image.ts for
// the PDF's picture). Tiny squares, batched by strength so twenty thousand of them draw well inside a frame.

export type Paint2D = {
  clouds: Cloud2D[];
  sx: (x: number) => number; // graph units → canvas units
  sy: (y: number) => number;
  clip: [number, number, number, number]; // the plot area: x, y, width, height
  colorOf: (c: Cloud2D) => { base: string; at?: (x: number, j: number) => string }; // at: a color per point (spectrum, picked colors)
  fine: string; // fit lines' color
  night: boolean; // light on black (points add up) rather than ink on white
  px: number; // one css pixel, in canvas units (points stay the same size however big the graph is shown)
  drift: number; // 0 … 1: how far into place the points have come
  dotR: (c: Cloud2D) => number; // a data dot's radius, css pixels
};

const SIZE = { trail: 1.5, fine: 1.15, stipple: 1.3, streak: 1.6, dots: 0 } as const; // css pixels
const LEVELS = 6; // strengths are drawn in this many batches

export function paint2D(ctx: CanvasRenderingContext2D, o: Paint2D) {
  const { px, drift } = o;
  const k = 1 - drift;
  const away = k * k * 16 * px; // how far out a point starts, easing in
  const fade = drift;
  ctx.save();
  ctx.beginPath();
  ctx.rect(...o.clip);
  ctx.clip();
  ctx.globalCompositeOperation = o.night ? "lighter" : "source-over";
  // Night: strengths as they are (they add up). Day: stronger, so small dark points still read on white.
  const strength = (a: number) => (o.night ? a * 0.85 : Math.min(1, 0.3 + a * 0.8)) * fade;

  for (const c of o.clouds) {
    const n = c.x.length;
    const { base, at } = o.colorOf(c);
    if (c.kind === "dots") {
      const r = o.dotR(c) * px;
      for (let i = 0; i < n; i++) {
        const x = o.sx(c.x[i]) + c.d[2 * i] * away;
        const y = o.sy(c.y[i]) + c.d[2 * i + 1] * away;
        ctx.fillStyle = at ? at(c.x[i], c.j?.[i] ?? -1) : base;
        ctx.globalAlpha = (o.night ? 0.16 : 0.11) * fade; // a faint flat halo
        ctx.beginPath();
        ctx.arc(x, y, r * 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = fade;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      continue;
    }
    const s = SIZE[c.kind] * px;
    const h = s / 2;
    if (c.kind === "fine") ctx.fillStyle = o.fine;
    if (at) {
      for (let i = 0; i < n; i++) {
        ctx.globalAlpha = strength(c.a[i]);
        ctx.fillStyle = at(c.x[i], c.j?.[i] ?? -1);
        ctx.fillRect(o.sx(c.x[i]) + c.d[2 * i] * away - h, o.sy(c.y[i]) + c.d[2 * i + 1] * away - h, s, s);
      }
      continue;
    }
    const paths = Array.from({ length: LEVELS }, () => new Path2D());
    for (let i = 0; i < n; i++) {
      const level = Math.min(LEVELS - 1, Math.floor(c.a[i] * LEVELS));
      paths[level].rect(o.sx(c.x[i]) + c.d[2 * i] * away - h, o.sy(c.y[i]) + c.d[2 * i + 1] * away - h, s, s);
    }
    if (c.kind !== "fine") ctx.fillStyle = base;
    paths.forEach((p, level) => {
      ctx.globalAlpha = strength((level + 0.5) / LEVELS);
      ctx.fill(p);
    });
  }
  ctx.restore();
}

// Error bars on a points graph: a fine row of points from y − down to y + up, with short rows for caps.
export function paintErrorDots(ctx: CanvasRenderingContext2D, bars: { x: number; lo: number; hi: number; color: string }[], px: number, cap: number, drift: number, night: boolean) {
  ctx.save();
  ctx.globalCompositeOperation = night ? "lighter" : "source-over";
  ctx.globalAlpha = drift * (night ? 0.9 : 1);
  const s = 1.2 * px;
  const gap = 2.6 * px;
  for (const b of bars) {
    ctx.fillStyle = b.color;
    for (let y = Math.min(b.lo, b.hi); y <= Math.max(b.lo, b.hi); y += gap) ctx.fillRect(b.x - s / 2, y - s / 2, s, s);
    for (const y of [b.lo, b.hi]) for (let x = b.x - cap; x <= b.x + cap + 1e-6; x += gap) ctx.fillRect(x - s / 2, y - s / 2, s, s);
  }
  ctx.restore();
}
