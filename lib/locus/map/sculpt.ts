// The clay a sculpture is made of (lib/locus/map/sculptures.ts has the sculptures): real 3D surfaces, sampled into
// points. A shape puts down parts (a sheet, a tube, a ball, a box, a wire, a string of beads, a mist), and cast()
// draws points from them by area, so a big face gets more points than a small one. The points come in an order that is
// even from the start: the first tenth of them is the whole shape, only thinner. That is what lets a far sculpture
// draw fewer of them (lib/locus/worldGl.ts), and a subject grow denser the more is written in it.
// Pure and seeded: the same seed casts the same points.
//
// A sculpture's own space: x to the right, y up, z away from whoever is looking (its front faces −z).
import { rng } from "./text.ts";

export type V3 = [number, number, number];
export type Rand = () => number;

// One point as it's made (the same one, used again and again: a sculpture is up to 180,000 of them).
export type Dab = {
  x: number;
  y: number;
  z: number;
  nx: number; // the way its surface faces (all 0: it's inside, or on a line, and lit from everywhere)
  ny: number;
  nz: number;
  hue: number; // where in its subject's family of colors, −1 … 1 (0: the subject's own)
  white: number; // toward white, 0 … 1
  lum: number; // how bright (1: as the rest), up to 2
  size: number; // how big (1: as the rest), up to 4
  u: number; // where on its part it is
  v: number;
  w: number; // what the surface says of the place (a brain: 0 in a fold, 1 on a ridge)
  off: boolean; // it stands off its surface (a soft edge): it hides nothing behind it
};
export type Look = {
  dense?: number; // points for its area, next to the rest (1)
  hue?: number;
  spread?: number; // how far its points' hues vary (0.16)
  white?: number;
  lum?: number;
  size?: number;
  fuzz?: number; // how far a point strays from its place (0.005)
  inside?: number; // the share of its points scattered in behind the surface, for body (0)
  deep?: number; // how far in they go (0.2)
  thin?: boolean; // a sheet, not a solid: lit on both its sides
  paint?: (d: Dab, r: Rand) => boolean | void; // the last word on each point (false: leave it out)
};
type Part = { weight: number; look: Look; put: (d: Dab, u: number, v: number, r: Rand) => void };

const TAU = Math.PI * 2;
export const clamp = (x: number, lo = 0, hi = 1) => (x < lo ? lo : x > hi ? hi : x);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (lo: number, hi: number, x: number) => {
  const t = clamp((x - lo) / (hi - lo));
  return t * t * (3 - 2 * t);
};
const frac = (x: number) => x - Math.floor(x);

// Slow, seedless noise, −1 … 1 (values at whole numbers, eased between).
const lattice = (i: number, j: number, k: number) => {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1;
};
export function noise(x: number, y: number, z: number): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [a, b, c] = [x - i, y - j, z - k];
  const [u, v, w] = [a * a * (3 - 2 * a), b * b * (3 - 2 * b), c * c * (3 - 2 * c)];
  const row = (jj: number, kk: number) => {
    const p = lattice(i, jj, kk);
    return p + (lattice(i + 1, jj, kk) - p) * u;
  };
  const y0 = mix(row(j, k), row(j + 1, k), v);
  return y0 + (mix(row(j, k + 1), row(j + 1, k + 1), v) - y0) * w;
}

