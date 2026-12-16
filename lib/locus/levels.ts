// A person's own plant levels up as they publish (DESIGN.md, Levels). Everything here is plain arithmetic on counts
// and dates, with no imports, so it can be tested on its own (lib/locus/levels.test.mjs) and so the level line on a
// profile costs nothing to load. The plant itself is drawn by lib/locus/build.ts from the Growth worked out here
// (buildLocus's `grow`); lib/locus/grove.ts picks the newest hundred for it, and the hundreds before become trees on
// the horizon (lib/locus/world.ts, lib/locus/scene.ts).
//
//   lv 1 \sprout     1 paper        lv 4 \branch     25        lv 7 \grove     the first tree (paper 101 on)
//   lv 2 \bloom      5              lv 5 \crown      50        lv 8 \forest    a second tree (paper 201 on)
//   lv 3 \double    10              lv 6 \ascended  100
//
// Rebirth: a plant holds 100 papers. At 100 a seed falls off the flower; at paper 101 the old plant becomes the first
// tree on the horizon and a new plant climbs the same ladder from \sprout; each hundred after that is another tree.

export const PER_PLANT = 100;
export type Rung = { level: number; key: string; name: string; at: number; what: string };
export const LADDER: Rung[] = [
  { level: 1, key: "sprout", name: "\\sprout", at: 1, what: "a bud on a short stem" },
  { level: 2, key: "bloom", name: "\\bloom", at: 5, what: "one whorl of petals, open" },
  { level: 3, key: "double", name: "\\double", at: 10, what: "a second whorl inside the first" },
  { level: 4, key: "branch", name: "\\branch", at: 25, what: "branches, and a white aura" },
  { level: 5, key: "crown", name: "\\crown", at: 50, what: "three whorls, a gold aura and a power circle" },
  { level: 6, key: "ascended", name: "\\ascended", at: 100, what: "every color, and rings in orbit" },
];
export const GROVE: Rung = { level: 7, key: "grove", name: "\\grove", at: PER_PLANT + 1, what: "the first plant becomes a tree, and a new one grows from its seed" };
export const FOREST: Rung = { level: 8, key: "forest", name: "\\forest", at: 2 * PER_PLANT + 1, what: "a second tree on the horizon, and one more every hundred papers" };
export const SEED: Rung = { level: 0, key: "seed", name: "\\seed", at: 0, what: "nothing published yet" };

// How many papers each plant holds, oldest first: 150 → [100, 50]; 250 → [100, 100, 50]; 0 → [].
export function plantsOf(papers: number): number[] {
  const n = Math.max(0, Math.floor(papers));
  const out: number[] = [];
  for (let left = n; left > 0; left -= PER_PLANT) out.push(Math.min(PER_PLANT, left));
  return out;
}

// One plant's rung, by how many papers it holds (1…100).
export function rungOf(count: number): Rung {
  let best = SEED;
  for (const rung of LADDER) if (count >= rung.at) best = rung;
  return best;
}

export type Standing = {
  papers: number;
  plants: number[]; // papers per plant, oldest first
  rung: Rung; // the person's level (7 and 8 count plants)
  newest: Rung; // the rung of their newest plant
  next: { rung: Rung; have: number; need: number } | null; // the next level; null at \forest
  onPlant: { n: number; have: number } | null; // at \forest, the newest plant's progress to its hundred (its tree) instead
};
export function standingOf(papers: number): Standing {
  const plants = plantsOf(papers);
  const n = plants.reduce((a, b) => a + b, 0);
  const newest = rungOf(plants[plants.length - 1] ?? 0);
  const rung = plants.length >= 3 ? FOREST : plants.length === 2 ? GROVE : newest;
  let next: Standing["next"] = null;
  if (rung.level < 6) {
    const up = LADDER.find((r) => r.level === rung.level + 1) as Rung;
    next = { rung: up, have: n, need: up.at };
  } else if (rung.level === 6) next = { rung: GROVE, have: n, need: GROVE.at };
  else if (rung.level === 7) next = { rung: FOREST, have: n, need: FOREST.at };
  return { papers: n, plants, rung, newest, next, onPlant: rung.level === 8 ? { n: plants.length, have: plants[plants.length - 1] } : null };
}

// ---------- evolutions: the field they publish in most changes the shape ----------
export type Evolution = "proof" | "canopy" | "circuit" | "orbit";
export const EVOLUTIONS: Record<Evolution, { field: string; name: string; what: string }> = {
  proof: { field: "Mathematics", name: "\\proof", what: "narrow, sharp petals and a gold rose over the heart" },
  canopy: { field: "Biology", name: "\\canopy", what: "wide petals, six leaves and vines up the stem" },
  circuit: { field: "Computer Science", name: "\\circuit", what: "square branches and roots that step down in stairs" },
  orbit: { field: "Physics", name: "\\orbit", what: "orbits round the heart and a blue aura" },
};
export const EVOLVE_AT = { papers: 10, share: 0.4 };
// Only from 10 papers, and only when one field holds at least 40% of them. Ties go to the field named first.
export function evolutionOf(fields: readonly string[]): Evolution | null {
  if (fields.length < EVOLVE_AT.papers) return null;
  const counts = new Map<string, number>();
  for (const f of fields) counts.set(f, (counts.get(f) ?? 0) + 1);
  let top = "";
  let most = 0;
  for (const [f, c] of counts) if (c > most) [top, most] = [f, c];
  if (most / fields.length < EVOLVE_AT.share) return null;
  const hit = (Object.keys(EVOLUTIONS) as Evolution[]).find((k) => EVOLUTIONS[k].field === top);
  return hit ?? null;
}

