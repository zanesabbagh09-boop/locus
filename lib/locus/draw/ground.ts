// The ground round the plant, and its grass (lib/locus/scene.ts). The ground is one terrain, a height for every
// (x, z): flat right round the plant, then gentle noise, rolling farther out, a ring of hills, far hills and, past
// 100 papers, mountains; the pond's basin and the stream's channel dug into it, the windmill's hill raised from it.
// Everything else stands on it (`ground`). It's drawn as points over the surface with a little soil under it,
// near points small and many, far ones fewer and bigger. Grass is real blades: thin curved ribbons in clumps,
// different heights, leaning their own ways and with the wind, swaying in 3D.
import type { V3 } from "../build";
import type { World } from "../world";
import { blade, noise2, norm, type P3 } from "../solid";
import { C, lerp, mix3, shade, smooth, sway, TAU, type Pen } from "./pen";
import { PLACE, streamNear } from "./places";

export type Terrain = (x: number, z: number) => number;
const ridge = (a: number, phase: number) => 0.9 + 1.7 * (0.5 + 0.5 * Math.sin(3 * a + phase)) * (0.6 + 0.4 * Math.sin(7 * a + phase * 2.1)) + 0.4 * Math.sin(13 * a + phase * 3.3);
const peaks = (a: number) => 4 + 9 * Math.pow(Math.abs(Math.sin(2.6 * a + 0.4)), 1.5) * (0.6 + 0.4 * Math.sin(5 * a));
const band = (rho: number, inner: number, outer: number) => (rho <= inner || rho >= outer ? 0 : Math.sin((Math.PI * (rho - inner)) / (outer - inner)));
const behind = (a: number) => smooth(-0.3, 0.25, Math.sin(a)); // (mountains only on the far side)
export const HILLS: [number, number] = [26, 36];
const FAR_HILLS: [number, number] = [42, 54];
const MOUNTAINS: [number, number] = [62, 80];

export function terrainOf(seed: number, soil: number, has: { pond: boolean; stream: boolean; mill: boolean; mountains: boolean }): Terrain {
  const [n1, n2, n3] = [noise2(seed), noise2(seed + 11), noise2(seed + 23)];
  return (x, z) => {
    const rho = Math.hypot(x, z);
    const a = Math.atan2(z, x);
    let h = smooth(1.4, 5, rho) * (0.16 * n1(x / 2.6, z / 2.6) + 0.06 * n2(x / 1.1, z / 1.1));
    h += smooth(6, 16, rho) * 0.55 * n3(x / 7, z / 7);
    if (rho > HILLS[0]) h += 1.3 * ridge(a, 1.1) * band(rho, HILLS[0], HILLS[1]) * (0.85 + 0.3 * n1(x / 4, z / 4));
    if (rho > FAR_HILLS[0]) h += 2.2 * ridge(a, 2.7) * band(rho, FAR_HILLS[0], FAR_HILLS[1]);
    if (has.mountains && rho > MOUNTAINS[0]) h += 1.4 * peaks(a) * band(rho, MOUNTAINS[0], MOUNTAINS[1]) * behind(a) * (0.9 + 0.2 * n2(x / 3, z / 3));
    if (has.mill) h += 1.3 * smooth(3.2, 0, Math.hypot(x - PLACE.mill.x, z - PLACE.mill.z));
    if (has.pond) {
      const e = Math.hypot((x - PLACE.pond.x) / PLACE.pond.rx, (z - PLACE.pond.z) / PLACE.pond.rz);
      h += -0.34 * smooth(1.08, 0.15, e) + 0.05 * Math.exp(-((e - 1.12) ** 2) * 40); // a basin, its rim a little raised
    }
    if (has.stream && Math.abs(x - 10) < 12 && Math.abs(z + 9) < 12) h -= 0.13 * smooth(0.42, 0.05, streamNear(x, z).d);
    return soil + h;
  };
}
export function normalOf(H: Terrain, x: number, z: number, e = 0.06): P3 {
  return norm([-(H(x + e, z) - H(x - e, z)) / (2 * e), 1, -(H(x, z + e) - H(x, z - e)) / (2 * e)]);
}