// Turned: round the vertical, then nodding, then leaning (radians).
export type Turn = [yaw: number, pitch: number, roll: number];
export function turned(p: V3, [yaw, pitch, roll]: Turn): V3 {
  let [x, y, z] = p;
  if (roll) [x, y] = [x * Math.cos(roll) - y * Math.sin(roll), x * Math.sin(roll) + y * Math.cos(roll)];
  if (pitch) [y, z] = [y * Math.cos(pitch) - z * Math.sin(pitch), y * Math.sin(pitch) + z * Math.cos(pitch)];
  if (yaw) [x, z] = [x * Math.cos(yaw) + z * Math.sin(yaw), z * Math.cos(yaw) - x * Math.sin(yaw)];
  return [x, y, z];
}
export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const between = (a: V3, b: V3, t: number): V3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const far = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// A smooth line through some places: n + 1 points along it.
export function through(places: V3[], n = 24): V3[] {
  if (places.length < 3) return Array.from({ length: n + 1 }, (_, i) => between(places[0], places[places.length - 1], i / n));
  const at = (i: number) => places[clamp(i, 0, places.length - 1)];
  return Array.from({ length: n + 1 }, (_, i) => {
    const s = (i / n) * (places.length - 1);
    const k = Math.min(places.length - 2, Math.floor(s));
    const t = s - k;
    const [a, b, c, d] = [at(k - 1), at(k), at(k + 1), at(k + 2)];
    return [0, 1, 2].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)) as V3;
  });
}

// A line's own frame at each of its points (carried along it, so a tube round it doesn't twist).
function framesOf(line: V3[]) {
  const n = line.length;
  const C = new Float32Array(n * 3);
  const A = new Float32Array(n * 3);
  const B = new Float32Array(n * 3);
  let side: V3 | null = null;
  for (let i = 0; i < n; i++) {
    const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(n - 1, i + 1)]];
    const l = far(a, b) || 1;
    const t: V3 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l];
    side ??= Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const k = side[0] * t[0] + side[1] * t[1] + side[2] * t[2];
    let s: V3 = [side[0] - t[0] * k, side[1] - t[1] * k, side[2] - t[2] * k];
    const m = Math.hypot(s[0], s[1], s[2]) || 1;
    s = [s[0] / m, s[1] / m, s[2] / m];
    side = s;
    C.set(line[i], i * 3);
    A.set(s, i * 3);
    B.set([t[1] * s[2] - t[2] * s[1], t[2] * s[0] - t[0] * s[2], t[0] * s[1] - t[1] * s[0]], i * 3);
  }
  return { C, A, B };
}

// Where a share t of the whole falls in a running total.
function find(run: Float32Array, t: number): number {
  let lo = 0;
  let hi = run.length - 1;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (run[m] <= t) lo = m + 1;
    else hi = m;
  }
  return lo;
}

export class Clay {
  readonly r: Rand;
  private loose: Part[] = [];
  private groups: { share: number; parts: Part[] }[] = [];
  private into: Part[] = this.loose;
  constructor(r: Rand) {
    this.r = r;
  }
  private put(weight: number, look: Look, put: Part["put"]) {
    if (weight > 0) this.into.push({ weight: weight * (look.dense ?? 1), look, put });
  }
  // Parts that together get this share of all the points, however small they are (nerves, wires, edges).
  group(share: number, work: () => void) {
    const parts: Part[] = [];
    const was = this.into;
    this.into = parts;
    work();
    this.into = was;
    if (parts.length) this.groups.push({ share, parts });
  }

