import { evaluate, parse } from "./expr";
import type { PreparedGraph } from "./range";
import type { Prepared3D, View } from "./three";
import type { GraphSpec } from "./types";

// Graphs made of points: the look of the locus map, where everything is drawn as thousands of small points.
// A curve becomes a dense trail with a little sideways jitter, a surface a cloud, data a set of dots, a vector
// field short streaks that follow the flow. The screen (components/GraphView.tsx, Graph3D.tsx) and the PDF
// (lib/graphs/pgf.ts) both draw the points worked out here, and the jitter is seeded by the graph's id, so a
// graph looks the same every time, everywhere.

export const isPoints = (g: Pick<GraphSpec, "style">) => g.style === "points";
// Points graphs in 3D turn slowly by themselves unless the author turned that off; line graphs only if turned on.
export const spins = (g: Pick<GraphSpec, "style" | "spin">) => (isPoints(g) ? g.spin !== false : g.spin === true);

export const TRAIL = 1500; // points along one curve on screen
export const CLOUD = 4000; // points in one surface on screen
export const PDF_CAP_2D = 1500; // the most points one graph puts in the PDF (2D, data dots not counted)
export const PDF_CAP_3D = 3000; // …and in 3D
export const ZS = 0.72; // a 3D box is a little shorter than it is wide (screen and PDF)

// ---------- seeded randomness ----------