// ---------- moods: how the plant is doing lately (they never take away a level or anything earned) ----------
export type Mood = "dormant" | "new" | "streak" | "trending";
export const MOODS: Mood[] = ["dormant", "new", "streak", "trending"];
const DAY = 86_400_000;
export const DORMANT_DAYS = 30;
export const NEW_HOURS = 48;
export const STREAK_DAYS = 7;
// A paper is taking off: published in the last 14 days with at least 5 upvotes. (Votes aren't kept with their
// dates where the map reads them, so "lately" is the paper's own age.)
export const TRENDING = { days: 14, upvotes: 5 };

export type MoodInput = {
  now: number;
  lastWrote: number | null; // the last paper, idea or sitting
  papers: { id: string; publishedAt: number; upvotes: number }[];
  streak: number; // days in a row they wrote, up to today
};
export type Moods = { dormant: boolean; fresh: string | null; streak: boolean; trending: string | null };
export function moodsOf(input: MoodInput, only?: Mood | null): Moods {
  const newest = input.papers.reduce<{ id: string; publishedAt: number } | null>((best, p) => (!best || p.publishedAt > best.publishedAt ? p : best), null);
  const fresh = newest && input.now - newest.publishedAt <= NEW_HOURS * 3600_000 && input.now >= newest.publishedAt ? newest.id : null;
  const hot = input.papers.filter((p) => input.now - p.publishedAt <= TRENDING.days * DAY && p.upvotes >= TRENDING.upvotes).sort((a, b) => b.upvotes - a.upvotes)[0];
  const quiet = input.lastWrote === null ? input.papers.length > 0 : input.now - input.lastWrote > DORMANT_DAYS * DAY;
  const moods: Moods = { dormant: quiet && !fresh, fresh, streak: input.streak >= STREAK_DAYS, trending: hot?.id ?? null };
  if (!only) return moods;
  // a preview of one mood (?mood=, in development): just that one, made up if it must be
  const any = newest?.id ?? "preview";
  return { dormant: only === "dormant", fresh: only === "new" ? (fresh ?? any) : null, streak: only === "streak", trending: only === "trending" ? (hot?.id ?? any) : null };
}

// Days in a row with something written, ending today (or yesterday, when today hasn't started yet). `days`: the
// days written, as keys made by `key`; `key(t)`: a time's day ("2026-12-12").
export function streakOf(days: ReadonlySet<string>, now: number, key: (t: number) => string): number {
  let at = now;
  if (!days.has(key(at))) at -= DAY;
  let n = 0;
  while (days.has(key(at)) && n < 3650) {
    n++;
    at -= DAY;
  }
  return n;
}

// ---------- growth: the shape a plant takes, for lib/locus/build.ts ----------
export type Whorl = { open: number; length: number; lift: number; turn: number };
export type Growth = {
  level: number; // this plant's rung (1…6)
  whorls: Whorl[]; // the first holds the papers; the others are inside it
  stemTop: number; // where the stem ends (the site's plant: 1.38)
  stemWidth: number;
  heart: number;
  roots: number; // roots spreading from the crown (the site's plant: 9)
  sideRoots: number; // side roots on each (6)
  reach: number; // how far they reach, ×
  depth: number; // how deep, ×
  leaves: number;
  petalWidth: number; // ×
  sharp: boolean; // pointed petal tips (\proof)
  branches: (string | null)[]; // a branch for each build of their work, ending in a flower of that field; null: a bare branch with a bud
  thorns: number;
  aura: "white" | "gold" | "fields" | "blue" | null;
  goldVessels: boolean;
  brightEdges: boolean;
  powerCircle: number | null; // its radius
  orbitRings: boolean;
  evolution: Evolution | null;
  moods: Moods;
  seed: boolean; // the seed falling from a full plant that has no next one yet
  burst: boolean; // points that only show while the level-up flare is on
  cap: number; // most points
};

