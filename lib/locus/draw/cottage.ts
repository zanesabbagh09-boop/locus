// The cottage and what's round it (lib/locus/scene.ts), every part sampled from a solid: walls with thickness (a
// hollow house, its floor open to the ground), a pitched roof with real slope and overhang, a chimney, windows and a
// door cut through the walls (their depth shows as you go round), lit windows glowing from inside, a stone plinth
// sitting into the ground. It's built facing -z and turned so its door faces the flower. Its upgrades, part by part
// (lib/locus/world.ts, COTTAGE): a fence and a gate, garden beds (raised boxes of soil, things growing in them), a
// porch with posts and a step and a path of stepping stones to the flower, a second floor, then lanterns, a well and
// a bench. The hive stands nearer the flower. Smoke rises from the chimney on a day they wrote, as a 3D plume.
import { beam, blade, both, box, cluster, cut, disc, ellipsoid, post, shell, turnedBox, type P3, type Sdf } from "../solid";
import { blink, C, lerp, shade, solid, TAU, type Pen } from "./pen";
import { PLACE } from "./places";
import type { Terrain } from "./ground";

const [HX, HZ, RISE] = [0.6, 0.45, 0.5]; // half the house's width and depth; how high the roof's ridge stands over its eaves

export type CottageInput = {
  parts: number; // how many of COTTAGE's parts it has
  next: { part: number; label: string } | null; // the part that comes next, drawn as a ghost
  bornOf: (part: number) => number;
  smoke: boolean;
};

export function drawCottage(pen: Pen, H: Terrain, soil: number, o: CottageInput) {
  const { x: cx, z: cz } = PLACE.cottage;
  // facing the flower: its front (-z, built) turned toward 0, 0
  const l = Math.hypot(cx, cz);
  const [fx, fz] = [-cx / l, -cz / l];
  const yaw = Math.atan2(fx, -fz);
  const [cy, sy] = [Math.cos(yaw), Math.sin(yaw)];
  let low = Infinity;
  for (const [x, z] of [[-HX, -HZ], [HX, -HZ], [-HX, HZ], [HX, HZ], [0, 0]]) low = Math.min(low, H(cx + x * cy - z * sy, cz + x * sy + z * cy));
  const base: P3 = [cx, low - 0.02, cz];
  const world = (p: P3): P3 => [cx + p[0] * cy - p[2] * sy, base[1] + p[1], cz + p[0] * sy + p[2] * cy];
  const place = { at: base, yaw };
  const second = o.parts > 4;
  const wallTop = second ? 1.3 : 0.75;
  const shown = pen.show("cottage") || pen.show("house");

  const part = (k: number) => {
    if (k === 0) house(pen, place, wallTop, world, o.smoke && !pen.ghost);
    else if (k === 1) fence(pen, place);
    else if (k === 2) beds(pen, place);
    else if (k === 3) porch(pen, place, H, world, soil);
    else if (k === 4) {
      if (pen.ghost) solid(pen, cut(shell(box([0, 1.02, 0], [HX, 0.28, HZ]), 0.06), box([0, 0.7, 0], [HX + 1, 0.04, HZ + 1])), [-HX - 0.05, 0.7, -HZ - 0.05], [HX + 0.05, 1.35, HZ + 0.05], { surface: 3080 }, C.wall, 0.9, 0.7, { place });
    } else if (k === 5) yard(pen, H, world);
  };
  if (o.parts > 0) {
    pen.thing("cottage", world([0, 0.7, 0]), 1.6);
    if (shown)
      for (let k = 0; k < (pen.solo === "house" ? 1 : o.parts); k++) {
        pen.born = o.bornOf(k);
        part(k);
      }
  }
  if (o.next && shown && pen.solo !== "house") {
    pen.ghost = true;
    part(o.next.part);
    pen.ghost = false;
    const where: P3[] = [[0, 1.7, 0], [-1.3, 0.7, -1.5], [0.6, 0.6, -1.0], [0, 0.9, -0.9], [0, 1.9, 0], [0, 0.9, -2.2]];
    pen.name(world(where[o.next.part]), o.next.label);
  }
}

