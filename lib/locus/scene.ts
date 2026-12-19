import { KINDS, PLACES, seasonOf, type Kind, type LocusModel, type V3 } from "./build";
import type { LocusData } from "./data";
import type { Grove } from "./grove";
import { COTTAGE, nextUnlock, RULES, worldOf, type ElementKey, type World, type WorldInput } from "./world";
import { gaussOf, type P3 } from "./solid";
import { blink, C, clamp, lerp, lit, type Move, type Pen } from "./draw/pen";
import { PLACE } from "./draw/places";
import { drawGrass, drawGround, terrainOf } from "./draw/ground";
import { drawPond } from "./draw/pond";
import { drawCottage, drawHive } from "./draw/cottage";
import { postKey } from "@/lib/social/endorse";

// \locus: a person's plant in the middle of a world that grows as they write, publish and share (lib/locus/world.ts
// says what grows what; DESIGN.md, The Locus World, says how it looks). All of it is points on black, as the plant
// is and as Discover's cloud is: every thing on it is a shape sampled into points (a house's edges denser than its
// walls, like a wireframe made of dots), and color lives only in the points. Spring from nothing: a dim grey scatter
// and one seed at first; then more points, brighter, more color, more motion, until at 250 papers it's a dense world
// you can wander through in 3D (components/LocusMap.tsx, its world mode). The plant itself is drawn as it's built.
//
// It's laid out round the plant (x to the right and z away, as it's first seen; y up): the cottage to the left, the
// orchard to the right, the pond in front, the meadow out to the left, great trees in a ring behind, a hill with a
// windmill, a ring of hills, far hills, and past 100 papers mountains and a river. Far things get fewer, bigger
// points. Every thing is a group, so the map can light all of it up when it's pointed at, and name it.
// Nothing here is read from anywhere: lib/locus/extras.ts loads the counts that aren't in the site's snapshot.

export type WorldExtras = {
  followers: number;
  streak: number; // days in a row written
  days: number[]; // the days written in the last 30 (any moment in each)
  draftWords?: number; // their own locus only: what their drafts hold now
  drafts?: number[]; // …and when each was started
};

const DAY = 86_400_000;
const YAW = 0.6; // where the map looks from (components/LocusMap.tsx, cam.yaw)
const RIGHT: V3 = [Math.cos(YAW), 0, Math.sin(YAW)];
const BACK: V3 = [-Math.sin(YAW), 0, Math.cos(YAW)];
const SOIL = PLACES.soil;
const TAU = Math.PI * 2;
// x to the right, y up, z away from the viewer, as the map looks: a place in the model.
const at = (x: number, y: number, z: number): V3 => [x * RIGHT[0] + z * BACK[0], y, x * RIGHT[2] + z * BACK[2]];
export { rgb } from "./draw/pen";
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}


// ---- what grew it, and when ---------------------------------------------------------------------------------------
type Events = [number, number][]; // [when, how much]
// When the k-th one (1, 2, …) of so many had happened.
function when(events: Events, k: number, fallback: number): number {
  let sum = 0;
  for (const [t, w] of events) if ((sum += w) >= k) return t;
  return fallback;
}
const sorted = (events: Events) => events.filter(([t, w]) => Number.isFinite(t) && w > 0).sort((a, b) => a[0] - b[0]);
type Timed = "papers" | "words" | "upvotes" | "builds" | "followers" | "ideas" | "listed" | "notes" | "days" | "ideaUpvotes";

export type SceneFacts = { input: WorldInput; events: Record<Timed, Events>; first: number };

const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();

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
  const events: Record<Timed, Events> = {
    papers: sorted(papers.map((p) => [p.publishedAt, 1])),
    words: sorted(wordEvents.length ? wordEvents : papers.map((p) => [p.publishedAt, 1])),
    upvotes: sorted(papers.map((p) => [p.publishedAt, upOf("paper", p.id)])),
    builds: sorted(builds),
    followers: span(extras.followers),
    ideas: sorted(ideas.map((i) => [i.createdAt, 1])),
    listed: sorted(listed),
    notes: sorted(notesLeft.map((x) => [x.createdAt, 1])),
    days: sorted(extras.days.map((t) => [t, 1])),
    ideaUpvotes: sorted(ideas.map((i) => [i.createdAt, upOf("idea", i.id)])),
  };
  const total = (e: Events) => e.reduce((n, [, w]) => n + w, 0);
  const input: WorldInput = {
    papers: papers.length,
    words,
    drafted: drafts.length > 0 || sittings.length > 0 || papers.length > 0,
    upvotes: total(events.upvotes),
    builds: total(events.builds),
    followers: extras.followers,
    ideas: ideas.length,
    listed: total(events.listed),
    streak: extras.streak,
    notesLeft: notesLeft.length,
    ideaUpvotes: total(events.ideaUpvotes),
    daysWritten: extras.days.filter((t) => t > now - 30 * DAY).length,
    today: extras.days.some((t) => sameDay(t, now)) || drafts.some((t) => sameDay(t, now)),
    dormant,
  };
  return { input, events, first };
}

