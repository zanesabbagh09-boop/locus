// The meadow: every paper is its own small flower in a field of grass. A flower is as tall as its paper has upvotes
// and the color of its field; flowers by the same person stand together in a patch (on one person's own locus, the
// flowers of a field do). An idea is a seedling: at the foot of the flower it builds on, or at the edge of its
// author's patch. People hang over their patch as lanterns, their sittings are small rings in the grass under them,
// journals are bushes at the meadow's edge. The dust is the grass (blades of a few points each, which sway), the
// flowers' stems, and the ground.
import { FIELDS, fieldHex } from "@/lib/fields";
import { crestOf } from "@/lib/profile/crest";
import type { LocusLabel, V3 } from "../build";
import type { FormBuilder } from "../forms";
import { bell, clamp, fieldAngle, fieldIndex, hash, kit, lerp, mix, GOLDEN, MOVES, TAU } from "./kit";

const G = -1.15; // the ground
const R = 2.6; // how far the meadow goes
const GREEN: V3 = [0.42, 0.62, 0.28];

const meadow: FormBuilder = (model, ctx) => {
  const K = kit(model, ctx, 0x6d656164);
  const r = K.random;
  const ground = (x: number, z: number) => G + 0.07 * Math.sin(x * 1.1 + 0.5) * Math.cos(z * 0.9);
  const wave = (x: number, z: number) => (x * 0.35 + z * 0.2) / TAU; // the wind crosses the meadow: a blade's sway starts when it reaches it

  // ---- patches: one for each person (or, on one person's own, each field) -----------------------------------
  const keyOf = (e: number) => (ctx.mine ? (K.things[e].field ?? "Other") : (K.things[e].authorId ?? ""));
  const groups = new Map<string, { key: string; papers: number[]; ideas: number[]; first: number; x: number; z: number; wide: number; tall: number }>();
  const group = (e: number) => {
    const key = keyOf(e);
    let g = groups.get(key);
    if (!g) groups.set(key, (g = { key, papers: [], ideas: [], first: K.things[e].date, x: 0, z: 0, wide: 0.3, tall: 0 }));
    g.first = Math.min(g.first, K.things[e].date);
    return g;
  };
  for (const e of K.kinds.paper) group(e).papers.push(e);
  for (const e of K.kinds.idea) if (K.parent[e] < 0) group(e).ideas.push(e);
  const patches = [...groups.values()].sort((a, b) => b.papers.length + b.ideas.length * 0.4 - (a.papers.length + a.ideas.length * 0.4) || a.first - b.first);
  const area = (g: (typeof patches)[number]) => g.papers.length + 0.4 * g.ideas.length + 1.2;
  const total = patches.reduce((a, g) => a + area(g), 0) || 1;
  let before = 0;
  patches.forEach((g, n) => {
    // the biggest in the middle, the rest spiralling out, each as much ground as it has flowers
    const out = R * 0.84 * Math.sqrt((before + area(g) / 2) / total);
    before += area(g);
    const a = patches.length === 1 ? 0 : n * GOLDEN;
    [g.x, g.z] = n === 0 ? [0, 0] : [out * Math.cos(a), out * Math.sin(a)];
    g.wide = clamp(R * 0.8 * Math.sqrt(area(g) / total), 0.22, 1.9);
    g.papers.sort((p, q) => K.things[p].date - K.things[q].date);
  });

  // ---- the grass and the ground ------------------------------------------------------------------------------
  const perBlade = 6;
  for (let blade = 0, n = Math.floor(K.share(0.6) / perBlade); blade < n; blade++) {
    const [a, out] = [r() * TAU, R * 1.08 * Math.sqrt(r())];
    const [x, z] = [out * Math.cos(a), out * Math.sin(a)];
    const [tall, lean, tone] = [0.08 + 0.2 * r() * r(), r() * TAU, r()];
    const color = mix([0.28, 0.48, 0.2], [0.58, 0.74, 0.32], tone);
    for (let j = 0; j < perBlade; j++) {
      const u = j / (perBlade - 1);
      const bend = 0.05 * u * u;
      const i = K.speck(x + bend * Math.cos(lean), ground(x, z) + tall * u, z + bend * Math.sin(lean), 1, 0.3 + 0.4 * u, 0, color);
      if (i >= 0 && j > 1) K.moving(i, MOVES.sway, wave(x, z), 0.022 * u * u, 0, 0.012 * u * u);
    }
  }
  for (let i = 0, n = K.share(0.05); i < n; i++) {
    const [a, out] = [r() * TAU, R * 1.1 * Math.sqrt(r())];
    K.speck(out * Math.cos(a), ground(out * Math.cos(a), out * Math.sin(a)) + bell(i) * 0.004, out * Math.sin(a), 1, 0.1, 0, [0.4, 0.4, 0.34]);
  }

  // ---- the flowers -------------------------------------------------------------------------------------------
  const papers = K.kinds.paper.length;
  const perStem = papers ? clamp(Math.floor(K.share(0.12) / papers), 0, 22) : 0;
  const foot = new Map<number, V3>();
  for (const g of patches)
    g.papers.forEach((e, n) => {
      const [out, a] = [g.wide * 0.9 * Math.sqrt((n + 0.5) / g.papers.length), n * GOLDEN + hash(e) * 0.4];
      const [x, z] = [g.x + out * Math.cos(a), g.z + out * Math.sin(a)];
      const base: V3 = [x, ground(x, z), z];
      const tall = 0.24 + 1.05 * (1 - Math.exp(-K.ups(e) / 5)) + 0.07 * hash(e * 7);
      const lean = hash(e * 13) * TAU;
      const head: V3 = [x + 0.07 * tall * Math.cos(lean), base[1] + tall, z + 0.07 * tall * Math.sin(lean)];
      g.tall = Math.max(g.tall, tall);
      foot.set(e, base);
      const phase = wave(x, z);
      const swing = 0.012 + 0.012 * tall;
      for (let j = 0; j < perStem; j++) {
        const u = (j + 0.5) / perStem;
        const i = K.speck(lerp(base[0], head[0], u * u), lerp(base[1], head[1], u), lerp(base[2], head[2], u * u), 1.2, 0.85, K.when(e), GREEN);
        if (i >= 0) K.moving(i, MOVES.sway, phase, swing * u * u, 0, swing * 0.5 * u * u);
      }
      K.stand(e, head[0], head[1], head[2]);
      // five petals, cupped (the mark's rose: r = cos 5θ/2), with the rest of it the heart
      const wide = clamp(0.055 + 0.0055 * Math.sqrt(K.points(e)), 0.065, 0.19);
      K.each(e, (_, __, i) => {
        const [turn, u] = [hash(i * 3 + 1) * TAU, hash(i * 3 + 2)];
        const out2 = wide * (0.22 + 0.78 * Math.abs(Math.cos(2.5 * turn + lean))) * Math.sqrt(u);
        K.put(i, head[0] + out2 * Math.cos(turn), head[1] + 0.42 * out2 + 0.01 * bell(i), head[2] + out2 * Math.sin(turn));
      });
      K.all(e, (i) => K.moving(i, MOVES.sway, phase, swing, 0, swing * 0.5));
    });

  // ---- seedlings, lanterns, rings, bushes --------------------------------------------------------------------
  const seedling = (e: number, x: number, z: number) => {
    const y = ground(x, z);
    const turn = hash(e * 31) * TAU;
    K.stand(e, x, y + 0.075, z);
    K.each(e, (j, _, i) => {
      // two seed leaves on a short stalk
      const [side, u] = [j % 2 ? 1 : -1, hash(i * 3)];
      if (j % 5 === 0) return K.put(i, x, y + 0.07 * u, z);
      K.put(i, x + side * 0.055 * u * Math.cos(turn), y + 0.07 + 0.035 * Math.sin(Math.PI * u * 0.8), z + side * 0.055 * u * Math.sin(turn));
    });
  };
  for (const e of K.kinds.idea) {
    const paper = K.parent[e];
    const at = paper >= 0 ? foot.get(paper) : undefined;
    const a = hash(e * 17) * TAU;
    if (at) seedling(e, at[0] + (0.09 + 0.07 * hash(e * 5)) * Math.cos(a), at[2] + (0.09 + 0.07 * hash(e * 5)) * Math.sin(a));
    else {
      const g = groups.get(keyOf(e));
      const out = (g?.wide ?? 0.3) * (0.98 + 0.22 * hash(e * 5));
      seedling(e, (g?.x ?? 0) + out * Math.cos(a), (g?.z ?? 0) + out * Math.sin(a));
    }
  }
  const patchOf = (e: number) => (ctx.mine ? patches[0] : groups.get(K.things[e].authorId ?? ""));
  for (const e of K.kinds.person) {
    const g = patchOf(e);
    const [x, z] = g ? [ctx.mine ? 0 : g.x, ctx.mine ? 0 : g.z] : [R * 0.95 * Math.cos(hash(e) * TAU), R * 0.95 * Math.sin(hash(e) * TAU)];
    K.stand(e, x, G + 0.55 + (g ? (ctx.mine ? Math.max(...patches.map((p) => p.tall)) : g.tall) : 0.3) + 0.12 * hash(e * 3), z);
    K.blob(e, 0.045);
  }
  for (const e of K.kinds.sitting) {
    const owner = K.parent[e];
    const g = owner >= 0 ? patchOf(owner) : undefined;
    const [a, out] = [hash(e * 41) * TAU, (g?.wide ?? 0.4) * (0.3 + 0.6 * hash(e * 43))];
    const [x, z] = [(g?.x ?? 0) + out * Math.cos(a), (g?.z ?? 0) + out * Math.sin(a)];
    const y = ground(x, z) + 0.012;
    K.stand(e, x + 0.05, y, z);
    K.each(e, (j, m, i) => K.put(i, x + 0.05 * Math.cos((j / m) * TAU), y, z + 0.05 * Math.sin((j / m) * TAU)));
  }
  K.kinds.journal.forEach((e, n) => {
    const a = fieldAngle(fieldIndex(K.things[e].field)) + 0.12 * (n % 3);
    const [x, z] = [R * 1.0 * Math.cos(a), R * 1.0 * Math.sin(a)];
    K.stand(e, x, ground(x, z) + 0.12, z);
    K.blob(e, 0.085, 0.7);
  });
  K.arcs(0.32, 0);

  // ---- words: whose patch (or which field's) -----------------------------------------------------------------
  const labels: LocusLabel[] = patches
    .filter((g) => g.papers.length > 0)
    .slice(0, 14)
    .map((g): LocusLabel => {
      const who = ctx.mine ? null : K.byId.get(`person:${g.key}`);
      return {
        text: ctx.mine ? `${g.key.toLowerCase()} ${g.papers.length}` : who !== undefined && who !== null ? K.things[who].title : "someone",
        at: [g.x, G + g.tall + (ctx.mine ? 0.42 : 0.78), g.z],
        color: ctx.mine ? fieldHex((FIELDS as readonly string[]).includes(g.key) ? g.key : "Other") : crestOf(g.key).outer,
        small: !ctx.mine && g.papers.length < 2,
      };
    });
  return K.done(labels, { target: [0, -0.55, 0], dist: 9.9, pitch: 0.32 }, 2.95);
};
export default meadow;