function hash(s: string) {
  let h = 0x811c9dc5; // FNV-1a
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
// mulberry32: small, fast, and the same numbers on every machine.
export function rng(seed: string): () => number {
  let a = hash(seed);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const bell = (r: () => number) => (r() + r() + r() - 1.5) / 1.5; // −1 … 1, mostly near 0

// ---------- 2D ----------

// trail: a curve's points, in its color. fine: a fit line, evenly spaced and quiet. dots: data, one per value
// (with a faint halo on screen). stipple: a shaded area. streak: vector field points, faint at the tail.
export type Kind2D = "trail" | "fine" | "dots" | "stipple" | "streak";
export type Cloud2D = {
  part: number; // which of the prepared series (PreparedGraph.series) it draws
  kind: Kind2D;
  x: Float64Array; // graph units
  y: Float64Array;
  a: Float32Array; // how strong each point is, 0–1
  d: Float32Array; // a direction per point (dx, dy), for drifting into place
  j?: Int32Array; // dots and bars: which value each point belongs to (for per-point colors)
};

const ASPECT = 0.55; // jitter and spacing are worked out on a plot about this much taller than wide

// The plot as a sheet 1 wide and ASPECT tall (log axes by their log), and back.
function sheet(P: PreparedGraph) {
  const lx = (x: number) => (P.xLog ? Math.log10(x) : x);
  const ly = (y: number) => (P.yLog ? Math.log10(y) : y);
  const [x0, x1, y0, y1] = [lx(P.xMin), lx(P.xMax), ly(P.yMin), ly(P.yMax)];
  const K = P.equal ? (y1 - y0) / (x1 - x0) : ASPECT;
  return {
    K,
    u: (x: number) => (lx(x) - x0) / (x1 - x0),
    v: (y: number) => ((ly(y) - y0) / (y1 - y0)) * K,
    x: (u: number) => (P.xLog ? 10 ** (x0 + u * (x1 - x0)) : x0 + u * (x1 - x0)),
    y: (v: number) => (P.yLog ? 10 ** (y0 + (v / K) * (y1 - y0)) : y0 + (v / K) * (y1 - y0)),
    su: 1 / (x1 - x0), // one graph unit across, on the sheet (linear axes)
    sv: K / (y1 - y0),
    inside: (u: number, v: number) => u >= -1e-9 && u <= 1 + 1e-9 && v >= -1e-9 && v <= K + 1e-9,
  };
}
type Sheet = ReturnType<typeof sheet>;
type Pt = [number, number];

class Bag {
  x: number[] = [];
  y: number[] = [];
  a: number[] = [];
  d: number[] = [];
  j: number[] = [];
  constructor(private S: Sheet, private r: () => number) {}
  put(u: number, v: number, a: number, j = -1) {
    if (!this.S.inside(u, v)) return;
    const x = this.S.x(u);
    const y = this.S.y(v);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const turn = this.r() * Math.PI * 2;
    this.x.push(x);
    this.y.push(y);
    this.a.push(a);
    this.d.push(Math.cos(turn), Math.sin(turn));
    this.j.push(j);
  }
  cloud(part: number, kind: Kind2D, withJ = false): Cloud2D | null {
    if (!this.x.length) return null;
    return {
      part,
      kind,
      x: Float64Array.from(this.x),
      y: Float64Array.from(this.y),
      a: Float32Array.from(this.a),
      d: Float32Array.from(this.d),
      ...(withJ ? { j: Int32Array.from(this.j) } : {}),
    };
  }
}

// The pieces of a line on the sheet, with how long each step is.
function walk(lines: Pt[][]) {
  const steps: { ax: number; ay: number; bx: number; by: number; at: number; len: number }[] = [];
  let L = 0;
  for (const line of lines) {
    for (let k = 1; k < line.length; k++) {
      const [ax, ay] = line[k - 1];
      const [bx, by] = line[k];
      const len = Math.hypot(bx - ax, by - ay);
      if (!(len > 0) || !Number.isFinite(len)) continue;
      steps.push({ ax, ay, bx, by, at: L, len });
      L += len;
    }
  }
  return { steps, L };
}

// n points spread along the line (one in each of n equal stretches, at a random place in it), each nudged
// sideways by up to `jitter`. Set even, and they're evenly spaced with no nudge (a fine dotted line).
function along(bag: Bag, r: () => number, lines: Pt[][], n: number, jitter: number, strength: [number, number], even = false, j = -1) {
  const { steps, L } = walk(lines);
  if (!steps.length || n < 1) return;
  let k = 0;
  for (let i = 0; i < n; i++) {
    const t = ((i + (even ? 0.5 : r())) / n) * L; // grows with i, so k only moves forward
    while (k < steps.length - 1 && steps[k + 1].at <= t) k++;
    const s = steps[k];
    const f = Math.min(1, Math.max(0, (t - s.at) / s.len));
    const off = even ? 0 : bell(r) * jitter;
    const nx = -(s.by - s.ay) / s.len;
    const ny = (s.bx - s.ax) / s.len;
    bag.put(s.ax + (s.bx - s.ax) * f + nx * off, s.ay + (s.by - s.ay) * f + ny * off, strength[0] + (strength[1] - strength[0]) * (even ? 1 : r()), j);
  }
}

// Points scattered inside a shape (a shaded area, a bar), as many as its size calls for.
const DENSITY = 4500; // points per unit of sheet area (a whole plot is about 2,500)
function inside(bag: Bag, r: () => number, poly: Pt[], density: number, cap: number, strength: [number, number], j = -1) {
  if (poly.length < 3) return;
  let area = 0;
  let [u0, v0, u1, v1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let k = 0; k < poly.length; k++) {
    const [a, b] = poly[k];
    const [c, d] = poly[(k + 1) % poly.length];
    area += a * d - c * b;
    u0 = Math.min(u0, a);
    u1 = Math.max(u1, a);
    v0 = Math.min(v0, b);
    v1 = Math.max(v1, b);
  }
  const n = Math.min(cap, Math.round((Math.abs(area) / 2) * density));
  const has = (u: number, v: number) => {
    let inn = false;
    for (let k = 0, m = poly.length - 1; k < poly.length; m = k++) {
      const [a, b] = poly[k];
      const [c, d] = poly[m];
      if (b > v !== d > v && u < ((c - a) * (v - b)) / (d - b) + a) inn = !inn;
    }
    return inn;
  };
  for (let got = 0, tries = 0; got < n && tries < n * 6; tries++) {
    const u = u0 + (u1 - u0) * r();
    const v = v0 + (v1 - v0) * r();
    if (!has(u, v)) continue;
    bag.put(u, v, strength[0] + (strength[1] - strength[0]) * r(), j);
    got++;
  }
}

// How many points a line gets: about `per` for one as long as the plot is wide, never more.
const howMany = (lines: Pt[][], per: number) => Math.min(per, Math.ceil(per * walk(lines).L));

export function points2D(P: PreparedGraph, seed: string, per = TRAIL): Cloud2D[] {
  const S = sheet(P);
  const out: Cloud2D[] = [];
  const onSheet = (pts: [number, number][]) => pts.map(([x, y]): Pt => [S.u(x), S.v(y)]).filter(([u, v]) => Number.isFinite(u) && Number.isFinite(v));
  const base = S.v(Math.min(Math.max(P.yLog ? P.yMin : 0, P.yMin), P.yMax)); // fills reach down to y = 0 (or the nearest edge)
  const under = (line: Pt[]): Pt[] => (line.length ? [[line[0][0], base], ...line, [line[line.length - 1][0], base]] : []);
  const jitter = 0.0055 * (per / TRAIL) ** -0.25; // fewer points (small previews): a touch more spread
  const spacing = 0.006; // a fine dotted line: one point every this far

  P.series.forEach((p, part) => {
    const s = p.s;
    const r = rng(`${seed}:${part}`);
    const keep = (bag: Bag, kind: Kind2D, withJ = false) => {
      const c = bag.cloud(part, kind, withJ);
      if (c) out.push(c);
    };
    const fresh = () => new Bag(S, r);
    // A line's points: a jittered trail, or for a dashed or dotted line (an envelope, a guide) a quieter,
    // evenly spaced row, so it reads as secondary.
    const trace = (bag: Bag, lines: Pt[][]) => {
      if (s.dash === "dashed" || s.dash === "dotted") along(bag, r, lines, Math.ceil(walk(lines).L / (s.dash === "dashed" ? 0.009 : 0.006)), 0, [0.7, 0.7], true);
      else along(bag, r, lines, howMany(lines, per), jitter, [0.45, 1]);
    };

    if (s.kind === "function") {
      const lines = p.segments.map(onSheet);
      const bag = fresh();
      if (s.fit) {
        along(bag, r, lines, Math.ceil(walk(lines).L / spacing), 0, [0.9, 0.9], true);
        return keep(bag, "fine");
      }
      trace(bag, lines);
      keep(bag, "trail");
      if (s.fill === true && !p.breaks && !P.yLog) {
        const area = fresh();
        for (const line of lines) inside(area, r, under(line), DENSITY * 0.6, per, [0.25, 0.55]);
        keep(area, "stipple");
      }
      return;
    }

    if (s.style === "bar") {
      // A bar: points scattered through its body, and a close row along its top (its value).
      const xs = [...new Set(p.points.map((q) => S.u(q[0])))].sort((a, b) => a - b);
      const gap = xs.length > 1 ? Math.min(...xs.slice(1).map((u, i) => u - xs[i])) : 0.25;
      const half = s.barWidth ? (s.barWidth * S.su) / 2 : Math.max(0.002, Math.min(0.083, gap * 0.6)) / 2;
      const body = fresh();
      const top = fresh();
      p.points.forEach(([x, y], j) => {
        const u = S.u(x);
        const v = S.v(y);
        const inset = half > 0.008 ? 0.0015 : 0;
        const [a, b] = [u - half + inset, u + half - inset];
        inside(body, r, [[a, base], [b, base], [b, v], [a, v]], DENSITY * 1.4, 1200, [0.2, 0.55], j);
        if (y !== 0) along(top, r, [[[a, v], [b, v]]], Math.max(2, Math.round((b - a) / 0.003)), 0, [1, 1], true, j);
      });
      keep(body, "stipple", true);
      keep(top, "trail", true);
      return;
    }

    if (s.flow && s.vectors) {
      // A vector field: from the tail of each arrow, a short run of points that follows the flow, faint
      // at the tail and strong at the head (no arrowheads).
      let f: ReturnType<typeof parse>, g: ReturnType<typeof parse>;
      try {
        f = parse(s.flow.fx, ["x"], ["y"]);
        g = parse(s.flow.fy, ["x"], ["y"]);
      } catch {
        return;
      }
      const bag = fresh();
      for (const [x, y, dx, dy] of s.vectors) {
        const len = Math.hypot(dx * S.su, dy * S.sv);
        if (!(len > 0.002)) continue;
        const m = Math.max(3, Math.min(12, Math.round(len / 0.0075))); // spaced so each point reads as a point
        const h = len / (m - 1);
        let [u, v] = [S.u(x) + bell(r) * len * 0.35, S.v(y) + bell(r) * len * 0.35]; // off the grid a little, so the field doesn't look ruled
        const dir = (uu: number, vv: number): Pt | null => {
          const xx = S.x(uu);
          const yy = S.y(vv);
          const a = evaluate(f, xx, yy) * S.su;
          const b = evaluate(g, xx, yy) * S.sv;
          const l = Math.hypot(a, b);
          return l > 0 && Number.isFinite(l) ? [a / l, b / l] : null;
        };
        for (let k = 0; k < m; k++) {
          const t = k / (m - 1);
          bag.put(u + bell(r) * 0.0012, v + bell(r) * 0.0012, 0.1 + 0.9 * t ** 1.5);
          const d1 = dir(u, v); // a midpoint step (RK2), so the streak bends with the flow
          if (!d1) break;
          const d2 = dir(u + (d1[0] * h) / 2, v + (d1[1] * h) / 2) ?? d1;
          u += d2[0] * h;
          v += d2[1] * h;
        }
      }
      return keep(bag, "streak");
    }

    const line = onSheet(p.points);
    if (s.noLine) {
      // shading under a curve (a distribution's area): a soft field of points
      if (!P.yLog) {
        const bag = fresh();
        inside(bag, r, under(line), DENSITY, per * 2, [0.25, 0.6]);
        keep(bag, "stipple");
      }
      return;
    }
    if (s.fill === true && !(P.yLog && !s.closed)) {
      const bag = fresh();
      inside(bag, r, s.closed ? line : under(line), DENSITY * 0.8, per, [0.2, 0.5]);
      keep(bag, "stipple");
    }
    if (s.style === "line" && !s.noLine) {
      const bag = fresh();
      trace(bag, [line]);
      keep(bag, "trail");
    }
    if ((s.marker ?? "circle") !== "none" && s.style !== "line") {
      const bag = fresh();
      p.points.forEach(([x, y], j) => bag.put(S.u(x), S.v(y), 1, j));
      keep(bag, "dots", true);
    } else if ((s.marker ?? "circle") !== "none" && s.style === "line" && p.points.length <= 60) {
      const bag = fresh(); // a line through a few measured values: the values still show as dots
      p.points.forEach(([x, y], j) => bag.put(S.u(x), S.v(y), 1, j));
      keep(bag, "dots", true);
    }
  });
  return out;
}

// ---------- 3D ----------

export type Cloud3D = {
  part: number; // index into [...P.surfaces, ...P.curves]
  x: Float64Array; // graph units
  y: Float64Array;
  z: Float64Array;
  a: Float32Array;
  d: Float32Array; // a direction per point (dx, dy, dz), for drifting into place
};

export function points3D(P: Prepared3D, seed: string, per = CLOUD): Cloud3D[] {
  const out: Cloud3D[] = [];
  const [x0, x1] = P.x;
  const [y0, y1] = P.y;
  const [z0, z1] = P.z;
  const inZ = (z: number) => Number.isFinite(z) && z >= z0 - 1e-9 && z <= z1 + 1e-9;
  const make = (part: number, r: () => number) => {
    const b = { x: [] as number[], y: [] as number[], z: [] as number[], a: [] as number[], d: [] as number[] };
    return {
      put(x: number, y: number, z: number, a: number) {
        b.x.push(x);
        b.y.push(y);
        b.z.push(z);
        b.a.push(a);
        const th = r() * Math.PI * 2;
        const ph = Math.acos(2 * r() - 1);
        b.d.push(Math.sin(ph) * Math.cos(th), Math.sin(ph) * Math.sin(th), Math.cos(ph));
      },
      done() {
        if (b.x.length) out.push({ part, x: Float64Array.from(b.x), y: Float64Array.from(b.y), z: Float64Array.from(b.z), a: Float32Array.from(b.a), d: Float32Array.from(b.d) });
      },
    };
  };

  P.surfaces.forEach(({ s }, part) => {
    let f: ReturnType<typeof parse>;
    try {
      f = parse(s.expr, ["x"], ["y"]);
    } catch {
      return;
    }
    const r = rng(`${seed}:s${part}`);
    const bag = make(part, r);
    if ((s.look ?? "height") === "wire") {
      // a wire surface: its mesh lines, each a row of points
      const lines = 18;
      const each = Math.round(per / (2 * (lines + 1)));
      for (let k = 0; k <= lines; k++) {
        for (let i = 0; i < each; i++) {
          const t = (i + r()) / each;
          const fixed = k / lines;
          for (const [x, y] of [
            [x0 + (x1 - x0) * t, y0 + (y1 - y0) * fixed],
            [x0 + (x1 - x0) * fixed, y0 + (y1 - y0) * t],
          ]) {
            const z = evaluate(f, x, y);
            if (inZ(z)) bag.put(x, y, z, 0.55 + 0.45 * r());
          }
        }
      }
    } else {
      // a cloud: one point at a random place in each square of a fine grid, so it's even without looking ruled
      const m = Math.max(8, Math.round(Math.sqrt(per)));
      for (let j = 0; j < m; j++) {
        for (let i = 0; i < m; i++) {
          const x = x0 + ((x1 - x0) * (i + r())) / m;
          const y = y0 + ((y1 - y0) * (j + r())) / m;
          const z = evaluate(f, x, y);
          if (inZ(z)) bag.put(x, y, z, 0.5 + 0.5 * r());
        }
      }
    }
    bag.done();
  });

  P.curves.forEach(({ pts }, k) => {
    const part = P.surfaces.length + k;
    const r = rng(`${seed}:c${k}`);
    const bag = make(part, r);
    // along the curve, measured in the box (so a long stretch in z counts as much as one in x)
    const nx = (x: number) => (x - x0) / (x1 - x0);
    const ny = (y: number) => (y - y0) / (y1 - y0);
    const nz = (z: number) => ((z - z0) / (z1 - z0)) * ZS;
    const steps: { at: number; len: number; i: number }[] = [];
    let L = 0;
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]];
      if (!inZ(a[2]) || !inZ(b[2])) continue;
      const len = Math.hypot(nx(b[0]) - nx(a[0]), ny(b[1]) - ny(a[1]), nz(b[2]) - nz(a[2]));
      if (!(len > 0)) continue;
      steps.push({ at: L, len, i });
      L += len;
    }
    const n = Math.min(TRAIL, Math.ceil(TRAIL * L));
    let s = 0;
    const jit = 0.006;
    for (let q = 0; q < n && steps.length; q++) {
      const t = ((q + r()) / n) * L;
      while (s < steps.length - 1 && steps[s + 1].at <= t) s++;
      const st = steps[s];
      const f = Math.min(1, Math.max(0, (t - st.at) / st.len));
      const [a, b] = [pts[st.i - 1], pts[st.i]];
      bag.put(
        a[0] + (b[0] - a[0]) * f + bell(r) * jit * (x1 - x0),
        a[1] + (b[1] - a[1]) * f + bell(r) * jit * (y1 - y0),
        Math.min(z1, Math.max(z0, a[2] + (b[2] - a[2]) * f + bell(r) * jit * (z1 - z0))),
        0.5 + 0.5 * r(),
      );
    }
    bag.done();
  });
  return out;
}