// ---- the dots --------------------------------------------------------------------------------------------------------
// Where a thing is, for the readout to fly to; something on it the map names when it's pointed at (`group`: its points).
export type SceneAnchor = { at: V3; r: number };
export type SceneSpot = { group: number; at: V3; r: number; text: string };
// Where the world is first seen from (components/LocusMap.tsx, WorldCamera: pitch < 0 looks down), and how far you may go.
export type SceneHome = { target: V3; dist: number; pitch: number; yaw: number; wide: number };
export type SceneBounds = { r: number; y: [number, number]; dist: [number, number] };
export type Scene = {
  model: LocusModel;
  world: World;
  home: SceneHome;
  bounds: SceneBounds;
  spots: SceneSpot[];
  ghosts: { at: V3; text: string }[]; // what opens next, named where its faint points stand
  anchors: Partial<Record<ElementKey | "plant", SceneAnchor>>;
  next: string | null; // "next: a fence and a gate, 4 more papers"
};

export type SceneInput = {
  grove: Grove | null; // the plant (none before the first paper)
  facts: SceneFacts;
  world: World;
  now: number;
  seed: number;
  phone?: boolean;
  fresh?: ElementKey[]; // what's new since the last visit: born last, so it streams in
  solo?: string | null; // development: one thing alone, to look at from every side (?solo=)
};

// What a thing is, as the map names it: "\orchard 4 trees, 1 per 10 papers" → "orchard · 4 trees · 1 per 10 papers".
export const tagOf = (line: string) => line.replace(/^\\/, "").replace(" ", " · ").replace(/, /g, " · ");