// ---- the house -------------------------------------------------------------------------------------------------------
// under the roof: the house's whole body is a box cut by the two roof planes (a pentagonal prism, the ridge along x)
const roofPlane = (wallTop: number): Sdf => (_x, y, z) => (HZ * (y - wallTop) + RISE * Math.abs(z) - RISE * HZ) / Math.hypot(HZ, RISE);
function house(pen: Pen, place: { at: P3; yaw: number }, wallTop: number, world: (p: P3) => P3, smoke: boolean) {
  const top = wallTop + RISE;
  const body = both(box([0, top / 2, 0], [HX, top / 2, HZ]), roofPlane(wallTop));
  const windows: P3[] = [
    [-0.33, 0.44, -HZ],
    [0.33, 0.44, -HZ],
    [0, 0.44, HZ],
    [-HX, 0.44, 0],
    [HX, 0.44, 0],
  ];
  if (wallTop > 1) windows.push([-0.33, 1.02, -HZ], [0.33, 1.02, -HZ], [0, 1.02, HZ], [-HX, 1.02, 0], [HX, 1.02, 0]);
  const hole = (w: P3): Sdf => (Math.abs(w[0]) === HX ? box(w, [0.12, 0.1, 0.1]) : box(w, [0.1, 0.1, 0.12]));
  const door = box([0, 0.29, -HZ], [0.13, 0.29, 0.12]);
  const walls = cut(shell(body, 0.07), door, ...windows.map(hole), box([0, -0.5, 0], [HX + 1, 0.53, HZ + 1]));
  solid(pen, walls, [-HX - 0.05, 0, -HZ - 0.05], [HX + 0.05, top + 0.05, HZ + 0.05], { surface: wallTop > 1 ? 12000 : 8500, inside: 400, jitter: 0.006 }, C.wall, 0.95, 0.75, { place });
  // a stone plinth, sitting into the ground
  solid(pen, cut(box([0, -0.06, 0], [HX + 0.04, 0.11, HZ + 0.04]), door), [-HX - 0.1, -0.2, -HZ - 0.1], [HX + 0.1, 0.06, HZ + 0.1], { surface: 1540, jitter: 0.008 }, C.stone, 1, 0.7, { place });
  // the roof: a slab lying on the two planes, overhanging the walls and the gables
  const plane = roofPlane(wallTop);
  const slab = both((x, y, z) => Math.abs(plane(x, y, z) - 0.04) - 0.035, box([0, wallTop + RISE / 2, 0], [HX + 0.13, RISE / 2 + 0.16, HZ + 0.16]));
  solid(pen, slab, [-HX - 0.2, wallTop - 0.2, -HZ - 0.25], [HX + 0.2, top + 0.1, HZ + 0.25], { surface: 5720, inside: 60, jitter: 0.006 }, (_x, _y, z) => (Math.abs(z) < 0.03 ? shade(C.roof, 1.15) : C.roof), 0.95, 0.8, { place });
  // the chimney, through the roof
  const chimney = box([0.3, top - 0.02, 0.2], [0.075, 0.32, 0.075]);
  solid(pen, cut(chimney, box([0.3, top + 0.3, 0.2], [0.045, 0.05, 0.045])), [0.2, top - 0.4, 0.1], [0.4, top + 0.32, 0.3], { surface: 924, jitter: 0.004 }, C.stone, 0.95, 0.8, { place });
  // the door, set back in its hole; a cross of wood in each window
  solid(pen, box([0, 0.28, -HZ + 0.045], [0.115, 0.27, 0.012]), [-0.13, 0, -HZ], [0.13, 0.58, -HZ + 0.07], { surface: 704, jitter: 0.003 }, C.wood, 0.95, 0.8, { place });
  for (const w of windows) {
    const side = Math.abs(w[0]) === HX;
    const set: P3 = side ? [w[0] * 0.95, w[1], w[2]] : [w[0], w[1], w[2] * 0.95];
    const [a, b] = side ? [[set[0], set[1], set[2] - 0.1], [set[0], set[1], set[2] + 0.1]] : [[set[0] - 0.1, set[1], set[2]], [set[0] + 0.1, set[1], set[2]]];
    solid(pen, beam(a as P3, b as P3, 0.018), [set[0] - 0.12, set[1] - 0.12, set[2] - 0.12], [set[0] + 0.12, set[1] + 0.12, set[2] + 0.12], { surface: 57, jitter: 0.002 }, C.wood, 0.85, 0.8, { place });
    solid(pen, beam([set[0], set[1] - 0.1, set[2]], [set[0], set[1] + 0.1, set[2]], 0.018), [set[0] - 0.12, set[1] - 0.12, set[2] - 0.12], [set[0] + 0.12, set[1] + 0.12, set[2] + 0.12], { surface: 57, jitter: 0.002 }, C.wood, 0.85, 0.8, { place });
    // the light inside, behind the glass: a warm glow in the house's own volume
    if (!pen.ghost) {
      const inward: P3 = side ? [-Math.sign(w[0]) * 0.16, 0, 0] : [0, 0, -Math.sign(w[2]) * 0.16];
      const c = world([w[0] + inward[0], w[1], w[2] + inward[2]]);
      for (let i = 0; i < 70; i++) pen.put(c[0] + pen.gauss() * 0.055, c[1] + pen.gauss() * 0.05, c[2] + pen.gauss() * 0.055, 1.5, C.warm, 1, { raw: true });
    }
  }
  // smoke on a day they wrote: a plume rising out of the chimney and spreading as it goes
  if (smoke) {
    const g = pen.group;
    const at = world([0.3, top + 0.32, 0.2]);
    pen.thing("smoke", [at[0], at[1] + 0.8, at[2]], 0.6);
    for (let i = 0, k = pen.n(320); i < k; i++) {
      const d = pen.dir(0.35 + pen.gauss() * 0.28, 1.5 + 0.7 * pen.r(), pen.gauss() * 0.28);
      pen.put(at[0] + pen.gauss() * 0.02, at[1], at[2] + pen.gauss() * 0.02, 1.4 + pen.r(), C.white, 0.3, { move: [d[0], d[1], d[2], 1 + pen.r() * 0.999] });
    }
    pen.group = g;
  }
}

