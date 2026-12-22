// What a subject looks like in someone's world (\locus). A locus is every point that fits a rule, and that is all there
// is here: each subject is one rule, a real curve from it, drawn in even dots. Nothing is a picture of anything.
//
// Every paper draws one more line of its subject's curve: the same rule with one number changed (its size, its turn, its
// phase). So one paper is one line, twelve are a dozen of them nested or fanned into a shape, and a line once drawn never
// moves. (growth.ts says how many lines there are; scene.ts draws them.)
//
// To add a curve: a line in CURVES. `line(k, u, v)` is its k-th line: u runs through (0, 1] with the outermost first, v
// through [0, 1) with 0 first, both so that any number of lines is spread out evenly. It gives back the line's pieces,
// each a place for every t in 0 … 1. How big it is doesn't matter: every curve is fitted to the same ball. Then see it at
// every size on /dev/curves. x is to the right, y up, z away from whoever is looking. Pure, and the same every time.
import { evaluate } from "../../graphs/expr.ts";
import type { Plot } from "./equation.ts";
import { mix, type V3 } from "./space.ts";

type At = (t: number) => V3;
type Curve = { tex: string; line: (k: number, u: number, v: number) => At[] };

const TAU = Math.PI * 2;
const { sin, cos, abs, sqrt, exp, PI } = Math;
const about = ([x, y, z]: V3, a: number): V3 => [x * cos(a) - z * sin(a), y, x * sin(a) + z * cos(a)]; // turned round the vertical
const nod = ([x, y, z]: V3, a: number): V3 => [x, y * cos(a) - z * sin(a), y * sin(a) + z * cos(a)]; // tipped toward the eye
const lean = ([x, y, z]: V3, a: number): V3 => [x * cos(a) - y * sin(a), x * sin(a) + y * cos(a), z];
// r = f(θ), θ over `to`, s times as big: the smaller the line, the nearer it stands, so nested ones make a shallow bowl
const polar = (f: (a: number) => number, s = 1, to = TAU): At => (t) => {
  const a = t * to;
  const r = f(a) * s;
  return [r * cos(a), r * sin(a), 0.55 * (s - 1)];
};
const golden = (k: number) => k * 0.6180339887 * PI; // a turn for each line: however many there are, they're spread out
const nest = (u: number, least = 0.22) => mix(least, 1, u);