export type GroundInput = {
  world: World;
  grow: number; // 0…1 with papers (log)
  reachR: number; // how far out the green has come
  mountains: "yes" | "ghost" | "no";
  ghostLabel?: string; // mountains' ghost: what to call it
};

export function drawGround(pen: Pen, H: Terrain, soil: number, o: GroundInput) {
  const { world, grow, reachR } = o;
  const point = (x: number, z: number, rho: number, color: V3, alpha: number) => {
    const y = H(x, z);
    const n = normalOf(H, x, z, 0.06 * (1 + rho / 8));
    const size = (0.95 + 0.35 * pen.r()) * (1 + rho / 16);
    if (pen.r() < 0.82) pen.put(x, y - Math.abs(pen.gauss()) * 0.006, z, size, color, alpha, { n });
    else pen.put(x, y - 0.03 - pen.r() ** 2 * 0.35 * (1 + rho / 20), z, size * 0.85, C.soil, alpha * 0.4, { n, inside: true }); // (soil under it)
  };
  const greenness = (rho: number) => rho < reachR * (0.85 + 0.3 * pen.r());
  // near: densest round the plant, thinning out to the hills
  pen.group = -1;
  if (pen.show("ground"))
    for (let i = 0, k = pen.n(500 + 65_000 * Math.pow(world.reach, 0.8) + 12_000 * grow), tries = 0; i < k && tries < k * 30; tries++) {
      const rho = 24 * Math.sqrt(pen.r());
      if (pen.r() > 1 / (1 + Math.pow(rho / 4, 1.6))) continue;
      const a = pen.r() * TAU;
      const green = greenness(rho);
      point(Math.cos(a) * rho, Math.sin(a) * rho, rho, green ? pen.pick(C.green) : pen.r() < 0.5 ? C.grey : C.soil, green ? 0.3 + 0.35 * pen.r() : 0.18 + 0.2 * pen.r());
      i++;
    }
  // far: the hills (a thing of their own), far hills and mountains; fewer points the farther out
  if (pen.show("ground") || pen.show("hills")) {
    pen.thing("hills", [0, soil + 2.5, 31], 5);
    const hills = pen.group;
    pen.born = 0;
    let mountains = -1;
    if (o.mountains === "yes") {
      pen.thing("mountains", [0, soil + 10, 70], 12);
      mountains = pen.group;
    }
    // each band its own share: the hills (the nearest, the most), far hills, mountains
    const bands: [number, number, number][] = [
      [24, FAR_HILLS[0], 7_000 + 26_000 * grow],
      [FAR_HILLS[0], MOUNTAINS[0], 4_000 + 11_000 * grow],
    ];
    if (o.mountains === "yes") bands.push([MOUNTAINS[0], MOUNTAINS[1], 26_000]);
    for (const [inner, outer, many] of bands)
      for (let i = 0, k = pen.n(many); i < k; i++) {
        const rho = lerp(inner, outer, pen.r());
        const a = o.mountains === "yes" && inner === MOUNTAINS[0] ? Math.PI / 2 + (pen.r() - 0.5) * 3.4 : pen.r() * TAU;
        const [x, z] = [Math.cos(a) * rho, Math.sin(a) * rho];
        const y = H(x, z) - soil;
        if (rho < FAR_HILLS[0]) {
          pen.group = band(rho, HILLS[0], HILLS[1]) > 0.15 ? hills : -1;
          const flower = world.blossom > 0 && pen.r() < 0.16 * world.blossom && y > 0.9;
          point(x, z, rho, flower ? pen.pick(C.flowers) : world.green > pen.r() ? pen.pick(C.green) : pen.r() < 0.5 ? C.soil : C.grey, 0.55);
        } else if (rho < MOUNTAINS[0]) {
          pen.group = -1;
          point(x, z, rho, mix3(C.slate, C.hill, 0.35 + 0.4 * world.green), 0.4);
        } else {
          pen.group = mountains;
          const top = 1.4 * peaks(a) * behind(a);
          if (top < 0.6) continue;
          point(x, z, rho, y > top * 0.66 ? C.snow : C.slate, 0.5);
        }
      }
    if (o.mountains === "ghost") {
      const was = pen.ghost;
      pen.ghost = true;
      pen.group = -1;
      for (let i = 0; i < 4000; i++) {
        const a = Math.PI / 2 + (pen.r() - 0.5) * 3.2;
        const rho = lerp(MOUNTAINS[0], MOUNTAINS[1], pen.r());
        const y = 1.4 * peaks(a) * band(rho, MOUNTAINS[0], MOUNTAINS[1]) * behind(a);
        pen.put(Math.cos(a) * rho, soil + y, Math.sin(a) * rho, 3.4, C.white, 1);
      }
      pen.ghost = was;
      if (o.ghostLabel) pen.name([0, soil + 12, 66], o.ghostLabel);
    }
  }
}