// ---- a fence round the garden in front, a gate standing open ---------------------------------------------------------
function fence(pen: Pen, place: { at: P3; yaw: number }) {
  const [x0, x1, z0, z1] = [-1.35, 1.35, -1.75, 0.95];
  const gate = (x: number, z: number) => Math.abs(z - z0) < 0.01 && Math.abs(x) < 0.25;
  const corners: [number, number][] = [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]];
  const posts: P3[] = [];
  for (let s = 0; s < 4; s++) {
    const [[ax, az], [bx, bz]] = [corners[s], corners[s + 1]];
    const n = Math.max(2, Math.round(Math.hypot(bx - ax, bz - az) / 0.34));
    for (let i = 0; i < n; i++) posts.push([lerp(ax, bx, i / n), 0, lerp(az, bz, i / n)]);
  }
  const tops: P3[] = posts.map((p) => [p[0] + pen.gauss() * 0.012, 0.36 + pen.gauss() * 0.015, p[2] + pen.gauss() * 0.012]);
  posts.forEach((p, i) => {
    if (gate(p[0], p[2])) return;
    solid(pen, beam([p[0], -0.05, p[2]], tops[i], 0.045), [p[0] - 0.06, -0.06, p[2] - 0.06], [p[0] + 0.06, 0.42, p[2] + 0.06], { surface: 101, jitter: 0.004 }, C.wall, 0.9, 0.75, { place });
  });
  // rails between neighbours, two high, sagging a little
  posts.forEach((p, i) => {
    const q = posts[(i + 1) % posts.length];
    const [ta, tb] = [tops[i], tops[(i + 1) % posts.length]];
    if (gate(p[0], p[2]) || gate(q[0], q[2])) return;
    for (const f of [0.38, 0.82]) {
      const a: P3 = [lerp(p[0], ta[0], f), lerp(0, ta[1], f), lerp(p[2], ta[2], f)];
      const b: P3 = [lerp(q[0], tb[0], f), lerp(0, tb[1], f) - 0.01, lerp(q[2], tb[2], f)];
      solid(pen, beam(a, b, 0.026), [Math.min(a[0], b[0]) - 0.04, Math.min(a[1], b[1]) - 0.04, Math.min(a[2], b[2]) - 0.04], [Math.max(a[0], b[0]) + 0.04, Math.max(a[1], b[1]) + 0.04, Math.max(a[2], b[2]) + 0.04], { surface: 110, jitter: 0.003 }, C.wood, 0.85, 0.7, { place });
    }
  });
  // the gate, swung open on its hinge
  const hinge: P3 = [-0.25, 0, z0];
  const swing: P3 = [-0.05, 0, z0 - 0.42];
  const panel = (y0: number, y1: number) => beam([hinge[0], y0, hinge[2]], [swing[0], y1, swing[2]], 0.026);
  for (const y of [0.08, 0.3]) solid(pen, panel(y, y), [-0.3, y - 0.05, z0 - 0.5], [0, y + 0.05, z0 + 0.05], { surface: 88, jitter: 0.003 }, C.wood, 0.85, 0.8, { place });
  solid(pen, beam([swing[0], 0.05, swing[2]], [swing[0], 0.34, swing[2]], 0.03), [-0.1, 0, z0 - 0.5], [0, 0.4, z0 - 0.35], { surface: 66, jitter: 0.003 }, C.wood, 0.85, 0.8, { place });
  solid(pen, beam([hinge[0], 0.06, hinge[2]], [swing[0], 0.32, swing[2]], 0.022), [-0.3, 0, z0 - 0.5], [0, 0.4, z0 + 0.05], { surface: 88, jitter: 0.003 }, C.wood, 0.85, 0.8, { place });
}