export const CURVES = {
  // the mind
  lobes: {
    tex: String.raw`(x^2+y^2)^2 = 2c^2(x^2-y^2) + b^4 - c^4`,
    line: (_, u) => {
      const b = mix(0.55, 1.22, u); // (over 1 it's one line round both; under it, one round each)
      const deep = 0.7 * (u - 1);
      if (b >= 1) return [(t) => {
        const a = t * TAU;
        const r = sqrt(cos(2 * a) + sqrt(b ** 4 - sin(2 * a) ** 2));
        return [r * cos(a), r * sin(a) * 1.15, deep];
      }];
      const most = Math.asin(b * b) / 2;
      return [1, -1].map((side): At => (t) => {
        const a = most * sin(t * TAU);
        const r = sqrt(Math.max(0, cos(2 * a) + Math.sign(cos(t * TAU)) * sqrt(Math.max(0, b ** 4 - sin(2 * a) ** 2))));
        return [side * r * cos(a), r * sin(a) * 1.15, deep];
      });
    },
  },
  response: {
    tex: String.raw`P(\theta) = \frac{1}{1+e^{-a(\theta-b)}}`,
    line: (_, u) => [(t) => {
      const b = 1.3 * (u - 0.5);
      const x = mix(-1.25, 1.25, t);
      return [x, 1.5 / (1 + exp(-6 * (x - b))) - 0.75, -0.9 * b];
    }],
  },
  spike: {
    tex: String.raw`r = 1 + 2\cos\theta`,
    line: (_, u) => [polar((a) => 1 + 2 * cos(a), nest(u, 0.2))],
  },
  // chance and data
  bell: {
    tex: String.raw`y = \frac{1}{\sigma\sqrt{2\pi}}\,e^{-x^2/2\sigma^2}`,
    line: (_, u) => [(t) => {
      const wide = mix(0.62, 0.24, u);
      const x = mix(-1.3, 1.3, t);
      return [x, (0.4 / wide) * exp(-(x * x) / (2 * wide * wide)) - 0.7, 0.9 * (1 - u)];
    }],
  },
  ellipses: {
    tex: String.raw`x^2 - 2\rho xy + y^2 = c`,
    line: (_, u) => [(t) => lean([1.2 * nest(u, 0.12) * cos(t * TAU), 0.5 * nest(u, 0.12) * sin(t * TAU), 0.8 * (u - 1)], 0.62)],
  },
  // machines
  mesh: {
    tex: String.raw`x_{l+1} = \sigma(W x_l)`,
    line: (k) => {
      // (two layers of seven, one ring over the other: a line goes up and down between them, each a step further round)
      const [step, s] = [k % 4, 1 - 0.13 * Math.floor(k / 4)];
      const node = (i: number): V3 => {
        const a = ((Math.floor(i / 2) + (i % 2 ? step + 0.5 : 0)) * TAU) / 7;
        return nod([s * cos(a), i % 2 ? -0.62 : 0.62, s * sin(a)], 0.25);
      };
      return [(t) => {
        const i = Math.min(13, Math.floor(t * 14));
        const [a, b] = [node(i), node(i + 1)];
        return [0, 1, 2].map((j) => mix(a[j], b[j], t * 14 - i)) as V3;
      }];
    },
  },
  star: {
    tex: String.raw`z_j = e^{2\pi i\,jk/11}`,
    line: (k) => {
      const [step, s] = [[4, 5, 3, 2, 1][k % 5], 1 - 0.2 * Math.floor(k / 5)];
      return [(t) => {
        const i = Math.min(10, Math.floor(t * 11));
        const [a, b] = [i, i + 1].map((n) => (n * step * TAU) / 11 + PI / 2);
        const f = t * 11 - i;
        return [s * mix(cos(a), cos(b), f), s * mix(sin(a), sin(b), f), 0.7 * (s - 1)];
      }];
    },
  },
  square: {
    tex: String.raw`x^{8} + y^{8} = c`,
    line: (_, u) => [(t) => {
      const a = t * TAU;
      const [c, s, big] = [cos(a), sin(a), nest(u, 0.14)];
      return lean([big * Math.sign(c) * abs(c) ** 0.25, big * Math.sign(s) * abs(s) ** 0.25, 0.8 * (big - 1)], (1 - u) * PI * 0.5);
    }],
  },
  // mathematics
  spiral: { tex: String.raw`r = a\theta`, line: (_, _u, v) => [(t) => [t * cos(t * 4.4 + v * TAU), t * sin(t * 4.4 + v * TAU), 0.5 * (t * t - 0.5)]] },
  knot: {
    tex: String.raw`(2+\cos 3t)\,e^{2it}`,
    line: (_, _u, v) => [(t) => {
      const [a, b] = [t * TAU * 2, t * TAU * 3];
      const [r, tube] = [2 + cos(b), 0.42];
      return [r * cos(a) + tube * cos(v * TAU) * cos(a), r * sin(a) + tube * cos(v * TAU) * sin(a), 0.9 * sin(b) + tube * sin(v * TAU)];
    }],
  },
  torus: {
    tex: String.raw`(\sqrt{x^2+y^2}-R)^2 + z^2 = r^2`,
    line: (_, _u, v) => [(t) => {
      // (rings the long way round, each a little further round the tube)
      const r = 1 + 0.46 * cos(v * TAU);
      return nod([r * cos(t * TAU), r * sin(t * TAU), 0.46 * sin(v * TAU)], 0.75);
    }],
  },
  saddle: {
    tex: String.raw`z = x^2 - y^2`,
    line: (_, u) => [(t) => {
      const [x, y] = [mix(-1, 1, t), mix(-1, 1, u)];
      return nod(about([x, 0.62 * (x * x - y * y), y], 0.55), 0.35);
    }],
  },
  rose: { tex: String.raw`r = \cos 5\theta`, line: (_, u) => [(t) => lean(polar((a) => cos(5 * a), nest(u), PI)(t), PI / 2)] },
  // matter
  arms: { tex: String.raw`r = e^{b\theta}`, line: (_, _u, v) => [(t) => nod([exp(-2.4 * (1 - t)) * cos(t * 7.6 + v * TAU), exp(-2.4 * (1 - t)) * sin(t * 7.6 + v * TAU), 0], 0.95)] },
  lissajous: { tex: String.raw`x = \sin(3t+\delta),\; y = \sin 2t`, line: (_, _u, v) => [(t) => [sin(3 * t * TAU + (v * PI) / 2 + 0.4), 0.85 * sin(2 * t * TAU), 0.45 * cos(t * TAU + v * PI)]] },
  orbital: { tex: String.raw`r = \lvert\cos 2\theta\rvert`, line: (k) => [(t) => about(lean(polar((a) => abs(cos(2 * a)))(t), PI / 4), golden(k))] },
  orbits: {
    tex: String.raw`r = \frac{\ell}{1+e\cos\theta}`,
    line: (_, _u, v) => [(t) => lean(nod([cos(t * TAU), 0, sin(t * TAU)], 0.62), v * PI + 0.35)],
  },
  astroid: { tex: String.raw`x^{2/3} + y^{2/3} = c`, line: (_, u) => [(t) => lean([nest(u, 0.16) * cos(t * TAU) ** 3, nest(u, 0.16) * sin(t * TAU) ** 3, 0.7 * (u - 1)], (1 - u) * PI * 0.25)] },
  dipole: { tex: String.raw`r = L\sin^2\theta`, line: (k) => [1, -1].map((side): At => (t) => lean(about([side * sin(t * PI) ** 3, sin(t * PI) ** 2 * cos(t * PI) * 1.5, 0], golden(k)), 0.3)) },
  // living things
  helix: { tex: String.raw`(\cos t,\ \sin t,\ ct)`, line: (k, u, v) => [(t) => lean([0.42 * cos(t * 11 + (k % 2) * PI + v * 1.3), mix(-1.1, 1.1, t), 0.42 * sin(t * 11 + (k % 2) * PI + v * 1.3)], -0.35)] },
  branches: { tex: String.raw`y = \lvert x/s\rvert^{1/2}`, line: (k) => [(t) => about([mix(0.28, 0.95, ((k * 0.618 + 0.99) % 1)) * t ** 1.8, 1.9 * t - 0.95, 0], k * 2.39996)] },
  cycles: {
    tex: String.raw`x - \ln x + y - \ln y = c`,
    line: (_, u) => {
      const c = 2 + mix(0.05, 1.5, u ** 1.7);
      return [(t) => {
        const [dx, dy] = [cos(t * TAU), sin(t * TAU)];
        // (how far out from (1, 1) it is that way: halved in on)
        let [lo, hi] = [0, Math.min(dx < 0 ? -0.9999 / dx : 9, dy < 0 ? -0.9999 / dy : 9)];
        for (let i = 0; i < 26; i++) {
          const m = (lo + hi) / 2;
          const [x, y] = [1 + dx * m, 1 + dy * m];
          if (x - Math.log(x) + y - Math.log(y) < c) lo = m;
          else hi = m;
        }
        return [1 + dx * lo, 1 + dy * lo, 1.6 * (u - 1)];
      }];
    },
  },
  cardioid: { tex: String.raw`r = 1 - \sin\theta`, line: (_, u) => [(t) => {
    const [x, y, z] = polar((a) => 1 - sin(a), nest(u))(t);
    return [x, y, z * 2];
  }] },
  spindle: { tex: String.raw`r = \sin(\pi z)`, line: (_, _u, v) => [(t) => lean([0.62 * sin(t * PI) * cos(t * 5 + v * TAU), mix(-1, 1, t), 0.62 * sin(t * PI) * sin(t * 5 + v * TAU)], -0.5)] },
  // people
  compound: { tex: String.raw`y = P(1+r)^t`, line: (_, u) => [(t) => {
    const r = mix(-1.2, 2.2, u);
    return [mix(-1, 1, t), 0.17 * exp(r * t) - 0.8, 1.1 * (u - 0.6) * t];
  }] },
  crossing: {
    tex: String.raw`Q_s(p) = Q_d(p)`,
    line: (k) => [1, -1].map((way): At => (t) => about([mix(-0.95, 0.95, t), way * mix(-0.95, 0.95, t), 0.34], golden(k))),
  },
  // thought
  venn: {
    tex: String.raw`A \cap B \cap C`,
    line: (_, u) => [0, 1, 2].map((i): At => (t) => {
      const a = (i * TAU) / 3 + PI / 2;
      const r = 0.62 * nest(u, 0.2);
      return [0.42 * cos(a) + r * cos(t * TAU), 0.42 * sin(a) + r * sin(t * TAU), 0.5 * (u - 1)];
    }),
  },
  nephroid: { tex: String.raw`x = 3\cos t - \cos 3t`, line: (_, u) => [(t) => {
    const s = nest(u, 0.15);
    return [(s * (3 * cos(t * TAU) - cos(3 * t * TAU))) / 4, (s * (3 * sin(t * TAU) - sin(3 * t * TAU))) / 4, 0.7 * (s - 1)];
  }] },
  catenary: { tex: String.raw`y = a\cosh(x/a)`, line: (_, u) => [(t) => {
    const [x, a] = [mix(-1, 1, t), mix(1.1, 0.42, u)];
    return [x, a * (Math.cosh(x / a) - Math.cosh(1 / a)) * 0.72 + 0.7, 0.9 * (1 - u) - 0.45];
  }] },
  waving: { tex: String.raw`\varphi = a\sin 3\lambda`, line: (_, u) => [(t) => {
    const lat = mix(-1.15, 1.15, u) * sin(3 * t * TAU);
    return lean(nod([cos(lat) * cos(t * TAU), sin(lat), cos(lat) * sin(t * TAU)], 0.5), 0.3);
  }] },
  // what people make, and keep
  packet: { tex: String.raw`y = e^{-x^2}\cos kx`, line: (_, u) => [(t) => {
    const x = mix(-1.25, 1.25, t);
    return [x, 0.8 * mix(-1, 1, u) * exp(-3 * x * x) * cos(11 * x), 0.5 * (1 - u) * exp(-2 * x * x)];
  }] },
  epicycloid: { tex: String.raw`x = 5\cos t - \cos 5t`, line: (_, u) => [(t) => {
    const s = nest(u, 0.15);
    return lean([(s * (5 * cos(t * TAU) - cos(5 * t * TAU))) / 6, (s * (5 * sin(t * TAU) - sin(5 * t * TAU))) / 6, 0.7 * (s - 1)], (1 - u) * 0.8);
  }] },
  butterfly: { tex: String.raw`r = e^{\sin\theta} - 2\cos 4\theta`, line: (_, u) => [polar((a) => exp(sin(a)) - 2 * cos(4 * a), nest(u, 0.2))] },
  harmonics: { tex: String.raw`y = \sin n\pi x`, line: (k) => [(t) => {
    const n = (k % 6) + 1;
    const x = mix(-1.2, 1.2, t);
    return about([x, (0.75 / sqrt(n)) * sin(n * PI * t) * (Math.floor(k / 6) % 2 ? -1 : 1), 0], Math.floor(k / 12) * 0.8);
  }] },
  spirograph: { tex: String.raw`(R-r)e^{it} + d\,e^{-i\frac{R-r}{r}t}`, line: (_, u) => [(t) => {
    const [a, d] = [t * TAU * 3, mix(0.06, 0.62, u)];
    return [0.6 * cos(a) + d * cos((a * 5) / 3), 0.6 * sin(a) - d * sin((a * 5) / 3), 0.6 * (d - 0.62)];
  }] },
  cone: { tex: String.raw`r = z,\ \theta = \omega z`, line: (_, _u, v) => [(t) => {
    return nod([t * cos(t * 13 + v * TAU), 0.75 - 1.5 * t, t * sin(t * 13 + v * TAU)], 0.12);
  }] },
  // anything else
  circles: { tex: String.raw`x^2+y^2+z^2 = 1`, line: (k) => [(t) => lean(about([cos(t * TAU), sin(t * TAU), 0], golden(k)), 0.4)] },
} satisfies Record<string, Curve>;
export type CurveKey = keyof typeof CURVES | "plot";
export const CURVE_KEYS = [...Object.keys(CURVES), "plot"] as CurveKey[];

