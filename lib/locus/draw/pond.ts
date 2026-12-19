// The pond (lib/locus/scene.ts): a basin dug into the ground (lib/locus/draw/ground.ts), filled by a writing streak.
// The water is a surface of points that rises and falls in rings, a faint scatter under it for its depth; round its
// edge, stones (small rounded clusters) and reeds (tall 3D blades, some with a seed head); on it, lily pads (thin
// tipped discs, a notch cut out, bobbing with the water) and a flower on some. With a streak it ripples harder and a
// stream runs from it down a channel that winds off through the ground.
import type { V3 } from "../build";
import { blade, capsule, cut, disc, ellipsoid, type P3 } from "../solid";
import { C, clamp, lerp, solid, TAU, type Move, type Pen } from "./pen";
import { PLACE, streamPath } from "./places";
import type { Terrain } from "./ground";

export type PondInput = {
  flow: number; // 0 still … 1 a 30-day streak
  lilies: number;
  born: number;
  lilyBorn: (j: number) => number;
};

export function drawPond(pen: Pen, H: Terrain, soil: number, o: PondInput) {
  const { x: px, z: pz, rx, rz } = PLACE.pond;
  // the water stands a little under the lowest point of its rim
  let rim = Infinity;
  for (let i = 0; i < 32; i++) rim = Math.min(rim, H(px + Math.cos((i / 32) * TAU) * rx, pz + Math.sin((i / 32) * TAU) * rz));
  const level = Math.min(rim - 0.035, soil - 0.03);
  const centre = pen.dir(px, 0, pz);
  const ripple = (amp: number, phase: number): Move => [centre[0], centre[2], amp, 13 + clamp(phase, 0, 0.999)];
  const wave = ripple(0.006 + 0.018 * o.flow, 0.15 + 0.6 * o.flow);

  pen.thing("pond", [px, soil + 0.1, pz], 1.4);
  const pond = pen.group;
  pen.born = o.born;
  if (pen.show("pond")) {
    // the surface
    for (let i = 0, k = pen.n(2600); i < k; i++) {
      const e = Math.sqrt(pen.r()) * 0.97;
      const a = pen.r() * TAU;
      pen.put(px + Math.cos(a) * e * rx, level, pz + Math.sin(a) * e * rz, 1.15, pen.r() < 0.22 ? C.waterLight : C.water, 0.55 + 0.3 * pen.r(), { n: [0, 1, 0], move: wave });
    }
    // its depth: a faint scatter between the surface and the basin's floor
    for (let i = 0, k = pen.n(900); i < k; i++) {
      const e = Math.sqrt(pen.r()) * 0.95;
      const a = pen.r() * TAU;
      const [x, z] = [px + Math.cos(a) * e * rx, pz + Math.sin(a) * e * rz];
      pen.put(x, lerp(H(x, z), level, pen.r() ** 0.7), z, 0.9, C.water, 0.14, { n: [0, 1, 0], inside: true });
    }
    // stones round the edge: small rounded clusters, sitting on the ground
    const stones = 22;
    for (let s = 0; s < stones; s++) {
      const a = (s / stones) * TAU + pen.gauss() * 0.08;
      const e = 1.04 + 0.06 * pen.r();
      const [x, z] = [px + Math.cos(a) * e * rx, pz + Math.sin(a) * e * rz];
      const rad: P3 = [0.07 + 0.07 * pen.r(), 0.045 + 0.035 * pen.r(), 0.07 + 0.06 * pen.r()];
      const y = H(x, z) + rad[1] * 0.4;
      solid(pen, ellipsoid([0, 0, 0], rad), [-rad[0], -rad[1], -rad[2]], [rad[0], rad[1], rad[2]], { surface: Math.round(420 * rad[0] + 30), inside: 4, jitter: 0.004 }, C.stone, 1.05, 0.8, { place: { at: [x, y, z], yaw: pen.r() * TAU } });
    }
    // reeds in a few clumps at the edge, some with a seed head
    for (let c = 0; c < 4; c++) {
      const a = 2.2 + c * 1.25 + pen.gauss() * 0.2;
      const [cx, cz] = [px + Math.cos(a) * rx * 0.98, pz + Math.sin(a) * rz * 0.98];
      for (let i = 0, m = 7 + Math.floor(pen.r() * 7); i < m; i++) {
        const [x, z] = [cx + pen.gauss() * 0.08, cz + pen.gauss() * 0.06];
        const y = Math.min(H(x, z), level + 0.01);
        const h = 0.32 + 0.3 * pen.r();
        const lean: [number, number] = [pen.gauss() * h * 0.15, pen.gauss() * h * 0.15];
        const phase = pen.r();
        const give = 0.03;
        blade([x, y, z], h, 0.013, pen.r() * TAU, lean, Math.round(18 + 30 * h), pen.r, (bx, by, bz, nx, ny, nz, t) =>
          pen.put(bx, by, bz, 0.8, t > 0.6 ? C.green[2] : C.green[3], 0.45 + 0.35 * t, { n: [nx, ny, nz], two: true, move: [...pen.dir(give * t * t, 0, give * 0.6 * t * t), 9 + phase * 0.999] as Move }),
        );
        if (pen.r() < 0.45) {
          const top: P3 = [x + lean[0] * 0.9, y + h * 0.88, z + lean[1] * 0.9];
          solid(pen, capsule([0, -0.035, 0], [0, 0.035, 0], 0.014), [-0.02, -0.06, -0.02], [0.02, 0.06, 0.02], { surface: 22, jitter: 0.002 }, C.wood, 0.95, 0.85, { place: { at: top } });
        }
      }
    }
  }
  // lily pads: thin round discs, a notch cut out, tipped a little, riding the ripples; a flower on some
  if (o.lilies && pen.show("lilies")) {
    pen.thing("lilies", [px - 0.4, soil + 0.05, pz], 0.6);
    for (let j = 0; j < o.lilies; j++) {
      pen.born = o.lilyBorn(j);
      const [e, a] = [0.15 + 0.65 * pen.r(), pen.r() * TAU];
      const [x, z] = [px + Math.cos(a) * e * rx, pz + Math.sin(a) * e * rz];
      const rad = 0.09 + 0.06 * pen.r();
      const notch = ellipsoid([rad * 0.75, 0, 0], [rad * 0.6, 0.05, rad * 0.12]);
      const pad = cut(disc([0, 0, 0], rad, 0.008, pen.gauss() * 0.06, pen.gauss() * 0.06), notch);
      solid(pen, pad, [-rad - 0.01, -0.03, -rad - 0.01], [rad + 0.01, 0.03, rad + 0.01], { surface: Math.round(1500 * rad), jitter: 0.003 }, C.green[0], 0.95, 0.8, { place: { at: [x, level + 0.006, z], yaw: pen.r() * TAU }, move: () => wave });
      if (pen.r() < 0.5) flower(pen, [x, level + 0.03, z], C.pink, wave);
    }
  }
  // the stream: water down a channel, winding off; light pulses along it, faster with a longer streak
  if (o.flow > 0 && pen.show("pond")) {
    pen.group = pond;
    pen.born = o.born;
    for (let i = 0, k = pen.n(1800); i < k; i++) {
      const t = pen.r();
      const f = t * (streamPath.length - 1);
      const [a, b] = [streamPath[Math.floor(f)], streamPath[Math.min(streamPath.length - 1, Math.floor(f) + 1)]];
      const u = f - Math.floor(f);
      const [cx, cz] = [lerp(a[0], b[0], u), lerp(a[2], b[2], u)];
      const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
      const l = Math.hypot(dx, dz) || 1;
      const across = (pen.r() - 0.5) * (0.32 + 0.25 * t);
      const [x, z] = [cx - (dz / l) * across, cz + (dx / l) * across];
      pen.put(x, H(cx, cz) + 0.07, z, 1, pen.r() < 0.25 ? C.waterLight : C.water, 0.55, { n: [0, 1, 0], move: [1 - t, 0.5 + 1.6 * o.flow, 0, 7.3] });
    }
  }
}

// A small water flower: petals as little lobes round a bright heart, opening up.
export function flower(pen: Pen, c: P3, color: V3, move?: Move) {
  const petals = 6;
  const turn = pen.r() * TAU;
  for (let i = 0; i < petals; i++) {
    const a = turn + (i / petals) * TAU;
    const tip: P3 = [Math.cos(a) * 0.035, 0.018, Math.sin(a) * 0.035];
    solid(pen, ellipsoid([tip[0] * 0.55, tip[1] * 0.6, tip[2] * 0.55], [0.022, 0.008, 0.022]), [-0.05, -0.02, -0.05], [0.05, 0.04, 0.05], { surface: 10, jitter: 0.002 }, color, 1, 0.9, { place: { at: c }, move: move && (() => move), two: true });
  }
  pen.put(c[0], c[1] + 0.012, c[2], 1.3, C.sun, 1, { move });
}