// The 3D box: graph units → box coordinates (x, y −1 … 1, z −ZS … ZS), and how near the viewer a box point is
// for a given view (the same projection pgfplots uses for view={az}{el}). Larger is nearer; about −1.7 … 1.7.
export function boxOf(P: Prepared3D) {
  return {
    X: (x: number) => (2 * (x - P.x[0])) / (P.x[1] - P.x[0]) - 1,
    Y: (y: number) => (2 * (y - P.y[0])) / (P.y[1] - P.y[0]) - 1,
    Z: (z: number) => ((2 * (Math.min(P.z[1], Math.max(P.z[0], z)) - P.z[0])) / (P.z[1] - P.z[0]) - 1) * ZS,
  };
}
export function nearness(view: View) {
  const a = (view.az * Math.PI) / 180;
  const e = (view.el * Math.PI) / 180;
  const [sa, ca, se, ce] = [Math.sin(a), Math.cos(a), Math.sin(e), Math.cos(e)];
  return (X: number, Y: number, Z: number) => X * sa * ce - Y * ca * ce + Z * se;
}

// Which points to keep so a graph stays under a cap: evenly through each cloud, the same points as on screen,
// just fewer (keep(i) for the i-th point of a cloud).
export function thin<T extends { x: Float64Array }>(clouds: T[], cap: number, counts: (c: T) => boolean = () => true): (i: number) => boolean {
  const total = clouds.reduce((n, c) => n + (counts(c) ? c.x.length : 0), 0);
  const f = Math.min(1, cap / Math.max(1, total));
  return f >= 1 ? () => true : (i) => Math.floor((i + 1) * f) > Math.floor(i * f);
}