// ---- grass ---------------------------------------------------------------------------------------------------------
export type GrassInput = {
  blades: number;
  reachR: number;
  reach: number;
  avoid: (x: number, z: number) => boolean; // nothing grows here (under the cottage, in the pond)
  bornOf: (k: number) => number; // when the k-th of them (0…1 of all) came
};
// Returns the tips (where dew settles).
export function drawGrass(pen: Pen, H: Terrain, o: GrassInput): P3[] {
  const tips: P3[] = [];
  const wind: [number, number] = [0.8, 0.35];
  const total = pen.n(o.blades);
  for (let done = 0, tries = 0; done < total && tries < total * 3; tries++) {
    const rho = 0.35 + (o.reachR - 0.35) * Math.pow(pen.r(), 0.8);
    const a = pen.r() * TAU;
    const [cx, cz] = [Math.cos(a) * rho, Math.sin(a) * rho];
    if (o.avoid(cx, cz)) continue;
    const m = 3 + Math.floor(pen.r() * 9);
    const spread = 0.04 + 0.1 * pen.r();
    const tallness = (0.8 + 0.45 * pen.r()) * (0.6 + 0.7 * o.reach);
    const base = pen.pick(C.green);
    const phase = pen.r();
    const turn = (pen.r() - 0.5) * 1.2; // (this clump's wind, a little off the wind's line)
    const [wx, wz] = [wind[0] * Math.cos(turn) - wind[1] * Math.sin(turn), wind[0] * Math.sin(turn) + wind[1] * Math.cos(turn)];
    const born = o.bornOf(done / Math.max(1, total));
    for (let b = 0; b < m && done < total; b++, done++) {
      const x = cx + pen.gauss() * spread;
      const z = cz + pen.gauss() * spread;
      const y = H(x, z);
      const h = (0.08 + 0.17 * pen.r()) * tallness;
      const w = 0.018 + 0.016 * pen.r();
      const over = 0.3 + 0.5 * pen.r(); // (how far it bends over: some stand, some arch)
      const lean: [number, number] = [wx * h * over + pen.gauss() * h * 0.3, wz * h * over + pen.gauss() * h * 0.3];
      const give = 0.035 + 0.03 * pen.r();
      const own = phase + 0.06 * pen.r();
      blade([x, y, z], h, w, pen.r() * TAU, lean, Math.round(11 + 40 * h), pen.r, (px, py, pz, nx, ny, nz, t) => {
        const k = t * t;
        pen.put(px, py, pz, 0.8 + 0.3 * (1 - t), shade(base, 0.5 + 0.65 * t), 0.38 + 0.37 * t, {
          n: [nx, ny, nz],
          two: true,
          born,
          move: sway(pen, [wx * give * k, 0.25 * give * k * Math.sin(own * 9), wz * give * k], own % 1),
        });
      });
      tips.push([x + lean[0], y + h * 0.96, z + lean[1]]);
    }
  }
  return tips;
}
