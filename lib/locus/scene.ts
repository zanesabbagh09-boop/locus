import { KINDS, PLACES, seasonOf, type Kind, type LocusModel, type V3 } from "./build";
import type { LocusData } from "./data";
import type { Grove } from "./grove";
import { COTTAGE, nextUnlock, RULES, worldOf, type ElementKey, type World, type WorldInput } from "./world";
import { fieldHex } from "@/lib/fields";
import { postKey } from "@/lib/social/endorse";
import type { PublicationSummary } from "@/lib/publications";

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
export const rgb = (h: string): V3 => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const mix3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const shade = (c: V3, k: number): V3 => [c[0] * k, c[1] * k, c[2] * k];
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The world's few dot colors, at full brightness (DESIGN.md, The Locus World: with the fields', the only color here).
const C = {
  green: [rgb("#4fd46a"), rgb("#7be05a"), rgb("#b6ee5c"), rgb("#2fb86a")],
  grey: rgb("#8a8a8a"),
  soil: rgb("#9a8470"),
  pink: rgb("#ff9ec0"),
  blush: rgb("#ffd1e0"),
  white: rgb("#ffffff"),
  warm: rgb("#ffc861"), // windows, lanterns, the seed
  sun: rgb("#ffd23f"),
  water: rgb("#4fb3e8"),
  waterLight: rgb("#a8e0ff"),
  wood: rgb("#c98a55"),
  roof: rgb("#ff7a52"),
  wall: rgb("#f3e6cc"),
  stone: rgb("#b9b4aa"),
  snow: rgb("#eef4ff"),
  slate: rgb("#8ea6d8"),
  hill: rgb("#56c46a"),
  bee: rgb("#ffcf33"),
  wings: [rgb("#ffd23f"), rgb("#ff8fb0"), rgb("#8fc8ff"), rgb("#ffa552"), rgb("#c9a7ff"), rgb("#ffffff"), rgb("#7be0c3")],
  flowers: [rgb("#ff9ec0"), rgb("#ffffff"), rgb("#ffd23f"), rgb("#c9a7ff"), rgb("#ff7f9e"), rgb("#8fc8ff"), rgb("#ffa552")],
  cap: rgb("#ff5a4a"),
};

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
type Move = [number, number, number, number];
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
};

// What a thing is, as the map names it: "\orchard 4 trees, 1 per 10 papers" → "orchard · 4 trees · 1 per 10 papers".
export const tagOf = (line: string) => line.replace(/^\\/, "").replace(" ", " · ").replace(/, /g, " · ");