  // Any surface: f says where (u, v), each 0 … 1, is (and, with a fourth number, what to tell the brush of the place).
  // weigh: more points where it's higher. It faces away from `from`; with none, as u and v turn (flip: the other way).
  sheet(f: (u: number, v: number) => V3 | [number, number, number, number], { grid = [48, 24], flip = false, from, weigh, ...look }: Look & { grid?: [number, number]; flip?: boolean; from?: V3; weigh?: (u: number, v: number) => number } = {}) {
    const [nu, nv] = grid;
    const w = nv + 1;
    const P = new Float32Array((nu + 1) * w * 3);
    const N = new Float32Array((nu + 1) * w * 3);
    const W = new Float32Array((nu + 1) * w);
    for (let i = 0; i <= nu; i++)
      for (let j = 0; j <= nv; j++) {
        const at = f(i / nu, j / nv);
        const k = i * w + j;
        P[k * 3] = at[0];
        P[k * 3 + 1] = at[1];
        P[k * 3 + 2] = at[2];
        W[k] = at[3] ?? 0;
      }
    // (the way it faces, from the places either side of each; at a pole, where they meet, its neighbour's)
    for (const pole of [false, true])
      for (let i = 0; i <= nu; i++)
        for (let j = 0; j <= nv; j++) {
          const k = (i * w + j) * 3;
          if (pole) {
            if (N[k] || N[k + 1] || N[k + 2]) continue;
            const from = ((i ? i - 1 : 1) * w + j) * 3;
            N.copyWithin(k, from, from + 3);
            continue;
          }
          const [a, b] = [(Math.max(0, i - 1) * w + j) * 3, (Math.min(nu, i + 1) * w + j) * 3];
          const [c, d] = [(i * w + Math.max(0, j - 1)) * 3, (i * w + Math.min(nv, j + 1)) * 3];
          const [p0, p1, p2] = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]];
          const [q0, q1, q2] = [P[d] - P[c], P[d + 1] - P[c + 1], P[d + 2] - P[c + 2]];
          const [x, y, z] = [p1 * q2 - p2 * q1, p2 * q0 - p0 * q2, p0 * q1 - p1 * q0];
          const len = Math.hypot(x, y, z);
          if (len < 1e-9) continue;
          const back = from ? x * (P[k] - from[0]) + y * (P[k + 1] - from[1]) + z * (P[k + 2] - from[2]) < 0 : flip;
          const l = back ? -len : len;
          N[k] = x / l;
          N[k + 1] = y / l;
          N[k + 2] = z / l;
        }
    const run = new Float32Array(nu * nv);
    let area = 0;
    for (let i = 0; i < nu; i++)
      for (let j = 0; j < nv; j++) {
        const [a, b, c, d] = [i * w + j, (i + 1) * w + j, i * w + j + 1, (i + 1) * w + j + 1].map((k) => k * 3);
        const tri = (x: number, y: number, z: number) => {
          const [ax, ay, az, bx, by, bz] = [P[y] - P[x], P[y + 1] - P[x + 1], P[y + 2] - P[x + 2], P[z] - P[x], P[z + 1] - P[x + 1], P[z + 2] - P[x + 2]];
          return Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) / 2;
        };
        area += (tri(a, b, c) + tri(b, d, c)) * (weigh ? Math.max(0, weigh((i + 0.5) / nu, (j + 0.5) / nv)) : 1);
        run[i * nv + j] = area;
      }
    if (!(area > 0)) return;
    this.put(area, look, (d, u, v) => {
      const t = u * area;
      const cell = find(run, t);
      const from = cell ? run[cell - 1] : 0;
      const a = clamp((t - from) / (run[cell] - from || 1));
      const i = Math.floor(cell / nv);
      const j = cell % nv;
      const [k0, k1, k2, k3] = [(i * w + j) * 3, ((i + 1) * w + j) * 3, (i * w + j + 1) * 3, ((i + 1) * w + j + 1) * 3];
      const [w0, w1, w2, w3] = [(1 - a) * (1 - v), a * (1 - v), (1 - a) * v, a * v];
      d.x = P[k0] * w0 + P[k1] * w1 + P[k2] * w2 + P[k3] * w3;
      d.y = P[k0 + 1] * w0 + P[k1 + 1] * w1 + P[k2 + 1] * w2 + P[k3 + 1] * w3;
      d.z = P[k0 + 2] * w0 + P[k1 + 2] * w1 + P[k2 + 2] * w2 + P[k3 + 2] * w3;
      d.nx = N[k0] * w0 + N[k1] * w1 + N[k2] * w2 + N[k3] * w3;
      d.ny = N[k0 + 1] * w0 + N[k1 + 1] * w1 + N[k2 + 1] * w2 + N[k3 + 1] * w3;
      d.nz = N[k0 + 2] * w0 + N[k1 + 2] * w1 + N[k2 + 2] * w2 + N[k3 + 2] * w3;
      d.u = (i + a) / nu;
      d.v = (j + v) / nv;
      d.w = W[k0 / 3] * w0 + W[k1 / 3] * w1 + W[k2 / 3] * w2 + W[k3 / 3] * w3;
    });
  }

  // An egg: a ball with three radii, turned.
  egg(c: V3, [a, b, e]: V3, { turn = [0, 0, 0], grid = [28, 36], ...look }: Look & { turn?: Turn; grid?: [number, number] } = {}) {
    this.sheet(
      (u, v) => {
        const [th, ph] = [Math.PI * u, TAU * v];
        return add(c, turned([a * Math.sin(th) * Math.cos(ph), b * Math.cos(th), e * Math.sin(th) * Math.sin(ph)], turn));
      },
      { grid, ...look, flip: true },
    );
  }

  // A shape turned on a lathe: [radius, height] going up its outside. ripple: the radius changed as it goes round.
  lathe(profile: [number, number][], { at = [0, 0, 0], turn = [0, 0, 0], around = 48, ripple, ...look }: Look & { at?: V3; turn?: Turn; around?: number; flip?: boolean; ripple?: (angle: number, t: number) => number } = {}) {
    const n = profile.length - 1;
    this.sheet(
      (u, v) => {
        const s = u * n;
        const k = Math.min(n - 1, Math.floor(s));
        const [p, q] = [profile[k], profile[k + 1]];
        const a = TAU * v;
        const r = Math.max(1e-5, mix(p[0], q[0], s - k)) * (ripple ? ripple(a, u) : 1);
        return add(at, turned([r * Math.cos(a), mix(p[1], q[1], s - k), r * Math.sin(a)], turn));
      },
      { grid: [Math.max(n, 8), around], ...look },
    );
  }

  // A flat disc (or a ring: from r0 out to r1), facing up until it's turned.
  disc(c: V3, r0: number, r1: number, { turn = [0, 0, 0], ...look }: Look & { turn?: Turn; flip?: boolean } = {}) {
    this.sheet(
      (u, v) => {
        const r = r0 + (r1 - r0) * u;
        return add(c, turned([r * Math.sin(TAU * v), 0, r * Math.cos(TAU * v)], turn));
      },
      { grid: [4, 40], thin: true, ...look },
    );
  }

  // A can: a cylinder with its ends on, by its middle.
  can(c: V3, radius: number, half: number, { turn = [0, 0, 0], ...look }: Look & { turn?: Turn } = {}) {
    this.lathe([[radius, -half], [radius, half]], { at: c, turn, around: 32, ...look });
    for (const s of [1, -1]) this.disc(add(c, turned([0, half * s, 0], turn)), 0, radius, { turn, ...look, thin: false, flip: s < 0 });
  }

  // A tube along a line.
  tube(line: V3[], radius: number | ((t: number) => number), look: Look = {}) {
    const n = line.length - 1;
    const { C, A, B } = framesOf(line);
    const R = Float32Array.from(line, (_, i) => (typeof radius === "number" ? radius : radius(i / n)));
    const run = new Float32Array(n);
    let area = 0;
    for (let i = 0; i < n; i++) run[i] = area += far(line[i], line[i + 1]) * (R[i] + R[i + 1]) * Math.PI;
    this.put(area, look, (d, u, v) => {
      const t = u * area;
      const i = find(run, t);
      const from = i ? run[i - 1] : 0;
      const a = clamp((t - from) / (run[i] - from || 1));
      const [cs, sn] = [Math.cos(TAU * v), Math.sin(TAU * v)];
      const r = R[i] + (R[i + 1] - R[i]) * a;
      const [p, q] = [i * 3, i * 3 + 3];
      const along = (X: Float32Array, k: number) => X[p + k] + (X[q + k] - X[p + k]) * a;
      d.nx = along(A, 0) * cs + along(B, 0) * sn;
      d.ny = along(A, 1) * cs + along(B, 1) * sn;
      d.nz = along(A, 2) * cs + along(B, 2) * sn;
      d.x = along(C, 0) + d.nx * r;
      d.y = along(C, 1) + d.ny * r;
      d.z = along(C, 2) + d.nz * r;
      d.u = (i + a) / n;
      d.v = v;
    });
  }

  // A fine line: points along it, lit from everywhere.
  wire(line: V3[], look: Look = {}) {
    const n = line.length - 1;
    const run = new Float32Array(n);
    let len = 0;
    for (let i = 0; i < n; i++) run[i] = len += far(line[i], line[i + 1]);
    this.put(len * 0.05, { fuzz: 0.003, ...look }, (d, u) => {
      const t = u * len;
      const i = find(run, t);
      const from = i ? run[i - 1] : 0;
      const a = clamp((t - from) / (run[i] - from || 1));
      const [p, q] = [line[i], line[i + 1]];
      d.x = mix(p[0], q[0], a);
      d.y = mix(p[1], q[1], a);
      d.z = mix(p[2], q[2], a);
      d.nx = d.ny = d.nz = 0;
      d.u = (i + a) / n;
      d.v = 0;
    });
  }

  // A string of beads: separate small clusters along a line, one every so often.
  string(line: V3[], { every = 0.03, bead = 0.004, ...look }: Look & { every?: number; bead?: number } = {}) {
    const n = line.length - 1;
    const run = new Float32Array(n + 1);
    for (let i = 0; i < n; i++) run[i + 1] = run[i] + far(line[i], line[i + 1]);
    const len = run[n];
    const beads = Math.max(2, Math.round(len / every));
    this.put(len * 0.05, { fuzz: bead, ...look }, (d, u) => {
      const s = (Math.min(beads - 1, Math.floor(u * beads)) + 0.5) / beads;
      const i = clamp(find(run, s * len) - 1, 0, n - 1);
      const a = clamp((s * len - run[i]) / (run[i + 1] - run[i] || 1));
      const [p, q] = [line[i], line[i + 1]];
      d.x = mix(p[0], q[0], a);
      d.y = mix(p[1], q[1], a);
      d.z = mix(p[2], q[2], a);
      d.nx = d.ny = d.nz = 0;
      d.u = s;
      d.v = 0;
    });
  }

  // A ball.
  ball([cx, cy, cz]: V3, radius: number, look: Look = {}) {
    this.put(4 * Math.PI * radius * radius, look, (d, u, v) => {
      const h = 1 - 2 * u;
      const s = Math.sqrt(Math.max(0, 1 - h * h));
      d.nx = s * Math.cos(TAU * v);
      d.ny = h;
      d.nz = s * Math.sin(TAU * v);
      d.x = cx + d.nx * radius;
      d.y = cy + d.ny * radius;
      d.z = cz + d.nz * radius;
      d.u = u;
      d.v = v;
    });
  }

  // A box, by its middle and half its sizes. edge: the share of its points that are on its twelve edges.
  box(c: V3, h: V3, { turn = [0, 0, 0], edge = 0.3, faces = [1, 1, 1], ...look }: Look & { turn?: Turn; edge?: number; faces?: V3 } = {}) {
    const X = turned([1, 0, 0], turn);
    const Y = turned([0, 1, 0], turn);
    const Z = turned([0, 0, 1], turn);
    const set = (d: Dab, x: number, y: number, z: number, nx: number, ny: number, nz: number) => {
      d.x = c[0] + X[0] * x + Y[0] * y + Z[0] * z;
      d.y = c[1] + X[1] * x + Y[1] * y + Z[1] * z;
      d.z = c[2] + X[2] * x + Y[2] * y + Z[2] * z;
      d.nx = X[0] * nx + Y[0] * ny + Z[0] * nz;
      d.ny = X[1] * nx + Y[1] * ny + Z[1] * nz;
      d.nz = X[2] * nx + Y[2] * ny + Z[2] * nz;
    };
    // (faces: how much each pair of faces counts, across, up and deep: 0 leaves a pair open)
    const [ax, ay, az] = [h[1] * h[2] * faces[0], h[0] * h[2] * faces[1], h[0] * h[1] * faces[2]];
    const area = ax + ay + az;
    if (edge < 1)
      this.put(8 * area * (1 - edge), look, (d, u, v, r) => {
        const side = u < 0.5 ? -1 : 1;
        const t = (u < 0.5 ? u : u - 0.5) * 2 * area;
        const w = 2 * r() - 1;
        const e = 2 * v - 1;
        if (t < ax) set(d, side * h[0], e * h[1], w * h[2], side, 0, 0);
        else if (t < ax + ay) set(d, e * h[0], side * h[1], w * h[2], 0, side, 0);
        else set(d, e * h[0], w * h[1], side * h[2], 0, 0, side);
        d.u = u;
        d.v = v;
      });
    const len = h[0] + h[1] + h[2];
    if (edge > 0)
      this.put(8 * area * edge, { ...look, fuzz: Math.min(look.fuzz ?? 0.004, 0.004), lum: (look.lum ?? 1) * 1.15 }, (d, u, v) => {
        const t = u * len;
        const [s, q] = [v < 0.5 ? -1 : 1, (v * 2) % 1 < 0.5 ? -1 : 1];
        const o = Math.SQRT1_2;
        if (t < h[0]) set(d, (2 * t) / h[0] * h[0] - h[0], s * h[1], q * h[2], 0, s * o, q * o);
        else if (t < h[0] + h[1]) set(d, s * h[0], 2 * (t - h[0]) - h[1], q * h[2], s * o, 0, q * o);
        else set(d, s * h[0], q * h[1], 2 * (t - h[0] - h[1]) - h[2], s * o, q * o, 0);
        d.u = u;
        d.v = v;
      });
  }

  // Points put wherever the shape says, with no surface: dust, stars, sand. weight: as an area is.
  mist(weight: number, put: (d: Dab, u: number, v: number, r: Rand) => void, look: Look = {}) {
    this.put(weight, look, (d, u, v, r) => {
      d.nx = d.ny = d.nz = 0;
      d.u = u;
      d.v = v;
      put(d, u, v, r);
    });
  }

  // Every part and how likely a point is to be on it.
  all(): { parts: Part[]; run: Float32Array } {
    const given = this.groups.reduce((s, g) => s + g.share, 0);
    const rest = this.loose.length ? Math.max(0, 1 - given) : 0;
    const scale = this.loose.length ? 1 : 1 / (given || 1);
    const parts: Part[] = [];
    const run: number[] = [];
    let sum = 0;
    for (const { share, parts: list } of [{ share: rest, parts: this.loose }, ...this.groups.map((g) => ({ ...g, share: g.share * scale }))]) {
      const total = list.reduce((s, p) => s + p.weight, 0);
      for (const p of list) {
        parts.push(p);
        run.push((sum += (share * p.weight) / (total || 1)));
      }
    }
    return { parts, run: Float32Array.from(run) };
  }
}

