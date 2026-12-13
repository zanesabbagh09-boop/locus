// The canopy: a forest seen from above. Each person is a tree's crown (on one person's own locus, each field is),
// as wide as there is in it; their papers are the bright clusters in the crown, their ideas the smaller ones toward
// its edge. A crown stands in its field's part of the forest (a person's: the field they've written most in), so
// where little or nothing has been written the crowns thin out and the floor shows: those gaps are named. The dust
// is the leaves (bunched, as a crown is from above: brighter where a bunch is highest), a little of the floor, and
// the outline of each clearing.
import { FIELDS, fieldHex } from "@/lib/fields";
import { crestOf } from "@/lib/profile/crest";
import type { LocusLabel, V3 } from "../build";
import type { FormBuilder } from "../forms";
import { bell, clamp, fieldAngle, fieldIndex, fieldRgb, hash, kit, lerp, mix, GOLDEN, TAU } from "./kit";

const R = 3.05; // how far the forest goes
const LEAF: V3 = [0.36, 0.6, 0.3];
const LIGHT = 2.5; // where the light comes from, as an angle on the ground: each bunch of leaves is lit on that side

const canopy: FormBuilder = (model, ctx) => {
  const K = kit(model, ctx, 0x63616e6f);
  const r = K.random;

  // ---- whose crown is whose --------------------------------------------------------------------------------------
  const keyOf = (e: number) => (ctx.mine ? FIELDS[fieldIndex(K.things[e].field)] : (K.things[e].authorId ?? ""));
  type Crown = { key: string; papers: number[]; ideas: number[]; weight: number; first: number; last: number; field: number; x: number; z: number; w: number; tall: number; color: V3 };
  const crowns = new Map<string, Crown>();
  const crownOf = (key: string) => {
    let c = crowns.get(key);
    if (!c) crowns.set(key, (c = { key, papers: [], ideas: [], weight: 0, first: 1, last: 0, field: 0, x: 0, z: 0, w: 0, tall: 0, color: LEAF }));
    return c;
  };
  const weigh = (e: number, by: number) => {
    const c = crownOf(keyOf(e));
    c.weight += by;
    c.first = Math.min(c.first, K.when(e));
    c.last = Math.max(c.last, K.when(e));
    return c;
  };
  for (const e of K.kinds.paper) weigh(e, 1).papers.push(e);
  for (const e of K.kinds.idea) weigh(e, 0.3).ideas.push(e);
  if (!ctx.mine) for (const e of [...K.kinds.report, ...K.kinds.note, ...K.kinds.sitting]) weigh(e, 0.08);
  const all = [...crowns.values()].filter((c) => c.key).sort((a, b) => b.weight - a.weight || (a.key < b.key ? -1 : 1));
  const total = all.reduce((a, c) => a + c.weight, 0) || 1;
  // the forest is a little over half crown: each one's share of that
  const fill = all.length === 1 ? 0.2 : 0.5;
  for (const c of all) {
    const tally = FIELDS.map(() => 0);
    for (const e of [...c.papers, ...c.ideas]) tally[fieldIndex(K.things[e].field)] += K.things[e].kind === "paper" ? 1 : 0.3;
    c.field = tally.indexOf(Math.max(...tally));
    c.w = clamp(R * Math.sqrt((fill * c.weight) / total), 0.13, 1.5);
    c.tall = 0.35 * c.w + 0.1;
    c.color = mix(LEAF, fieldRgb(c.field), ctx.mine ? 0.7 : 0.55);
  }
  // each as near its field's part of the forest as there's room: a busy field fills its part and spills over
  const placed: Crown[] = [];
  for (const c of all) {
    const a0 = fieldAngle(c.field);
    const out0 = all.length === 1 ? 0 : R * (ctx.mine ? 0.56 : 0.6);
    let found = false;
    for (let n = 0; n < 1400 && !found; n++) {
      const [out, a] = [0.075 * Math.sqrt(n), n * GOLDEN];
      const [x, z] = [out0 * Math.cos(a0) + out * Math.cos(a), out0 * Math.sin(a0) + out * Math.sin(a)];
      if (Math.hypot(x, z) + c.w > R || placed.some((p) => Math.hypot(p.x - x, p.z - z) < (p.w + c.w) * 1.07 + 0.05)) continue; // (crowns keep a little clear of each other, as they do)
      [c.x, c.z, found] = [x, z, true];
    }
    if (!found) [c.x, c.z] = [R * 0.9 * Math.cos(a0 + hash(placed.length) * 0.8), R * 0.9 * Math.sin(a0 + hash(placed.length) * 0.8)];
    placed.push(c);
  }
  // the top of a crown: a dome, lumpy with its bunches
  const dome = (c: Crown, out: number) => c.tall * Math.sqrt(Math.max(0, 1 - 0.85 * out * out));

  // ---- the leaves ------------------------------------------------------------------------------------------------
  const leaves = K.share(0.86);
  const area = placed.reduce((a, c) => a + c.w * c.w, 0) || 1;
  placed.forEach((c, n) => {
    const count = Math.round((leaves * c.w * c.w) / area);
    const bunches = clamp(Math.round(5 + 30 * c.w * c.w), 5, 70);
    const wide = (c.w * 1.3) / Math.sqrt(bunches);
    // its outline: where the crown ends and the gap begins
    const edge = Math.round(count * 0.1);
    for (let i = 0; i < edge; i++) {
      const a = r() * TAU;
      const out = c.w * (1 + 0.035 * Math.sin(7 * a + n) + 0.025 * Math.sin(13 * a + 2 * n)) + 0.004 * bell(i);
      K.speck(c.x + out * Math.cos(a), dome(c, 1), c.z + out * Math.sin(a), 1.1, 0.34 + 0.4 * (0.5 + 0.5 * Math.cos(a - LIGHT)), c.first, mix(c.color, [1, 1, 0.82], 0.2));
    }
    const each = Math.max(1, Math.floor((count - edge) / bunches));
    for (let b = 0; b < bunches; b++) {
      // a bunch: a small dome of its own on the crown's, its middle the brightest; the outer ones overhang the edge
      const [out, a] = [Math.sqrt((b + 0.5) / bunches) * (1 + 0.05 * bell(b + n * 97)), b * GOLDEN + n];
      const [bx, bz] = [c.x + (c.w - 0.85 * wide) * out * Math.cos(a), c.z + (c.w - 0.85 * wide) * out * Math.sin(a)];
      const high = dome(c, out) + 0.05 * hash(b * 31 + n);
      const born = lerp(c.first, Math.max(c.first, c.last), out * out); // a crown widens as its tree's work goes on
      const shade = 0.75 + 0.5 * hash(b * 17 + n * 3);
      for (let i = 0; i < each; i++) {
        if (i % 5 < 2) {
          // its edge, on the side the light falls on: brightest where it faces the light, gone by the far side
          const off = (r() + r() - 1) * 2.1;
          const turn = LIGHT + off;
          const d = 1 + 0.015 * bell(i + b);
          K.speck(bx + wide * d * Math.cos(turn), high, bz + wide * d * Math.sin(turn), 1.1, (0.22 + 0.78 * (1 - Math.abs(off) / 2.1)) * shade, born, mix(c.color, [1, 1, 0.82], 0.36 * (1 - Math.abs(off) / 2.1)));
        } else {
          const [d, turn] = [Math.sqrt(r()), r() * TAU];
          const lit = 0.5 + 0.5 * Math.cos(turn - LIGHT);
          K.speck(bx + wide * d * Math.cos(turn), high + 0.5 * wide * (1 - d * d), bz + wide * d * Math.sin(turn), 1, (0.12 + 0.42 * lit * d) * shade, born, mix(c.color, [1, 1, 0.82], 0.12 * lit));
        }
      }
    }
  });
  // the floor, where it shows
  for (let i = 0, n = K.share(0.07); i < n; i++) {
    const [a, out] = [r() * TAU, R * 1.04 * Math.sqrt(r())];
    K.speck(out * Math.cos(a), bell(i) * 0.006, out * Math.sin(a), 1, 0.08, 0, [0.5, 0.44, 0.34]);
  }

  // ---- the gaps: fields with little or nothing in them -----------------------------------------------------------
  const counts = FIELDS.map(() => 0);
  for (const e of K.kinds.paper) counts[fieldIndex(K.things[e].field)]++;
  const gaps: { k: number; x: number; z: number; w: number }[] = [];
  FIELDS.forEach((_, k) => {
    if (counts[k] > 0 && (ctx.mine || placed.some((c) => c.field === k))) return;
    const a = fieldAngle(k);
    const [x, z, w] = [R * 0.6 * Math.cos(a), R * 0.6 * Math.sin(a), 0.42];
    if (placed.some((c) => Math.hypot(c.x - x, c.z - z) < c.w + w * 0.5)) return; // (something else has grown over it)
    gaps.push({ k, x, z, w });
  });
  const ring = gaps.length ? Math.floor(K.share(0.06) / gaps.length) : 0;
  for (const g of gaps)
    for (let i = 0; i < ring; i++) {
      const a = (Math.floor((i / ring) * 60) / 60) * TAU; // (a dotted line)
      K.speck(g.x + g.w * Math.cos(a) + bell(i) * 0.004, 0.01, g.z + g.w * Math.sin(a) + bell(i + 3) * 0.004, 1, 0.3, 0, mix(fieldRgb(g.k), [0.6, 0.6, 0.6], 0.5));
    }

  // ---- what people made: clusters in the crown -------------------------------------------------------------------
  for (const c of placed) {
    c.papers.sort((a, b) => K.things[a].date - K.things[b].date);
    c.papers.forEach((e, n) => {
      // the first in the middle, the rest going out round it as the crown grew
      const [out, a] = [c.papers.length === 1 ? 0 : 0.86 * Math.sqrt(n / c.papers.length), n * GOLDEN + hash(e) * 0.3];
      const [x, z] = [c.x + c.w * out * Math.cos(a), c.z + c.w * out * Math.sin(a)];
      const y = dome(c, out) + 0.12;
      const wide = clamp(0.04 + 0.006 * Math.sqrt(K.points(e)), 0.05, Math.max(0.06, 0.75 * c.w / Math.sqrt(c.papers.length + 1)));
      K.stand(e, x, y, z);
      K.each(e, (j, m, i) => {
        // a rosette of leaves: five lobes
        const [turn, u] = [hash(i * 3 + 1) * TAU, Math.sqrt(hash(i * 3 + 2))];
        const lobe = wide * (0.5 + 0.5 * Math.abs(Math.cos(2.5 * turn + e))) * (j < m * 0.3 ? 1 : u);
        K.put(i, x + lobe * Math.cos(turn), y + 0.3 * wide * (1 - u * u), z + lobe * Math.sin(turn));
      });
    });
    c.ideas.forEach((e, n) => {
      const [out, a] = [0.9 + 0.12 * hash(e * 3), n * GOLDEN + 1.7 + hash(e) * 0.4];
      K.stand(e, c.x + c.w * out * Math.cos(a), dome(c, Math.min(1, out)) + 0.07, c.z + c.w * out * Math.sin(a));
      K.blob(e, 0.02, 0.5);
    });
  }
  for (const e of K.kinds.person) {
    const c = ctx.mine ? null : crowns.get(K.things[e].authorId ?? "");
    const a = hash(e * 3) * TAU;
    if (c && c.w) K.stand(e, c.x, c.tall + 0.3, c.z);
    else if (ctx.mine) K.stand(e, 0, 0.55, 0);
    else K.stand(e, R * 1.08 * Math.cos(a), 0.12, R * 1.08 * Math.sin(a)); // (nothing of theirs is a crown yet: at the forest's edge)
    K.blob(e, 0.04);
  }
  K.kinds.journal.forEach((e, n) => {
    const a = fieldAngle(fieldIndex(K.things[e].field)) + 0.22 + 0.1 * (n % 3);
    K.stand(e, R * 1.1 * Math.cos(a), 0.1, R * 1.1 * Math.sin(a));
    K.blob(e, 0.06, 0.5);
  });
  K.arcs(0.14, 0);

  // ---- words -----------------------------------------------------------------------------------------------------
  const labels: LocusLabel[] = [
    ...placed.slice(0, ctx.mine ? 8 : 12).map((c, n): LocusLabel => {
      const who = ctx.mine ? undefined : K.byId.get(`person:${c.key}`);
      return {
        text: ctx.mine ? `${c.key.toLowerCase()} ${c.papers.length}` : who !== undefined ? K.things[who].title : "someone",
        at: [c.x, c.tall + 0.5, c.z - c.w * 0.55],
        color: ctx.mine ? fieldHex(c.key) : crestOf(c.key).outer,
        small: !ctx.mine && n > 4,
      };
    }),
    ...gaps.map((g): LocusLabel => ({ text: `${FIELDS[g.k].toLowerCase()}: nothing yet`, at: [g.x, 0.05, g.z], color: fieldHex(FIELDS[g.k]), small: true })),
  ];
  return K.done(labels, { target: [0, 0, 0], dist: 10.8, pitch: 1.1 }, 3.3);
};
export default canopy;
