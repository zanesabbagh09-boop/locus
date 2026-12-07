import { evaluate, parse } from "./expr";
import type { Curve3DSeries, GraphSpec, Series, SurfaceSeries } from "./types";

// 3D graphs: surfaces z = f(x, y) and curves through space. A graph holding either is a 3D graph:
// on screen it's a picture you can drag around (components/Graph3D.tsx), and in the PDF it's a pgfplots
// figure seen from the same angle (lib/graphs/pgf.ts). Both draw exactly the points worked out here.

export type View = { az: number; el: number }; // degrees, as pgfplots' view={az}{el}: turn around the z axis, then height above the floor
export const DEFAULT_VIEW: View = { az: 35, el: 28 };
export const SURFACE_STEPS = 26; // squares per side of a surface's mesh
const CURVE_STEPS = 240;

export const is3DSeries = (s: Series): s is SurfaceSeries | Curve3DSeries => s.kind === "surface" || s.kind === "curve3d";
export const is3D = (g: GraphSpec) => g.series.some(is3DSeries);
export const viewOf = (g: GraphSpec): View => ({
  az: typeof g.view?.az === "number" && Number.isFinite(g.view.az) ? ((g.view.az % 360) + 360) % 360 : DEFAULT_VIEW.az,
  el: typeof g.view?.el === "number" && Number.isFinite(g.view.el) ? Math.min(89, Math.max(-30, g.view.el)) : DEFAULT_VIEW.el,
});

export type Prepared3D = {
  x: [number, number];
  y: [number, number];
  z: [number, number];
  surfaces: { s: SurfaceSeries; slot: number; n: number; z: number[] }[]; // z at each mesh corner, row by row along y; NaN where undefined
  curves: { s: Curve3DSeries; slot: number; pts: [number, number, number][] }[];
};

// A "nice" gap between ticks (1, 2 or 5 × a power of 10), aiming for about `aim` ticks.
export function niceTicks(min: number, max: number, aim = 5): number[] {
  const raw = (max - min) / aim;
  if (!(raw > 0)) return [min];
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  const step = (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * mag;
  const out: number[] = [];
  for (let v = Math.ceil(min / step - 1e-9) * step, k = 0; v <= max + step * 1e-9 && k < 40; v += step, k++) out.push(Math.round(v / step) * step);
  return out;
}

export function prepare3D(g: GraphSpec, steps = SURFACE_STEPS): Prepared3D {
  const x: [number, number] = [g.xMin, g.xMax];
  const y: [number, number] = typeof g.yMin === "number" && typeof g.yMax === "number" && g.yMax > g.yMin ? [g.yMin, g.yMax] : [g.xMin, g.xMax];
  const surfaces: Prepared3D["surfaces"] = [];
  const curves: Prepared3D["curves"] = [];
  const zs: number[] = [];
  let pole = false; // a formula blew up somewhere (1/0): the window is trimmed around the rest
  const keep = (v: number) => {
    if (Number.isFinite(v) && Math.abs(v) < 1e9) return v;
    if (!Number.isNaN(v)) pole = true;
    return NaN;
  };
  g.series.forEach((s, slot) => {
    try {
      if (s.kind === "surface") {
        const f = parse(s.expr, ["x"], ["y"]);
        const z: number[] = [];
        for (let j = 0; j <= steps; j++) {
          const yv = y[0] + ((y[1] - y[0]) * j) / steps;
          for (let i = 0; i <= steps; i++) {
            const v = keep(evaluate(f, x[0] + ((x[1] - x[0]) * i) / steps, yv));
            z.push(v);
            if (!Number.isNaN(v)) zs.push(v);
          }
        }
        surfaces.push({ s, slot, n: steps, z });
      } else if (s.kind === "curve3d" && s.tMax > s.tMin) {
        const fx = parse(s.xExpr, ["t"]);
        const fy = parse(s.yExpr, ["t"]);
        const fz = parse(s.zExpr, ["t"]);
        const pts: [number, number, number][] = [];
        for (let i = 0; i <= CURVE_STEPS; i++) {
          const t = s.tMin + ((s.tMax - s.tMin) * i) / CURVE_STEPS;
          const p: [number, number, number] = [keep(evaluate(fx, t)), keep(evaluate(fy, t)), keep(evaluate(fz, t))];
          if (p.every((v) => !Number.isNaN(v))) {
            pts.push(p);
            zs.push(p[2]);
          }
        }
        curves.push({ s, slot, pts });
      }
    } catch {
      // a formula that doesn't parse draws nothing (the editor says why)
    }
  });

  // The z window: the author's, else one that fits. Around a pole (1/(x²+y²) at the origin) it's trimmed, so the rest stays readable.
  let lo = 0;
  let hi = 1;
  if (zs.length) {
    const sorted = [...zs].sort((a, b) => a - b);
    const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * (sorted.length - 1)))];
    lo = sorted[0];
    hi = sorted[sorted.length - 1];
    const body = at(0.9) - at(0.1);
    if (pole && body > 0 && hi - lo > 8 * body) {
      lo = Math.max(lo, at(0.1) - 1.5 * body);
      hi = Math.min(hi, at(0.9) + 1.5 * body);
    }
    if (!(hi > lo)) {
      lo -= 1;
      hi += 1;
    }
    // Out to round numbers when they're close (−0.999 … 0.999 becomes −1 … 1).
    const ticks = niceTicks(lo, hi, 4);
    const step = ticks.length > 1 ? ticks[1] - ticks[0] : hi - lo;
    const down = Math.floor(lo / step + 1e-9) * step;
    const up = Math.ceil(hi / step - 1e-9) * step;
    if (lo - down <= step * 0.35) lo = down;
    if (up - hi <= step * 0.35) hi = up;
  }
  if (typeof g.zMin === "number" && Number.isFinite(g.zMin)) lo = g.zMin;
  if (typeof g.zMax === "number" && Number.isFinite(g.zMax)) hi = g.zMax;
  if (!(hi > lo)) hi = lo + 1;
  return { x, y, z: [lo, hi], surfaces, curves };
}

// Height → color: the surface runs through the Solarized accents, low to high (the PDF's colormap is the same list).
export const HEIGHT_COLORS = ["#268bd2", "#2aa198", "#859900", "#b58900", "#cb4b16", "#dc322f"];
export function heightColor(f: number, colors: string[] = HEIGHT_COLORS): [number, number, number] {
  const t = Math.min(1, Math.max(0, f)) * (colors.length - 1);
  const i = Math.min(colors.length - 2, Math.floor(t));
  const k = t - i;
  const ch = (c: string, o: number) => parseInt(c.slice(o, o + 2), 16);
  return [1, 3, 5].map((o) => Math.round(ch(colors[i], o) * (1 - k) + ch(colors[i + 1], o) * k)) as [number, number, number];
}
