// Shapes made of points (lib/locus/scene.ts draws the world round a person's plant with them). Each thing is first a
// real solid, a signed distance function (negative inside, 0 on the surface), and is then sampled: points on its
// surface, area-weighted (big faces get more), and a sparse scatter inside, so it has body when you look through it.
// Every point knows its surface normal, so the scene can light it from one soft key light. Points are jittered a
// little: no grids, no rows, nothing ruled edge to edge. Grass blades and trees are built from their own curves.
// Pure: no DOM, no randomness but the `Rand` handed in.

export type P3 = [number, number, number];
export type Rand = () => number;
export type Sdf = (x: number, y: number, z: number) => number;
// A point of a shape: where, its normal, and one more number (inside: 1 for a point of the body, 0 on the surface;
// a blade: how far up it; a tree: which tip a leaf is round).
export type Emit = (x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number) => void;

const TAU = Math.PI * 2;
export const gaussOf = (r: Rand) => () => Math.sqrt(-2 * Math.log(Math.max(1e-9, r()))) * Math.cos(TAU * r());
const len = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z);
export const norm = (v: P3): P3 => {
  const l = len(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
export const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// ---- solids -----------------------------------------------------------------------------------------------------
// A box round centre c with half-sizes h, its corners rounded by `round`.
export const box =
  (c: P3, h: P3, round = 0): Sdf =>
  (x, y, z) => {
    const qx = Math.abs(x - c[0]) - h[0] + round;
    const qy = Math.abs(y - c[1]) - h[1] + round;
    const qz = Math.abs(z - c[2]) - h[2] + round;
    return len(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - round;
  };
// A box turned: its axes u, v, w (unit, at right angles), half-sizes h along them.
export const turnedBox =
  (c: P3, u: P3, v: P3, w: P3, h: P3, round = 0): Sdf =>
  (x, y, z) => {
    const [dx, dy, dz] = [x - c[0], y - c[1], z - c[2]];
    const qx = Math.abs(dx * u[0] + dy * u[1] + dz * u[2]) - h[0] + round;
    const qy = Math.abs(dx * v[0] + dy * v[1] + dz * v[2]) - h[1] + round;
    const qz = Math.abs(dx * w[0] + dy * w[1] + dz * w[2]) - h[2] + round;
    return len(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - round;
  };
// A box along the segment a→b, `t` thick across both ways (a rail, a spar, a post that leans).
export function beam(a: P3, b: P3, t: number, up: P3 = [0, 1, 0]): Sdf {
  const d: P3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const u = norm(d);
  let side = cross(u, up);
  if (len(...side) < 1e-3) side = cross(u, [1, 0, 0]);
  const v = norm(side);
  const w = cross(u, v);
  return turnedBox([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], u, v, w, [len(d[0], d[1], d[2]) / 2, t / 2, t / 2], t * 0.2);
}
// An upright round post or tower: its foot at `base`, radius r0 at the foot and r1 at the top, h tall.
export const post =
  (base: P3, r0: number, r1: number, h: number): Sdf =>
  (x, y, z) => {
    const t = Math.min(1, Math.max(0, (y - base[1]) / h));
    const radial = Math.hypot(x - base[0], z - base[2]) - (r0 + (r1 - r0) * t);
    const along = Math.abs(y - base[1] - h / 2) - h / 2;
    return Math.min(Math.max(radial, along), 0) + Math.hypot(Math.max(radial, 0), Math.max(along, 0));
  };
// A capsule from a to b, radius r.
export const capsule =
  (a: P3, b: P3, r: number): Sdf =>
  (x, y, z) => {
    const [px, py, pz] = [x - a[0], y - a[1], z - a[2]];
    const [bx, by, bz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz || 1)));
    return len(px - bx * t, py - by * t, pz - bz * t) - r;
  };
// An ellipsoid round c, radii r (a good-enough distance: the points are pulled on to it).
export const ellipsoid =
  (c: P3, r: P3): Sdf =>
  (x, y, z) => {
    const k0 = len((x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]);
    const k1 = len((x - c[0]) / (r[0] * r[0]), (y - c[1]) / (r[1] * r[1]), (z - c[2]) / (r[2] * r[2]));
    return k1 > 0 ? (k0 * (k0 - 1)) / k1 : -Math.min(r[0], r[1], r[2]);
  };
// A flat-topped round disc (a lily pad, a stone, a well's water): centre c, radius r, t thick, tipped by (tx, tz).
export const disc =
  (c: P3, r: number, t: number, tx = 0, tz = 0): Sdf =>
  (x, y, z) => {
    const [dx, dz] = [x - c[0], z - c[2]];
    const dy = y - c[1] - dx * tx - dz * tz;
    const radial = Math.hypot(dx, dz) - r;
    const along = Math.abs(dy) - t / 2;
    return Math.min(Math.max(radial, along), 0) + Math.hypot(Math.max(radial, 0), Math.max(along, 0)) - t * 0.3;
  };
// Below a plane through p with normal n (outside is the side n points to).
export const below =
  (p: P3, n: P3): Sdf =>
  (x, y, z) => {
    const m = norm(n);
    return (x - p[0]) * m[0] + (y - p[1]) * m[1] + (z - p[2]) * m[2];
  };
export const union =
  (...s: Sdf[]): Sdf =>
  (x, y, z) => {
    let d = Infinity;
    for (const f of s) d = Math.min(d, f(x, y, z));
    return d;
  };
export const both =
  (...s: Sdf[]): Sdf =>
  (x, y, z) => {
    let d = -Infinity;
    for (const f of s) d = Math.max(d, f(x, y, z));
    return d;
  };
export const cut =
  (a: Sdf, ...holes: Sdf[]): Sdf =>
  (x, y, z) => {
    let d = a(x, y, z);
    for (const h of holes) d = Math.max(d, -h(x, y, z));
    return d;
  };
// The skin of a solid, t thick (walls from a whole house).
export const shell =
  (s: Sdf, t: number): Sdf =>
  (x, y, z) =>
    Math.abs(s(x, y, z) + t / 2) - t / 2;

// ---- sampling ---------------------------------------------------------------------------------------------------
export type Sampling = {
  surface: number; // how many points on the surface
  inside?: number; // …and in the body
  jitter?: number; // how far a point strays (default: a hundredth of the shape's size)
  eps?: number; // how thin the skin points are taken from (default: a hundred-and-fiftieth of its size)
};
// Points over the surface of `sdf`, inside the box lo…hi, area-weighted: a point is kept when it falls in a thin
// skin round the surface (so a face twice the size gets twice the points), then pulled on to it along the normal.
export function sample(sdf: Sdf, lo: P3, hi: P3, o: Sampling, r: Rand, emit: Emit) {
  const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  const eps = o.eps ?? size / 150;
  const jitter = o.jitter ?? size / 100;
  const gauss = gaussOf(r);
  const h = eps * 0.5;
  const normal = (x: number, y: number, z: number): P3 =>
    norm([sdf(x + h, y, z) - sdf(x - h, y, z), sdf(x, y + h, z) - sdf(x, y - h, z), sdf(x, y, z + h) - sdf(x, y, z - h)]);
  const pick = (): P3 => [lo[0] + r() * (hi[0] - lo[0]), lo[1] + r() * (hi[1] - lo[1]), lo[2] + r() * (hi[2] - lo[2])];
  for (let got = 0, tries = 0; got < o.surface && tries < o.surface * 900; tries++) {
    let [x, y, z] = pick();
    const d = sdf(x, y, z);
    if (Math.abs(d) > eps) continue;
    const n = normal(x, y, z);
    x -= n[0] * d;
    y -= n[1] * d;
    z -= n[2] * d;
    const j = jitter * gauss() * 0.6;
    emit(x + n[0] * j + gauss() * jitter * 0.4, y + n[1] * j + gauss() * jitter * 0.4, z + n[2] * j + gauss() * jitter * 0.4, n[0], n[1], n[2], 0);
    got++;
  }
  for (let got = 0, tries = 0; got < (o.inside ?? 0) && tries < (o.inside ?? 0) * 400; tries++) {
    const [x, y, z] = pick();
    if (sdf(x, y, z) > -eps) continue;
    const n = normal(x, y, z);
    emit(x, y, z, n[0], n[1], n[2], 1);
    got++;
  }
}

// ---- smooth noise, for ground and bark ------------------------------------------------------------------------------
export function noise2(seed: number) {
  const hash = (i: number, j: number) => {
    let h = (i * 374761393 + j * 668265263 + seed * 982451653) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  return (x: number, z: number) => {
    const [i, j] = [Math.floor(x), Math.floor(z)];
    const [fx, fz] = [x - i, z - j];
    const [u, v] = [fx * fx * (3 - 2 * fx), fz * fz * (3 - 2 * fz)];
    const a = hash(i, j) + (hash(i + 1, j) - hash(i, j)) * u;
    const b = hash(i, j + 1) + (hash(i + 1, j + 1) - hash(i, j + 1)) * u;
    return (a + (b - a) * v) * 2 - 1; // -1…1
  };
}

// ---- a blade of grass (a reed, a leaf): a thin curved ribbon ------------------------------------------------------
// From `base`, h tall, w wide at the foot and narrowing to a point, its flat side turned to `facing` (radians round
// the upright), bent over toward `lean` (a sideways offset at the tip) along a curve. k points over it, more toward
// the foot, where it's widest. u is how far up the blade a point is (0 at the foot, 1 at the tip).
export function blade(base: P3, h: number, w: number, facing: number, lean: [number, number], k: number, r: Rand, emit: Emit) {
  const across: P3 = [Math.cos(facing), 0, Math.sin(facing)];
  for (let i = 0; i < k; i++) {
    const t = 1 - Math.sqrt(r()); // (area-weighted: a tapering blade has most of its area low)
    const s = (r() - 0.5) * w * (1 - t);
    const bend = t * t;
    const x = base[0] + lean[0] * bend + across[0] * s;
    const y = base[1] + h * t * (1 - 0.18 * bend * Math.hypot(lean[0], lean[1]) / Math.max(h, 1e-3));
    const z = base[2] + lean[1] * bend + across[2] * s;
    // the normal: across × the way up the blade
    const up = norm([lean[0] * 2 * t, h, lean[1] * 2 * t]);
    const n = norm(cross(across, up));
    emit(x, y, z, n[0], n[1], n[2], t);
  }
}

// ---- a tree: a curved trunk that splits into limbs that split again, leaves round the tips ------------------------
export type TreeShape = {
  height: number; // the trunk, to its first split
  radius: number; // the trunk at its foot
  splits: number; // how many times limbs split (2: trunk → limbs → twigs)
  spread: number; // how far limbs lean out (0 upright … 1 flat)
  bark: number; // points per unit of bark area
};
// Draws the bark with `emitBark` (u: 0 at the foot of the trunk … 1 at a twig's end) and returns the tips, where
// the crown's clusters go, each with how big a cluster it carries.
export function tree(base: P3, o: TreeShape, r: Rand, emitBark: Emit): { at: P3; size: number }[] {
  const gauss = gaussOf(r);
  const tips: { at: P3; size: number }[] = [];
  const limb = (from: P3, dir: P3, length: number, r0: number, r1: number, depth: number, u0: number) => {
    // a gentle curve: from, from + dir·length bent sideways a little
    const bendDir = norm(cross(dir, [gauss(), gauss(), gauss()]));
    const bend = length * 0.12;
    const at = (t: number): P3 => {
      const b = 4 * t * (1 - t) * bend;
      return [from[0] + dir[0] * length * t + bendDir[0] * b, from[1] + dir[1] * length * t + bendDir[1] * b, from[2] + dir[2] * length * t + bendDir[2] * b];
    };
    const side = norm(cross(dir, Math.abs(dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    const side2 = cross(dir, side);
    const area = TAU * ((r0 + r1) / 2) * length;
    const k = Math.max(6, Math.round(area * o.bark));
    for (let i = 0; i < k; i++) {
      const t = r();
      const a = r() * TAU;
      const p = at(t);
      const rad = (r0 + (r1 - r0) * t) * (1 + 0.14 * Math.sin(a * 5 + t * 23 + depth) + 0.06 * gauss()); // bark
      const n: P3 = [side[0] * Math.cos(a) + side2[0] * Math.sin(a), side[1] * Math.cos(a) + side2[1] * Math.sin(a), side[2] * Math.cos(a) + side2[2] * Math.sin(a)];
      emitBark(p[0] + n[0] * rad, p[1] + n[1] * rad, p[2] + n[2] * rad, n[0], n[1], n[2], u0 + (1 - u0) * t * 0.5);
    }
    const end = at(1);
    if (depth >= o.splits) {
      tips.push({ at: end, size: length });
      return;
    }
    const kids = depth === 0 ? 3 + Math.floor(r() * 2) : 2 + Math.floor(r() * 2);
    const turn = r() * TAU;
    for (let j = 0; j < kids; j++) {
      const a = turn + (j / kids) * TAU + gauss() * 0.3;
      const out = o.spread * (0.75 + 0.5 * r());
      const d = norm([dir[0] * (1 - out) + Math.cos(a) * out, dir[1] * (1 - out) + 0.35 * out, dir[2] * (1 - out) + Math.sin(a) * out]);
      limb(at(0.92 + 0.08 * r()), d, length * (0.55 + 0.2 * r()), r1, r1 * 0.55, depth + 1, u0 + (1 - u0) * 0.5);
    }
  };
  const lean = norm([gauss() * 0.08, 1, gauss() * 0.08]);
  limb(base, lean, o.height, o.radius, o.radius * 0.62, 0, 0);
  return tips;
}

// A cluster of leaves round a point: thicker toward its outside, normals pointing out (so its top and lit side
// read bright, its underside dim, like a real crown).
export function cluster(c: P3, rad: P3, k: number, r: Rand, emit: Emit, tip = 0) {
  const gauss = gaussOf(r);
  for (let i = 0; i < k; i++) {
    const n = norm([gauss(), gauss(), gauss()]);
    const out = Math.pow(r(), 0.35);
    emit(c[0] + n[0] * rad[0] * out, c[1] + n[1] * rad[1] * out, c[2] + n[2] * rad[2] * out, n[0], n[1], n[2], tip);
  }
}