// An equation from someone's own papers: the curve itself, then the same one turned about the vertical through its middle.
function plotted({ node, surface, range: [lo, hi] }: Plot): Curve {
  const at = (t: number) => evaluate(node, mix(lo, hi, t), surface ? mix(lo, hi, 0.5) : 0);
  const seen = Array.from({ length: 121 }, (_, i) => at(i / 120)).filter(Number.isFinite).sort((a, b) => a - b);
  const [low, high] = [seen[Math.floor(seen.length * 0.02)] ?? 0, seen[Math.ceil(seen.length * 0.98) - 1] ?? 1];
  const tall = high - low || 1;
  return { tex: "", line: (k) => [(t) => {
    const y = at(t);
    if (!Number.isFinite(y) || y < low - tall * 0.12 || y > high + tall * 0.12) return [NaN, NaN, NaN]; // (off the picture)
    return about([mix(-1, 1, t), (1.5 * (y - low)) / tall - 0.75, 0], golden(k));
  }] };
}

// ---- lines, made into even dots ------------------------------------------------------------------------------------
export const MOST_LINES = 24; // a curve has this many lines at most
const BUDGET = 3900; // and all of them this many dots
const APART = 0.034; // how far apart two dots on a line are, when that leaves it inside its budget

// 0, 1/2, 1/4, 3/4, 1/8 …: however many are taken, they're spread out (van der Corput)
const halving = (k: number) => {
  let [out, by] = [0, 0.5];
  for (let n = k; n; n >>= 1, by /= 2) if (n & 1) out += by;
  return out;
};
const FINE = 480;
function piecesOf(curve: Curve, k: number): V3[][] {
  const v = halving(k);
  return curve.line(k, 1 - v, v).map((at) => Array.from({ length: FINE + 1 }, (_, i) => at(i / FINE)));
}
const between = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export type Reach = [side: number, up: number, down: number];
export type Drawn = {
  tex: string; // its rule, as LaTeX
  reach: Reach; // how far all its lines go, for a size of 1: sideways (whichever way it's turned), up and down
  lines: Float32Array[]; // each line's dots: x, y, z, and how far along the line it is (0 … 1)
};
const drawn = new Map<string, Drawn>();

