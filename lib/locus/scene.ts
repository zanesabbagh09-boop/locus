import { FORM, KINDS, PLACES, seasonOf, type Kind, type LocusModel, type V3 } from "./build";
import type { LocusData } from "./data";
import type { Grove } from "./grove";
import { worldOf, type ElementKey, type World, type WorldInput } from "./world";
import { fieldHex } from "@/lib/fields";
import { postKey } from "@/lib/social/endorse";
import type { PublicationSummary } from "@/lib/publications";

// \locus: a person's plant in the middle and the world round it, which grows as they write, publish and share
// (lib/locus/world.ts says what grows what). Everything is dots, the same as the plant, put into the plant's own
// model so one canvas draws it all (components/LocusMap.tsx). The plant is left exactly as it's built; the world is
// added after it, as the plant's own dust is (nobody's, can't be pressed). The spring palette (greens, sun yellow,
// petals) is the one place on the site allowed color besides the fields (DESIGN.md, The Locus).
//
// The picture is a cutaway seen a little from above: the ground at the plant's soil, its roots below, and behind it
// a horizon with the sun coming up over it. It's laid out for the way the map first looks at it (LocusMap's yaw);
// turning it turns the world with it. Each thing is born when what grew it happened, so \grow brings it in order.
// Nothing here is read from anywhere: lib/locus/extras.ts loads the counts that aren't in the site's snapshot.

export type WorldExtras = {
  followers: number;
  streak: number; // days in a row written
  days: number[]; // the days written in the last 30 (any moment in each)
  draftWords?: number; // their own locus only: what their drafts hold now
  drafts?: number[]; // …and when each was started
};