export function buildScene({ grove, facts, world, now, seed, phone = false, fresh = [] }: SceneInput): Scene {
  const plant = grove?.model ?? null;
  const first = Math.min(facts.first, plant ? plant.span[0] : Infinity);
  const last = Math.max(now, plant ? plant.span[1] : now, first + DAY);
  const t01 = (t: number) => clamp((t - first) / (last - first), 0, 0.98);
  const newly = new Set(fresh);
  const r = rng(seed ^ 0x51e7);
  const gauss = () => Math.sqrt(-2 * Math.log(Math.max(1e-9, r()))) * Math.cos(TAU * r());
  const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)];
  const thin = phone ? 0.4 : 1; // a phone draws fewer of the world's points, as it does the plant's
  const n = (k: number) => Math.max(1, Math.round(k * thin));
  const still = world.dormant; // still air: nothing sways or flies
  const p = facts.input.papers;
  const grow = clamp(Math.log(1 + p) / Math.log(251), 0, 1);
  const bornAt = (key: ElementKey, t: number) => (newly.has(key) ? 0.99 : t01(t));
  const paperDate = (k: number) => when(facts.events.papers, Math.max(1, k), last);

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
  let group = -1;
  let ghost = false; // drawing what opens next: very faint white points, still
  let born = 0;
  type Opt = { move?: Move; born?: number; raw?: boolean }; // raw: a color as it is (a paper's field)
  const put = (x: number, y: number, z: number, size: number, color: V3, alpha: number, o: Opt = {}) => {
    const q = at(x, y, z);
    pos.push(q[0], q[1], q[2]);
    sz.push(size * (1 + Math.hypot(x, z) / 26)); // (far points a little bigger, so a far ridge still reads)
    if (ghost) {
      col.push(0.82, 0.86, 0.92);
      al.push(Math.min(0.12, alpha * 0.14));
      bn.push(0);
      mv.push(0, 0, 0, 0);
      gp.push(-1);
      return;
    }
    const c = o.raw ? color : grade(color);
    col.push(c[0], c[1], c[2]);
    al.push(Math.min(1, alpha * fade * 1.7));
    bn.push(o.born ?? born);
    if (o.move && !still) mv.push(o.move[0], o.move[1], o.move[2], o.move[3]);
    else mv.push(0, 0, 0, 0);
    gp.push(group);
  };
  const dir = (x: number, y: number, z: number): V3 => at(x, y, z); // a direction, in the model
  const sway = (k: number, phase: number): Move => [...dir(0.035 * k, 0, 0.02 * k), 9 + clamp(phase, 0, 0.999)] as Move;
  const circling = (radius: number, bob: number, speed: number, phase: number): Move => [radius, bob, speed, 11 + clamp(phase, 0, 0.999)];
  const blink = (phase: number, d = 0.02): Move => [...dir(d, d * 0.5, d), 2 + clamp(phase, 0, 0.999)] as Move;
  // a line of points from a to b (view coordinates), so many to a unit of length
  const line = (a: V3, b: V3, per: number, size: number, color: V3, alpha: number, o: Opt = {}) => {
    const k = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * per * (ghost ? 0.6 : thin)));
    for (let i = 0; i <= k; i++) {
      const t = i / k;
      put(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t), size, color, alpha, o);
    }
  };
  // points scattered over a flat piece: o + s·u + t·v
  const sheet = (o: V3, u: V3, v: V3, per: number, size: number, color: V3, alpha: number, o2: Opt = {}) => {
    const area = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
    const k = Math.max(1, Math.round(area * per * (ghost ? 0.5 : thin)));
    for (let i = 0; i < k; i++) {
      const [s, t] = [r(), r()];
      put(o[0] + s * u[0] + t * v[0], o[1] + s * u[1] + t * v[1], o[2] + s * u[2] + t * v[2], size, color, alpha, o2);
    }
  };
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, per: number, size: number, color: V3, alpha: number) => {
    for (const y of [y0, y1]) {
      line([x0, y, z0], [x1, y, z0], per, size, color, alpha);
      line([x0, y, z1], [x1, y, z1], per, size, color, alpha);
      line([x0, y, z0], [x0, y, z1], per, size, color, alpha);
      line([x1, y, z0], [x1, y, z1], per, size, color, alpha);
    }
    for (const x of [x0, x1]) for (const z of [z0, z1]) line([x, y0, z], [x, y1, z], per, size, color, alpha);
  };
  const ring = (cx: number, y: number, cz: number, radius: number, k: number, size: number, color: V3, alpha: number, o: Opt = {}) => {
    for (let i = 0, m = Math.max(6, Math.round(k * (ghost ? 0.6 : thin))); i < m; i++) {
      const a = (i / m) * TAU;
      put(cx + Math.cos(a) * radius, y, cz + Math.sin(a) * radius, size, color, alpha, o);
    }
  };
  // a round cloud of points, thicker toward its surface (a crown, a hive)
  const cloud = (cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, k: number, size: number, colorOf: () => V3, alpha: number, o: () => Opt = () => ({})) => {
    for (let i = 0, m = Math.max(1, Math.round(k * (ghost ? 0.4 : thin))); i < m; i++) {
      const [u, v, w] = [gauss(), gauss(), gauss()];
      const s = Math.hypot(u, v, w) || 1;
      const out = Math.pow(r(), 0.3);
      put(cx + (u / s) * out * rx, cy + (v / s) * out * ry, cz + (w / s) * out * rz, size, colorOf(), alpha * (0.6 + 0.4 * out), o());
    }
  };

  const spots: SceneSpot[] = [];
  const anchors: Scene["anchors"] = {};
  const ghosts: Scene["ghosts"] = [];
  // a thing on the map: its points from here on are its group, named by the readout's line for it
  const thing = (key: ElementKey | "plant", place: V3, reach: number, text?: string) => {
    group = spots.length;
    const where = at(place[0], place[1], place[2]);
    spots.push({ group, at: where, r: reach, text: text ?? tagOf(world.of[key as ElementKey].line) });
    anchors[key] ??= { at: where, r: reach };
  };
  const next = nextUnlock(facts.input);
  const more = (u: { left: number; unit: string }) => `${u.left} more ${u.left === 1 ? u.unit.replace(/s$/, "") : u.unit}`;
  const ghostly = (key: ElementKey) => !!next && next.key === key;
  const name = (place: V3, text: string) => ghosts.push({ at: at(place[0], place[1], place[2]), text });

  // ---- the plant's height: the frame, and where the creatures fly ---------------------------------------------------
  let top = SOIL + 0.4;
  if (plant) {
    const ys: number[] = [];
    for (let i = 0; i < plant.count; i += 3) if (plant.pos.plant[i * 3 + 1] > SOIL) ys.push(plant.pos.plant[i * 3 + 1]);
    ys.sort((a, b) => a - b);
    top = Math.max(top, ys[Math.floor(ys.length * 0.98)] ?? top);
  }
  const tall = top - SOIL;
  const heart = plant ? top - 0.28 * tall : SOIL + 0.1;

  // ---- the ground: a disc of specks, denser and greener near the flower as it grows ------------------------------
  const R = lerp(5, 34, grow) + 6 * world.reach;
  const reachR = lerp(0.8, R, Math.pow(world.reach, 0.8));
  group = -1;
  born = bornAt("grass", when(facts.events.words, 1, last));
  for (let i = 0, k = n(400 + 90_000 * Math.pow(world.reach, 0.8) + 12_000 * grow); i < k; i++) {
    const rho = R * Math.pow(r(), 0.5 + 0.6 * world.reach);
    const a = r() * TAU;
    const green = rho < reachR * (0.85 + 0.3 * r());
    put(Math.cos(a) * rho, SOIL - 0.015 * r(), Math.sin(a) * rho, (1 + rho * 0.03) * (0.9 + 0.4 * r()), green ? pick(C.green) : r() < 0.5 ? C.grey : C.soil, green ? 0.3 + 0.35 * r() : 0.18 + 0.22 * r(), { born: green ? born : 0 });
  }

  // ---- the seed, before the first paper; the plant's own place ---------------------------------------------------
  if (!plant) {
    thing("plant", [0, SOIL + 0.1, 0], 0.5, "a seed · your first paper plants it");
    for (let i = 0; i < 70; i++) put(gauss() * 0.045, SOIL + 0.08 + Math.abs(gauss()) * 0.04, gauss() * 0.045, 1.4, C.warm, 0.85, { raw: true, move: blink(r(), 0.004) });
  } else {
    group = -1;
    spots.push({ group: -1, at: [0, heart, 0], r: Math.max(0.8, tall * 0.4), text: `your plant · ${grove!.standing.rung.name} · level ${grove!.standing.rung.level}` });
    anchors.plant = { at: [0, SOIL + tall * 0.55, 0], r: Math.max(1.2, tall * 0.45) };
  }

  // ---- grass: tiny vertical strands, swaying, from words written ----------------------------------------------------
  const cottageAt: V3 = [-4.2, SOIL, 1.8];
  const pondAt: V3 = [2.6, SOIL, -2.6];
  const [pondX, pondZ] = [1.5, 0.9];
  const tips: V3[] = [];
  if (world.of.grass.count) {
    thing("grass", [1.4, SOIL + 0.2, -1.2], 1.4);
    for (let j = 0, strands = Math.round(world.of.grass.count * 2 * thin); j < strands; j++) {
      const rho = 0.35 + (reachR - 0.35) * Math.pow(r(), 0.75);
      const a = r() * TAU;
      const [x, z] = [Math.cos(a) * rho, Math.sin(a) * rho];
      if (world.cottage && Math.abs(x - cottageAt[0]) < 1.1 && Math.abs(z - cottageAt[2]) < 0.9) continue;
      if (world.pond && ((x - pondAt[0]) / pondX) ** 2 + ((z - pondAt[2]) / pondZ) ** 2 < 1.15) continue;
      const h = (0.1 + 0.22 * r()) * (0.6 + 0.7 * world.reach);
      const when2 = bornAt("grass", when(facts.events.words, (j / Math.max(1, strands)) * facts.input.words, last));
      const phase = r();
      const base = pick(C.green);
      const lean = gauss() * 0.03;
      for (let i = 0; i <= 5; i++) {
        const t = i / 5;
        const m = sway(t * t, phase);
        put(x + lean * t, SOIL + h * t, z, 0.9 + 0.3 * (1 - t), shade(base, 0.6 + 0.5 * t), 0.35 + 0.4 * t, { born: when2, move: m });
      }
      tips.push([x + lean, SOIL + h, z]);
    }
  }

  // ---- the cottage, part by part ------------------------------------------------------------------------------------
  const nextPart = next && next.key === "cottage" ? COTTAGE.findIndex((c) => c.at === next.at) : -1;
  const [cx, cz] = [cottageAt[0], cottageAt[2]];
  const [hx, hz] = [0.8, 0.6];
  const wallTop = world.cottage > 4 ? 1.7 : 1.0;
  const house = (k: number) => {
    const y0 = SOIL;
    if (k === 0) {
      // the walls: edges dense, faces sparse; a door; windows lit, a cluster of warm points; the gable roof; a chimney
      box(cx - hx, cx + hx, y0, y0 + wallTop, cz - hz, cz + hz, 46, 1.25, C.wall, 0.85);
      for (const [o, u, v] of [
        [[cx - hx, y0, cz - hz], [2 * hx, 0, 0], [0, wallTop, 0]],
        [[cx - hx, y0, cz + hz], [2 * hx, 0, 0], [0, wallTop, 0]],
        [[cx - hx, y0, cz - hz], [0, 0, 2 * hz], [0, wallTop, 0]],
        [[cx + hx, y0, cz - hz], [0, 0, 2 * hz], [0, wallTop, 0]],
      ] as [V3, V3, V3][])
        sheet(o, u, v, 120, 1, C.wall, 0.28);
      const fz = cz - hz - 0.01;
      line([cx - 0.15, y0, fz], [cx - 0.15, y0 + 0.62, fz], 50, 1.2, C.wood, 0.9);
      line([cx + 0.15, y0, fz], [cx + 0.15, y0 + 0.62, fz], 50, 1.2, C.wood, 0.9);
      line([cx - 0.15, y0 + 0.62, fz], [cx + 0.15, y0 + 0.62, fz], 50, 1.2, C.wood, 0.9);
      const windows: [number, number, number][] = [
        [cx - 0.5, y0 + 0.32, fz],
        [cx + 0.5, y0 + 0.32, fz],
      ];
      if (world.cottage > 4) windows.push([cx - 0.5, y0 + 1.12, fz], [cx + 0.5, y0 + 1.12, fz], [cx, y0 + 1.12, fz]);
      for (const [wx, wy, wz] of windows) {
        for (let i = 0; i < (ghost ? 8 : 46); i++) put(wx + (r() - 0.5) * 0.26, wy + r() * 0.28, wz, 1.25, C.warm, 0.85);
        box(wx - 0.14, wx + 0.14, wy, wy + 0.3, wz, wz, 50, 1, C.wall, 0.7);
      }
      for (const side of [-1, 1]) for (let i = 0; i < (ghost ? 6 : 30); i++) put(cx + side * (hx + 0.01), y0 + 0.32 + r() * 0.28, cz + (r() - 0.5) * 0.3, 1.2, C.warm, 0.8);
      // the roof
      const [ey, ry] = [y0 + wallTop, y0 + wallTop + 0.75];
      const [ex0, ex1, ez0, ez1] = [cx - hx - 0.12, cx + hx + 0.12, cz - hz - 0.14, cz + hz + 0.14];
      line([ex0, ry, cz], [ex1, ry, cz], 50, 1.35, C.roof, 0.95);
      line([ex0, ey, ez0], [ex1, ey, ez0], 46, 1.25, C.roof, 0.85);
      line([ex0, ey, ez1], [ex1, ey, ez1], 46, 1.25, C.roof, 0.85);
      for (const x of [ex0, ex1]) {
        line([x, ey, ez0], [x, ry, cz], 46, 1.25, C.roof, 0.85);
        line([x, ey, ez1], [x, ry, cz], 46, 1.25, C.roof, 0.85);
      }
      sheet([ex0, ey, ez0], [ex1 - ex0, 0, 0], [0, ry - ey, cz - ez0], 160, 1, C.roof, 0.35);
      sheet([ex0, ey, ez1], [ex1 - ex0, 0, 0], [0, ry - ey, cz - ez1], 160, 1, C.roof, 0.35);
      // the chimney, and smoke from it on a day they wrote
      const [chx, chz] = [cx + 0.45, cz + 0.22];
      box(chx - 0.09, chx + 0.09, ey + 0.25, ry + 0.2, chz - 0.09, chz + 0.09, 46, 1.1, C.roof, 0.8);
      if (world.smoke && !ghost) {
        const g = group;
        thing("smoke", [chx, ry + 0.8, chz], 0.5);
        for (let i = 0; i < n(150); i++) put(chx + gauss() * 0.03, ry + 0.22, chz, 1.3, C.white, 0.35, { move: [...dir(0.35 + 0.3 * r(), 1.5 + 0.6 * r(), 0.1), 1 + r() * 0.999] as Move });
        group = g;
      }
    } else if (k === 1) {
      // a fence round the garden, with a gate standing open at the front
      const [x0, x1, z0, z1] = [cx - 1.4, cx + 1.4, cz - 1.4, cz + 1.25];
      const gap = (x: number, z: number) => Math.abs(z - z0) < 0.01 && Math.abs(x - cx) < 0.26;
      const posts: [number, number][] = [];
      for (let x = x0; x <= x1 + 1e-6; x += 0.35) posts.push([x, z0], [x, z1]);
      for (let z = z0 + 0.35; z < z1 - 1e-6; z += 0.35) posts.push([x0, z], [x1, z]);
      for (const [x, z] of posts) if (!gap(x, z)) line([x, SOIL, z], [x, SOIL + 0.36, z], 40, 1.1, C.wall, 0.75);
      for (const y of [SOIL + 0.14, SOIL + 0.3]) {
        line([x0, y, z0], [cx - 0.26, y, z0], 40, 1, C.wood, 0.7);
        line([cx + 0.26, y, z0], [x1, y, z0], 40, 1, C.wood, 0.7);
        line([x0, y, z1], [x1, y, z1], 40, 1, C.wood, 0.7);
        line([x0, y, z0], [x0, y, z1], 40, 1, C.wood, 0.7);
        line([x1, y, z0], [x1, y, z1], 40, 1, C.wood, 0.7);
      }
      const hinge: V3 = [cx - 0.26, SOIL, z0];
      const swing: V3 = [cx - 0.06, SOIL, z0 - 0.4];
      for (const y of [0.04, 0.32]) line([hinge[0], SOIL + y, hinge[2]], [swing[0], SOIL + y, swing[2]], 40, 1, C.wood, 0.8);
      line([swing[0], SOIL + 0.04, swing[2]], [swing[0], SOIL + 0.32, swing[2]], 40, 1, C.wood, 0.8);
      line([hinge[0], SOIL + 0.04, hinge[2]], [swing[0], SOIL + 0.32, swing[2]], 40, 1, C.wood, 0.8);
    } else if (k === 2) {
      // garden beds, in rows of greens and flowers
      for (const bx of [cx - 0.85, cx + 0.85]) {
        const bz = cz - 1.02;
        box(bx - 0.36, bx + 0.36, SOIL, SOIL + 0.06, bz - 0.18, bz + 0.18, 40, 1, C.wood, 0.7);
        for (let row = 0; row < 3; row++)
          for (let i = 0; i < (ghost ? 3 : 10); i++) {
            const x = bx - 0.3 + (i / 9) * 0.6;
            const z = bz - 0.11 + row * 0.11;
            const tallness = 0.06 + 0.08 * r();
            const phase = r();
            put(x, SOIL + 0.06, z, 1, C.green[0], 0.6);
            put(x, SOIL + 0.06 + tallness, z, 1.3, row === 1 ? pick(C.flowers) : pick(C.green), 0.85, { move: sway(0.4, phase) });
          }
      }
    } else if (k === 3) {
      // a porch over the door, and a path of stepping stones to the flower
      const pz = cz - hz - 0.34;
      for (const x of [cx - 0.38, cx + 0.38]) line([x, SOIL, pz], [x, SOIL + 0.72, pz], 46, 1.1, C.wood, 0.85);
      line([cx - 0.46, SOIL + 0.74, pz], [cx + 0.46, SOIL + 0.74, pz], 46, 1.1, C.roof, 0.85);
      line([cx - 0.46, SOIL + 0.74, pz], [cx - 0.46, SOIL + 0.86, cz - hz], 46, 1.1, C.roof, 0.85);
      line([cx + 0.46, SOIL + 0.74, pz], [cx + 0.46, SOIL + 0.86, cz - hz], 46, 1.1, C.roof, 0.85);
      sheet([cx - 0.4, SOIL + 0.03, pz], [0.8, 0, 0], [0, 0, 0.34], 160, 1, C.wood, 0.45);
      const stones = 10;
      for (let s = 0; s < stones; s++) {
        const t = (s + 0.5) / stones;
        const sx = lerp(cx, -0.9, t) + 0.25 * Math.sin(t * 5);
        const sz2 = lerp(cz - 1.6, -0.4, t);
        ring(sx, SOIL + 0.01, sz2, 0.09, 16, 1.1, C.stone, 0.7);
        if (!ghost) for (let i = 0; i < 6; i++) put(sx + gauss() * 0.04, SOIL + 0.01, sz2 + gauss() * 0.03, 1, C.stone, 0.45);
      }
    } else if (k === 4) {
      // a second floor (drawn with the walls, which stand taller once it's there): its ghost, the walls going up
      if (ghost) box(cx - hx, cx + hx, SOIL + 1.0, SOIL + 1.7, cz - hz, cz + hz, 46, 1.2, C.wall, 0.8);
    } else if (k === 5) {
      // lanterns along the path, a well, a bench by the flower
      for (const t of [0.22, 0.52, 0.82]) {
        const lx = lerp(cx, -0.9, t) + 0.25 * Math.sin(t * 5) + 0.32;
        const lz = lerp(cz - 1.6, -0.4, t);
        line([lx, SOIL, lz], [lx, SOIL + 0.42, lz], 40, 1, C.wood, 0.8);
        for (let i = 0; i < (ghost ? 3 : 14); i++) put(lx + gauss() * 0.025, SOIL + 0.46 + gauss() * 0.025, lz + gauss() * 0.025, 1.4, C.warm, 0.9, { move: blink(r(), 0.004) });
      }
      const [wx, wz] = [cx - 2.1, cz - 1.7];
      for (const y of [0, 0.12, 0.24]) ring(wx, SOIL + y, wz, 0.34, 40, 1.1, C.stone, 0.75);
      for (const s of [-1, 1]) line([wx + s * 0.3, SOIL + 0.24, wz], [wx + s * 0.3, SOIL + 0.72, wz], 40, 1, C.wood, 0.8);
      line([wx - 0.42, SOIL + 0.72, wz], [wx + 0.42, SOIL + 0.72, wz], 40, 1.1, C.roof, 0.85);
      if (!ghost) for (let i = 0; i < 20; i++) put(wx + gauss() * 0.1, SOIL + 0.18, wz + gauss() * 0.1, 1, C.water, 0.7);
      const [bx, bz] = [-1.6, -0.95];
      for (const dz of [-0.06, 0.06]) line([bx - 0.4, SOIL + 0.22, bz + dz], [bx + 0.4, SOIL + 0.22, bz + dz], 40, 1, C.wood, 0.8);
      line([bx - 0.4, SOIL + 0.42, bz + 0.1], [bx + 0.4, SOIL + 0.42, bz + 0.1], 40, 1, C.wood, 0.8);
      for (const s of [-0.34, 0.34]) {
        line([bx + s, SOIL, bz - 0.06], [bx + s, SOIL + 0.22, bz - 0.06], 40, 1, C.wood, 0.8);
        line([bx + s, SOIL, bz + 0.1], [bx + s, SOIL + 0.42, bz + 0.1], 40, 1, C.wood, 0.8);
      }
    }
  };
  if (world.cottage > 0) {
    thing("cottage", [cx, SOIL + 0.7, cz], 1.5);
    for (let k = 0; k < world.cottage; k++) {
      born = newly.has("cottage") && k === world.cottage - 1 ? 0.99 : t01(paperDate(COTTAGE[k].at));
      house(k);
    }
  }
  if (nextPart >= 0) {
    ghost = true;
    house(nextPart);
    ghost = false;
    const where: V3[] = [
      [cx, SOIL + 2.1, cz],
      [cx - 1.4, SOIL + 0.8, cz - 1.4],
      [cx + 1.2, SOIL + 0.6, cz - 1.0],
      [cx + 0.6, SOIL + 1.1, cz - 1.0],
      [cx + 0.8, SOIL + 1.9, cz - 0.6],
      [cx - 2.1, SOIL + 1.1, cz - 1.7],
    ];
    name(where[nextPart], `${nextPart === 0 ? "your cottage" : COTTAGE[nextPart].what} · ${more(next!)}`);
  }

  // ---- the hive, and the bees that carry your pollen ----------------------------------------------------------------
  const hive: V3 = [-2.4, SOIL, 0.6];
  if (world.hive) {
    thing("bees", [hive[0], SOIL + 0.45, hive[2]], 0.6);
    born = bornAt("bees", when(facts.events.builds, 1, last));
    line([hive[0], SOIL, hive[2]], [hive[0], SOIL + 0.2, hive[2]], 40, 1, C.wood, 0.8);
    [0.17, 0.22, 0.23, 0.2, 0.14, 0.06].forEach((rad, i) => ring(hive[0], SOIL + 0.22 + i * 0.075, hive[2], rad, 26, 1.15, C.bee, 0.75));
    for (let i = 0; i < 8; i++) put(hive[0], SOIL + 0.3, hive[2] - 0.22, 1, C.grey, 0.7);
  }

  // ---- the orchard: a blossoming tree per 10 papers ------------------------------------------------------------------
  const orchardSlot = (k: number): [number, number] => [3.4 + 1.7 * Math.floor(k / 2), 0.8 + 1.8 * (k % 2) + 0.15 * Math.floor(k / 2)];
  const fruitTree = (x: number, z: number, s: number) => {
    const trunk = 0.85 * s;
    for (let i = 0, k = ghost ? 10 : n(70 * s); i < k; i++) {
      const t = r();
      put(x + gauss() * 0.04 * s * (1 - t * 0.5), SOIL + t * trunk, z + gauss() * 0.04 * s, 1.2, C.wood, 0.75);
    }
    for (const a of [0.4, 2.5, 4.4]) line([x, SOIL + trunk * 0.7, z], [x + Math.cos(a) * 0.35 * s, SOIL + trunk + 0.3 * s, z + Math.sin(a) * 0.35 * s], 40, 1, C.wood, 0.6);
    const phase = r();
    cloud(x, SOIL + trunk + 0.5 * s, z, 0.68 * s, 0.56 * s, 0.68 * s, 1000 * s, 1.25, () => (r() < 0.58 ? pick(C.green) : pick([C.pink, C.blush, C.white])), 0.75, () => ({ move: sway(0.35, phase) }));
  };
  if (world.orchard) thing("orchard", [orchardSlot(Math.min(world.orchard, 8) - 1)[0] * 0.5 + 1.7, SOIL + 1.2, 1.7], 2.8);
  for (let k = 0; k < world.orchard; k++) {
    born = newly.has("orchard") && k === world.orchard - 1 ? 0.99 : t01(paperDate((k + 1) * RULES.orchard.every));
    const [x, z] = orchardSlot(k);
    fruitTree(x, z, 1 + 0.45 * world.fullness);
  }
  if (ghostly("orchard")) {
    const [x, z] = orchardSlot(world.orchard);
    ghost = true;
    fruitTree(x, z, 1);
    ghost = false;
    name([x, SOIL + 2.2, z], `${world.orchard ? "an orchard tree" : "an orchard"} · ${more(next!)}`);
  }

  // ---- great trees: each full hundred before the newest, in a ring behind -----------------------------------------
  const older = grove?.older ?? [];
  const greatSlot = (j: number): [number, number] => {
    const side = j % 2 === 0 ? -1 : 1;
    const a = side * (0.42 + 0.32 * Math.floor(j / 2));
    const rad = 12 + (j % 3);
    return [Math.sin(a) * rad, Math.cos(a) * rad];
  };
  const greatTree = (x: number, z: number, papers: PublicationSummary[]) => {
    const h = 2.7;
    for (let i = 0, k = ghost ? 40 : n(900); i < k; i++) {
      const t = r();
      const w = 0.22 * (1 - 0.55 * t);
      const a = r() * TAU;
      put(x + Math.cos(a) * w * Math.sqrt(r()), SOIL + t * h, z + Math.sin(a) * w * Math.sqrt(r()), 1.4, C.wood, 0.7);
    }
    for (let b = 0; b < 6; b++) {
      const a = (b / 6) * TAU + r();
      line([x, SOIL + h * (0.55 + 0.08 * b), z], [x + Math.cos(a) * 1.3, SOIL + h + 0.6 + 0.5 * r(), z + Math.sin(a) * 1.3], 30, 1.1, C.wood, 0.6);
    }
    const phase = r();
    cloud(x, SOIL + h + 0.9, z, 2.0, 1.55, 2.0, 5200, 1.5, () => pick(C.green), 0.6, () => ({ move: sway(0.25, phase) }));
    // a point for each of its papers, in the paper's field: every paper is still a point
    if (!ghost)
      for (const paper of papers) {
        const [u, v, w] = [gauss(), gauss(), gauss()];
        const s = Math.hypot(u, v, w) || 1;
        put(x + (u / s) * 2.0, SOIL + h + 0.9 + (v / s) * 1.55, z + (w / s) * 2.0, 2.4, rgb(fieldHex(paper.field)), 1, { raw: true, born: t01(paper.publishedAt) });
      }
  };
  if (older.length) thing("trees", [greatSlot(0)[0], SOIL + 3.4, greatSlot(0)[1]], 2.6);
  older.forEach((hundred, j) => {
    born = newly.has("trees") && j === older.length - 1 ? 0.99 : t01(hundred[hundred.length - 1]?.publishedAt ?? last);
    const [x, z] = greatSlot(j);
    if (j > 0) spots.push({ ...spots[spots.length - 1], group, at: at(x, SOIL + 3.4, z) });
    greatTree(x, z, hundred);
  });
  if (ghostly("trees") && next!.left <= 30) {
    const [x, z] = greatSlot(older.length);
    ghost = true;
    greatTree(x, z, []);
    ghost = false;
    name([x, SOIL + 5.6, z], `${older.length ? "a great tree" : "your first great tree"} · ${more(next!)}`);
  }

  // ---- the pond: fills with writing, ripples with a streak; lily pads; a stream ----------------------------------
  if (world.pond) {
    thing("pond", [pondAt[0], SOIL + 0.1, pondAt[2]], 1.4);
    born = bornAt("pond", when(facts.events.days, RULES.pond.fills, last));
    const flowing = world.flow > 0;
    for (let i = 0, k = n(1700); i < k; i++) {
      const rho = Math.sqrt(r());
      const a = r() * TAU;
      put(pondAt[0] + Math.cos(a) * rho * pondX, SOIL + 0.005, pondAt[2] + Math.sin(a) * rho * pondZ, 1.15, r() < 0.2 ? C.waterLight : C.water, 0.55 + 0.3 * r(), {
        move: flowing ? [rho, 0.6 + 1.8 * world.flow, 0, 7 + (i % 3) / 3] : undefined, // (rings going out, three at a time)
      });
    }
    for (let i = 0, k = n(220); i < k; i++) {
      const a = (i / k) * TAU;
      put(pondAt[0] + Math.cos(a) * pondX * 1.06, SOIL + 0.02 * r(), pondAt[2] + Math.sin(a) * pondZ * 1.06, 1.2, C.stone, 0.6);
    }
    if (flowing)
      for (let i = 0, k = n(800); i < k; i++) {
        const t = r();
        const x = pondAt[0] + pondX * 0.8 + t * 4.6 + 0.5 * Math.sin(t * 7);
        const z = pondAt[2] + pondZ * 0.6 + t * 9.5;
        put(x + gauss() * 0.06 * (1 + t), SOIL + 0.005, z + gauss() * 0.04, 1.1, r() < 0.25 ? C.waterLight : C.water, 0.6, { move: [1 - t, 0.5 + 1.6 * world.flow, 0, 7.3] });
      }
    if (world.of.lilies.count) {
      group = spots.length;
      spots.push({ group, at: at(pondAt[0] - 0.4, SOIL + 0.05, pondAt[2]), r: 0.6, text: tagOf(world.of.lilies.line) });
      anchors.lilies = { at: at(pondAt[0], SOIL + 0.05, pondAt[2]), r: 1.2 };
    }
    for (let j = 0; j < world.of.lilies.count; j++) {
      const [rho, a] = [0.2 + 0.6 * r(), r() * TAU];
      const [x, z] = [pondAt[0] + Math.cos(a) * rho * pondX, pondAt[2] + Math.sin(a) * rho * pondZ];
      const b2 = bornAt("lilies", when(facts.events.listed, j + 1, last));
      for (let i = 0; i < 18; i++) {
        const q = Math.sqrt(r()) * 0.13;
        const t = r() * TAU * 0.88;
        put(x + Math.cos(t) * q, SOIL + 0.012, z + Math.sin(t) * q, 1.1, C.green[0], 0.8, { born: b2 });
      }
      put(x, SOIL + 0.05, z, 1.8, C.pink, 1, { born: b2 });
    }
  }

  // ---- wildflowers: one per follower, in patches round the garden; a meadow at 50 ---------------------------------
  const flowerAt: V3[] = [];
  const meadowAt: V3 = [-8.5, SOIL, 4];
  if (world.of.wildflowers.count) thing("wildflowers", world.meadow ? [meadowAt[0], SOIL + 0.3, meadowAt[2]] : [-1.5, SOIL + 0.3, 2.2], world.meadow ? 3 : 2);
  for (let j = 0; j < world.of.wildflowers.count; j++) {
    const patch = Math.floor(j / 5);
    const pa = (patch * 2.39 + 0.9) % TAU;
    const pr = 2.4 + 0.7 * Math.sqrt(patch);
    const x = Math.cos(pa) * pr + gauss() * 0.25;
    const z = Math.sin(pa) * pr + gauss() * 0.25;
    const h = 0.22 + 0.14 * r();
    const color = C.flowers[j % C.flowers.length];
    const b2 = bornAt("wildflowers", when(facts.events.followers, j + 1, last));
    const phase = r();
    for (let i = 0; i < 4; i++) put(x, SOIL + (h * i) / 4, z, 0.9, C.green[3], 0.6, { born: b2, move: sway((i / 4) ** 2, phase) });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      put(x + Math.cos(a) * 0.035, SOIL + h + Math.sin(a) * 0.035, z, 1.25, color, 0.95, { born: b2, move: sway(1, phase) });
    }
    put(x, SOIL + h, z, 1.1, C.sun, 1, { born: b2, move: sway(1, phase) });
    flowerAt.push([x, SOIL + h, z]);
  }
  if (world.meadow) {
    const b2 = bornAt("wildflowers", when(facts.events.followers, RULES.wildflowers.meadow, last));
    for (let i = 0, k = n(3400); i < k; i++) {
      const x = meadowAt[0] + gauss() * 2.2;
      const z = meadowAt[2] + gauss() * 1.6;
      const h = 0.15 + 0.2 * r();
      const phase = r();
      put(x, SOIL + h * 0.4, z, 0.9, C.green[3], 0.45, { born: b2, move: sway(0.2, phase) });
      put(x, SOIL + h, z, 1.3, r() < 0.7 ? pick(C.flowers) : pick(C.green), 0.9, { born: b2, move: sway(1, phase) });
    }
  } else if (facts.input.followers >= 25) {
    ghost = true;
    for (let i = 0; i < 400; i++) put(meadowAt[0] + gauss() * 2, SOIL + 0.2, meadowAt[2] + gauss() * 1.4, 1.2, C.white, 1);
    ghost = false;
    name([meadowAt[0], SOIL + 0.9, meadowAt[2]], `a meadow · ${RULES.wildflowers.meadow - facts.input.followers} more followers`);
  }

  // ---- far away: hills all round, a hill with the windmill, far hills, mountains and a river -----------------------
  const terrain = (inner: number, outer: number, height: (a: number) => number, k: number, size: number, colorOf: (y: number, peak: number) => V3, alpha: number, arc = TAU, facing = Math.PI / 2) => {
    for (let i = 0, m = n(k); i < m; i++) {
      const a = facing + (r() - 0.5) * arc;
      const rad = lerp(inner, outer, r());
      const peak = height(a);
      const y = peak * Math.sin((Math.PI * (rad - inner)) / (outer - inner));
      put(Math.cos(a) * rad, SOIL + y, Math.sin(a) * rad, size, colorOf(y, peak), alpha);
    }
  };
  const ridge = (a: number, phase: number) => 0.9 + 1.7 * (0.5 + 0.5 * Math.sin(3 * a + phase)) * (0.6 + 0.4 * Math.sin(7 * a + phase * 2.1)) + 0.4 * Math.sin(13 * a + phase * 3.3);
  thing("hills", [0, SOIL + 2.5, 32], 5);
  born = 0;
  terrain(28, 36, (a) => 1.3 * ridge(a, 1.1), 6_000 + 22_000 * grow, 2.2, (y, peak) => {
    if (world.blossom > 0 && r() < 0.16 * world.blossom && y > peak * 0.3) return pick(C.flowers);
    return world.green > r() ? pick(C.green) : r() < 0.5 ? C.soil : C.grey;
  }, 0.4);
  group = -1;
  terrain(44, 54, (a) => 2.2 * ridge(a, 2.7), 4_000 + 9_000 * grow, 2.6, () => mix3(C.slate, C.hill, 0.35 + 0.4 * world.green), 0.24);

  // the hill with the windmill (50 papers; its ghost before)
  const mill: V3 = [8.5, SOIL, 11];
  const mound = (x: number, z: number) => 1.3 * Math.max(0, 1 - ((x - mill[0]) ** 2 + (z - mill[2]) ** 2) / 9);
  const hasMill = world.of.windmill.count > 0;
  if (hasMill || ghostly("windmill") || p >= 25) {
    group = -1;
    for (let i = 0, k = n(2600); i < k; i++) {
      const a = r() * TAU;
      const rad = 3 * Math.sqrt(r());
      const [x, z] = [mill[0] + Math.cos(a) * rad, mill[2] + Math.sin(a) * rad];
      put(x, SOIL + mound(x, z), z, 1.4, world.green > r() ? pick(C.green) : C.soil, 0.4);
    }
  }
  if (hasMill || ghostly("windmill")) {
    if (hasMill) {
      thing("windmill", [mill[0], SOIL + 2.6, mill[2]], 1.6);
      born = bornAt("windmill", paperDate(RULES.windmill.at));
    } else ghost = true;
    const base = SOIL + 1.3;
    const H = 2.4;
    for (let s = 0; s < 8; s++) {
      const a = (s / 8) * TAU;
      line([mill[0] + Math.cos(a) * 0.48, base, mill[2] + Math.sin(a) * 0.48], [mill[0] + Math.cos(a) * 0.3, base + H, mill[2] + Math.sin(a) * 0.3], 40, 1.15, C.wall, 0.8);
    }
    for (const t of [0, 0.33, 0.66, 1]) ring(mill[0], base + H * t, mill[2], lerp(0.48, 0.3, t), 30, 1.1, C.wall, 0.75);
    for (let s = 0; s < 8; s++) {
      const a = (s / 8) * TAU;
      line([mill[0] + Math.cos(a) * 0.34, base + H, mill[2] + Math.sin(a) * 0.34], [mill[0], base + H + 0.5, mill[2]], 40, 1.1, C.roof, 0.85);
    }
    const hub: V3 = [mill[0], base + H - 0.15, mill[2] - 0.45];
    const turn: Move = [...at(hub[0], hub[1], hub[2]), 12.18] as Move;
    for (let arm = 0; arm < 4; arm++) {
      const a = (arm / 4) * TAU + 0.3;
      const [ux, uy] = [Math.cos(a), Math.sin(a)];
      const [vx, vy] = [-uy, ux];
      const L = 1.7;
      line(hub, [hub[0] + ux * L, hub[1] + uy * L, hub[2]], 40, 1.2, C.wood, 0.85, { move: turn });
      line([hub[0] + ux * 0.35 + vx * 0.3, hub[1] + uy * 0.35 + vy * 0.3, hub[2]], [hub[0] + ux * L + vx * 0.3, hub[1] + uy * L + vy * 0.3, hub[2]], 40, 1.1, C.wall, 0.75, { move: turn });
      for (let t = 0.35; t <= L + 1e-6; t += 0.22) line([hub[0] + ux * t, hub[1] + uy * t, hub[2]], [hub[0] + ux * t + vx * 0.3, hub[1] + uy * t + vy * 0.3, hub[2]], 40, 1, C.wall, 0.6, { move: turn });
    }
    if (ghost) {
      ghost = false;
      name([mill[0], SOIL + 4.6, mill[2]], `a windmill · ${more(next!)}`);
    }
  }
  // mountains and a river, past 100 papers
  if (world.of.mountains.count) {
    thing("mountains", [0, SOIL + 10, 70], 12);
    born = bornAt("mountains", paperDate(RULES.mountains.past + 1));
    const peaks = (a: number) => 4 + 9 * Math.pow(Math.abs(Math.sin(2.6 * a + 0.4)), 1.5) * (0.6 + 0.4 * Math.sin(5 * a));
    terrain(64, 76, (a) => 1.4 * peaks(a), 22_000, 3.2, (y, peak) => (y > peak * 0.72 ? C.snow : C.slate), 0.32, 3.8);
    for (let i = 0, k = n(3200); i < k; i++) {
      const t = r();
      const x = lerp(-22, 22, t);
      const z = 8.2 + 1.6 * Math.sin(x * 0.28) + 0.03 * x * x * 0.1;
      put(x + gauss() * 0.05, SOIL + 0.005, z + gauss() * 0.28, 1.4, r() < 0.2 ? C.waterLight : C.water, 0.55, { move: [t, 0.8, 0, 7.6] });
    }
  } else if (ghostly("mountains")) {
    ghost = true;
    terrain(64, 76, (a) => 5.6 + 11 * Math.abs(Math.sin(2.6 * a + 0.4)), 4000, 3.2, () => C.white, 1, 3.8);
    ghost = false;
    name([0, SOIL + 12, 66], `mountains and a river · ${more(next!)}`);
  }

  // ---- the sky: black, a few stars; the sun a small ring of points with a faint corona, rising with papers ---------
  group = -1;
  for (let i = 0, k = n(260); i < k; i++) {
    const a = r() * TAU;
    const up = 0.08 + 1.3 * Math.pow(r(), 0.8);
    put(Math.cos(a) * Math.cos(up) * 100, SOIL + Math.sin(up) * 100, Math.sin(a) * Math.cos(up) * 100, 2 + 2 * r(), C.white, 0.2 + 0.45 * r(), { move: blink(r(), 0) });
  }
  if (world.sun > 0) {
    const up = clamp((world.sun - Math.sqrt(1 / RULES.sun.full)) / (1 - Math.sqrt(1 / RULES.sun.full)), 0, 1);
    const sun: V3 = [24, SOIL + lerp(1.2, 24, up), 70];
    thing("sun", sun, 3.5);
    born = bornAt("sun", paperDate(1));
    const over = SOIL + 2.2; // (below this the far hills would be in front of it: a sliver at first)
    const glow = still ? 0.5 : 1;
    for (let i = 0, k = n(320); i < k; i++) {
      const a = (i / k) * TAU;
      const y = sun[1] + Math.sin(a) * 2.2;
      if (y > over) put(sun[0] + Math.cos(a) * 2.2, y, sun[2], 2.6, C.sun, 0.9 * glow);
    }
    for (let i = 0, k = n(420); i < k; i++) {
      const a = r() * TAU;
      const rad = 2.5 + 2.6 * Math.pow(r(), 1.6);
      const y = sun[1] + Math.sin(a) * rad;
      if (y > over) put(sun[0] + Math.cos(a) * rad, y, sun[2] + gauss() * 0.3, 2.2, C.sun, (0.22 - 0.035 * (rad - 2.5)) * glow);
    }
  }
  // overcast when they haven't written for 30 days: dim grey specks, low
  if (world.dormant) {
    thing("clouds", [0, SOIL + 8.5, 6], 6);
    for (let c2 = 0; c2 < 8; c2++) {
      const [x, y, z] = [gauss() * 10, SOIL + 7.5 + 2 * r(), 4 + gauss() * 8];
      for (let i = 0; i < n(320); i++) put(x + gauss() * 1.6, y + gauss() * 0.35, z + gauss() * 1.1, 1.8, C.grey, 0.16);
    }
  }

  // ---- what lives here: dew and mushrooms; butterflies, bees and birds with short trails; petals on the wind --------
  if (world.of.dew.count && tips.length) thing("dew", [0.8, SOIL + 0.3, -1.4], 1.2);
  for (let j = 0; j < world.of.dew.count && tips.length; j++) {
    const b2 = bornAt("dew", when(facts.events.days, j + 1, last));
    for (let i = 0; i < 4; i++) {
      const tip = tips[Math.floor(r() * tips.length)];
      put(tip[0], tip[1] + 0.01, tip[2], 1.3, C.waterLight, 0.95, { born: b2, move: blink(r(), 0.004) });
    }
  }
  if (world.of.mushrooms.count) thing("mushrooms", [-0.9, SOIL + 0.1, 1.2], 1.2);
  for (let j = 0; j < world.of.mushrooms.count; j++) {
    const a = r() * TAU;
    const rho = 1.2 + 1.4 * r();
    const [x, z] = [Math.cos(a) * rho, Math.sin(a) * rho];
    const [h, cap] = [0.07 + 0.05 * r(), 0.06 + 0.03 * r()];
    const b2 = bornAt("mushrooms", when(facts.events.notes, j + 1, last));
    line([x, SOIL, z], [x, SOIL + h, z], 60, 1, C.wall, 0.85, { born: b2 });
    for (let i = 0; i < 26; i++) {
      const [u, v] = [r() * TAU, Math.sqrt(r())];
      put(x + Math.cos(u) * cap * v, SOIL + h + cap * 0.6 * (1 - v * v), z + Math.sin(u) * cap * v, 1.1, r() < 0.2 ? C.white : C.cap, 0.9, { born: b2 });
    }
  }
  // a creature: a few points moving together round a centre, and a short trail of fainter points a little behind
  const creature = (centre: V3, shape: [number, number, number, V3, number][], radius: number, bob: number, speed: number, b2: number, trail: number, trailColor: V3) => {
    const phase = r();
    const behind = speed >= 0 ? -1 : 1;
    for (const [dx, dy, dz, color, size] of shape) put(centre[0] + dx, centre[1] + dy, centre[2] + dz, size, color, 0.95, { born: b2, move: circling(radius, bob, speed, phase) });
    for (let k = 1; k <= trail; k++) put(centre[0], centre[1], centre[2], 1, trailColor, 0.5 / k, { born: b2, move: circling(radius, bob, speed, (phase + behind * 0.006 * k + 1) % 1) });
  };
  if (world.of.butterflies.count) thing("butterflies", [0.6, heart - 0.4, 0.2], 1.6);
  for (let j = 0; j < world.of.butterflies.count; j++) {
    const color = C.wings[j % C.wings.length];
    const centre: V3 = j % 3 === 0 && flowerAt.length ? flowerAt[j % flowerAt.length] : j % 3 === 1 ? [gauss() * 0.6, heart + gauss() * 0.4, gauss() * 0.6] : [gauss() * 3, SOIL + 0.4 + r() * 1.2, gauss() * 2.5];
    const w = 0.05 * (1 + 0.5 * world.bright);
    const shape: [number, number, number, V3, number][] = [];
    for (const side of [-1, 1]) for (const [u, v] of [[0.5, 0.6], [1, 0.3], [0.8, -0.4], [0.4, -0.5]]) shape.push([side * u * w, v * w, 0, color, 1.3 + 0.6 * world.bright]);
    creature([centre[0], centre[1] + 0.15, centre[2]], shape, 0.3 + 0.9 * r(), 0.12 + 0.1 * r(), (0.35 + 0.35 * r()) * (r() < 0.5 ? -1 : 1), bornAt("butterflies", when(facts.events.upvotes, (j + 1) * world.of.butterflies.per, last)), 4, color);
  }
  if (world.hive) group = spots.find((s) => s.text.startsWith("bees"))?.group ?? group;
  for (let j = 0; j < world.of.bees.count; j++) {
    const centre: V3 = j % 2 === 0 ? [hive[0], SOIL + 0.5, hive[2]] : flowerAt.length ? flowerAt[j % flowerAt.length] : [gauss() * 0.4, heart, gauss() * 0.4];
    const shape: [number, number, number, V3, number][] = [
      [-0.015, 0, 0, C.bee, 1.4],
      [0.015, 0, 0, C.bee, 1.4],
      [0, 0.02, 0, C.white, 1.1],
    ];
    creature(centre, shape, 0.15 + 0.4 * r(), 0.08 + 0.06 * r(), (1.1 + 1.1 * r()) * (r() < 0.5 ? -1 : 1), bornAt("bees", when(facts.events.builds, (j + 1) * world.of.bees.per, last)), 3, C.bee);
  }
  if (world.of.birds.count) thing("birds", [0, SOIL + 6.5, 4], 5);
  for (let j = 0; j < world.of.birds.count; j++) {
    const centre: V3 = [gauss() * 4, SOIL + 5 + 3 * r(), 3 + gauss() * 4];
    const shape: [number, number, number, V3, number][] = [];
    for (let i = -3; i <= 3; i++) shape.push([i * 0.07, -Math.abs(i) * 0.04 + (Math.abs(i) === 3 ? 0.03 : 0), 0, C.white, 1.3]);
    creature(centre, shape, 4 + 6 * r(), 0.4, (0.08 + 0.08 * r()) * (r() < 0.5 ? -1 : 1), bornAt("birds", when(facts.events.ideas, j + 1, last)), 3, C.white);
  }
  if (world.of.petals.count) thing("petals", [0, heart, 0], 1.2);
  for (let j = 0; j < world.of.petals.count; j++) {
    const b2 = bornAt("petals", when(facts.events.ideaUpvotes, (j + 1) * world.of.petals.per, last));
    put(gauss() * 0.4, heart + gauss() * 0.3, gauss() * 0.4, 1.4, pick([C.pink, C.blush, C.white]), 0.9, { born: b2, move: [...dir(3 + 3 * r(), 0.5 + 1 * r(), -1 + 2 * r()), 8 + r() * 0.999] as Move });
  }
  // a level up: petals burst from the flower and fall (only while it flares)
  group = -1;
  for (let i = 0; i < 260; i++) {
    const a = r() * TAU;
    const out = 0.8 + 1.8 * r();
    put(0, heart, 0, 1.6, pick([C.pink, C.blush, C.white]), 1, { raw: true, move: [...dir(Math.cos(a) * out, Math.sin(a) * out * 0.7 - 0.2, gauss() * out * 0.5), 3 + r() * 0.999] as Move });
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
  const home: SceneHome = { target: [0, SOIL + Math.max(0.3, 0.42 * tall), 0], dist: Math.max(5.5, 2 * tall, wide * 1.1), pitch: -0.3, yaw: YAW, wide };
  const bounds: SceneBounds = { r: Math.max(10, R * 0.85), y: [SOIL + 0.1, SOIL + 9], dist: [1.2, Math.max(26, 3.2 * wide)] };
  return { model, world, home, bounds, spots, ghosts, anchors, next: next ? `next: ${next.what}, ${more(next)}` : null };
}

// The world and its scene in one step, for a page. `stage`: a made-up world (stageFacts, below).
export function sceneOf(o: { data: LocusData; who: string; grove: Grove | null; extras: WorldExtras; now: number; seed: number; phone?: boolean; theirs?: boolean; stage?: Stage | Partial<WorldInput> | null; fresh?: ElementKey[] }): Scene {
  const real = factsOf(o.data, o.who, o.extras, !!o.grove?.moods.dormant, o.now);
  const facts = o.stage ? stageFacts(real, o.stage, o.now) : real;
  return buildScene({ grove: o.grove, facts, world: worldOf(facts.input, o.theirs), now: o.now, seed: o.seed, phone: o.phone, fresh: o.fresh });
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
