// Dandelion: a seed head. Each paper is a seed on the globe (a stalk from the middle, a tuft at the surface), the
// papers of a field together in a band. A paper that someone else has built on or cited has come off: it's on the
// wind, part of the way to whoever did it (the further, the more of them), and a stream of dots runs from the place
// it left to that person. On one person's own locus the people it flies to aren't on the map, so they're named
// where the wind takes it. An idea that builds on nothing is a seed that hasn't opened yet, in at the middle. The
// dust is the rest of the head (the faint seeds between), the stem, the leaves at its foot, and the wind.
import { crestOf } from "@/lib/profile/crest";
import type { LocusLabel, V3 } from "../build";
import type { FormBuilder } from "../forms";
import { bell, clamp, fieldIndex, fieldRgb, hash, kit, lerp, mix, turned, GOLDEN, MOVES, TAU } from "./kit";

const G = -1.95; // the ground
const C: V3 = [-0.75, 0.7, 0]; // the middle of the head
const R = 1.28;
const WHITE: V3 = [0.95, 0.95, 0.9];
const STEM: V3 = [0.5, 0.68, 0.36];

const dandelion: FormBuilder = (model, ctx) => {
  const K = kit(model, ctx, 0x64616e64);
  const r = K.random;
  const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const unit = (v: V3): V3 => {
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  };
  // a seed: a stalk from `foot` along `dir`, and a tuft opening at its end (u along a hair, which of the hairs)
  const seed = (foot: V3, dir: V3, long: number, tuft: number) => {
    const side = unit([dir[1] - dir[2], dir[2] - dir[0], dir[0] - dir[1]]);
    const other: V3 = [dir[1] * side[2] - dir[2] * side[1], dir[2] * side[0] - dir[0] * side[2], dir[0] * side[1] - dir[1] * side[0]];
    const top = add(foot, dir, long);
    return {
      top,
      stalk: (u: number) => add(foot, dir, long * u),
      hair: (u: number, which: number, of: number): V3 => {
        const a = (which / of) * TAU;
        const [w, h] = [tuft * u, tuft * 0.62 * u * (0.5 + 0.5 * u)];
        return [top[0] + dir[0] * h + (side[0] * Math.cos(a) + other[0] * Math.sin(a)) * w, top[1] + dir[1] * h + (side[1] * Math.cos(a) + other[1] * Math.sin(a)) * w, top[2] + dir[2] * h + (side[2] * Math.cos(a) + other[2] * Math.sin(a)) * w];
      },
    };
  };
  const onGlobe = (n: number, of: number): V3 => {
    const y = 1 - (2 * (n + 0.5)) / of;
    const [w, a] = [Math.sqrt(1 - y * y), n * GOLDEN];
    return [w * Math.cos(a), y, w * Math.sin(a)];
  };

  // ---- who built on or cited what ------------------------------------------------------------------------------
  const takers = new Map<number, string[]>(); // a paper → the people (ids) who did, each once
  const names = new Map<string, string>();
  const took = (paper: number, who: string | null, name: string) => {
    if (!who || who === K.things[paper].authorId) return;
    names.set(who, name);
    const list = takers.get(paper) ?? [];
    if (!list.includes(who)) list.push(who);
    takers.set(paper, list);
  };
  if (ctx.mine && ctx.site) {
    // on one person's own locus the map holds only their work: who built on it is read from the whole site's
    const mine = new Map(K.kinds.paper.map((e) => [K.things[e].id.slice("paper:".length), e]));
    const slugOf = new Map(ctx.site.papers.map((p) => [p.slug, p]));
    for (const idea of ctx.site.ideas) if (idea.buildsOn && mine.has(idea.buildsOn)) took(mine.get(idea.buildsOn) as number, idea.authorId, idea.authorName);
    for (const [slug, cited] of Object.entries(ctx.site.cites)) {
      const from = slugOf.get(slug);
      if (from) for (const other of cited) if (slugOf.has(other) && mine.has(slugOf.get(other)?.id ?? "")) took(mine.get(slugOf.get(other)?.id ?? "") as number, from.authorId, from.authorName);
    }
  } else
    for (const th of K.threads) {
      const [a, b] = [K.things[th.a], K.things[th.b]];
      if (b.kind === "paper" && (a.kind === "paper" || a.kind === "idea")) took(th.b, a.authorId, a.authorName);
    }

  // where each of them is, downwind: the ones who did it most, nearest the middle of the sky
  const tally = new Map<string, number>();
  for (const list of takers.values()) for (const who of list) tally.set(who, (tally.get(who) ?? 0) + 1);
  const downwind = [...tally.keys()].sort((a, b) => (tally.get(b) ?? 0) - (tally.get(a) ?? 0) || (a < b ? -1 : 1));
  const spot = new Map<string, V3>();
  downwind.forEach((who, n) => {
    const [ring, a] = [Math.sqrt((n + 0.5) / downwind.length), n * GOLDEN];
    spot.set(who, [2.5 + 0.55 * hash(n * 7 + 1) + 0.25 * ring, 0.55 + 1.45 * ring * Math.sin(a), 1.5 * ring * Math.cos(a)]);
  });

  // ---- the papers: seeds, a field's together ---------------------------------------------------------------------
  const papers = [...K.kinds.paper].sort((a, b) => fieldIndex(K.things[a].field) - fieldIndex(K.things[b].field) || K.things[a].date - K.things[b].date);
  const P = Math.max(papers.length, 1);
  const flown: { e: number; from: V3; to: V3 }[] = [];
  papers.forEach((e, n) => {
    const dir = onGlobe(n, P);
    const gone = takers.get(e);
    const tuft = clamp(0.11 + 0.012 * Math.sqrt(K.points(e)), 0.12, 0.24);
    let s: ReturnType<typeof seed>;
    if (gone?.length) {
      // off on the wind: toward the middle of the people who took it, hanging from its tuft
      const to: V3 = [0, 0, 0];
      for (const who of gone) for (let k = 0; k < 3; k++) to[k] += (spot.get(who) as V3)[k] / gone.length;
      const from = add(C, dir, R * 0.86);
      const far = clamp(0.42 + 0.14 * gone.length + 0.1 * hash(e * 3), 0.4, 0.86);
      const at: V3 = [lerp(from[0], to[0], far), lerp(from[1], to[1], far) + 0.25 * Math.sin(Math.PI * far), lerp(from[2], to[2], far)];
      s = seed(add(at, [-0.1, -0.3, 0]), unit([0.3, 0.95, 0.06 * bell(e)]), 0.3, tuft);
      flown.push({ e, from, to });
    } else s = seed(add(C, dir, 0.1), dir, R * 0.86 - 0.1, tuft);
    K.stand(e, s.top[0], s.top[1], s.top[2]);
    const hairs = 11;
    K.each(e, (j, m, i) => {
      const p = j < m * 0.16 ? s.stalk(hash(i * 3)) : s.hair(j % 4 === 0 ? 1 : Math.pow(hash(i * 3 + 1), 0.6), j % hairs, hairs);
      K.put(i, p[0], p[1], p[2]);
    });
    if (gone?.length) K.all(e, (i) => K.moving(i, MOVES.sway, hash(e * 11), 0.035, 0.02, 0.012));
  });

  // ---- the dust --------------------------------------------------------------------------------------------------
  // the rest of the head: faint seeds between the papers'
  const others = 150;
  const perSeed = Math.floor(K.share(0.46) / others);
  for (let n = 0; n < others; n++) {
    const dir = onGlobe(n, others);
    const s = seed(add(C, dir, 0.1), dir, R * (0.8 + 0.05 * hash(n)) - 0.1, 0.15);
    const born = n / others;
    for (let i = 0; i < perSeed; i++) {
      const p = i % 6 === 0 ? s.stalk(r()) : s.hair(i % 5 === 1 ? 1 : Math.pow(r(), 0.6), i % 9, 9);
      K.speck(p[0], p[1], p[2], 1, i % 6 === 0 ? 0.14 : i % 5 === 1 ? 0.42 : 0.18, born, WHITE);
    }
  }
  for (let i = 0, n = K.share(0.03); i < n; i++) {
    const d = unit([bell(i), bell(i + 3), bell(i + 7)]);
    K.speck(C[0] + d[0] * 0.1 * Math.pow(r(), 0.4), C[1] + d[1] * 0.085 * Math.pow(r(), 0.4), C[2] + d[2] * 0.1 * Math.pow(r(), 0.4), 1.1, 0.5, 0, [0.9, 0.84, 0.6]);
  }
  // the stem (hollow: its two edges read brightest), bending a little, and the toothed leaves at its foot
  const stem = (u: number): V3 => [lerp(-0.35, C[0], u) + 0.22 * Math.sin(Math.PI * u), lerp(G, C[1] - 0.09, u), 0.05 * Math.sin(u * 4)];
  for (let i = 0, n = K.share(0.1); i < n; i++) {
    const [u, a] = [r(), r() * TAU];
    const p = stem(u);
    K.speck(p[0] + 0.03 * Math.cos(a), p[1], p[2] + 0.03 * Math.sin(a), 1.1, 0.24 + 0.2 * Math.abs(Math.cos(a)), 0, STEM);
  }
  for (let leaf = 0, n = K.share(0.13); leaf < 9; leaf++) {
    const [a, long] = [leaf * GOLDEN, 0.75 + 0.7 * hash(leaf * 5)];
    for (let i = 0; i < n / 9; i++) {
      const u = Math.pow(r(), 0.8);
      const teeth = 0.045 + 0.13 * Math.sin(Math.PI * Math.pow(u, 0.7)) * (0.45 + 0.55 * Math.abs(Math.sin(u * 16)));
      const v = i % 3 === 0 ? 0 : (i % 3 === 1 ? 1 : -1) * (i % 2 ? 1 : r());
      const [x, z] = [-0.35 + long * u * Math.cos(a) - teeth * v * Math.sin(a), long * u * Math.sin(a) + teeth * v * Math.cos(a)];
      K.speck(x, G + 0.02 + 0.3 * long * Math.sin(Math.PI * u) * 0.5, z, 1, i % 3 === 0 ? 0.34 : 0.2, 0, mix(STEM, [0.3, 0.52, 0.24], 0.5));
    }
  }
  for (let i = 0, n = K.share(0.04); i < n; i++) {
    const [a, out] = [r() * TAU, 3.2 * Math.sqrt(r())];
    K.speck(out * Math.cos(a), G + bell(i) * 0.006, out * Math.sin(a), 1, 0.08, 0, [0.42, 0.45, 0.38]);
  }
  // the wind: from where each seed left, past it, to whoever took it; and loose fluff blown off the head
  const stream = flown.length ? Math.floor(K.share(0.17) / flown.length) : 0;
  for (const { e, from, to } of flown) {
    const color = mix(fieldRgb(fieldIndex(K.things[e].field)), WHITE, 0.35);
    for (let i = 0; i < stream; i++) {
      const j = K.speck(from[0] + bell(i * 3 + e) * 0.03, from[1] + bell(i * 3 + e + 1) * 0.03, from[2] + bell(i * 3 + e + 2) * 0.03, 1.1, 0.5, K.when(e), color);
      if (j >= 0) K.moving(j, MOVES.wind, hash(e * 131 + i * 17), to[0] - from[0] + bell(i + 9) * 0.08, to[1] - from[1] + bell(i + 11) * 0.08, to[2] - from[2] + bell(i + 13) * 0.08);
    }
  }
  for (let i = 0, n = K.share(0.05); i < n; i++) {
    const dir = onGlobe(i, n);
    const from = add(C, dir, R * 0.95);
    const j = K.speck(from[0], from[1], from[2], 1, 0.3, 0, WHITE);
    if (j >= 0) K.moving(j, MOVES.wind, hash(i * 7 + 3), 3.2 + 1.2 * r(), 0.6 * (r() - 0.3), 1.6 * (r() - 0.5));
  }

  // ---- ideas, people, journals -----------------------------------------------------------------------------------
  let closed = 0;
  for (const e of K.kinds.idea) {
    const paper = K.parent[e];
    if (paper >= 0) {
      // it builds on a paper: a small seed of its own, just downwind of that one
      const [c, a] = [K.where(paper), hash(e * 19) * TAU];
      K.stand(e, c[0] + 0.2 + 0.1 * hash(e * 3), c[1] + 0.1 * Math.sin(a), c[2] + 0.1 * Math.cos(a));
    } else {
      const dir = onGlobe(closed++, Math.max(12, K.kinds.idea.length));
      K.stand(e, C[0] + dir[0] * 0.3, C[1] + dir[1] * 0.3, C[2] + dir[2] * 0.3);
    }
    K.blob(e, 0.022);
  }
  let idle = 0;
  for (const e of K.kinds.person) {
    const at = spot.get(K.things[e].authorId ?? "");
    if (at) K.stand(e, at[0], at[1], at[2]);
    else {
      // nobody's taken up anything of theirs yet, and they've taken up nothing: on the ground, round the leaves
      const [a, out] = [idle * GOLDEN + 2, 1.5 + 0.45 * Math.sqrt(idle)];
      idle++;
      K.stand(e, -0.35 + out * Math.cos(a), G + 0.22 + 0.1 * hash(e), out * Math.sin(a) * 0.9);
    }
    K.blob(e, 0.05);
  }
  K.kinds.journal.forEach((e, n) => {
    const p = stem(0.2 + 0.11 * n);
    K.stand(e, p[0] + 0.1, p[1], p[2]);
    K.blob(e, 0.045);
  });
  K.arcs(0.16, 0);

  // ---- words -----------------------------------------------------------------------------------------------------
  const labels: LocusLabel[] = [];
  if (flown.length) labels.push({ text: `on the wind: ${flown.length} built on or cited`, at: [1.1, 2.35, 0] });
  else labels.push({ text: "nothing built on or cited yet: every seed is still on the head", at: [C[0], C[1] + R + 0.4, 0], small: true });
  if (ctx.mine) for (const who of downwind.slice(0, 8)) labels.push({ text: names.get(who) ?? "someone", at: add(spot.get(who) as V3, [0, 0.16, 0]), color: crestOf(who).outer, small: true });
  return turned(K.done(labels, { target: [0.55, 0.05, 0], dist: 10.8, pitch: 0.1 }, 3.25)); // (built with the wind along x: turned to blow across the screen)
};
export default dandelion;
