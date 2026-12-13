// The fern: one frond for each field, coming up from the crown and arching outward, its tip still curled. The papers
// of a field are its leaflets in the order they were published, the oldest at the foot and the newest at the tip that
// is uncurling; a field with more papers has a longer frond, and one with none is a fiddlehead that hasn't opened.
// An idea that builds on a paper is a spore under its leaflet; the rest are the scales round the foot of their
// field's frond. Journals are the crown, people stand round it. The dust is the stalk of each frond and the leaflets
// between the papers', so a frond reads as a frond however little is on it.
import { FIELDS, fieldHex } from "@/lib/fields";
import type { LocusLabel, V3 } from "../build";
import type { FormBuilder } from "../forms";
import { bell, byField, clamp, fieldAngle, fieldIndex, fieldRgb, hash, kit, lerp, mix, GOLDEN, TAU } from "./kit";

const G = -1.5; // the ground
const GREEN: V3 = [0.4, 0.66, 0.3];
const STEPS = 240;

const fern: FormBuilder = (model, ctx) => {
  const K = kit(model, ctx, 0x6665726e);
  const r = K.random;
  const fields = byField(K);
  const most = Math.max(1, ...fields.map((f) => f.length));

  // ---- a frond: its stalk in its own upright plane (out, up), found by walking a heading that turns --------------
  const fronds = fields.map((list, k) => {
    const n = list.length;
    const long = n ? 2.0 + 2.1 * Math.sqrt(n / most) : 0.75;
    const open = n ? 0.74 + 0.08 * Math.min(1, n / 8) : 0.12; // how much of it has uncurled
    const out = new Float32Array(STEPS + 1);
    const up = new Float32Array(STEPS + 1);
    const lean = new Float32Array(STEPS + 1);
    let [heading, x, y] = [1.38, 0.1, G];
    for (let i = 0; i <= STEPS; i++) {
      const s = i / STEPS;
      out[i] = x;
      up[i] = y;
      lean[i] = heading;
      const curl = Math.max(0, (s - open) / (1 - open));
      const step = (long / STEPS) * (1 - 0.86 * curl); // the coil tightens
      heading -= s < open ? (1.5 / open / STEPS) * (0.35 + 1.3 * s / open) : (9.4 / (1 - open) / STEPS) * (0.5 + curl);
      x += step * Math.cos(heading);
      y += step * Math.sin(heading);
    }
    const a = fieldAngle(k);
    const [ox, oz] = [Math.cos(a), Math.sin(a)];
    const at = (s: number): { p: V3; along: V3; size: number } => {
      const f = clamp(s, 0, 1) * STEPS;
      const [i, u] = [Math.min(STEPS - 1, Math.floor(f)), f - Math.min(STEPS - 1, Math.floor(f))];
      const [o, h, th] = [lerp(out[i], out[i + 1], u), lerp(up[i], up[i + 1], u), lerp(lean[i], lean[i + 1], u)];
      const curl = Math.max(0, (s - open) / (1 - open));
      return { p: [ox * o, h, oz * o], along: [ox * Math.cos(th), Math.sin(th), oz * Math.cos(th)], size: 1 - 0.8 * curl };
    };
    // when the frond had got as far as s: its papers' dates, the oldest at the foot
    const first = n ? K.when(list[0]) : 1;
    const reach = (rank: number) => 0.1 + (open + 0.06 - 0.1) * ((rank + 0.5) / Math.max(1, n));
    const whenAt = (s: number) => {
      if (!n) return 1;
      const f = clamp(((s - 0.1) / (open + 0.06 - 0.1)) * n - 0.5, 0, n - 1);
      const i = Math.floor(f);
      return s < 0.1 ? first : lerp(K.when(list[i]), K.when(list[Math.min(n - 1, i + 1)]), f - i);
    };
    return { k, n, long, open, at, reach, whenAt, side: [-oz, 0, ox] as V3, color: fieldRgb(k) };
  });
  type Frond = (typeof fronds)[number];
  // a leaflet: from the stalk at s out to one side, tapering; u along it, v across it
  const span = (f: Frond, s: number) => (0.16 + 0.62 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.08 + s / (f.open + 0.2))), 0.8)) * (0.42 + 0.2 * f.long) * f.at(s).size;
  const leaflet = (f: Frond, s: number, side: number, u: number, v: number, wide = 0.2): V3 => {
    const { p, along } = f.at(s);
    const long = span(f, s);
    const sweep = 0.34; // it points a little toward the tip
    const w = long * wide * Math.sin(Math.PI * Math.pow(u, 0.62)) * v;
    return [
      p[0] + side * f.side[0] * long * u + along[0] * (sweep * long * u + w),
      p[1] + along[1] * (sweep * long * u + w) - 0.3 * long * u * u,
      p[2] + side * f.side[2] * long * u + along[2] * (sweep * long * u + w),
    ];
  };

  // ---- the dust: stalks and the leaflets between ---------------------------------------------------------------
  const whole = fronds.reduce((a, f) => a + f.long, 0);
  for (const f of fronds) {
    const part = f.long / whole;
    for (let i = 0, m = Math.round(K.share(0.2) * part); i < m; i++) {
      const s = Math.pow(r(), 0.85);
      const { p, size } = f.at(s);
      const w = 0.022 * (1 - 0.7 * s) * size;
      K.speck(p[0] + bell(i) * w, p[1] + bell(i + 3) * w, p[2] + bell(i + 7) * w, 1.2, 0.75, f.whenAt(s), mix(GREEN, f.color, 0.35 + 0.4 * s));
    }
    const pairs = Math.max(8, Math.round(f.long * 15));
    const each = Math.floor((K.share(0.66) * part) / (pairs * 2));
    for (let pair = 0; pair < pairs; pair++) {
      const s = 0.07 + 0.91 * ((pair + 0.5) / pairs);
      const born = f.whenAt(s);
      const color = mix(GREEN, f.color, 0.3 + 0.45 * s);
      for (const side of [-1, 1])
        for (let i = 0; i < each; i++) {
          const kind = i % 4;
          const u = kind === 0 ? r() : Math.pow(r(), 0.8);
          const p = leaflet(f, s + (side > 0 ? 0.4 / pairs : 0), side, u, kind === 0 ? 0 : kind === 1 ? 1 : kind === 2 ? -1 : r() * 2 - 1);
          K.speck(p[0], p[1], p[2], 1, kind === 0 ? 0.55 : kind === 3 ? 0.16 : 0.46, born, color);
        }
    }
  }
  // the crown they come from, and the ground
  for (let i = 0, n = K.share(0.05); i < n; i++) {
    const [a, out] = [r() * TAU, 0.34 * Math.pow(r(), 0.6)];
    K.speck(out * Math.cos(a), G + 0.16 * Math.exp(-out * 6) + bell(i) * 0.01, out * Math.sin(a), 1.1, 0.34, 0, [0.6, 0.48, 0.3]);
  }
  for (let i = 0, n = K.share(0.06); i < n; i++) {
    const [a, out] = [r() * TAU, 0.3 + 3.0 * Math.sqrt(r())];
    K.speck(out * Math.cos(a), G + bell(i) * 0.008, out * Math.sin(a), 1, 0.09 * (1.15 - out / 3.3), 0, [0.42, 0.46, 0.38]);
  }

  // ---- what people made ----------------------------------------------------------------------------------------
  const under = new Map<number, V3>(); // beneath a paper's leaflet: where its spores are
  for (const f of fronds)
    fields[f.k].forEach((e, rank) => {
      const [s, side] = [f.reach(rank), rank % 2 ? 1 : -1];
      const mid = leaflet(f, s, side, 0.5, 0);
      K.stand(e, mid[0], mid[1], mid[2]);
      under.set(e, leaflet(f, s, side, 0.62, -0.6));
      K.each(e, (j, m, i) => {
        // its midrib, its two edges, and what's between
        const u = Math.pow(hash(i * 3), 0.75);
        const p = j < m * 0.2 ? leaflet(f, s, side, hash(i * 3), 0, 0.3) : j < m * 0.55 ? leaflet(f, s, side, u, j % 2 ? 1 : -1, 0.3) : leaflet(f, s, side, u, hash(i * 3 + 1) * 2 - 1, 0.3);
        K.put(i, p[0], p[1], p[2]);
      });
    });
  const scales = FIELDS.map(() => 0);
  for (const e of K.kinds.idea) {
    const spot = K.parent[e] >= 0 ? under.get(K.parent[e]) : undefined;
    if (spot) {
      const a = hash(e * 13) * TAU;
      K.stand(e, spot[0] + 0.05 * Math.cos(a), spot[1] - 0.06 - 0.04 * hash(e), spot[2] + 0.05 * Math.sin(a));
    } else {
      const k = fieldIndex(K.things[e].field);
      const [a, out] = [fieldAngle(k) + ((scales[k] % 5) - 2) * 0.11, 0.42 + 0.085 * Math.floor(scales[k] / 5) + 0.03 * hash(e)];
      scales[k]++;
      K.stand(e, out * Math.cos(a), G + 0.05 + 0.04 * hash(e * 3), out * Math.sin(a));
    }
    K.blob(e, 0.02);
  }
  K.kinds.journal.forEach((e, n) => {
    const a = n * GOLDEN;
    K.stand(e, 0.13 * Math.cos(a), G + 0.2 + 0.05 * (n % 3), 0.13 * Math.sin(a));
    K.blob(e, 0.045);
  });
  K.kinds.person.forEach((e, n) => {
    const [a, out] = [n * GOLDEN + 0.4, 3.0 + 0.3 * hash(e * 3)];
    K.stand(e, out * Math.cos(a), G + 0.5 + 1.5 * hash(e * 5 + 1), out * Math.sin(a));
    K.blob(e, 0.05);
  });
  K.arcs(0.3, 0.25);

  // ---- words: each frond's field, over the top of its arch -----------------------------------------------------
  const labels: LocusLabel[] = fronds.map((f): LocusLabel => {
    let [best, high] = [0, -Infinity];
    for (let i = 0; i <= 40; i++) if (f.at(i / 40).p[1] > high) [best, high] = [i / 40, f.at(i / 40).p[1]];
    const p = f.at(best).p;
    return { text: f.n ? `${FIELDS[f.k].toLowerCase()} ${f.n}` : FIELDS[f.k].toLowerCase(), at: [p[0] * 1.06, p[1] + (f.n ? 0.34 : 0.22), p[2] * 1.06], color: fieldHex(FIELDS[f.k]), small: !f.n };
  });
  const newest = fronds.filter((f) => f.n).sort((a, b) => b.long - a.long)[0];
  if (newest) labels.push({ text: "newest at the tip", at: newest.at(newest.open + 0.1).p, small: true, aside: 30 });
  return K.done(labels, { target: [0, -0.15, 0], dist: 9.8, pitch: 0.46 }, 3.0);
};
export default fern;