// A curve with all the lines it can have, fitted to a ball 1 across its middle. They're all made at once, so the first
// lines are in the same place however many are shown.
export function curveOf(key: CurveKey, plot: Plot | null = null): Drawn {
  const id = key === "plot" ? `plot|${plot?.tex}|${plot?.range}` : key;
  const had = drawn.get(id);
  if (had) return had;
  const curve: Curve = key === "plot" ? (plot ? plotted(plot) : CURVES.rose) : CURVES[key];
  const fine = Array.from({ length: MOST_LINES }, (_, k) => piecesOf(curve, k));
  const lo: V3 = [Infinity, Infinity, Infinity];
  const hi: V3 = [-Infinity, -Infinity, -Infinity];
  const all = fine.flat(2).filter((p) => Number.isFinite(p[0]));
  for (const p of all) for (let j = 0; j < 3; j++) [lo[j], hi[j]] = [Math.min(lo[j], p[j]), Math.max(hi[j], p[j])];
  const middle = lo.map((v, j) => (v + hi[j]) / 2) as V3;
  const big = Math.max(1e-6, ...all.map((p) => between(p, middle)));
  const fit = (p: V3): V3 => [(p[0] - middle[0]) / big, (p[1] - middle[1]) / big, (p[2] - middle[2]) / big];
  const fitted = fine.map((pieces) => pieces.map((piece) => piece.map(fit)));
  const long = (piece: V3[]) => piece.reduce((n, p, i) => (i && Number.isFinite(p[0]) && Number.isFinite(piece[i - 1][0]) ? n + between(p, piece[i - 1]) : n), 0);
  const total = fitted.flat().reduce((n, piece) => n + long(piece), 0);
  const apart = Math.max(APART, total / BUDGET);

  const lines = fitted.map((pieces) => {
    const out: number[] = [];
    const lengths = pieces.map(long);
    const whole = lengths.reduce((a, b) => a + b, 0) || 1;
    let gone = 0;
    pieces.forEach((piece, n) => {
      const start = gone;
      // (a dot every so far along; a whole number of steps, so a closed line has no gap or double dot where it meets)
      const step = lengths[n] / Math.max(1, Math.round(lengths[n] / apart));
      const closed = between(piece[0], piece[FINE]) < 1e-3;
      let [walked, next] = [0, 0];
      piece.forEach((p, i) => {
        if (!i || !Number.isFinite(p[0]) || !Number.isFinite(piece[i - 1][0])) return;
        const a = piece[i - 1];
        const d = between(a, p);
        while (next <= walked + d + 1e-9 && next <= lengths[n] - (closed ? step / 2 : -1e-6)) {
          const f = d ? (next - walked) / d : 0;
          out.push(mix(a[0], p[0], f), mix(a[1], p[1], f), mix(a[2], p[2], f), (start + next) / whole);
          next += step;
        }
        walked += d;
      });
      gone += lengths[n];
    });
    return Float32Array.from(out);
  });
  const reach: Reach = [0, 0, 0];
  for (const l of lines) for (let i = 0; i < l.length; i += 4) {
    reach[0] = Math.max(reach[0], Math.hypot(l[i], l[i + 2]));
    reach[1] = Math.max(reach[1], l[i + 1]);
    reach[2] = Math.max(reach[2], -l[i + 1]);
  }
  const made = { tex: key === "plot" && plot ? plot.tex : curve.tex, reach, lines };
  drawn.set(id, made);
  if (drawn.size > 80) drawn.delete(drawn.keys().next().value!);
  return made;
}
