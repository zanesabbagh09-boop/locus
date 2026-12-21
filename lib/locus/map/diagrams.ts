// Each topic drawn as its field's classic diagram, built from its own concepts and links, in points: a few hundred
// to a few thousand small ones, lines as rows of fine points (1px), a faint dust round it. All of it in a topic's
// own space, about 1 across; lib/locus/map/build.ts sets it in the map.
//
//   bell         psychology, statistics: a bell curve; the heaviest concepts near the peak, the rest down its sides
//   factor       psychometrics: 2–3 factor axes from the origin; each concept a loading point, near the axis it loads on
//   field-lines  physics: the strongest concepts as charges (+ and − in turn), the lines of their field between them
//   network      computer science: the concepts as nodes and their real links as edges
//   equilibrium  economics: a supply and a demand curve crossing at the equilibrium; concepts along them
//   helix        biology (genes): a double helix, the concepts on its rungs
//   tree         biology (otherwise): a branching tree, the concepts at its forks and tips
//   argument     philosophy: an argument tree, the main concept at the root, what it's linked to as its branches
//   plot         mathematics: one of their own display equations, plotted: a curve y = f(x) or a surface z = f(x, y)
//   lattice      mathematics with nothing plottable: a lattice
//   cluster      other: a dense round cluster
import { evaluate } from "../../graphs/expr.ts";
import type { Diagram } from "./classify.ts";
import type { Plot } from "./equation.ts";

export type P3 = [number, number, number];
export type Pt = { at: P3; size: number; alpha: number; tone: number; drift: number }; // tone: 0 the field's color … 1 white; drift: how far it sways
export type Drawing = { pts: Pt[]; anchors: P3[] }; // anchors: where each concept (in the order given) sits
export type Ingredients = { weights: number[]; links: { a: number; b: number; w: number }[]; budget: number; random: () => number; plot: Plot | null };

const TAU = Math.PI * 2;

function kit(random: () => number) {
  const pts: Pt[] = [];
  const gauss = () => Math.sqrt(-2 * Math.log(Math.max(1e-9, random()))) * Math.cos(TAU * random());
  const dot = (at: P3, size = 1, alpha = 0.55, tone = 0, drift = 0.004) => pts.push({ at, size, alpha, tone, drift });
  // a line: a row of fine points (it reads as a 1px line), a little uneven, as if drawn
  const line = (a: P3, b: P3, every = 0.012, alpha = 0.3) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const n = Math.max(2, Math.min(400, Math.round(len / every)));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      dot([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], 0.55 + 0.25 * random(), alpha * (0.75 + 0.5 * random()), 0.1, 0);
    }
  };
  const path = (ps: P3[], alpha = 0.3, every = 0.012) => {
    for (let i = 1; i < ps.length; i++) line(ps[i - 1], ps[i], every, alpha);
  };
  // a concept: a bright point, a soft glow on it, a little fuzz round it (as Discover draws a paper)
  const node = (at: P3, w: number) => {
    dot(at, 2.2 + 2.6 * w, 1, 0.35, 0);
    for (let k = 1; k <= 2; k++) dot(at, (3.5 + 2 * w) * (1 + k * 0.7), 0.1, 0.2, 0);
    for (let k = 0; k < 4 + Math.round(6 * w); k++) dot([at[0] + gauss() * 0.03, at[1] + gauss() * 0.03, at[2] + gauss() * 0.03], 0.6 + 0.6 * random(), 0.35 + 0.3 * random(), 0.1, 0.004);
  };
  const scatter = (at: P3, spread: number, alpha = 0.4) => dot([at[0] + gauss() * spread, at[1] + gauss() * spread, at[2] + gauss() * spread], 0.6 + 0.8 * random() * random(), alpha * (0.5 + random()), 0, 0.006);
  return { pts, gauss, dot, line, path, node, scatter };
}

// Concepts, heaviest first, spread so the first is at the middle: 0, +1, −1, +2, −2…
const fromMiddle = (k: number) => (k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2));