const DAY = 86_400_000;
const YAW = 0.6; // where the map looks from at first (components/LocusMap.tsx, cam.yaw)
const RIGHT: V3 = [Math.cos(YAW), 0, Math.sin(YAW)];
const BACK: V3 = [-Math.sin(YAW), 0, Math.cos(YAW)];
const SOIL = PLACES.soil;
const TAU = Math.PI * 2;
// x to the right, y up, z away from the viewer, as the map first looks: a place in the model.
const at = (x: number, y: number, z: number): V3 => [x * RIGHT[0] + z * BACK[0], y, x * RIGHT[2] + z * BACK[2]];
const rgb = (h: string): V3 => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const mix3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The spring palette (night; by day the map deepens every color as it does the plant's).
const SPRING = {
  grassLow: [0.16, 0.38, 0.15] as V3,
  grassHigh: [0.56, 0.86, 0.34] as V3,
  meadow: [0.3, 0.5, 0.26] as V3,
  horizon: [0.46, 0.62, 0.42] as V3,
  sun: [1, 0.84, 0.32] as V3,
  sunCore: [1, 0.96, 0.78] as V3,
  cloud: [0.93, 0.95, 1] as V3,
  overcast: [0.55, 0.58, 0.64] as V3,
  bird: [0.86, 0.86, 0.82] as V3,
  bee: [1, 0.76, 0.16] as V3,
  wing: [0.92, 0.97, 1] as V3,
  trunk: [0.5, 0.36, 0.24] as V3,
  leaf: [0.3, 0.62, 0.28] as V3,
  leafLight: [0.52, 0.8, 0.36] as V3,
  water: [0.36, 0.64, 0.96] as V3,
  waterLight: [0.74, 0.9, 1] as V3,
  cap: [0.86, 0.36, 0.26] as V3,
  stalk: [0.93, 0.89, 0.8] as V3,
  dew: [0.82, 0.96, 1] as V3,
};
const PETALS: V3[] = [rgb("#ffb3cf"), rgb("#fff6ea"), rgb("#c9a7ff"), rgb("#ffe066"), rgb("#9cc8ff")];
const WINGS: V3[] = [rgb("#ffe680"), rgb("#fff6ea"), rgb("#ffa552"), rgb("#9cc8ff"), rgb("#ffb3cf")];

// ---- what grew it, and when ---------------------------------------------------------------------------------------
type Events = [number, number][]; // [when, how much]
// When the k-th one (1, 2, …) of so many had happened.
function when(events: Events, k: number, fallback: number): number {
  let sum = 0;
  for (const [t, w] of events) if ((sum += w) >= k) return t;
  return fallback;
}
const sorted = (events: Events) => events.filter(([t, w]) => Number.isFinite(t) && w > 0).sort((a, b) => a[0] - b[0]);

export type SceneFacts = { input: WorldInput; events: Record<ElementKey, Events>; first: number };

// The counts that grow the world, from the site's snapshot (and the extras that aren't in it), with when each came.
export function factsOf(data: LocusData, who: string, extras: WorldExtras, dormant: boolean, now: number): SceneFacts {
  const upOf = (kind: "paper" | "idea", id: string) => data.upvotes?.[postKey(kind, id)] ?? Math.max(0, data.votes[postKey(kind, id)] ?? 0);
  const papers = data.papers.filter((p) => p.authorId === who).sort((a, b) => a.publishedAt - b.publishedAt);
  const mine = new Set(papers.map((p) => p.id));
  const slugs = new Set(papers.map((p) => p.slug));
  const bySlug = new Map(data.papers.map((p) => [p.slug, p]));
  const ideas = data.ideas.filter((i) => i.authorId === who);
  const sittings = data.sittings.filter((s) => s.userId === who);
  const drafts = extras.drafts ?? [];
  const sat = sittings.reduce((n, s) => n + s.words, 0);
  const words = Math.max(extras.draftWords ?? 0, sat);
  const wordEvents: Events = sat >= (extras.draftWords ?? 0) ? sittings.map((s) => [s.endedAt, s.words]) : drafts.map((t) => [t, (extras.draftWords ?? 0) / Math.max(1, drafts.length)]);
  const builds: Events = [
    ...data.ideas.filter((i) => i.buildsOn && mine.has(i.buildsOn) && i.authorId !== who).map((i): [number, number] => [i.createdAt, 1]),
    ...Object.entries(data.cites).flatMap(([slug, cited]): [number, number][] => {
      const from = bySlug.get(slug);
      if (!from || from.authorId === who) return [];
      const n = cited.filter((c) => slugs.has(c)).length;
      return n ? [[from.publishedAt, n]] : [];
    }),
    ...data.notes.filter((x) => mine.has(x.paperId) && x.authorId !== who).map((x): [number, number] => [x.createdAt, 1]),
    ...papers.map((p): [number, number] => [p.publishedAt, data.talk[postKey("paper", p.id)] ?? 0]),
  ];
  const listed: Events = (data.lists ?? []).filter((l) => l.ownerId !== who).map((l) => [l.createdAt, l.paperIds.filter((id) => mine.has(id)).length]);
  const notesLeft = data.notes.filter((x) => x.authorId === who && !mine.has(x.paperId));
  const dates = [...drafts, ...sittings.map((s) => s.endedAt), ...papers.map((p) => p.publishedAt), ...ideas.map((i) => i.createdAt)].filter(Number.isFinite);
  const first = dates.length ? Math.min(...dates) : now - 30 * DAY;
  const span = (n: number): Events => Array.from({ length: n }, (_, k) => [first + ((now - first) * (k + 1)) / Math.max(1, n), 1]); // (no dates stored: spread from the first thing to now)
  const events: Record<ElementKey, Events> = {
    grass: sorted(wordEvents.length ? wordEvents : papers.map((p) => [p.publishedAt, 1])),
    sun: sorted(papers.map((p) => [p.publishedAt, 1])),
    butterflies: sorted(papers.map((p) => [p.publishedAt, upOf("paper", p.id)])),
    bees: sorted(builds),
    wildflowers: span(extras.followers),
    trees: sorted(papers.map((p) => [p.publishedAt, 1])),
    clouds: sorted(ideas.map((i) => [i.createdAt, 1])),
    birds: sorted(listed),
    stream: [[now - extras.streak * DAY, 1]],
    mushrooms: sorted(notesLeft.map((x) => [x.createdAt, 1])),
    dew: sorted(extras.days.map((t) => [t, 1])),
    petals: sorted(ideas.map((i) => [i.createdAt, upOf("idea", i.id)])),
  };
  const total = (e: Events) => e.reduce((n, [, w]) => n + w, 0);
  const input: WorldInput = {
    papers: papers.length,
    words,
    drafted: drafts.length > 0 || sittings.length > 0 || papers.length > 0,
    upvotes: total(events.butterflies),
    builds: total(events.bees),
    followers: extras.followers,
    ideas: ideas.length,
    listed: total(events.birds),
    streak: extras.streak,
    notesLeft: notesLeft.length,
    ideaUpvotes: total(events.petals),
    daysWritten: extras.days.filter((t) => t > now - 30 * DAY).length,
    dormant,
  };
  return { input, events, first };
}

// ---- the dots --------------------------------------------------------------------------------------------------------
type Point = { p: V3; size: number; alpha: number; color: V3; born: number; move?: [number, number, number, number] };

export type SceneInput = {
  grove: Grove | null; // the plant (none before the first paper)
  facts: SceneFacts;
  world: World;
  now: number;
  seed: number;
  phone?: boolean;
};
export type Scene = { model: LocusModel; world: World; home: { target: V3; dist: number; pitch: number } };

export function buildScene({ grove, facts, world, now, seed, phone = false }: SceneInput): Scene {
  const plant = grove?.model ?? null;
  const first = Math.min(facts.first, plant ? plant.span[0] : Infinity);
  const last = Math.max(now, plant ? plant.span[1] : now, first + DAY);
  const t01 = (t: number) => clamp((t - first) / (last - first), 0, 0.999);
  const r = rng(seed ^ 0x51e7);
  const gauss = () => Math.sqrt(-2 * Math.log(Math.max(1e-9, r()))) * Math.cos(TAU * r());
  const thin = phone ? 0.5 : 1; // a phone draws half the world's dots, as it does the plant's
  const n = (k: number) => Math.max(1, Math.round(k * thin));
  const still = world.dormant; // overcast and still: nothing flies, nothing sways

  // Where it's seen from: the plant in the middle, as high and deep as it goes, with room round it for the world, from
  // an eye just above the ground. So the ground is a strip in perspective, the horizon a line just over the stem's
  // foot, the sky above it, and the roots below, in the soil, as in a cutaway.
  let low = SOIL - 0.9;
  let high = SOIL + 1.4;
  if (plant) {
    const ys: number[] = [];
    for (let i = 0; i < plant.count; i += 3) ys.push(plant.pos.plant[i * 3 + 1]);
    ys.sort((x, y) => x - y);
    low = ys[Math.floor(ys.length * 0.02)] ?? low;
    high = (ys[ys.length - 1 - Math.floor(ys.length * 0.0005)] ?? high) + (grove?.moods.trending ? 1.6 : 0);
  }
  const tall = Math.max(2.4, high - low);
  const ty = (low + high) / 2 + 0.1 + tall * 0.08;
  const D = Math.max(5.2, ((2.4 * tall) / 2 / 0.66) * 1.18);
  const EYE = 0.9; // how far over the ground the eye is
  const pitch = Math.asin(clamp((ty - SOIL - EYE) / D, -0.4, 0.4));
  const home = { target: [0, ty, 0] as V3, dist: D, pitch };
  // The height at `z` (away from the viewer) that's seen `ys` of the way up the frame (-1 its foot, 1 its top).
  const [ps, pc] = [Math.sin(pitch), Math.cos(pitch)];
  const F = 2.4; // (components/LocusMap.tsx, FOCAL)
  const skyY = (ys: number, z: number) => ty + (F * ps * z + ys * (pc * z + D)) / (F * pc - ys * ps);
  const across = phone ? 0.45 : 1; // (a phone's frame is narrow: what's off to the side comes in)
  const go = (kind: number, phase: number, d: V3): [number, number, number, number] => (still ? [0, 0, 0, 0] : [d[0], d[1], d[2], kind + clamp(phase, 0, 0.999)]);
  const pts: Point[] = [];
  // (a far dot is drawn as big, and as bright, as one by the plant, so the sun, the trees and the clouds still read:
  // the map's own perspective, and its fading of what's far, would leave them specks)
  const put = (p: V3, size: number, alpha: number, color: V3, born: number, move?: [number, number, number, number]) => {
    const deep = p[0] * BACK[0] + p[2] * BACK[2];
    pts.push({ p, size: size * Math.max(1, (deep + D) / D), alpha: deep > 3 ? Math.min(1, alpha * 1.8) : alpha, color, born, move });
  };
  const bornOf = (key: ElementKey, j: number) => {
    const e = world.of[key];
    return t01(when(facts.events[key], (j + 1) * e.per, last));
  };

  // the ground: a faint meadow out to the horizon, and the horizon's line behind (there from the start)
  for (let i = 0, k = n(1400); i < k; i++) {
    const [x, z] = [(r() - 0.5) * 22 * across, lerp(-1.2, 15, Math.pow(r(), 0.8))];
    if (Math.hypot(x, z) < 1.2) continue;
    put(at(x, SOIL + gauss() * 0.01, z), 1.5, 0.28 * (1 - z / 19), SPRING.meadow, 0);
  }
  for (let i = 0, k = n(520); i < k; i++) {
    const a = lerp(-1.25, 1.25, i / k) + gauss() * 0.004;
    put(at(15.5 * Math.sin(a), SOIL + gauss() * 0.01, 15.5 * Math.cos(a)), 1.5, 0.45, SPRING.horizon, 0);
  }

  // the sun, behind and to the right, over the horizon: only what's above the ground is drawn
  if (world.sun > 0) {
    const Z = 16;
    const R = (0.11 * (Z + D)) / F; // (about a ninth of the frame's half-height across)
    const up = (world.sun - Math.sqrt(1 / 50)) / (1 - Math.sqrt(1 / 50)); // 0 at the first paper, 1 at fifty
    const c = at(7.6 * across, lerp(SOIL - 0.72 * R, skyY(0.56, Z), clamp(up, 0, 1)), Z);
    const born = t01(when(facts.events.sun, 1, last));
    const glow = still ? 0.4 : 1;
    for (let i = 0, k = n(3400); i < k; i++) {
      const [rho, a] = [R * Math.sqrt(r()), r() * TAU];
      const p: V3 = [c[0] + rho * Math.cos(a) * RIGHT[0], c[1] + rho * Math.sin(a), c[2] + rho * Math.cos(a) * RIGHT[2]];
      if (p[1] < SOIL + 0.02) continue;
      put(p, 3.2, 0.75 * glow, mix3(SPRING.sunCore, SPRING.sun, Math.pow(rho / R, 1.5)), born);
    }
    for (let i = 0, k = n(520); i < k; i++) {
      const a = (i / k) * TAU;
      const p: V3 = [c[0] + R * Math.cos(a) * RIGHT[0], c[1] + R * Math.sin(a), c[2] + R * Math.cos(a) * RIGHT[2]];
      if (p[1] < SOIL + 0.02) continue;
      put(p, 3.2, 0.9 * glow, SPRING.sun, born);
    }
    // fully up: it blazes, rays of dots going out
    if (world.blazing && !still)
      for (let ray = 0; ray < 16; ray++) {
        const a = (ray / 16) * TAU;
        for (let i = 0, k = n(46); i < k; i++) {
          const out = R * (1.18 + 0.75 * (i / k));
          const p: V3 = [c[0] + out * Math.cos(a) * RIGHT[0], c[1] + out * Math.sin(a), c[2] + out * Math.cos(a) * RIGHT[2]];
          if (p[1] < SOIL + 0.02) continue;
          put(p, 2.8, 0.7 * (1 - i / k), SPRING.sun, t01(when(facts.events.sun, 50, last)), go(10, r(), [Math.cos(a) * RIGHT[0] * 0.5, Math.sin(a) * 0.5, Math.cos(a) * RIGHT[2] * 0.5]));
        }
      }
  }

  // clouds: one per so many ideas, in the sky behind; overcast when dormant
  const cloud = (cx: number, cy: number, cz: number, wide: number, color: V3, alpha: number, born: number, dots: number) => {
    const puffs = 3 + Math.floor(r() * 3);
    const drift = go(9, r(), [0.35, 0, 0]);
    for (let b = 0; b < puffs; b++) {
      const [bx, by, br] = [(b / (puffs - 1) - 0.5) * wide * 2, (1 - Math.abs(b / (puffs - 1) - 0.5) * 2) * wide * 0.35, wide * (0.45 + 0.3 * r())];
      for (let i = 0, k = n(dots / puffs); i < k; i++) {
        const [u, v, w] = [gauss(), Math.abs(gauss()), gauss()];
        put(at(cx + bx + u * br * 0.55, cy + by + v * br * 0.35, cz + w * br * 0.3), 2.6, alpha, color, born, drift);
      }
    }
  };
  for (let j = 0; j < world.of.clouds.count; j++) {
    const z = 13 + r() * 6;
    cloud(lerp(-10, 10, (j + 0.5) / Math.max(1, world.of.clouds.count)) * across + gauss() * 1.2, skyY(0.32 + 0.4 * r(), z), z, 1.2 + r() * 0.8, still ? SPRING.overcast : SPRING.cloud, 0.32, bornOf("clouds", j), 620);
  }
  if (still)
    for (let j = 0; j < 7; j++) {
      const z = 15 + r() * 4;
      cloud(lerp(-12, 12, j / 6) * across, skyY(0.42 + 0.2 * r(), z), z, 2.2, SPRING.overcast, 0.2, 0, 700);
    }

  // trees on the horizon: each full hundred papers before the newest, its blossoms in its papers' fields
  const older = grove?.older ?? [];
  const treeBudget = Math.min(1400, 16000 / Math.max(1, older.length));
  older.forEach((hundred: PublicationSummary[], j) => {
    const side = j % 2 === 0 ? -1 : 1;
    const step = Math.floor((j + 1) / 2);
    const x = (j === 0 ? -5.2 : side * (5.2 + 2.6 * step) * (j % 2 === 0 ? 1 : 0.92)) * Math.max(across, 0.7); // (on a phone, still clear of the stem)
    const [z, h] = [11 + (j % 3) * 1.4, 3.4 - 0.12 * Math.min(10, j)];
    const born = t01(hundred[hundred.length - 1]?.publishedAt ?? last);
    const base = at(x, SOIL, z);
    const sway = (s: number) => go(9, (j * 0.37) % 1, [0.04 * s, 0, 0.03 * s]);
    for (let i = 0, k = n(treeBudget * 0.14); i < k; i++) {
      const y = h * 0.55 * r();
      const w = 0.16 * (1 - y / h);
      const a = r() * TAU;
      put([base[0] + Math.cos(a) * w, SOIL + y, base[2] + Math.sin(a) * w], 1.8, 0.75, SPRING.trunk, born);
    }
    const crown = at(x, SOIL + h * 0.72, z);
    for (let i = 0, k = n(treeBudget * 0.72); i < k; i++) {
      const [u, v, w] = [gauss(), gauss(), gauss()];
      const s = Math.hypot(u, v, w) || 1;
      const out = Math.pow(r(), 0.4) * h * 0.38;
      put([crown[0] + (u / s) * out * 1.15, crown[1] + (v / s) * out * 0.85, crown[2] + (w / s) * out], 1.8, 0.6, mix3(SPRING.leaf, SPRING.leafLight, r()), born, sway(out / h));
    }
    // a blossom for each of its papers: every paper is still a point
    for (const paper of hundred) {
      const [u, v, w] = [gauss(), gauss(), gauss()];
      const s = Math.hypot(u, v, w) || 1;
      const out = h * 0.38 * (0.85 + 0.15 * r());
      put([crown[0] + (u / s) * out * 1.15, crown[1] + (v / s) * out * 0.85, crown[2] + (w / s) * out], 2.8, 1, rgb(fieldHex(paper.field)), t01(paper.publishedAt), sway(0.4));
    }
  });

  // the stream: from the horizon, round the left of the plant, out toward the viewer; wider with a longer streak
  if (world.stream > 0) {
    const born = t01(when(facts.events.stream, 1, last));
    const wide = lerp(0.25, 0.8, world.stream);
    const path = (t: number): [number, number] => [(-2.6 - 1.4 * Math.sin(t * 3.4) - 2.6 * t) * across, lerp(14, -0.6, t)];
    for (let i = 0, k = n(1400 + 1800 * world.stream); i < k; i++) {
      const t = r();
      const [x, z] = path(t);
      const off = gauss() * wide * 0.4;
      put(at(x + off, SOIL + 0.005, z), 1.7, 0.5, r() < 0.2 ? SPRING.waterLight : SPRING.water, born, go(7, r() * 0.2, [t, 0.6, 0]));
    }
  }

  // grass: thicker under the flower
  const blades: V3[] = [];
  for (let j = 0; j < world.of.grass.count; j++) {
    const rho = 0.12 + 3.6 * Math.pow(r(), 1.7);
    const a = r() * TAU;
    const base = at(rho * Math.cos(a), SOIL, rho * Math.sin(a) * (Math.sin(a) < 0 ? 0.3 : 1)); // (the near half held close: the eye isn't in the grass)
    const tall = (0.16 + 0.32 * r()) * (1.2 - 0.35 * (rho / 3.7));
    const lean: V3 = [gauss() * 0.06, 0, gauss() * 0.06];
    const born = bornOf("grass", j);
    const phase = r();
    const k = phone ? 4 : 8;
    for (let i = 0; i <= k; i++) {
      const s = i / k;
      const p: V3 = [base[0] + lean[0] * s * s, SOIL + tall * s, base[2] + lean[2] * s * s];
      put(p, 1.4, 0.6, mix3(SPRING.grassLow, SPRING.grassHigh, s), born, go(9, phase, [0.035 * s * s, 0, 0.028 * s * s]));
    }
    blades.push([base[0] + lean[0], SOIL + tall, base[2] + lean[2]]);
  }

  // dew: a few drops on the blades' tips for each day written of the last 30
  for (let j = 0; j < world.of.dew.count && blades.length; j++) {
    const born = bornOf("dew", j);
    for (let i = 0; i < 5; i++) {
      const tip = blades[Math.floor(r() * blades.length)];
      put(tip, 1.9, 0.9, SPRING.dew, born, go(2, r(), [0, 0, 0]));
    }
  }

  // wildflowers in the grass: one per follower (or per so many)
  for (let j = 0; j < world.of.wildflowers.count; j++) {
    const rho = 0.9 + 3.2 * Math.sqrt(r());
    const a = r() * TAU;
    const color = PETALS[j % PETALS.length];
    const tall = 0.22 + 0.2 * r();
    const head = at(rho * Math.cos(a), SOIL + tall, rho * Math.sin(a) * (Math.sin(a) < 0 ? 0.3 : 1));
    const born = bornOf("wildflowers", j);
    const sway = go(9, r(), [0.02, 0, 0.015]);
    for (let i = 0; i < 6; i++) put([head[0], SOIL + (tall * i) / 6, head[2]], 1.3, 0.55, SPRING.grassLow, born, go(9, 0, [0.02 * (i / 6), 0, 0.015 * (i / 6)]));
    for (let i = 0; i < 6; i++) {
      const b = (i / 6) * TAU;
      put([head[0] + 0.045 * Math.cos(b), head[1] + 0.01 * Math.sin(b), head[2] + 0.045 * Math.sin(b)], 2.6, 0.95, color, born, sway);
    }
    put(head, 2.2, 1, SPRING.sun, born, sway);
  }

  // mushrooms: one per margin note left on someone else's paper, in the grass near the stem
  for (let j = 0; j < world.of.mushrooms.count; j++) {
    const a = r() * TAU;
    const rho = 0.55 + 1.6 * r();
    const foot = at(rho * Math.cos(a), 0, rho * Math.sin(a) * (Math.sin(a) < 0 ? 0.3 : 1));
    const [x, z, tall, cap] = [foot[0], foot[2], 0.05 + 0.04 * r(), 0.04 + 0.025 * r()];
    const born = bornOf("mushrooms", j);
    for (let i = 0; i < 5; i++) put([x, SOIL + (tall * i) / 5, z], 1.3, 0.8, SPRING.stalk, born);
    for (let i = 0; i < 22; i++) {
      const [b, up] = [r() * TAU, Math.sqrt(r())];
      const spot = r() < 0.18;
      put([x + Math.cos(b) * cap * (1 - up * 0.7), SOIL + tall + cap * 0.6 * up, z + Math.sin(b) * cap * (1 - up * 0.7)], 1.6, 0.85, spot ? SPRING.stalk : SPRING.cap, born);
    }
  }

  // butterflies round the flower: one per so many upvotes on their papers
  // (round the flower as this plant stands: a sprout is short and seen close, so what flies round it keeps close too)
  const heart = plant ? Math.min(PLACES.heart[1], high - 0.12 * tall) : SOIL + 0.6;
  const near = clamp(tall / 6.4, 0.4, 1);
  for (let j = 0; j < world.of.butterflies.count; j++) {
    const color = WINGS[j % WINGS.length];
    const centre: V3 = still ? [(r() - 0.5) * 6, SOIL + 0.12 + 0.1 * r(), (r() - 0.5) * 6] : [0, heart + (r() - 0.6) * 1.2 * near, 0];
    const fly = go(11, r(), [(1.3 + 1.6 * r()) * near, 0.12 + 0.1 * r(), (0.18 + 0.2 * r()) * (r() < 0.5 ? -1 : 1)]);
    const born = bornOf("butterflies", j);
    const w = 0.085;
    for (const side of [-1, 1])
      for (let i = 0; i < 12; i++) {
        const [u, v] = [Math.sqrt(r()), r() * 2 - 1];
        put([centre[0] + side * w * u * RIGHT[0], centre[1] + w * 0.9 * v * (1 - 0.4 * u), centre[2] + side * w * u * RIGHT[2]], 2.2, 0.95, color, born, fly);
      }
    put(centre, 1.6, 0.9, SPRING.trunk, born, fly);
  }

  // bees: others building on their work, close round the heart like pollen being carried
  for (let j = 0; j < world.of.bees.count; j++) {
    const centre: V3 = still ? [(r() - 0.5) * 2.4, SOIL + 0.2 + 0.2 * r(), (r() - 0.5) * 2.4] : [gauss() * 0.15, heart + 0.1 + gauss() * 0.3 * near, gauss() * 0.15];
    const fly = go(11, r(), [(0.45 + 1.0 * r()) * near, 0.25 + 0.2 * r(), (0.7 + 0.8 * r()) * (r() < 0.5 ? -1 : 1)]);
    const born = bornOf("bees", j);
    for (let i = 0; i < 3; i++) put([centre[0] + (i - 1) * 0.02 * RIGHT[0], centre[1], centre[2] + (i - 1) * 0.02 * RIGHT[2]], 2.3, 1, SPRING.bee, born, fly);
    for (const side of [-1, 1]) put([centre[0] + side * 0.02 * BACK[0], centre[1] + 0.026, centre[2] + side * 0.02 * BACK[2]], 1.9, 0.6, SPRING.wing, born, fly);
  }

  // birds: their papers on reading lists, gliding in the sky
  for (let j = 0; j < world.of.birds.count; j++) {
    // (placed by the frame, right of the heading and under the bar, as far off as the plant is seen from)
    const z = D * (0.3 + 0.9 * r());
    const centre = at(lerp(-0.1, 0.75, r()) * ((z + D) / F) * 1.5 * across, skyY(0.18 + 0.3 * r(), z), z);
    const fly = go(11, r(), [(1.6 + 2.4 * r()) * near, 0.15, (0.08 + 0.08 * r()) * (r() < 0.5 ? -1 : 1)]);
    const born = bornOf("birds", j);
    for (let i = -4; i <= 4; i++) {
      const s = Math.abs(i) / 4; // a shallow v, its wings up
      put([centre[0] + i * 0.07 * RIGHT[0], centre[1] + s * 0.11, centre[2] + i * 0.07 * RIGHT[2]], 2.4, 0.9, SPRING.bird, born, fly);
    }
  }

  // petals in the wind: upvotes on their ideas, off from the flower on the breeze
  for (let j = 0; j < world.of.petals.count; j++) {
    const from: V3 = [gauss() * 0.5, heart + gauss() * 0.3, gauss() * 0.5];
    const born = bornOf("petals", j);
    const wind = at(4 + 3 * r(), 0.6 + 1.2 * r(), -1 + 2 * r());
    put(from, 2.6, 0.95, PETALS[j % 3 === 0 ? 1 : 0], born, still ? undefined : go(8, r(), wind));
  }

  // ---- one model: the plant as it was built, then the world ----------------------------------------------------------
  const m = plant?.count ?? 0;
  const count = m + pts.length;
  const pos = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const alpha = new Float32Array(count);
  const born = new Float32Array(count);
  const spin = new Float32Array(count);
  const only = new Float32Array(count);
  const owner = new Int32Array(count).fill(-1);
  const owner2 = new Int32Array(count).fill(-1);
  const kindOf = new Uint8Array(count).fill(FORM);
  const base = new Float32Array(count * 3);
  const move = new Float32Array(count * 4);
  if (plant) {
    pos.set(plant.pos.plant);
    size.set(plant.size);
    alpha.set(plant.alpha);
    spin.set(plant.spin);
    only.set(plant.only);
    owner.set(plant.owner);
    owner2.set(plant.owner2);
    kindOf.set(plant.kindOf);
    base.set(plant.base);
    if (plant.move) move.set(plant.move);
    const [a, b] = plant.span;
    for (let i = 0; i < m; i++) born[i] = t01(a + plant.born[i] * (b - a)); // (the plant's own times, on the scene's)
  }
  pts.forEach((q, k) => {
    const i = m + k;
    pos.set(q.p, i * 3);
    size[i] = q.size;
    alpha[i] = q.alpha;
    born[i] = q.born;
    only[i] = 1;
    base.set(q.color, i * 3);
    if (q.move) move.set(q.move, i * 4);
  });
  const counts = plant?.counts ?? (Object.fromEntries(KINDS.map((k) => [k.key, 0])) as Record<Kind, number>);
  const model: LocusModel = {
    entities: plant?.entities ?? [],
    count,
    pos: { plant: pos },
    size,
    alpha,
    born,
    spin,
    only,
    owner,
    owner2,
    kindOf,
    base,
    move,
    span: [first, last],
    months: plant?.months ?? [],
    labels: { plant: [] },
    counts,
    season: plant?.season ?? seasonOf([], now),
  };

  return { model, world, home };
}

// The world and its scene in one step, for a page. `stage`: a made-up world (stageFacts, below).
export function sceneOf(o: { data: LocusData; who: string; grove: Grove | null; extras: WorldExtras; now: number; seed: number; phone?: boolean; theirs?: boolean; stage?: Stage | Partial<WorldInput> | null }): Scene {
  const real = factsOf(o.data, o.who, o.extras, !!o.grove?.moods.dormant, o.now);
  const facts = o.stage ? stageFacts(real, o.stage, o.now) : real;
  return buildScene({ grove: o.grove, facts, world: worldOf(facts.input, o.theirs), now: o.now, seed: o.seed, phone: o.phone });
}

// A made-up world (the signed-out sample, the about page, and ?demo=<papers>&world=none|some|lots in development):
// the counts set for a stage, each spread evenly from the first thing to now so \grow still brings them in order.
// Nothing is read or written. A stage can also be the counts themselves (the demo on /about, its sliders).
export type Stage = "none" | "some" | "lots";
export function stageFacts(facts: SceneFacts, stage: Stage | Partial<WorldInput>, now: number): SceneFacts {
  const p = facts.input.papers;
  const counts: Partial<WorldInput> =
    typeof stage === "object"
      ? stage
      : stage === "lots"
      ? { words: 400_000, drafted: true, upvotes: 2_000, builds: 800, followers: 5_000, ideas: 60, listed: 200, streak: 30, notesLeft: 40, ideaUpvotes: 400, daysWritten: 30 }
      : stage === "some"
        ? { words: 2_000 + p * 1_500, drafted: true, upvotes: p * 3, builds: p, followers: 12 + p, ideas: Math.max(3, Math.round(p / 6)), listed: Math.round(p / 4), streak: 5, notesLeft: 3, ideaUpvotes: 2 * Math.max(3, Math.round(p / 6)), daysWritten: 9 }
        : { words: 0, drafted: p > 0, upvotes: 0, builds: 0, followers: 0, ideas: 0, listed: 0, streak: 0, notesLeft: 0, ideaUpvotes: 0, daysWritten: 0 };
  const input = { ...facts.input, ...counts };
  const spread = (n: number, from = facts.first): Events => (n > 0 ? Array.from({ length: Math.min(n, 400) }, (_, k) => [from + ((now - from) * (k + 1)) / Math.min(n, 400), n / Math.min(n, 400)]) : []);
  const events: Record<ElementKey, Events> = {
    ...facts.events,
    grass: spread(input.words),
    butterflies: spread(input.upvotes),
    bees: spread(input.builds),
    wildflowers: spread(input.followers),
    clouds: spread(input.ideas),
    birds: spread(input.listed),
    stream: [[now - input.streak * DAY, 1]],
    mushrooms: spread(input.notesLeft),
    dew: spread(input.daysWritten, now - 30 * DAY),
    petals: spread(input.ideaUpvotes),
  };
  return { input, events, first: facts.first };
}