// ---- garden beds: raised boxes of soil, things growing in rows ---------------------------------------------------
function beds(pen: Pen, place: { at: P3; yaw: number }) {
  const [cy, sy] = [Math.cos(place.yaw), Math.sin(place.yaw)];
  for (const bx of [-0.78, 0.78]) {
    const bz = -1.15;
    const frame = cut(shell(box([bx, 0.07, bz], [0.36, 0.09, 0.2]), 0.035), box([bx, 0.2, bz], [0.33, 0.06, 0.17]));
    solid(pen, frame, [bx - 0.4, -0.05, bz - 0.25], [bx + 0.4, 0.2, bz + 0.25], { surface: 836, jitter: 0.004 }, C.wood, 0.9, 0.75, { place });
    // the soil, mounded a little
    for (let i = 0, k = pen.ghost ? 20 : 220; i < k; i++) {
      const [x, z] = [bx + (pen.r() - 0.5) * 0.62, bz + (pen.r() - 0.5) * 0.32];
      const [wx, wz] = [place.at[0] + x * cy - z * sy, place.at[2] + x * sy + z * cy];
      pen.put(wx, place.at[1] + 0.14 + 0.02 * Math.cos((z - bz) * 9), wz, 0.9, C.soil, 0.55, { n: [0, 1, 0] });
    }
    // plants: a few leaves each, a flower on the middle row
    if (!pen.ghost)
      for (let row = 0; row < 3; row++)
        for (let i = 0; i < 6; i++) {
          const [x, z] = [bx - 0.27 + (i / 5) * 0.54 + pen.gauss() * 0.01, bz - 0.1 + row * 0.1];
          const at: P3 = [place.at[0] + x * cy - z * sy, place.at[1] + 0.15, place.at[2] + x * sy + z * cy];
          for (let b = 0; b < 4; b++) {
            const a = pen.r() * TAU;
            blade(at, 0.07 + 0.05 * pen.r(), 0.022, a, [Math.cos(a) * 0.04, Math.sin(a) * 0.04], 10, pen.r, (px, py, pz, nx, ny, nz, t) => pen.put(px, py, pz, 0.8, shade(C.green[1], 0.6 + 0.5 * t), 0.7, { n: [nx, ny, nz], two: true }));
          }
          if (row === 1) cluster([at[0], at[1] + 0.11, at[2]], [0.018, 0.012, 0.018], 12, pen.r, (px, py, pz, nx, ny, nz) => pen.put(px, py, pz, 1.05, C.flowers[(i + (bx > 0 ? 3 : 0)) % C.flowers.length], 0.9, { n: [nx, ny, nz] }));
        }
  }
}