export function draw(kind: Diagram, ing: Ingredients): Drawing {
  const { weights, random } = ing;
  const K = weights.length;
  const g = kit(random);
  const anchors: P3[] = new Array(K);
  const n = ing.budget;
  const z = () => g.gauss() * 0.06;

  if (kind === "bell") {
    const sd = 0.42;
    const f = (x: number) => -0.55 + 1.15 * Math.exp(-(x * x) / (2 * sd * sd));
    const xs: P3[] = [];
    for (let i = 0; i <= 160; i++) {
      const x = -1.35 + (2.7 * i) / 160;
      xs.push([x, f(x), 0]);
    }
    g.path(xs, 0.6, 0.008);
    g.line([-1.4, -0.56, 0], [1.4, -0.56, 0], 0.012, 0.3);
    for (const s of [-1, 1]) g.line([s * sd, -0.56, 0], [s * sd, f(s * sd), 0], 0.02, 0.18);
    // under it, the mass of points (as many as fit, densest where the curve is highest)
    for (let i = 0; i < n * 0.6; i++) {
      const x = g.gauss() * sd;
      if (Math.abs(x) > 1.35) continue;
      const y = -0.55 + random() * (f(x) + 0.55);
      g.dot([x, y, z() * 2], 0.6 + 0.7 * random() * random(), 0.32 + 0.3 * random(), 0, 0.005);
    }
    for (let k = 0; k < K; k++) {
      const x = (fromMiddle(k) / Math.max(1, K / 2)) * 1.15 * Math.sqrt(Math.min(1, (k + 1) / K)) * 1.05;
      const y = -0.55 + (0.25 + 0.6 * random()) * (f(x) + 0.55);
      anchors[k] = [x, y, z()];
      g.node(anchors[k], weights[k]);
    }
  } else if (kind === "factor") {
    // the axes: the strongest concepts that aren't tied closely to each other (2, or 3 with enough concepts)
    const tie = (a: number, b: number) => ing.links.reduce((s, l) => s + ((l.a === a && l.b === b) || (l.a === b && l.b === a) ? l.w : 0), 0);
    const axes: number[] = [0];
    for (let k = 1; k < K && axes.length < (K >= 9 ? 3 : 2); k++) if (axes.every((a) => tie(a, k) < 6)) axes.push(k);
    if (axes.length < 2 && K > 1) axes.push(1);
    const dirs: P3[] = [
      [1, 0.12, 0.05],
      [0.1, 1, -0.08],
      [-0.25, -0.15, 1],
    ].slice(0, Math.max(2, axes.length)) as P3[];
    const len = 1.25;
    const origin: P3 = [-0.6, -0.55, -0.2];
    const along = (d: P3, t: number): P3 => [origin[0] + d[0] * t, origin[1] + d[1] * t, origin[2] + d[2] * t];
    dirs.forEach((d) => {
      g.line(origin, along(d, len * 1.08), 0.008, 0.6);
      for (let t = 0.25; t < 1.1; t += 0.25) g.line(along(d, len * t), [along(d, len * t)[0] - d[1] * 0.04, along(d, len * t)[1] + d[0] * 0.04, along(d, len * t)[2]], 0.01, 0.35);
    });
    // loadings: on the axis it's tied to most (its own, for an axis concept), a little off the others
    const loads = (k: number) =>
      dirs.map((_, j) => {
        const a = axes[j];
        if (a === undefined) return 0;
        if (k === a) return 1;
        return tie(k, a);
      });
    for (let k = 0; k < K; k++) {
      const l = loads(k);
      const most = Math.max(...l, 1e-9);
      const main = l.indexOf(most);
      const strength = axes.includes(k) ? 1 : 0.45 + 0.45 * Math.min(1, weights[k] + most / 12);
      const at: P3 = [...origin];
      dirs.forEach((d, j) => {
        const v = j === main ? strength : (0.18 * (l[j] || 0)) / Math.max(1, most);
        at[0] += d[0] * v * len;
        at[1] += d[1] * v * len;
        at[2] += d[2] * v * len;
      });
      anchors[k] = [at[0] + g.gauss() * 0.04, at[1] + g.gauss() * 0.04, at[2] + g.gauss() * 0.04];
      g.node(anchors[k], weights[k]);
    }
    // the items: loading points clustered along each axis, thinning toward the origin
    for (let i = 0; i < n * 0.55; i++) {
      const j = Math.floor(random() * dirs.length);
      const t = 0.35 + 0.65 * Math.sqrt(random());
      const p = along(dirs[j], len * t);
      const off = 0.05 + 0.1 * (1 - t);
      g.dot([p[0] + g.gauss() * off, p[1] + g.gauss() * off, p[2] + g.gauss() * off], 0.6 + 0.6 * random() * random(), 0.3 + 0.3 * random(), 0, 0.005);
    }
  } else if (kind === "field-lines") {
    const Q = Math.max(2, Math.min(5, Math.ceil(K / 4) + 1, K));
    const charges = Array.from({ length: Q }, (_, i) => {
      const a = (TAU * i) / Q + 0.4;
      const r = Q === 2 ? 0.62 : 0.72;
      return { at: [Math.cos(a) * r, Math.sin(a) * r * 0.8, g.gauss() * 0.15] as P3, q: (i % 2 ? -1 : 1) * (0.6 + 0.8 * (weights[i] ?? 0.5)) };
    });
    const E = (p: P3): P3 => {
      const e: P3 = [0, 0, 0];
      for (const c of charges) {
        const d: P3 = [p[0] - c.at[0], p[1] - c.at[1], p[2] - c.at[2]];
        const r2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] + 1e-4;
        const k = c.q / (r2 * Math.sqrt(r2));
        e[0] += d[0] * k;
        e[1] += d[1] * k;
        e[2] += d[2] * k;
      }
      return e;
    };
    const lines = Math.max(10, Math.round(n / 70));
    const pos = charges.filter((c) => c.q > 0);
    let spent = 0;
    for (let li = 0; li < lines && spent < n * 0.7; li++) {
      const c = pos[li % pos.length];
      // directions round the charge (a Fibonacci sphere, flattened a little toward the page)
      const m = li / lines;
      const phi = Math.acos(1 - 2 * ((li * 0.618) % 1));
      const th = TAU * m * 3.1;
      let p: P3 = [c.at[0] + 0.05 * Math.sin(phi) * Math.cos(th), c.at[1] + 0.05 * Math.sin(phi) * Math.sin(th), c.at[2] + 0.03 * Math.cos(phi)];
      for (let s = 0; s < 260; s++) {
        const e = E(p);
        const mag = Math.hypot(e[0], e[1], e[2]) || 1;
        p = [p[0] + (e[0] / mag) * 0.016, p[1] + (e[1] / mag) * 0.016, p[2] + (e[2] / mag) * 0.016];
        if (Math.hypot(p[0], p[1], p[2]) > 1.6 || charges.some((q) => q.q < 0 && Math.hypot(p[0] - q.at[0], p[1] - q.at[1], p[2] - q.at[2]) < 0.04)) break;
        if (s % 2 === 0) {
          g.dot([...p], 0.55 + 0.3 * random(), 0.42, 0.05, 0.003);
          spent++;
        }
      }
    }
    for (let k = 0; k < K; k++) {
      if (k < Q) anchors[k] = charges[k].at;
      else {
        const a = TAU * random();
        const r = 0.25 + 0.95 * random();
        anchors[k] = [Math.cos(a) * r, Math.sin(a) * r * 0.8, g.gauss() * 0.2];
      }
      g.node(anchors[k], k < Q ? 0.6 + 0.4 * weights[k] : weights[k] * 0.7);
    }
    // a charge's own sign, in fine points: + across, − flat
    charges.forEach((c) => {
      g.line([c.at[0] - 0.07, c.at[1] - 0.12, c.at[2]], [c.at[0] + 0.07, c.at[1] - 0.12, c.at[2]], 0.012, 0.5);
      if (c.q > 0) g.line([c.at[0], c.at[1] - 0.19, c.at[2]], [c.at[0], c.at[1] - 0.05, c.at[2]], 0.012, 0.5);
    });
  } else if (kind === "network") {
    const p = layoutGraph(K, ing.links, random);
    for (let k = 0; k < K; k++) anchors[k] = p[k];
    for (const l of ing.links) if (l.a < K && l.b < K) g.line(p[l.a], p[l.b], 0.014, Math.min(0.5, 0.15 + l.w / 20));
    for (let k = 0; k < K; k++) g.node(p[k], weights[k]);
    for (let i = 0; i < n * 0.35; i++) g.scatter(p[Math.floor(random() * K)], 0.06, 0.3);
  } else if (kind === "equilibrium") {
    const D = (t: number) => 0.85 - 1.85 * t + 0.55 * t * t;
    const S = (t: number) => -0.8 + 1.25 * t + 0.45 * t * t;
    const X = (t: number) => -1.2 + 2.4 * t;
    const curve = (f: (t: number) => number) => Array.from({ length: 121 }, (_, i) => [X(i / 120), f(i / 120), 0] as P3);
    g.path(curve(D), 0.6, 0.008);
    g.path(curve(S), 0.6, 0.008);
    g.line([-1.25, -0.95, 0], [1.3, -0.95, 0], 0.012, 0.35);
    g.line([-1.25, -0.95, 0], [-1.25, 1.0, 0], 0.012, 0.35);
    let te = 0.5;
    for (let i = 0; i < 40; i++) te = Math.min(1, Math.max(0, te - (D(te) - S(te)) / (0.2 * te - 3.1)));
    const eq: P3 = [X(te), D(te), 0];
    g.line([eq[0], -0.95, 0], eq, 0.025, 0.25);
    g.line([-1.25, eq[1], 0], eq, 0.025, 0.25);
    for (let k = 0; k < K; k++) {
      if (k === 0) anchors[k] = eq;
      else {
        const t = Math.min(1, Math.max(0, te + (fromMiddle(k) / Math.max(1, K / 2)) * 0.5));
        anchors[k] = [X(t), (k % 2 ? D : S)(t), z()];
      }
      g.node(anchors[k], weights[k]);
    }
    for (let i = 0; i < n * 0.3; i++) {
      const t = random();
      g.scatter([X(t), (random() < 0.5 ? D : S)(t), 0], 0.035, 0.3);
    }
  } else if (kind === "helix") {
    const turns = 2.2;
    const r = 0.42;
    const h = 2.3;
    const at = (th: number, side: number): P3 => [r * Math.cos(th + side * Math.PI), -h / 2 + (h * th) / (TAU * turns), r * Math.sin(th + side * Math.PI)];
    for (let i = 0; i <= 600; i++) {
      const th = (TAU * turns * i) / 600;
      for (const side of [0, 1]) g.dot(at(th, side), 0.8 + 0.4 * random(), 0.55, 0.05, 0.003);
    }
    const rungs = Math.max(K, 18);
    for (let i = 0; i < rungs; i++) {
      const th = (TAU * turns * (i + 0.5)) / rungs;
      g.line(at(th, 0), at(th, 1), 0.02, 0.25);
    }
    for (let k = 0; k < K; k++) {
      const i = Math.round((rungs - 1) / 2 + (fromMiddle(k) * (rungs - 1)) / Math.max(2, K));
      const th = (TAU * turns * (Math.min(rungs - 1, Math.max(0, i)) + 0.5)) / rungs;
      const [a, b] = [at(th, 0), at(th, 1)];
      const u = 0.3 + 0.4 * random();
      anchors[k] = [a[0] + (b[0] - a[0]) * u, a[1], a[2] + (b[2] - a[2]) * u];
      g.node(anchors[k], weights[k]);
    }
    for (let i = 0; i < n * 0.3; i++) g.scatter(at(TAU * turns * random(), random() < 0.5 ? 0 : 1), 0.04, 0.3);
  } else if (kind === "tree" || kind === "argument") {
    // the root at the bottom (a tree) or the top (an argument); its branches the concepts linked to it, strongest first
    const down = kind === "argument" ? -1 : 1;
    const children = spanning(K, ing.links);
    const depthOf = new Array(K).fill(0);
    const order: number[] = [0];
    for (let i = 0; i < order.length; i++)
      for (const c of children[order[i]]) {
        depthOf[c] = depthOf[order[i]] + 1;
        order.push(c);
      }
    const deepest = Math.max(1, ...depthOf);
    const leaves = (k: number): number => (children[k].length ? children[k].reduce((s, c) => s + leaves(c), 0) : 1);
    const place = (k: number, x0: number, x1: number) => {
      anchors[k] = [(x0 + x1) / 2, down * (-0.95 + (1.9 * depthOf[k]) / deepest), z() * 2];
      let x = x0;
      for (const c of children[k]) {
        const w = ((x1 - x0) * leaves(c)) / Math.max(1, leaves(k));
        place(c, x, x + w);
        x += w;
      }
    };
    place(0, -1.25, 1.25);
    for (let k = 0; k < K; k++)
      for (const c of children[k]) {
        if (kind === "tree") {
          // a branch: a gentle curve, thicker near the root
          const [a, b] = [anchors[k], anchors[c]];
          const mid: P3 = [a[0], (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
          g.path([a, mid, b], 0.45, 0.01);
        } else {
          // an argument: premise to conclusion, a right angle
          const [a, b] = [anchors[k], anchors[c]];
          const mid: P3 = [a[0], (a[1] + b[1]) / 2, a[2]];
          g.path([a, mid, [b[0], mid[1], b[2]], b], 0.4, 0.01);
        }
      }
    for (let k = 0; k < K; k++) g.node(anchors[k], k === 0 ? 1 : weights[k]);
    for (let i = 0; i < n * 0.3; i++) g.scatter(anchors[Math.floor(random() * K)], 0.05, 0.28);
  } else if (kind === "plot" && ing.plot) {
    const { node, surface, range } = ing.plot;
    const [lo, hi] = range;
    const sx = (x: number) => (-1.3 + (2.6 * (x - lo)) / (hi - lo));
    if (!surface) {
      const N = Math.max(300, Math.round(n * 0.6));
      const vals: [number, number][] = [];
      for (let i = 0; i <= N; i++) {
        const x = lo + ((hi - lo) * i) / N;
        const v = evaluate(node, x);
        if (Number.isFinite(v)) vals.push([x, v]);
      }
      const ys = vals.map(([, v]) => v).sort((a, b) => a - b);
      const [vlo, vhi] = [ys[Math.floor(ys.length * 0.02)] ?? -1, ys[Math.floor(ys.length * 0.98)] ?? 1];
      const sy = (v: number) => -0.85 + (1.7 * (v - vlo)) / Math.max(1e-9, vhi - vlo);
      g.line([-1.35, sy(Math.min(vhi, Math.max(vlo, 0))), 0], [1.35, sy(Math.min(vhi, Math.max(vlo, 0))), 0], 0.012, 0.28);
      g.line([sx(Math.min(hi, Math.max(lo, 0))), -0.9, 0], [sx(Math.min(hi, Math.max(lo, 0))), 0.9, 0], 0.012, 0.28);
      const curve: P3[] = [];
      for (const [x, v] of vals) if (v >= vlo - (vhi - vlo) * 0.1 && v <= vhi + (vhi - vlo) * 0.1) curve.push([sx(x), sy(v), 0]);
      for (const p of curve) g.dot(p, 0.9 + 0.4 * random(), 0.75, 0.15, 0.002);
      for (let i = 0; i < n * 0.25; i++) g.scatter(curve[Math.floor(random() * curve.length)] ?? [0, 0, 0], 0.025, 0.3);
      for (let k = 0; k < K; k++) {
        const c = curve[Math.round((curve.length - 1) * (0.5 + (fromMiddle(k) / Math.max(2, K)) * 0.9))] ?? [0, 0, 0];
        anchors[k] = [c[0], c[1], c[2] + z()];
        g.node(anchors[k], weights[k]);
      }
    } else {
      const N = Math.max(24, Math.min(64, Math.round(Math.sqrt(n * 0.8))));
      const grid: (P3 | null)[] = [];
      const vs: number[] = [];
      for (let i = 0; i < N; i++)
        for (let j = 0; j < N; j++) {
          const v = evaluate(node, lo + ((hi - lo) * i) / (N - 1), lo + ((hi - lo) * j) / (N - 1));
          if (Number.isFinite(v)) vs.push(v);
        }
      vs.sort((a, b) => a - b);
      const [vlo, vhi] = [vs[Math.floor(vs.length * 0.02)] ?? -1, vs[Math.floor(vs.length * 0.98)] ?? 1];
      for (let i = 0; i < N; i++)
        for (let j = 0; j < N; j++) {
          const v = evaluate(node, lo + ((hi - lo) * i) / (N - 1), lo + ((hi - lo) * j) / (N - 1));
          if (!Number.isFinite(v)) {
            grid.push(null);
            continue;
          }
          const p: P3 = [sx(lo + ((hi - lo) * i) / (N - 1)) * 0.85, -0.5 + (1.0 * (Math.min(vhi, Math.max(vlo, v)) - vlo)) / Math.max(1e-9, vhi - vlo), sx(lo + ((hi - lo) * j) / (N - 1)) * 0.85];
          grid.push(p);
          g.dot(p, 0.8 + 0.3 * random(), 0.55, 0.1, 0.002);
        }
      g.line([-1.2, -0.6, -1.2], [1.2, -0.6, -1.2], 0.014, 0.28);
      g.line([-1.2, -0.6, -1.2], [-1.2, -0.6, 1.2], 0.014, 0.28);
      g.line([-1.2, -0.6, -1.2], [-1.2, 0.7, -1.2], 0.014, 0.28);
      const live = grid.filter((p): p is P3 => !!p);
      for (let k = 0; k < K; k++) {
        anchors[k] = live[Math.floor(((k * 0.618) % 1) * live.length)] ?? [0, 0, 0];
        g.node(anchors[k], weights[k]);
      }
    }
  } else if (kind === "lattice" || kind === "plot") {
    const S = 5;
    const at = (i: number, j: number, k: number): P3 => [(-1 + (2 * i) / (S - 1)) * 0.9, (-1 + (2 * j) / (S - 1)) * 0.9, (-1 + (2 * k) / (S - 1)) * 0.45];
    for (let i = 0; i < S; i++)
      for (let j = 0; j < S; j++)
        for (let k = 0; k < 3; k++) {
          const p = at(i, j, k * 2);
          for (let m = 0; m < Math.max(3, Math.round(n / 140)); m++) g.scatter(p, 0.025, 0.5);
          if (i < S - 1) g.line(p, at(i + 1, j, k * 2), 0.03, 0.14);
          if (j < S - 1) g.line(p, at(i, j + 1, k * 2), 0.03, 0.14);
        }
    for (let k = 0; k < K; k++) {
      const c = Math.floor(((k * 0.618 + 0.31) % 1) * S * S * 3);
      anchors[k] = at(c % S, Math.floor(c / S) % S, (Math.floor(c / (S * S)) % 3) * 2);
      g.node(anchors[k], weights[k]);
    }
  } else {
    // a dense round cluster
    for (let i = 0; i < n * 0.8; i++) {
      const r = Math.pow(random(), 0.6) * 1.0;
      const th = TAU * random();
      const ph = Math.acos(2 * random() - 1);
      g.dot([r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph) * 0.9, r * Math.sin(ph) * Math.sin(th)], 0.6 + 0.6 * random() * random(), 0.25 + 0.35 * (1 - r), 0, 0.006);
    }
    for (let k = 0; k < K; k++) {
      const r = 0.15 + 0.7 * Math.sqrt(k / Math.max(1, K));
      const th = k * 2.39996;
      anchors[k] = [r * Math.cos(th), r * Math.sin(th) * 0.8, g.gauss() * 0.2];
      g.node(anchors[k], weights[k]);
    }
  }
  // the dust round it, as Discover's cloud has
  for (let i = 0; i < n * 0.22; i++) {
    const r = 1.1 + Math.abs(g.gauss()) * 0.55;
    const th = TAU * random();
    const ph = Math.acos(2 * random() - 1);
    g.dot([r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph) * 0.8, r * Math.sin(ph) * Math.sin(th)], 0.5 + 0.7 * random() * random(), 0.12 + 0.16 * random(), 0, 0.03);
  }
  for (let k = 0; k < K; k++) anchors[k] ??= [0, 0, 0];
  return { pts: g.pts, anchors };
}

