// Where a world is first seen from: far enough back that all of it is in the frame, whatever the frame's shape; and how
// far you may go from there. Pure.
import { FOCAL } from "./gl.ts";
import { clamp, type V3 } from "./map/sculpt.ts";
import { ABOVE } from "./map/arrange.ts";
import type { Arrangement, World } from "./map/world.ts";
import { turnOf, type Eye } from "./worldGl.ts";

// (a little from above, so what stands in depth is seen to; the shelves are a wall, seen straight on)
const FROM: Record<Arrangement, [yaw: number, pitch: number]> = { constellation: [0, -ABOVE], timeline: [0, -0.13], shelves: [0, 0] };

export type Edges = { left: number; right: number; top: number; bottom: number }; // how much of the frame to leave clear, 0 … 1 each
export const CLEAR: Edges = { left: 0.03, right: 0.03, top: 0.05, bottom: 0.05 };

// Everything in an arrangement: where, and how far each reaches (up: with its name over it).
function things(world: World, arrangement: Arrangement, flat: boolean): { at: V3; x: number; up: number; down: number }[] {
  const out = world.subjects.map(({ spots, reach: [side, up, down] }) => {
    const { at, flat: on, r, box } = spots[arrangement];
    return { at: flat ? ([...on, 0] as V3) : at, x: box ? box[0] : side * r, up: box ? box[1] : up * r + 0.16, down: box ? box[1] : down * r };
  });
  const core = world.core.at[arrangement];
  if (arrangement !== "shelves") out.push({ at: core, x: world.core.r * 1.5, up: world.core.r * 1.3, down: world.core.r * 1.3 + 0.4 });
  if (arrangement === "timeline" && out.length) for (const x of [world.axis.from, world.axis.to]) out.push({ at: [x, world.axis.y, 0], x: 0.3, up: 0, down: 0.4 });
  return out;
}

export function homeOf(world: World, arrangement: Arrangement, aspect: number, { flat = false, edges = CLEAR }: { flat?: boolean; edges?: Edges } = {}): Eye {
  const [yaw, pitch] = flat ? [0, 0] : FROM[arrangement];
  const m = turnOf(yaw, pitch);
  const all = things(world, arrangement, flat).map(({ at: [x, y, z], ...b }) => ({ ...b, u: m[0] * x + m[3] * y + m[6] * z, v: m[1] * x + m[4] * y + m[7] * z, w: m[2] * x + m[5] * y + m[8] * z }));
  const { left, right, top, bottom } = edges;
  let [u, v, dist] = [0, 0, 8];
  for (let k = 0; k < 40; k++) {
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const b of all) {
      const z = Math.max(0.4, b.w + dist);
      x0 = Math.min(x0, (b.u - u - b.x) / z);
      x1 = Math.max(x1, (b.u - u + b.x) / z);
      y0 = Math.min(y0, (b.v - v - b.down) / z);
      y1 = Math.max(y1, (b.v - v + b.up) / z);
    }
    // (the part of the frame it may fill, on the plane one unit away)
    const [halfX, halfY] = [aspect / FOCAL, 1 / FOCAL];
    const [roomX, roomY] = [halfX * 2 * (1 - left - right), halfY * 2 * (1 - top - bottom)];
    const big = Math.max((x1 - x0) / roomX, (y1 - y0) / roomY);
    u += ((x0 + x1) / 2 + (right - left) * halfX) * dist * 0.8;
    v += ((y0 + y1) / 2 - (bottom - top) * halfY) * dist * 0.8;
    dist = clamp(dist * (1 + (big - 1) * 0.8), 3.2, 70);
  }
  // (back from the eye's axes to the world's: the turn, undone)
  const target: V3 = [m[0] * u + m[1] * v, m[3] * u + m[4] * v, m[6] * u + m[7] * v];
  return { yaw, pitch, dist: Math.max(3.2, dist), target };
}

// Near enough to a thing that reaches `r` for it to fill most of the frame's height.
export const nearTo = (r: number) => Math.max(1.1, r * FOCAL * 1.45);

export type Bounds = { lo: V3; hi: V3; dist: [number, number] };
export function boundsOf(world: World, arrangement: Arrangement, home: Eye): Bounds {
  const lo: V3 = [-1.5, -1.5, -1.5];
  const hi: V3 = [1.5, 1.5, 1.5];
  for (const { spots } of world.subjects) {
    const { at, r, box } = spots[arrangement];
    for (let k = 0; k < 3; k++) {
      const reach = box && k < 2 ? box[k] : r;
      lo[k] = Math.min(lo[k], at[k] - reach);
      hi[k] = Math.max(hi[k], at[k] + reach);
    }
  }
  return { lo, hi, dist: [0.55, home.dist * 1.7] };
}