// ---- a porch with posts, a roof and a step; stepping stones to the flower ---------------------------------------------
function porch(pen: Pen, place: { at: P3; yaw: number }, H: Terrain, world: (p: P3) => P3, soil: number) {
  const pz = -HZ - 0.24;
  solid(pen, box([0, 0.05, pz], [0.36, 0.05, 0.22]), [-0.4, -0.02, pz - 0.26], [0.4, 0.12, pz + 0.26], { surface: 792, jitter: 0.004 }, C.wood, 0.9, 0.75, { place });
  solid(pen, box([0, 0.025, pz - 0.3], [0.24, 0.035, 0.08]), [-0.28, -0.02, pz - 0.4], [0.28, 0.07, pz - 0.2], { surface: 264, jitter: 0.003 }, C.stone, 0.9, 0.75, { place });
  for (const x of [-0.32, 0.32]) solid(pen, post([x, 0.1, pz - 0.17], 0.028, 0.024, 0.62), [x - 0.04, 0.1, pz - 0.22], [x + 0.04, 0.74, pz - 0.12], { surface: 198, jitter: 0.003 }, C.wood, 0.9, 0.8, { place });
  // its roof, sloping down from the wall
  const u: P3 = [1, 0, 0];
  const v: P3 = [0, Math.cos(0.38), Math.sin(0.38)];
  const w: P3 = [0, -Math.sin(0.38), Math.cos(0.38)];
  solid(pen, turnedBox([0, 0.78, pz + 0.02], u, v, w, [0.44, 0.022, 0.3]), [-0.5, 0.6, pz - 0.35], [0.5, 0.95, pz + 0.35], { surface: 924, jitter: 0.004 }, C.roof, 0.9, 0.8, { place });
  // stepping stones from the step to the flower: low rounded slabs sitting on the ground
  const from = world([0, 0, pz - 0.5]);
  const to: P3 = [from[0] * 0.18, 0, from[2] * 0.18];
  const stones = 9;
  for (let s = 0; s < stones; s++) {
    const t = (s + 0.5) / stones;
    const wob = 0.22 * Math.sin(t * 6);
    const [x, z] = [lerp(from[0], to[0], t) - (to[2] - from[2]) * wob * 0.1, lerp(from[2], to[2], t) + (to[0] - from[0]) * wob * 0.1];
    const rad: P3 = [0.12 + 0.03 * pen.r(), 0.025, 0.09 + 0.03 * pen.r()];
    solid(pen, ellipsoid([0, 0, 0], rad), [-rad[0], -rad[1], -rad[2]], [rad[0], rad[1], rad[2]], { surface: pen.ghost ? 20 : 70, jitter: 0.004 }, C.stone, 0.95, 0.75, { place: { at: [x, Math.max(H(x, z), soil - 0.3) + 0.005, z], yaw: pen.r() * TAU } });
  }
}

