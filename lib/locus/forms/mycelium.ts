// Mycelium: seen underground. Papers (and ideas) are nodes; what cites or builds on what is a glowing thread between
// two of them, and pulses of light travel along each thread, from the one that cites to the one it cites. The more a
// node is joined to, the nearer the middle it sits; one joined to nothing is out at the edge. People are the
// mushrooms that come up through the soil, over the middle of what they've written. The dust is the web itself: the
// pale hyphae that run from each node to its neighbours and fray out into the soil, the grains of the soil, and the
// line of the surface.
import { FIELDS, fieldHex } from "@/lib/fields";
import type { LocusLabel, V3 } from "../build";
import type { FormBuilder } from "../forms";
import { bell, clamp, fieldAngle, fieldIndex, fieldRgb, hash, kit, lerp, mix, title, GOLDEN, TAU } from "./kit";

const R = 2.9; // how far out the web goes
const SOIL = 1.25; // the surface
const DEEP = -1.7;
const PALE: V3 = [0.86, 0.83, 0.72];

const mycelium: FormBuilder = (model, ctx) => {
  const K = kit(model, ctx, 0x6d796365);
  const r = K.random;

  // ---- the nodes: the most joined in the middle --------------------------------------------------------------
  const joins = new Int32Array(K.E);
  for (const th of K.threads) {
    joins[th.a]++;
    joins[th.b]++;
  }
  const nodes = [...K.kinds.paper, ...K.kinds.idea.filter((e) => joins[e] > 0 || K.parent[e] < 0)];
  nodes.sort((a, b) => joins[b] - joins[a] || K.things[a].date - K.things[b].date);
  const N = nodes.length;
  const isNode = new Set(nodes);
  const top = Math.max(1, joins[nodes[0] ?? 0] ?? 1);
  nodes.forEach((e, n) => {
    // out by its rank, round by its field (with room to spread), down by its own chance: a lens of soil
    const out = N === 1 ? 0 : R * (0.1 + 0.9 * Math.sqrt((n + 0.5) / N)) * (joins[e] ? 0.82 : 1);
    const a = fieldAngle(fieldIndex(K.things[e].field)) + (hash(e * 7) - 0.5) * 0.74 + (n < 3 ? n * 2.1 : 0);
    const depth = lerp(SOIL - 0.5, DEEP + 0.25, 0.5 + 0.5 * Math.sin(n * GOLDEN * 1.7)) * (0.55 + 0.45 * (out / R));
    K.stand(e, out * Math.cos(a), depth - 0.25, out * Math.sin(a) * 0.86);
    const paper = K.things[e].kind === "paper";
    const wide = (paper ? 0.05 : 0.026) + 0.05 * Math.sqrt(joins[e] / top);
    const c = K.where(e);
    K.each(e, (j, m, i) => {
      // a knot of threads: short hairs going out from it, denser at the middle
      const [u, turn, tilt] = [Math.pow(hash(i * 3), 0.6), (j % 14) * GOLDEN + 0.3 * hash(i * 3 + 1), Math.acos(1 - 2 * (((j % 14) + 0.5) / 14))];
      const long = wide * (j < m * 0.45 ? 0.8 * hash(i * 3 + 2) : 0.6 + 1.5 * u);
      K.put(i, c[0] + long * Math.sin(tilt) * Math.cos(turn), c[1] + long * Math.cos(tilt), c[2] + long * Math.sin(tilt) * Math.sin(turn));
    });
    if (joins[e] > 2) K.resize(e, 1 + 0.25 * Math.min(1, joins[e] / top));
  });
  // an idea that builds on a paper and is joined to nothing else hangs just off it (done() would too, but closer)
  for (const e of K.kinds.idea) {
    if (isNode.has(e)) continue;
    const p = K.parent[e];
    const [c, a] = [K.where(p), hash(e * 29) * TAU];
    K.stand(e, c[0] + 0.24 * Math.cos(a), c[1] - 0.1 - 0.12 * hash(e), c[2] + 0.24 * Math.sin(a));
    K.blob(e, 0.022);
  }

  // ---- the hyphae: from every node to its nearest neighbours, wandering ---------------------------------------
  const wander = (a: V3, b: V3, t: number, seed: number): V3 => {
    const len = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const k = Math.sin(Math.PI * t);
    const w = 0.07 * len * k;
    return [
      lerp(a[0], b[0], t) + w * Math.sin(t * 9 + seed * 7) + 0.02 * k * Math.sin(t * 31 + seed),
      lerp(a[1], b[1], t) + w * Math.sin(t * 7 + seed * 3 + 1) - 0.1 * len * k,
      lerp(a[2], b[2], t) + w * Math.cos(t * 8 + seed * 5),
    ];
  };
  const pairs: [number, number, number][] = []; // a, b, how long
  const seen = new Set<string>();
  for (const e of nodes) {
    const c = K.where(e);
    const near = nodes
      .filter((o) => o !== e)
      .map((o) => {
        const p = K.where(o);
        return [o, Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2])] as [number, number];
      })
      .sort((a, b) => a[1] - b[1])
      .slice(0, N > 60 ? 2 : 3);
    for (const [o, d] of near) {
      const key = e < o ? `${e}:${o}` : `${o}:${e}`;
      if (seen.has(key) || d > 2.2) continue;
      seen.add(key);
      pairs.push([e, o, d]);
    }
  }
  const whole = pairs.reduce((a, p) => a + p[2], 0) || 1;
  const web = K.share(0.42);
  pairs.forEach(([a, b, d], n) => {
    const [pa, pb] = [K.where(a), K.where(b)];
    const born = Math.max(K.when(a), K.when(b));
    const strands = 2;
    for (let i = 0, m = Math.round((web * d) / whole); i < m; i++) {
      const strand = i % strands;
      const p = wander(pa, pb, r(), n * 3 + strand * 1.7);
      K.speck(p[0], p[1], p[2], 1, strand ? 0.24 : 0.5, born, PALE);
    }
  });
  // …and fraying out from each node into the soil: a few forking hairs, the color of its field
  const hairs = K.share(0.3);
  nodes.forEach((e, n) => {
    const [c, color] = [K.where(e), mix(fieldRgb(fieldIndex(K.things[e].field)), PALE, 0.45)];
    const count = Math.round((hairs / Math.max(1, N)) * (0.6 + 0.8 * Math.sqrt(joins[e] / top)));
    const arms = 5 + (joins[e] > 0 ? 3 : 0);
    for (let i = 0; i < count; i++) {
      const arm = i % arms;
      const [turn, tilt] = [arm * GOLDEN + n, Math.acos(1 - 2 * ((arm + 0.5) / arms))];
      const s = Math.pow(r(), 0.7);
      const fork = i % 3 === 0 ? 0 : (i % 3 === 1 ? 1 : -1) * 0.5 * Math.max(0, s - 0.4);
      const long = (0.28 + 0.34 * hash(n * 17 + arm)) * s;
      const a = turn + fork + 0.5 * Math.sin(s * 5 + arm);
      K.speck(c[0] + long * Math.sin(tilt) * Math.cos(a), Math.min(SOIL - 0.02, c[1] + long * Math.cos(tilt) * 0.7 + 0.03 * Math.sin(s * 9 + arm)), c[2] + long * Math.sin(tilt) * Math.sin(a), 1, 0.42 * (1 - 0.75 * s), K.when(e), color);
    }
  });
  // the soil: grains all through it, and the line of the surface
  for (let i = 0, n = K.share(0.1); i < n; i++) {
    const [a, out] = [r() * TAU, R * 1.12 * Math.sqrt(r())];
    K.speck(out * Math.cos(a), lerp(DEEP - 0.1, SOIL, r()), out * Math.sin(a) * 0.86, 1, 0.07 + 0.06 * r(), 0, [0.5, 0.44, 0.36]);
  }
  for (let i = 0, n = K.share(0.1); i < n; i++) {
    const [a, out] = [r() * TAU, R * 1.14 * Math.sqrt(r())];
    K.speck(out * Math.cos(a), SOIL + bell(i) * 0.012 + 0.03 * Math.sin(out * 3 + a), out * Math.sin(a) * 0.86, 1, 0.2, 0, [0.6, 0.52, 0.4]);
  }

  // ---- people: the mushrooms that come up ----------------------------------------------------------------------
  for (const e of K.kinds.person) {
    const theirs = nodes.filter((o) => K.things[o].authorId === K.things[e].authorId);
    const mid = [0, 0];
    for (const o of theirs) {
      mid[0] += K.where(o)[0];
      mid[1] += K.where(o)[2];
    }
    const turn = hash(e * 3) * TAU;
    const [x, z] = theirs.length ? [(mid[0] / theirs.length) * 0.9 + 0.12 * Math.cos(turn), (mid[1] / theirs.length) * 0.9 + 0.12 * Math.sin(turn)] : [R * 0.98 * Math.cos(turn), R * 0.84 * Math.sin(turn)];
    const tall = 0.26 + 0.05 * Math.sqrt(theirs.length);
    const cap = clamp(0.07 + 0.012 * Math.sqrt(K.points(e)), 0.08, 0.2);
    K.stand(e, x, SOIL + tall, z);
    K.each(e, (j, m, i) => {
      if (j < m * 0.3) return K.put(i, x + bell(i) * 0.008, SOIL + tall * hash(i * 3), z + bell(i + 5) * 0.008); // the stalk
      const [u, a] = [Math.sqrt(hash(i * 3 + 1)), hash(i * 3 + 2) * TAU];
      K.put(i, x + cap * u * Math.cos(a), SOIL + tall + 0.5 * cap * (1 - u * u), z + cap * u * Math.sin(a)); // the cap
    });
  }

  // ---- the threads: they glow, and light runs along them (from the one that cites to the one it cites) ---------
  K.thread((a, b, t, k) => wander(a, b, t, k * 1.3 + 0.5), { size: 1.25, alpha: 1.7, pulse: 1 });

  // ---- words ---------------------------------------------------------------------------------------------------
  const counts = FIELDS.map(() => 0);
  for (const e of K.kinds.paper) counts[fieldIndex(K.things[e].field)]++;
  const labels: LocusLabel[] = [
    ...nodes
      .slice(0, 2)
      .filter((e) => joins[e] > 0)
      .map((e, n): LocusLabel => ({ text: `${title(K.things[e], 22)}: ${joins[e]} ${joins[e] === 1 ? "thread" : "threads"}`, at: [K.where(e)[0], K.where(e)[1] + 0.22, K.where(e)[2]], small: n > 0, aside: n ? 24 : 0 })),
    ...FIELDS.flatMap((f, k): LocusLabel[] => (counts[k] ? [{ text: `${f.toLowerCase()} ${counts[k]}`, at: [R * 1.2 * Math.cos(fieldAngle(k)), -0.2, R * 1.03 * Math.sin(fieldAngle(k))], color: fieldHex(f) }] : [])),
    { text: "the surface", at: [-R * 0.9, SOIL + 0.12, R * 0.6], small: true },
  ];
  return K.done(labels, { target: [0, -0.1, 0], dist: 10.2, pitch: 0.36 }, 3.2);
};
export default mycelium;
