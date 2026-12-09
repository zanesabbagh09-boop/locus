import type { GraphSpec } from "./types";
import { withParam } from "./expr";
import { prepareGraph } from "./range";
import { is3D, prepare3D } from "./three";

// A moving graph. Any formula can use the letter a, and a sweeps between two numbers, back and forth, for as
// long as you watch: sin(x - a) is a travelling wave, a*x^2 a parabola opening and closing, and a surface
// sin(x + a) cos(y) rolls. The PDF can't move, so it's drawn at the end of the sweep (a = "to").
// A graph that doesn't move but uses a draws it as 1.
export type Motion = { from: number; to: number; seconds: number };
export const MOTION_LIMITS = { seconds: [1, 30] as const };
export const DEFAULT_MOTION: Motion = { from: 0, to: 6.28, seconds: 6 };

// a, when nothing is moving (and in the PDF).
export const restParam = (g: GraphSpec) => (g.motion ? g.motion.to : 1);

// a, this many seconds in: it eases out to "to" and back to "from", so the loop has no jump in it.
export function paramAt(m: Motion, seconds: number): number {
  const phase = (seconds / Math.max(0.2, m.seconds)) % 2;
  const there = phase < 1 ? phase : 2 - phase;
  return m.from + (m.to - m.from) * ((1 - Math.cos(Math.PI * there)) / 2);
}

// A moving graph keeps one window for the whole sweep (so the axes stand still while the curve moves):
// where an end of the y axis (z, in 3D) was left blank, it's fitted to everything a passes through.
export function settled(g: GraphSpec): GraphSpec {
  const m = g.motion;
  if (!m) return g;
  const three = is3D(g);
  if (three ? typeof g.zMin === "number" && typeof g.zMax === "number" : typeof g.yMin === "number" && typeof g.yMax === "number") return g;
  try {
    let lo = Infinity;
    let hi = -Infinity;
    for (let k = 0; k <= 8; k++) {
      const a = m.from + ((m.to - m.from) * k) / 8;
      const [low, high] = withParam(a, () => {
        if (three) return prepare3D(g, 16).z;
        const P = prepareGraph(g, 60);
        return [P.yMin, P.yMax] as [number, number];
      });
      if (Number.isFinite(low)) lo = Math.min(lo, low);
      if (Number.isFinite(high)) hi = Math.max(hi, high);
    }
    if (!(hi > lo)) return g;
    return three ? { ...g, zMin: g.zMin ?? lo, zMax: g.zMax ?? hi } : { ...g, yMin: g.yMin ?? lo, yMax: g.yMax ?? hi };
  } catch {
    return g; // a formula that doesn't parse yet: drawn (and complained about) as usual
  }
}