// ---- lanterns along the path, a well, a bench by the flower -----------------------------------------------------------
function yard(pen: Pen, H: Terrain, world: (p: P3) => P3) {
  const from = world([0, 0, -HZ - 0.74]);
  const to: P3 = [from[0] * 0.18, 0, from[2] * 0.18];
  for (const t of [0.2, 0.5, 0.8]) {
    const [x, z] = [lerp(from[0], to[0], t) + 0.28 * Math.sin(t * 9), lerp(from[2], to[2], t) + 0.28 * Math.cos(t * 9)];
    const y = H(x, z);
    solid(pen, post([0, 0, 0], 0.016, 0.012, 0.44), [-0.03, 0, -0.03], [0.03, 0.45, 0.03], { surface: 88, jitter: 0.002 }, C.wood, 0.85, 0.8, { place: { at: [x, y, z] } });
    const cage = cut(shell(box([0, 0.5, 0], [0.045, 0.06, 0.045]), 0.008), box([0, 0.5, 0], [0.05, 0.035, 0.03]), box([0, 0.5, 0], [0.03, 0.035, 0.05]));
    solid(pen, cage, [-0.06, 0.42, -0.06], [0.06, 0.58, 0.06], { surface: 132, jitter: 0.002 }, C.wood, 0.85, 0.85, { place: { at: [x, y, z] } });
    if (!pen.ghost) for (let i = 0; i < 26; i++) pen.put(x + pen.gauss() * 0.018, y + 0.5 + pen.gauss() * 0.02, z + pen.gauss() * 0.018, 1.35, C.warm, 0.95, { raw: true, move: blink(pen, pen.r(), 0.003) });
  }
  // the well: a ring of stone with a lip, two posts, a little pitched roof, water inside
  const { x: wx, z: wz } = PLACE.well;
  const wy = H(wx, wz) - 0.03;
  const ring = cut(post([0, 0, 0], 0.34, 0.34, 0.38), post([0, 0.05, 0], 0.25, 0.25, 0.5));
  solid(pen, ring, [-0.36, 0, -0.36], [0.36, 0.4, 0.36], { surface: 1980, inside: 60, jitter: 0.006 }, C.stone, 0.95, 0.75, { place: { at: [wx, wy, wz] } });
  for (const s of [-1, 1]) solid(pen, post([s * 0.3, 0.36, 0], 0.025, 0.022, 0.46), [s * 0.3 - 0.04, 0.36, -0.04], [s * 0.3 + 0.04, 0.84, 0.04], { surface: 110, jitter: 0.003 }, C.wood, 0.9, 0.8, { place: { at: [wx, wy, wz] } });
  for (const s of [-1, 1]) {
    const u: P3 = [1, 0, 0];
    const v: P3 = [0, Math.cos(0.6), -s * Math.sin(0.6)];
    const w: P3 = [0, s * Math.sin(0.6), Math.cos(0.6)];
    solid(pen, turnedBox([0, 0.9, s * 0.12], u, v, w, [0.42, 0.018, 0.16]), [-0.45, 0.75, s > 0 ? -0.05 : -0.3], [0.45, 1.05, s > 0 ? 0.3 : 0.05], { surface: 440, jitter: 0.003 }, C.roof, 0.9, 0.8, { place: { at: [wx, wy, wz] } });
  }
  if (!pen.ghost) solid(pen, disc([0, 0.24, 0], 0.24, 0.006), [-0.25, 0.2, -0.25], [0.25, 0.28, 0.25], { surface: 198, jitter: 0.004 }, C.water, 1, 0.8, { place: { at: [wx, wy, wz] } });
  // the bench, facing the flower
  const { x: bx, z: bz } = PLACE.bench;
  const by = H(bx, bz);
  const facing = Math.atan2(-bx, bz) + Math.PI;
  const at = { at: [bx, by, bz] as P3, yaw: facing };
  solid(pen, box([0, 0.24, 0], [0.42, 0.02, 0.11]), [-0.45, 0.2, -0.14], [0.45, 0.28, 0.14], { surface: 440, jitter: 0.003 }, C.wood, 0.9, 0.8, { place: at });
  const tilt: P3 = [0, Math.cos(0.18), Math.sin(0.18)];
  solid(pen, turnedBox([0, 0.44, 0.12], [1, 0, 0], tilt, [0, -Math.sin(0.18), Math.cos(0.18)], [0.42, 0.09, 0.018]), [-0.45, 0.32, 0.05], [0.45, 0.56, 0.2], { surface: 484, jitter: 0.003 }, C.wood, 0.9, 0.8, { place: at });
  for (const [lx, lz, h] of [[-0.36, -0.08, 0.24], [0.36, -0.08, 0.24], [-0.36, 0.11, 0.5], [0.36, 0.11, 0.5]] as [number, number, number][])
    solid(pen, beam([lx, -0.03, lz], [lx, h, lz], 0.035), [lx - 0.04, -0.04, lz - 0.04], [lx + 0.04, h + 0.02, lz + 0.04], { surface: 66, jitter: 0.003 }, C.wood, 0.85, 0.8, { place: at });
}

// ---- the hive: a skep of coiled straw on a stand, an opening at its foot ---------------------------------------------
export function drawHive(pen: Pen, H: Terrain, born: number) {
  const { x, z } = PLACE.hive;
  const y = H(x, z);
  pen.born = born;
  const at = { at: [x, y, z] as P3, yaw: Math.atan2(-x, z) + Math.PI };
  solid(pen, post([0, 0, 0], 0.05, 0.04, 0.22), [-0.06, 0, -0.06], [0.06, 0.23, 0.06], { surface: 132, jitter: 0.003 }, C.wood, 0.9, 0.8, { place: at });
  solid(pen, box([0, 0.24, 0], [0.2, 0.018, 0.2], 0.01), [-0.22, 0.2, -0.22], [0.22, 0.27, 0.22], { surface: 286, jitter: 0.003 }, C.wood, 0.9, 0.8, { place: at });
  const skep: Sdf = (px, py, pz) => ellipsoid([0, 0.26, 0], [0.19, 0.27, 0.19])(px, py, pz) - 0.012 * Math.abs(Math.sin((py - 0.26) * 48));
  const body = cut(both(skep, (_px, py) => 0.27 - py), ellipsoid([0, 0.29, -0.18], [0.045, 0.03, 0.05]));
  solid(pen, body, [-0.22, 0.25, -0.22], [0.22, 0.56, 0.22], { surface: 1980, inside: 60, jitter: 0.004 }, (_px, py) => shade(C.bee, 0.78 + 0.3 * Math.abs(Math.sin((py - 0.26) * 48))), 0.95, 0.75, { place: at });
}