export function buildScene({ grove, facts, world, now, seed, phone = false, fresh = [], solo = null }: SceneInput): Scene {
  const plant = solo ? null : (grove?.model ?? null);
  const first = Math.min(facts.first, grove?.model ? grove.model.span[0] : Infinity);
  const last = Math.max(now, grove?.model ? grove.model.span[1] : now, first + DAY);
  const t01 = (t: number) => clamp((t - first) / (last - first), 0, 0.98);
  const newly = new Set(fresh);
  const r = rng(seed ^ 0x51e7);
  const gauss = gaussOf(r);
  const thin = phone ? 0.4 : 1; // a phone draws fewer of the world's points, as it does the plant's
  const p = facts.input.papers;
  const grow = clamp(Math.log(1 + p) / Math.log(251), 0, 1);
  const bornAt = (key: ElementKey, t: number) => (newly.has(key) ? 0.99 : t01(t));
  const paperDate = (k: number) => when(facts.events.papers, Math.max(1, k), last);
  const next = nextUnlock(facts.input);
  const more = (u: { left: number; unit: string }) => `${u.left} more ${u.left === 1 ? u.unit.replace(/s$/, "") : u.unit}`;

  // Spring from nothing: the world's colors come in, and brighten, as it grows (the plant keeps its own as built).
  const sat = 0.18 + 0.82 * world.spring;
  const bright = 0.68 + 0.32 * world.spring;
  const fade = 0.75 + 0.25 * world.spring;
  const grade = (c: V3): V3 => {
    const g = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
    return [lerp(g, c[0], sat) * bright, lerp(g, c[1], sat) * bright, lerp(g, c[2], sat) * bright];
  };

  // ---- the points, and what they belong to -------------------------------------------------------------------------
  const pos: number[] = [];
  const col: number[] = [];
  const sz: number[] = [];
  const al: number[] = [];
  const bn: number[] = [];
  const mv: number[] = [];
  const gp: number[] = [];
  const spots: SceneSpot[] = [];
  const anchors: Scene["anchors"] = {};
  const ghosts: Scene["ghosts"] = [];
  const pen: Pen = {
    r,
    gauss,
    pick: (xs) => xs[Math.floor(r() * xs.length)],
    n: (k) => Math.max(1, Math.round(k * thin)),
    ground: () => SOIL,
    dir: (x, y, z) => at(x, y, z),
    still: world.dormant,
    ghost: false,
    group: -1,
    born: 0,
    solo,
    show: (part) => !solo || solo === part,
    put: (x, y, z, size, color, alpha, o = {}) => {
      const q = at(x, y, z);
      pos.push(q[0], q[1], q[2]);
      sz.push(size);
      if (pen.ghost) {
        col.push(0.82, 0.86, 0.92);
        al.push(Math.min(0.12, alpha * 0.14));
        bn.push(0);
        mv.push(0, 0, 0, 0);
        gp.push(-1);
        return;
      }
      const light = o.n ? lit(o.n, o.two) * (o.inside ? 0.7 : 1) : 1;
      const c = o.raw ? color : grade(color);
      col.push(c[0] * light, c[1] * light, c[2] * light);
      al.push(Math.min(1, alpha * fade * 1.7 * (0.6 + 0.4 * light)));
      bn.push(o.born ?? pen.born);
      if (o.move && !pen.still) mv.push(o.move[0], o.move[1], o.move[2], o.move[3]);
      else mv.push(0, 0, 0, 0);
      gp.push(pen.group);
    },
    // a thing on the map: its points from here on are its group, named by the readout's line for it
    thing: (key, place, reach, text) => {
      pen.group = spots.length;
      const where = at(place[0], place[1], place[2]);
      spots.push({ group: pen.group, at: where, r: reach, text: text ?? tagOf(world.of[key as ElementKey].line) });
      anchors[key] ??= { at: where, r: reach };
    },
    name: (place, text) => ghosts.push({ at: at(place[0], place[1], place[2]), text }),
  };

  // ---- the plant's height: the frame, and where the creatures fly ---------------------------------------------------
  let top = SOIL + 0.4;
  if (grove?.model) {
    const m = grove.model;
    const ys: number[] = [];
    for (let i = 0; i < m.count; i += 3) if (m.pos.plant[i * 3 + 1] > SOIL) ys.push(m.pos.plant[i * 3 + 1]);
    ys.sort((a, b) => a - b);
    top = Math.max(top, ys[Math.floor(ys.length * 0.98)] ?? top);
  }
  const tall = top - SOIL;

  // ---- the ground: one terrain everything stands on ---------------------------------------------------------------
  const mountains = world.of.mountains.count ? "yes" : next?.key === "mountains" ? "ghost" : "no";
  const H = terrainOf(seed, SOIL, { pond: world.pond, stream: world.pond && world.flow > 0, mill: world.of.windmill.count > 0 || p >= 25, mountains: mountains === "yes" });
  pen.ground = H;
  const R = lerp(5, 34, grow) + 6 * world.reach;
  const reachR = lerp(0.8, R, Math.pow(world.reach, 0.8));
  pen.born = 0;
  drawGround(pen, H, SOIL, { world, grow, reachR, mountains, ghostLabel: next?.key === "mountains" ? `mountains and a river · ${more(next)}` : undefined });

  // ---- the seed, before the first paper; the plant's own place ---------------------------------------------------
  if (!grove?.model && pen.show("ground")) {
    pen.thing("plant", [0, SOIL + 0.1, 0], 0.5, "a seed · your first paper plants it");
    for (let i = 0; i < 70; i++) pen.put(gauss() * 0.045, SOIL + 0.08 + Math.abs(gauss()) * 0.04, gauss() * 0.045, 1.4, C.warm, 0.85, { raw: true, move: blink(pen, r(), 0.004) });
  } else if (grove?.model) {
    pen.group = -1;
    spots.push({ group: -1, at: [0, top - 0.28 * tall, 0], r: Math.max(0.8, tall * 0.4), text: `your plant · ${grove.standing.rung.name} · level ${grove.standing.rung.level}` });
    anchors.plant = { at: [0, SOIL + tall * 0.55, 0], r: Math.max(1.2, tall * 0.45) };
  }

  // ---- grass: blades in clumps, from words written ---------------------------------------------------------------
  const keepClear = (x: number, z: number) =>
    (world.cottage > 0 && Math.hypot(x - PLACE.cottage.x, z - PLACE.cottage.z) < 1.2) || (world.pond && Math.hypot((x - PLACE.pond.x) / PLACE.pond.rx, (z - PLACE.pond.z) / PLACE.pond.rz) < 1.12);
  let tips: P3[] = [];
  if (world.of.grass.count && pen.show("grass")) {
    pen.thing("grass", [1.4, SOIL + 0.2, -1.2], 1.4);
    tips = drawGrass(pen, H, { blades: solo ? 90 : world.of.grass.count * 2, reachR: solo ? 0.7 : reachR, reach: world.reach, avoid: keepClear, bornOf: (k) => bornAt("grass", when(facts.events.words, k * facts.input.words, last)) });
  }
  void tips;

  // ---- the cottage, part by part; the hive ---------------------------------------------------------------------------
  const nextPart = next && next.key === "cottage" ? COTTAGE.findIndex((c) => c.at === next.at) : -1;
  if (world.cottage > 0 || nextPart >= 0)
    drawCottage(pen, H, SOIL, {
      parts: world.cottage,
      next: nextPart >= 0 && next ? { part: nextPart, label: `${nextPart === 0 ? "your cottage" : COTTAGE[nextPart].what} · ${more(next)}` } : null,
      bornOf: (k) => (newly.has("cottage") && k === world.cottage - 1 ? 0.99 : t01(paperDate(COTTAGE[k].at))),
      smoke: world.smoke,
    });
  if (world.hive && pen.show("hive")) {
    pen.thing("bees", [PLACE.hive.x, SOIL + 0.45, PLACE.hive.z], 0.6);
    drawHive(pen, H, bornAt("bees", when(facts.events.builds, 1, last)));
  }

  // ---- the pond, from a writing streak ------------------------------------------------------------------------------
  if (world.pond)
    drawPond(pen, H, SOIL, { flow: world.flow, lilies: world.of.lilies.count, born: bornAt("pond", when(facts.events.days, RULES.pond.fills, last)), lilyBorn: (j) => bornAt("lilies", when(facts.events.listed, j + 1, last)) });

  // ---- the sky: black, a few stars; the sun a small ring of points with a faint corona, rising with papers ---------
  pen.group = -1;
  if (!solo) {
    for (let i = 0, k = pen.n(260); i < k; i++) {
      const a = r() * TAU;
      const up = 0.08 + 1.3 * Math.pow(r(), 0.8);
      pen.put(Math.cos(a) * Math.cos(up) * 100, SOIL + Math.sin(up) * 100, Math.sin(a) * Math.cos(up) * 100, 2 + 2 * r(), C.white, 0.2 + 0.45 * r(), { move: blink(pen, r(), 0) });
    }
  }
  // a level up: petals burst from the flower and fall (only while it flares)
  if (!solo)
    for (let i = 0; i < 260; i++) {
      const a = r() * TAU;
      const out = 0.8 + 1.8 * r();
      pen.put(0, top - 0.28 * tall, 0, 1.6, pen.pick([C.pink, C.blush, C.white]), 1, { raw: true, move: [...at(Math.cos(a) * out, Math.sin(a) * out * 0.7 - 0.2, gauss() * out * 0.5), 3 + r() * 0.999] as Move });
    }

  // ---- one model: the plant as it was built, then the world ------------------------------------------------------
  const m = plant?.count ?? 0;
  const w = sz.length;
  const count = m + w;
  const model: LocusModel = {
    entities: plant?.entities ?? [],
    count,
    pos: { plant: new Float32Array(count * 3) },
    size: new Float32Array(count),
    alpha: new Float32Array(count),
    born: new Float32Array(count),
    spin: new Float32Array(count),
    only: new Float32Array(count),
    owner: new Int32Array(count).fill(-1),
    owner2: new Int32Array(count).fill(-1),
    kindOf: new Uint8Array(count),
    base: new Float32Array(count * 3),
    move: new Float32Array(count * 4),
    group: new Float32Array(count).fill(-1),
    span: [first, last],
    months: plant?.months ?? [],
    labels: { plant: [] },
    counts: plant?.counts ?? (Object.fromEntries(KINDS.map((k) => [k.key, 0])) as Record<Kind, number>),
    season: plant?.season ?? seasonOf([], now),
  };
  if (plant) {
    model.pos.plant.set(plant.pos.plant);
    model.size.set(plant.size);
    model.alpha.set(plant.alpha);
    model.spin.set(plant.spin);
    model.only.set(plant.only);
    model.owner.set(plant.owner);
    model.owner2.set(plant.owner2);
    model.kindOf.set(plant.kindOf);
    model.base.set(plant.base);
    if (plant.move) model.move!.set(plant.move);
    const [a, b] = plant.span;
    for (let i = 0; i < m; i++) model.born[i] = t01(a + plant.born[i] * (b - a));
  }
  model.pos.plant.set(pos, m * 3);
  model.size.set(sz, m);
  model.alpha.set(al, m);
  model.born.set(bn, m);
  model.base.set(col, m * 3);
  model.move!.set(mv, m * 4);
  model.group!.set(gp, m);
  model.kindOf.fill(0, m); // (the world's points belong to no paper)
  model.only.fill(0, m);

  // ---- where it's first seen from, and how far you may go ----------------------------------------------------------
  const wide = lerp(3.2, 17, grow);
  let home: SceneHome = { target: [0, SOIL + Math.max(0.3, 0.42 * tall), 0], dist: Math.max(5.5, 2 * tall, wide * 1.1), pitch: -0.3, yaw: YAW, wide };
  let bounds: SceneBounds = { r: Math.max(10, R * 0.85), y: [SOIL + 0.1, SOIL + 9], dist: [1.2, Math.max(26, 3.2 * wide)] };
  if (solo) {
    // one thing alone (development): framed on its own points, whatever it is
    const median = (k: number) => Array.from({ length: w }, (_, i) => pos[i * 3 + k]).sort((a, b) => a - b)[w >> 1] ?? 0;
    const mid: V3 = [median(0), median(1), median(2)];
    const out = Array.from({ length: w }, (_, i) => Math.hypot(pos[i * 3] - mid[0], pos[i * 3 + 1] - mid[1], pos[i * 3 + 2] - mid[2])).sort((a, b) => a - b);
    const reach = Math.max(0.05, out[Math.floor(out.length * 0.7)] ?? 1);
    home = solo === "ground" ? { target: [0, SOIL, 0], dist: 16, pitch: -0.3, yaw: YAW, wide: 20 } : { target: mid, dist: reach * 3 + 0.05, pitch: -0.3, yaw: YAW, wide: reach * 2.2 };
    bounds = { r: 200, y: [SOIL - 2, SOIL + 60], dist: [0.2, 400] };
  }
  return { model, world, home, bounds, spots, ghosts, anchors, next: next ? `next: ${next.what}, ${more(next)}` : null };
}