// ---- a cast: the points themselves, packed small for the graphics card (16 bytes a point) -------------------------
export const SPAN = 1.5; // the farthest from the middle a packed point can be, along each axis
export type Cast = {
  count: number;
  pos: Int16Array; // 4 a point: x, y, z over SPAN, and a random number of its own
  nor: Int8Array; // 4 a point: the way it faces, and how bright it is (over 2)
  look: Uint8Array; // 4 a point: hue (−1 … 1), white (0 … 1), size (0 … 4), another random number
};
export const emptyCast = (n: number): Cast => ({ count: 0, pos: new Int16Array(n * 4), nor: new Int8Array(n * 4), look: new Uint8Array(n * 4) });

const G = 0.6180339887498949; // steps that fill a line, and a square, evenly (the golden ratio, and its cousins in 2D)
const G1 = 0.7548776662466927;
const G2 = 0.5698402909980532;

// Draws points from the clay until there are n (it can be asked again for more: it goes on where it left off).
// centre: what is set in the middle. reach: how far out counts as 1. rest: how it's turned as it stands.
export type Stand = { centre: V3; reach: number; rest?: Turn };
export function caster(clay: Clay, seed: number, { centre, reach, rest = [0, 0, 0] }: Stand) {
  const { parts, run } = clay.all();
  const r = rng(seed ^ 0x2f6e2b1);
  const gauss = () => Math.sqrt(-2 * Math.log(Math.max(1e-9, r()))) * Math.cos(TAU * r());
  const made = new Uint32Array(parts.length);
  const offs = Float32Array.from({ length: parts.length * 2 }, r);
  const [X, Y, Z] = [turned([1, 0, 0], rest), turned([0, 1, 0], rest), turned([0, 0, 1], rest)];
  const d: Dab = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, hue: 0, white: 0, lum: 1, size: 1, u: 0, v: 0, w: 0, off: false };
  const scale = 32767 / (reach * SPAN);
  const pack = (v: number) => Math.round(clamp(v * scale, -32767, 32767));
  let step = 0;
  const top = run.length ? run[run.length - 1] : 0;
  return (out: Cast, n: number) => {
    if (!parts.length) return;
    let misses = 0;
    while (out.count < n && misses < 400_000) {
      const k = Math.min(parts.length - 1, find(run, frac(0.5 + step++ * G) * top));
      const { look, put } = parts[k];
      const m = made[k]++;
      const loosen = 0.7 / Math.sqrt(m + 1); // (a little off the even steps, so they never show as a lattice)
      d.w = 0;
      d.off = false;
      d.hue = (look.hue ?? 0) + gauss() * (look.spread ?? 0.16);
      d.white = look.white ?? 0;
      d.lum = look.lum ?? 1;
      d.size = look.size ?? 1;
      // (a part may say how its points look as it puts them: a mist does)
      put(d, frac(offs[k * 2] + m * G1 + (r() - 0.5) * loosen * 0.5), frac(offs[k * 2 + 1] + m * G2 + (r() - 0.5) * loosen), r);
      if (look.paint && look.paint(d, r) === false) {
        misses++;
        continue;
      }
      if (look.inside && r() < look.inside) {
        const into = r() * (look.deep ?? 0.2);
        d.x -= d.nx * into;
        d.y -= d.ny * into;
        d.z -= d.nz * into;
        d.nx = d.ny = d.nz = 0;
        d.lum *= 0.55;
      }
      const f = look.fuzz ?? 0.005;
      const o = out.count++ * 4;
      const [x, y, z] = [d.x + gauss() * f - centre[0], d.y + gauss() * f - centre[1], d.z + gauss() * f - centre[2]];
      out.pos[o] = pack(X[0] * x + Y[0] * y + Z[0] * z);
      out.pos[o + 1] = pack(X[1] * x + Y[1] * y + Z[1] * z);
      out.pos[o + 2] = pack(X[2] * x + Y[2] * y + Z[2] * z);
      out.pos[o + 3] = Math.round(r() * 32767);
      const l = Math.hypot(d.nx, d.ny, d.nz);
      const q = l > 1e-4 ? (look.thin ? 60 : d.off ? 108 : 127) / l : 0; // (its length says what it's on: a sheet's is half as long, and lit on both its sides; one a little short stands off a solid)
      out.nor[o] = Math.round((X[0] * d.nx + Y[0] * d.ny + Z[0] * d.nz) * q);
      out.nor[o + 1] = Math.round((X[1] * d.nx + Y[1] * d.ny + Z[1] * d.nz) * q);
      out.nor[o + 2] = Math.round((X[2] * d.nx + Y[2] * d.ny + Z[2] * d.nz) * q);
      out.nor[o + 3] = Math.round(clamp(d.lum, 0, 2) * 63.5);
      out.look[o] = Math.round(clamp(d.hue * 0.5 + 0.5) * 255);
      out.look[o + 1] = Math.round(clamp(d.white) * 255);
      out.look[o + 2] = Math.round(clamp(d.size / 4) * 255);
      out.look[o + 3] = Math.floor(r() * 256);
    }
  };
}

// A place of a sculpture's own, as it stands (the same turn and scale its points get).
export function stood(p: V3, { centre, reach, rest = [0, 0, 0] }: Stand): V3 {
  const q = turned([p[0] - centre[0], p[1] - centre[1], p[2] - centre[2]], rest);
  return [q[0] / reach, q[1] / reach, q[2] / reach];
}
