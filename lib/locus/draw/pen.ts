// What every part of the world round a plant is drawn with (lib/locus/scene.ts makes one pen; lib/locus/draw/*.ts
// draw with it). Places are in view coordinates: x to the right, y up, z away from where it's first seen from.
import type { V3 } from "../build";
import type { ElementKey } from "../world";
import { norm, sample, type P3, type Rand, type Sampling, type Sdf } from "../solid";

export type Move = [number, number, number, number]; // components/LocusMap.tsx, its shader's `moved`: xyz, kind + phase
// raw: a color as it is (a paper's field). n: the surface's normal there, so it's lit; two: lit from either side (a
// blade, a petal); inside: a point of a body, not its skin (dimmer).
export type Opt = { move?: Move; born?: number; raw?: boolean; n?: P3; two?: boolean; inside?: boolean };

export type Pen = {
  r: Rand;
  gauss: () => number;
  pick: <T>(xs: T[]) => T;
  n: (k: number) => number; // so many points, fewer on a phone
  put: (x: number, y: number, z: number, size: number, color: V3, alpha: number, o?: Opt) => void;
  ground: (x: number, z: number) => number; // the terrain's height there (lib/locus/draw/ground.ts)
  dir: (x: number, y: number, z: number) => V3; // a direction (or a place), in the model's coordinates
  still: boolean; // dormant: nothing sways or flies
  ghost: boolean; // drawing what opens next: faint white points, still
  group: number; // the thing the points from now on belong to (-1: none)
  born: number; // when (0…1 of the way from the first thing to now) the points from now on came
  thing: (key: ElementKey | "plant", place: V3, reach: number, text?: string) => void; // a new thing on the map
  name: (place: V3, text: string) => void; // a ghost's label
  show: (part: string) => boolean; // false when one thing is drawn alone (?solo=, development) and this isn't it
  solo: string | null;
};

export const TAU = Math.PI * 2;
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const rgb = (h: string): V3 => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
export const mix3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const shade = (c: V3, k: number): V3 => [c[0] * k, c[1] * k, c[2] * k];

// The world's few dot colors, at full brightness (DESIGN.md, The Locus World: with the fields', the only color here).
export const C = {
  green: [rgb("#4fd46a"), rgb("#7be05a"), rgb("#b6ee5c"), rgb("#2fb86a")],
  grey: rgb("#8a8a8a"),
  soil: rgb("#9a8470"),
  pink: rgb("#ff9ec0"),
  blush: rgb("#ffd1e0"),
  white: rgb("#ffffff"),
  warm: rgb("#ffc861"), // windows, lanterns, the seed
  sun: rgb("#ffd23f"),
  water: rgb("#4fb3e8"),
  waterLight: rgb("#a8e0ff"),
  wood: rgb("#c98a55"),
  roof: rgb("#ff7a52"),
  wall: rgb("#f3e6cc"),
  stone: rgb("#b9b4aa"),
  snow: rgb("#eef4ff"),
  slate: rgb("#8ea6d8"),
  hill: rgb("#56c46a"),
  bee: rgb("#ffcf33"),
  wings: [rgb("#ffd23f"), rgb("#ff8fb0"), rgb("#8fc8ff"), rgb("#ffa552"), rgb("#c9a7ff"), rgb("#ffffff"), rgb("#7be0c3")],
  flowers: [rgb("#ff9ec0"), rgb("#ffffff"), rgb("#ffd23f"), rgb("#c9a7ff"), rgb("#ff7f9e"), rgb("#8fc8ff"), rgb("#ffa552")],
  cap: rgb("#ff5a4a"),
};

// One soft key light, from high on the left and a little in front (as the world is first seen), so what faces it
// is brighter and what faces away dimmer: that's what makes a shape read round. Two-sided for thin things.
export const LIGHT: P3 = norm([-0.5, 0.78, -0.45]);
export function lit(n: P3, two = false) {
  let d = n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2];
  if (two) d = Math.abs(d);
  const w = clamp((d + 0.35) / 1.35, 0, 1); // (wrapped a little: the shadow side isn't black)
  return 0.26 + 0.74 * Math.pow(w, 1.25);
}

// Moves (the shader's kinds), in view coordinates.
export const sway = (pen: Pen, d: P3, phase: number): Move => [...pen.dir(d[0], d[1], d[2]), 9 + clamp(phase, 0, 0.999)] as Move;
export const blink = (pen: Pen, phase: number, d = 0.02): Move => [...pen.dir(d, d * 0.5, d), 2 + clamp(phase, 0, 0.999)] as Move;
// flying round a centre; a point `flap` steps out along a wing beats (`beat`: how fast, 0 slow … 9 a bee's blur)
export const flying = (radius: number, bob: number, speed: number, phase: number, flap = 0, beat = 0): Move => [
  radius,
  bob,
  Math.sign(speed || 1) * (Math.min(9.99, Math.abs(speed)) + 10 * clamp(Math.round(flap), 0, 99) + 1000 * clamp(Math.round(beat), 0, 9)),
  11 + clamp(phase, 0, 0.999),
];

// A solid (lib/locus/solid.ts) as points: sampled over its skin and a little through its body, each point lit by
// its normal. `place` turns it round the upright and sets it down (a house built facing +z, turned to face the
// flower). `paint` colors a point (by where it is, in the solid's own coordinates, and whether it's inside).
export type Placing = { at: P3; yaw?: number };
export function solid(
  pen: Pen,
  sdf: Sdf,
  lo: P3,
  hi: P3,
  s: Sampling,
  paint: V3 | ((x: number, y: number, z: number, inside: boolean) => V3),
  size: number,
  alpha: number,
  o: { place?: Placing; move?: (x: number, y: number, z: number) => Move | undefined; two?: boolean } = {},
) {
  const [ox, oy, oz] = o.place?.at ?? [0, 0, 0];
  const yaw = o.place?.yaw ?? 0;
  const [cy, sy] = [Math.cos(yaw), Math.sin(yaw)];
  const scale = pen.ghost ? 0.35 : 1;
  sample(sdf, lo, hi, { ...s, surface: pen.n(s.surface * scale), inside: pen.n((s.inside ?? 0) * scale) }, pen.r, (x, y, z, nx, ny, nz, u) => {
    const inside = u > 0.5;
    const [wx, wz] = [ox + x * cy - z * sy, oz + x * sy + z * cy];
    const n: P3 = [nx * cy - nz * sy, ny, nx * sy + nz * cy];
    const color = typeof paint === "function" ? paint(x, y, z, inside) : paint;
    pen.put(wx, oy + y, wz, inside ? size * 0.85 : size, color, inside ? alpha * 0.45 : alpha, { n, inside, two: o.two, move: o.move?.(wx, oy + y, wz) });
  });
}