const BASE: Record<number, Omit<Growth, "branches" | "thorns" | "evolution" | "moods" | "seed" | "burst" | "cap" | "petalWidth" | "sharp" | "level">> = {
  1: { whorls: [{ open: 0.05, length: 0.55, lift: 0, turn: 0 }], stemTop: 0.15, stemWidth: 0.7, heart: 1, roots: 4, sideRoots: 1, reach: 0.45, depth: 0.5, leaves: 2, aura: null, goldVessels: false, brightEdges: false, powerCircle: null, orbitRings: false },
  2: { whorls: [{ open: 0.72, length: 1, lift: 0, turn: 0 }], stemTop: 1.38, stemWidth: 1, heart: 1, roots: 9, sideRoots: 4, reach: 1, depth: 1, leaves: 2, aura: null, goldVessels: false, brightEdges: false, powerCircle: null, orbitRings: false },
  3: { whorls: [{ open: 0.82, length: 1.12, lift: 0, turn: 0 }, { open: 0.6, length: 0.72, lift: 0.12, turn: Math.PI / 8 }], stemTop: 1.55, stemWidth: 1.45, heart: 1, roots: 12, sideRoots: 5, reach: 1, depth: 1, leaves: 3, aura: null, goldVessels: false, brightEdges: false, powerCircle: null, orbitRings: false },
  4: { whorls: [{ open: 0.88, length: 1.2, lift: 0, turn: 0 }, { open: 0.64, length: 0.78, lift: 0.12, turn: Math.PI / 8 }], stemTop: 1.7, stemWidth: 1.8, heart: 1, roots: 14, sideRoots: 6, reach: 1, depth: 1, leaves: 3, aura: "white", goldVessels: false, brightEdges: false, powerCircle: null, orbitRings: false },
  5: { whorls: [{ open: 0.92, length: 1.3, lift: 0, turn: 0 }, { open: 0.72, length: 0.9, lift: 0.1, turn: Math.PI / 8 }, { open: 0.5, length: 0.55, lift: 0.22, turn: 0 }], stemTop: 1.85, stemWidth: 2.3, heart: 1.3, roots: 18, sideRoots: 7, reach: 1, depth: 1, leaves: 3, aura: "gold", goldVessels: true, brightEdges: false, powerCircle: 1.15, orbitRings: false },
  6: { whorls: [{ open: 0.96, length: 1.38, lift: 0, turn: 0 }, { open: 0.78, length: 0.98, lift: 0.1, turn: Math.PI / 8 }, { open: 0.55, length: 0.62, lift: 0.22, turn: 0 }], stemTop: 1.95, stemWidth: 2.6, heart: 1.3, roots: 22, sideRoots: 8, reach: 1, depth: 1, leaves: 3, aura: "fields", goldVessels: true, brightEdges: true, powerCircle: 1.3, orbitRings: true },
};
export const MOST_BRANCHES: Record<number, number> = { 4: 4, 5: 6, 6: 8 };
export const MOST_THORNS = 12;
export const POINTS_CAP = 60_000;

export type GrowthInput = {
  papers: number; // in this plant
  builds: string[]; // the fields of the ideas that built on their papers
  ideas: number; // their own ideas
  reports: number; // referee reports they wrote
  streak: number;
  evolution: Evolution | null;
  moods: Moods;
  seed?: boolean;
  burst?: boolean;
  phone?: boolean;
};
export function growthOf(input: GrowthInput): Growth {
  const level = Math.max(1, rungOf(Math.max(1, input.papers)).level);
  const base = BASE[level];
  const roots = input.ideas + input.builds.length; // ideas and builds: more roots, and longer
  const more = Math.min(10, Math.round(2 * Math.sqrt(roots)));
  const longer = 1 + Math.min(0.6, 0.08 * Math.sqrt(roots));
  const thick = 1 + Math.min(0.6, 0.04 * Math.min(input.streak, 30)); // a writing streak thickens the stem (capped)
  const most = MOST_BRANCHES[level] ?? 0;
  const branches: (string | null)[] = most ? (input.builds.length ? input.builds.slice(0, most) : [null, null]) : [];
  const evo = input.evolution;
  const dormant = input.moods.dormant;
  return {
    ...base,
    level,
    whorls: base.whorls.map((w) => ({ ...w, open: dormant ? Math.min(w.open, 0.12) : w.open })),
    stemWidth: base.stemWidth * thick,
    roots: base.roots + more,
    reach: base.reach * longer,
    depth: base.depth * (1 + (longer - 1) * 0.5),
    leaves: evo === "canopy" ? 6 : base.leaves,
    petalWidth: evo === "proof" ? 0.5 : evo === "canopy" ? 1.35 : 1,
    sharp: evo === "proof",
    branches,
    thorns: Math.min(MOST_THORNS, input.reports),
    aura: base.aura && evo === "orbit" ? "blue" : base.aura,
    evolution: evo,
    moods: input.moods,
    seed: !!input.seed,
    burst: !!input.burst,
    cap: Math.round(POINTS_CAP * (input.phone ? 0.5 : 1)),
  };
}

// What grows what (the popover on a profile).
export const GROWS: [string, string][] = [
  ["petals", "your papers: each one a bright cluster on its field's petal"],
  ["branches", "ideas others built on your papers, from \\branch on: a small flower each"],
  ["roots", "your ideas and everything built on your work"],
  ["stem", "your writing streak: the longer it runs, the thicker it grows"],
  ["thorns", "the referee reports you wrote"],
];
