// The tree: a trunk that grows up through time (the first thing made here at the ground, now at the top). Each field
// is a branch that leaves the trunk at the height of its first paper and climbs with the months, reaching further the
// more is in it; each paper is a leaf on its field's branch at the height of its date; an idea that builds on a paper
// is a twig off its leaf, with a bud at the end; other ideas bud on their field's branch. Sittings are rings round the
// trunk, journals burls on it, people stand round the crown. The dust is the bark, the roots, the branches (the trunk's
// brown turning to the field's color toward the tip) and their small twigs and leaves.
import { FIELDS, fieldHex } from "@/lib/fields";
import type { LocusLabel, V3 } from "../build";
import type { FormBuilder } from "../forms";
import { bell, byField, clamp, fieldAngle, fieldIndex, fieldRgb, hash, kit, lerp, mix, GOLDEN, TAU } from "./kit";

const G = -1.75; // the ground
const T = 2.05; // the top of the trunk: now
const BARK: V3 = [0.62, 0.5, 0.36];

const tree: FormBuilder = (model, ctx) => {
  const K = kit(model, ctx, 0x74726565);
  const r = K.random;
  const yOf = (t: number) => lerp(G + 0.3, T, t);
  const tOf = (y: number) => clamp((y - G - 0.3) / (T - G - 0.3), 0, 1);
  const axis = (y: number): V3 => [0.1 * Math.sin(1.3 * (y - G)), y, 0.07 * Math.sin(0.9 * (y - G) + 1)];
  const girth = (y: number) => lerp(0.2, 0.045, clamp((y - G) / (T - G), 0, 1)) + 0.2 * Math.exp(-(y - G) * 5);
  const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

  // ---- the branches: one for each field with a paper in it ---------------------------------------------------
  const fields = byField(K);
  const most = Math.max(1, ...fields.map((f) => f.length));
  const branches = fields.map((list, k) => {
    if (!list.length) return null;
    const t0 = Math.min(0.9, K.when(list[0]));
    const reach = 0.95 + 1.5 * Math.sqrt(list.length / most);
    const [ox, oz] = [Math.cos(fieldAngle(k)), Math.sin(fieldAngle(k))];
    // where it is at a time: as high as the trunk is then, further out the later it is, its tip dipping a little
    const at = (t: number): V3 => {
      const s = clamp((t - t0) / (1 - t0), 0, 1);
      const out = reach * Math.pow(s, 1.45);
      const y = yOf(Math.max(t, t0)) - 0.32 * (out / 2.45) ** 2;
      const a = axis(y);
      return [a[0] + ox * (girth(y) * (1 - s) + out), y, a[2] + oz * (girth(y) * (1 - s) + out)];
    };
    return { k, t0, reach, at, ox, oz, color: fieldRgb(k) };
  });
  type Branch = NonNullable<(typeof branches)[number]>;
  // a way out from a branch at a time: round it by the golden angle, mostly sideways and up
  const outFrom = (b: Branch, t: number, turn: number): V3 => {
    const [p, q] = [b.at(t), b.at(Math.min(1, t + 0.02))];
    const along: V3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const len = Math.hypot(...along) || 1;
    const [side, up]: [V3, V3] = [[-b.oz, 0, b.ox], [-(along[1] / len) * b.ox, Math.hypot(along[0], along[2]) / len, -(along[1] / len) * b.oz]];
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    return [side[0] * c + up[0] * s * 0.8, 0.15 + side[1] * c + Math.abs(up[1] * s) * 0.8, side[2] * c + up[2] * s * 0.8];
  };
  // a leaf from `base` along `d`: u along it, v across it
  const leaf = (base: V3, d: V3, long: number, u: number, v: number): V3 => {
    const flat = Math.hypot(d[0], d[2]) || 1;
    const side: V3 = [-d[2] / flat, 0, d[0] / flat];
    const w = long * 0.3 * Math.sin(Math.PI * Math.pow(u, 0.75)) * v;
    return [base[0] + d[0] * long * u + side[0] * w, base[1] + d[1] * long * u - 0.25 * long * u * u, base[2] + d[2] * long * u + side[2] * w];
  };

  // ---- the dust: trunk, roots, ground, branches, twigs -------------------------------------------------------
  for (let i = 0, n = K.share(0.22); i < n; i++) {
    const y = lerp(G, T + 0.03, Math.pow(r(), 1.15));
    const fibre = Math.floor(r() * 44);
    const bright = fibre % 5 === 0;
    const a = (fibre / 44) * TAU + 0.5 * Math.sin(1.4 * y + fibre);
    const c = axis(y);
    const w = girth(y) * (bright ? 1 : 0.94 + 0.08 * r());
    K.speck(c[0] + w * Math.cos(a), y, c[2] + w * Math.sin(a), 1.15, bright ? 0.75 : 0.36, tOf(y), bright ? mix(BARK, [1, 0.9, 0.7], 0.35) : BARK);
  }
  for (let root = 0, n = K.share(0.06); root < 8; root++) {
    const [a, long, wind] = [(root / 8) * TAU + 0.6 * r(), 0.8 + 0.9 * r(), r() * TAU];
    for (let i = 0; i < n / 8; i++) {
      const s = Math.pow(r(), 0.8);
      const az = a + 0.25 * Math.sin(s * 5 + wind) * s;
      const out = 0.12 + long * s;
      K.speck(out * Math.cos(az) + bell(i + root * 91) * 0.012 * (1 - s), G + 0.16 * Math.exp(-out * 3.2) - 0.05 * s, out * Math.sin(az) + bell(i + root * 91 + 5) * 0.012 * (1 - s), 1.1, 0.34 * (1 - 0.6 * s), 0, BARK);
    }
  }
  for (let i = 0, n = K.share(0.05); i < n; i++) {
    const [a, out] = [r() * TAU, 0.2 + 2.6 * Math.sqrt(r())];
    K.speck(out * Math.cos(a), G + bell(i) * 0.006, out * Math.sin(a), 1, 0.1 * (1.2 - out / 2.8), 0, [0.42, 0.44, 0.4]);
  }
  const alive = branches.filter((b): b is Branch => !!b);
  const whole = alive.reduce((a, b) => a + b.reach + (1 - b.t0) * 3, 0) || 1;
  for (const b of alive) {
    const part = (b.reach + (1 - b.t0) * 3) / whole;
    for (let i = 0, n = Math.round(K.share(0.24) * part); i < n; i++) {
      const s = r();
      const t = lerp(b.t0, 1, s);
      const p = b.at(t);
      const w = 0.05 * (1 - 0.8 * s);
      const a = r() * TAU;
      K.speck(p[0] + w * Math.cos(a), p[1] + w * Math.sin(a) * 0.8, p[2] + w * Math.sin(a + 1.3), 1.1, 0.6, t, mix(BARK, b.color, 0.2 + 0.7 * s));
    }
    // twigs off it, each with a few small leaves in the field's color
    const twigs = Math.max(3, Math.round(34 * part * FIELDS.length * 0.5));
    const each = Math.floor((K.share(0.36) * part) / twigs);
    for (let twig = 0; twig < twigs; twig++) {
      const t = lerp(b.t0, 1, Math.pow((twig + 0.5) / twigs, 0.8));
      const from = b.at(t);
      const d = outFrom(b, t, twig * GOLDEN);
      const long = 0.22 + 0.3 * r();
      const leaves = 3;
      for (let i = 0; i < each; i++) {
        if (i < each * 0.22) {
          const u = r();
          K.speck(from[0] + d[0] * long * u, from[1] + d[1] * long * u, from[2] + d[2] * long * u, 1, 0.34, t, mix(BARK, b.color, 0.6));
          continue;
        }
        const which = i % leaves;
        const [u0, turn] = [0.45 + 0.27 * which, which * 2.2 + twig];
        const base: V3 = [from[0] + d[0] * long * u0, from[1] + d[1] * long * u0, from[2] + d[2] * long * u0];
        const dir: V3 = [d[0] * 0.6 + 0.6 * Math.cos(turn) * -b.oz, d[1] * 0.4 + 0.25, d[2] * 0.6 + 0.6 * Math.cos(turn) * b.ox];
        const edge = r() < 0.45;
        const p = leaf(base, dir, 0.1 + 0.05 * hash(twig * 7 + which), r(), edge ? (r() < 0.5 ? -1 : 1) : r() * 2 - 1);
        K.speck(p[0], p[1], p[2], 1, edge ? 0.5 : 0.2, t, mix(b.color, [1, 1, 1], edge ? 0.18 : 0));
      }
    }
  }

  // ---- what people made --------------------------------------------------------------------------------------
  const tip = new Map<number, V3>(); // where a paper's leaf ends (a twig starts there)
  for (const b of alive)
    fields[b.k].forEach((e, n) => {
      const t = Math.max(K.when(e), b.t0 + 0.004);
      const from = b.at(t);
      const d = outFrom(b, t, n * GOLDEN + 1);
      const stalk = 0.07 + 0.1 * hash(e * 11);
      const base: V3 = [from[0] + d[0] * stalk, from[1] + d[1] * stalk, from[2] + d[2] * stalk];
      const long = clamp(0.15 + 0.012 * Math.sqrt(K.points(e)), 0.16, 0.36);
      const mid = leaf(base, d, long, 0.5, 0);
      K.stand(e, mid[0], mid[1], mid[2]);
      tip.set(e, leaf(base, d, long, 1, 0));
      K.each(e, (j, m, i) => {
        const p = j < m * 0.12 ? ([from[0] + d[0] * stalk * hash(i), from[1] + d[1] * stalk * hash(i), from[2] + d[2] * stalk * hash(i)] as V3) : j < m * 0.3 ? leaf(base, d, long, hash(i), 0) : leaf(base, d, long, hash(i * 3 + 1), j < m * 0.5 ? (hash(i) < 0.5 ? -1 : 1) : hash(i * 3 + 2) * 2 - 1);
        K.put(i, p[0], p[1], p[2]);
      });
    });
  for (const e of K.kinds.idea) {
    const paper = K.parent[e];
    const b = branches[fieldIndex(K.things[e].field)];
    let c: V3;
    if (paper >= 0 && tip.has(paper)) {
      // a twig off the leaf of the paper it builds on
      const [from, mid] = [tip.get(paper) as V3, K.where(paper)];
      const out: V3 = [from[0] - mid[0], from[1] - mid[1], from[2] - mid[2]];
      const len = Math.hypot(...out) || 1;
      const turn = hash(e * 19) * TAU;
      c = [from[0] + (out[0] / len) * 0.2 + 0.09 * Math.cos(turn), from[1] + (out[1] / len) * 0.2 + 0.1 + 0.08 * hash(e), from[2] + (out[2] / len) * 0.2 + 0.09 * Math.sin(turn)];
    } else if (b && K.when(e) >= b.t0) c = add(b.at(K.when(e)), [bell(e) * 0.03, 0.05 + 0.04 * hash(e * 3), bell(e + 9) * 0.03]);
    else {
      const [y, a] = [yOf(K.when(e)), hash(e * 23) * TAU];
      c = add(axis(y), [Math.cos(a) * (girth(y) + 0.04), 0, Math.sin(a) * (girth(y) + 0.04)]);
    }
    K.stand(e, c[0], c[1], c[2]);
    K.blob(e, 0.024);
  }
  for (const e of K.kinds.journal) {
    const [y, a] = [yOf(K.when(e)), fieldAngle(fieldIndex(K.things[e].field)) + 0.4];
    const c = add(axis(y), [Math.cos(a) * (girth(y) + 0.06), 0, Math.sin(a) * (girth(y) + 0.06)]);
    K.stand(e, c[0], c[1], c[2]);
    K.blob(e, 0.06);
  }
  for (const e of K.kinds.sitting) {
    const y = yOf(K.when(e));
    const [c, w] = [axis(y), girth(y) + 0.03 + 0.012 * (e % 4)];
    K.stand(e, c[0] + w, y, c[2]);
    K.each(e, (j, m, i) => K.put(i, c[0] + w * Math.cos((j / m) * TAU), y + 0.008 * Math.sin((j / m) * TAU * 2), c[2] + w * Math.sin((j / m) * TAU)));
  }
  K.kinds.person.forEach((e, n) => {
    const a = n * GOLDEN + 0.5;
    const out = 2.75 + 0.35 * hash(e * 3);
    K.stand(e, out * Math.cos(a), lerp(G + 1.3, T + 0.2, hash(e * 5 + 1)), out * Math.sin(a));
    K.blob(e, 0.05);
  });
  // what joins an idea to the paper it builds on is its twig: straight from the leaf's tip. The rest arc through the crown.
  K.thread((a, b, t, k) => {
    const th = K.threads[k];
    const [idea, paper] = K.things[th.a].kind === "idea" ? [th.a, th.b] : [th.b, th.a];
    if (K.things[idea].kind === "idea" && K.parent[idea] === paper && tip.has(paper)) {
      const [from, to] = [tip.get(paper) as V3, K.where(idea)];
      const s = idea === th.a ? 1 - t : t;
      return [lerp(from[0], to[0], s), lerp(from[1], to[1], s) + 0.03 * Math.sin(Math.PI * s), lerp(from[2], to[2], s)];
    }
    const lift = 0.2 * Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 4 * t * (1 - t);
    const pull = 1 - 0.3 * 4 * t * (1 - t);
    return [lerp(a[0], b[0], t) * pull, lerp(a[1], b[1], t) + lift, lerp(a[2], b[2], t) * pull];
  });

  // ---- words -------------------------------------------------------------------------------------------------
  const months = model.months;
  const step = Math.max(1, Math.ceil(months.length / 6));
  const labels: LocusLabel[] = [
    ...alive.map((b): LocusLabel => ({ text: `${FIELDS[b.k].toLowerCase()} ${fields[b.k].length}`, at: add(b.at(1), [b.ox * 0.3, 0.16, b.oz * 0.3]), color: fieldHex(FIELDS[b.k]) })),
    { text: "now", at: axis(T + 0.14), small: true },
    ...months.flatMap((m, k): LocusLabel[] => (m.label && k % step === 0 && m.t < 0.93 ? [{ text: m.label, at: axis(yOf(m.t)), small: true, aside: 34 }] : [])),
  ];
  return K.done(labels, { target: [0, 0.2, 0], dist: 10, pitch: 0.13 }, 3.0);
};
export default tree;