// A small seeded force layout for a network, in a ball about 1 across.
function layoutGraph(K: number, links: { a: number; b: number; w: number }[], random: () => number): P3[] {
  const p: P3[] = Array.from({ length: K }, (_, i) => {
    const th = i * 2.39996;
    const r = 0.9 * Math.sqrt((i + 0.5) / K);
    return [r * Math.cos(th), r * Math.sin(th), (random() - 0.5) * 0.6];
  });
  const most = Math.max(1, ...links.map((l) => l.w));
  for (let it = 0; it < 160; it++) {
    const f: P3[] = p.map(() => [0, 0, 0]);
    for (let i = 0; i < K; i++)
      for (let j = i + 1; j < K; j++) {
        const d: P3 = [p[i][0] - p[j][0], p[i][1] - p[j][1], p[i][2] - p[j][2]];
        const r2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] + 0.01;
        const k = 0.012 / r2;
        for (let c = 0; c < 3; c++) {
          f[i][c] += d[c] * k;
          f[j][c] -= d[c] * k;
        }
      }
    for (const l of links) {
      if (l.a >= K || l.b >= K) continue;
      const d: P3 = [p[l.b][0] - p[l.a][0], p[l.b][1] - p[l.a][1], p[l.b][2] - p[l.a][2]];
      const k = 0.06 * (l.w / most);
      for (let c = 0; c < 3; c++) {
        f[l.a][c] += d[c] * k;
        f[l.b][c] -= d[c] * k;
      }
    }
    for (let i = 0; i < K; i++) for (let c = 0; c < 3; c++) p[i][c] += Math.max(-0.05, Math.min(0.05, f[i][c] - p[i][c] * 0.02));
  }
  const r = Math.max(0.01, ...p.map((q) => Math.hypot(q[0], q[1], q[2])));
  return p.map((q) => [(q[0] / r) * 1.1, (q[1] / r) * 0.95, (q[2] / r) * 0.7]);
}

// A spanning tree from concept 0, along the strongest links first; what's linked to nothing hangs from the root.
function spanning(K: number, links: { a: number; b: number; w: number }[]): number[][] {
  const children: number[][] = Array.from({ length: K }, () => []);
  const seen = new Set([0]);
  const sorted = [...links].filter((l) => l.a < K && l.b < K).sort((x, y) => y.w - x.w || x.a - y.a || x.b - y.b);
  let grew = true;
  while (grew) {
    grew = false;
    for (const l of sorted) {
      const [a, b] = seen.has(l.a) && !seen.has(l.b) ? [l.a, l.b] : seen.has(l.b) && !seen.has(l.a) ? [l.b, l.a] : [-1, -1];
      if (a < 0 || children[a].length >= 4) continue;
      children[a].push(b);
      seen.add(b);
      grew = true;
    }
  }
  for (let k = 1; k < K; k++) if (!seen.has(k)) children[0].push(k);
  return children;
}