export function sceneOf(o: { data: LocusData; who: string; grove: Grove | null; extras: WorldExtras; now: number; seed: number; phone?: boolean; theirs?: boolean; stage?: Stage | Partial<WorldInput> | null; fresh?: ElementKey[]; solo?: string | null }): Scene {
  const real = factsOf(o.data, o.who, o.extras, !!o.grove?.moods.dormant, o.now);
  const facts = o.stage ? stageFacts(real, o.stage, o.now) : real;
  return buildScene({ grove: o.grove, facts, world: worldOf(facts.input, o.theirs), now: o.now, seed: o.seed, phone: o.phone, fresh: o.fresh, solo: o.solo });
}

// A made-up world (the signed-out sample, the about page, and ?demo=<papers>&world=none|some|lots in development):
// the counts set for a stage, each spread evenly from the first thing to now so they still come in order.
// Nothing is read or written. A stage can also be the counts themselves (the demo on /about, its presets).
export type Stage = "none" | "some" | "lots";
export function stageFacts(facts: SceneFacts, stage: Stage | Partial<WorldInput>, now: number): SceneFacts {
  const p = facts.input.papers;
  const counts: Partial<WorldInput> =
    typeof stage === "object"
      ? stage
      : stage === "lots"
        ? { words: 400_000, drafted: true, upvotes: 2_000, builds: 800, followers: 5_000, ideas: 60, listed: 200, streak: 30, notesLeft: 40, ideaUpvotes: 400, daysWritten: 30, today: true }
        : stage === "some"
          ? { words: 2_000 + p * 1_500, drafted: true, upvotes: p * 3, builds: p, followers: 12 + p, ideas: Math.max(3, Math.round(p / 6)), listed: Math.round(p / 4), streak: 5, notesLeft: 3, ideaUpvotes: 2 * Math.max(3, Math.round(p / 6)), daysWritten: 9, today: true }
          : { words: 0, drafted: p > 0, upvotes: 0, builds: 0, followers: 0, ideas: 0, listed: 0, streak: 0, notesLeft: 0, ideaUpvotes: 0, daysWritten: 0, today: false };
  const input = { ...facts.input, ...counts };
  const spread = (n: number, from = facts.first): Events => (n > 0 ? Array.from({ length: Math.min(n, 400) }, (_, k) => [from + ((now - from) * (k + 1)) / Math.min(n, 400), n / Math.min(n, 400)]) : []);
  const events: Record<Timed, Events> = {
    ...facts.events,
    words: spread(input.words),
    upvotes: spread(input.upvotes),
    builds: spread(input.builds),
    followers: spread(input.followers),
    ideas: spread(input.ideas),
    listed: spread(input.listed),
    notes: spread(input.notesLeft),
    days: spread(input.daysWritten, now - 30 * DAY),
    ideaUpvotes: spread(input.ideaUpvotes),
  };
  return { input, events, first: facts.first };
}
