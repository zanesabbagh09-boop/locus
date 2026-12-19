// The world round a person's plant on \locus (DESIGN.md, The Locus World): spring coming in, from a bare patch of dark
// soil under a grey dawn to a crowded garden in full sun, as they write, publish and share. Plain arithmetic on counts,
// with no imports, so it's tested on its own (lib/locus/levels.test.mjs) and the readout costs nothing. The dots are
// drawn by lib/locus/scene.ts; the plant itself and its levels are lib/locus/levels.ts.
//
//   grass         words written (drafts count)    1 blade per 100; it spreads from the flower to the edges
//   the sun       papers                          a sliver over the hills at paper 1, fully up at 50; the sky warms with it
//   hills         papers                          bare brown at 0, green by 25, dotted with flowers by 100
//   orchard       papers                          a blossoming tree per 10 papers, up to 10; past 100 they fill out
//   great trees   papers                          at paper 101 the old plant becomes the first; one more per 100
//   the cottage   papers                          1 a cottage, 5 a fence and gate, 10 garden beds, 25 a porch and a
//                                                 stone path, 50 a second floor, 100 lanterns, a well and a bench
//   windmill      papers                          on the hill at 50
//   mountains     papers                          on the far side, with a river, past 100
//   butterflies   upvotes on their papers         1 per 5; past 40 they get rarer and brighter, not more
//   bees          others building on their work   1 per 2, and a hive by the cottage at the first (ideas built on
//                                                 their papers, citations, margin notes and comments others left)
//   wildflowers   followers                       1 per follower; at 50 a whole meadow opens beside the garden
//   birds         ideas they've posted            1 per idea
//   the pond      writing                         fills with 2 days written; a streak makes it flow, faster the
//                                                 longer it runs; a broken streak leaves it still, never gone
//   lily pads     their papers on reading lists   1 per listing, on the pond
//   mushrooms     margin notes they left          1 per note
//   dew           days written, of the last 30    a drop each by day, a firefly each by night
//   petals        upvotes on their ideas          1 per 2, carried on the wind
//   smoke         writing today                   from the cottage's chimney
//   clouds        how lately they wrote           fair weather; overcast and still after 30 quiet days
//
// Each has a most, so a world with everything grown stays quick to draw. Past it the rule itself changes, so what
// the readout says stays true: a hundred wildflowers for 3,700 followers is "1 per 37 followers".
// Mood never takes anything away: dormant (no writing for 30 days) is overcast and still; otherwise sunny and moving.

export type WorldInput = {
  papers: number;
  words: number; // written: what their drafts hold, or what their sittings added up to
  drafted: boolean; // at least one draft (or sitting, or paper): the first blades
  upvotes: number; // on their papers
  builds: number; // others building on their work
  followers: number;
  ideas: number;
  listed: number; // times their papers are on reading lists
  streak: number; // days in a row they've written
  notesLeft: number; // margin notes they left on others' papers
  ideaUpvotes: number;
  daysWritten: number; // of the last 30
  today?: boolean; // they've written today (smoke from the chimney)
  dormant: boolean;
};

export type ElementKey =
  | "grass"
  | "sun"
  | "hills"
  | "orchard"
  | "trees"
  | "cottage"
  | "windmill"
  | "mountains"
  | "butterflies"
  | "bees"
  | "wildflowers"
  | "birds"
  | "pond"
  | "lilies"
  | "mushrooms"
  | "dew"
  | "petals"
  | "smoke"
  | "clouds";
export type Element = {
  key: ElementKey;
  count: number; // how many are drawn (one-offs: 0 or 1; the cottage: its parts)
  per: number; // how much of `unit` each one takes now (1 per `per`)
  unit: string;
  most: number;
  line: string; // the readout: "\butterflies 12, 1 per 5 upvotes"
  next: string | null; // what comes next, and when: "a fence at 5 papers"
};
export type World = {
  elements: Element[];
  of: Record<ElementKey, Element>;
  sun: number; // 0 (below the hills) … 1 (fully up)
  blazing: boolean;
  spring: number; // 0 (a grey dawn over bare soil) … 1 (full spring): how alive the whole world looks
  reach: number; // 0 … 1: how far the grass has spread, from round the flower to the edges
  green: number; // 0 … 1: the hills, bare brown to green (25 papers)
  blossom: number; // 0 … 1: the hills dotted with flowers (25 → 100 papers)
  orchard: number; // trees in the orchard (0 … 10)
  fullness: number; // 0 … 1: the orchard filling out (100 → 250 papers)
  trees: number; // great trees
  cottage: number; // its parts: 0 none … 6 everything (COTTAGE)
  meadow: boolean; // the followers' meadow
  hive: boolean;
  pond: boolean;
  flow: number; // 0 (still) … 1 (the pond's stream at its fastest)
  smoke: boolean;
  bright: number; // 0 … 1: butterflies past their most, brighter rather than more
  dormant: boolean;
};

export const RULES = {
  grass: { per: 100, most: 1500, first: 12, full: 250_000 },
  sun: { full: 50 },
  hills: { green: 25, blossom: 100 },
  orchard: { every: 10, most: 10, full: 250 },
  trees: { every: 100, most: 24 },
  windmill: { at: 50 },
  mountains: { past: 100 },
  butterflies: { per: 5, most: 40 },
  bees: { per: 2, most: 40 },
  wildflowers: { per: 1, most: 120, meadow: 50 },
  birds: { per: 1, most: 16 },
  pond: { fills: 2, widest: 30 },
  lilies: { per: 1, most: 12 },
  mushrooms: { per: 1, most: 20 },
  dew: { days: 30 },
  petals: { per: 2, most: 30 },
} as const;

// The cottage, part by part: what's added, at how many papers.
export const COTTAGE: { at: number; what: string }[] = [
  { at: 1, what: "a small cottage" },
  { at: 5, what: "a fence and a gate" },
  { at: 10, what: "garden beds" },
  { at: 25, what: "a porch and a stone path" },
  { at: 50, what: "a second floor" },
  { at: 100, what: "lanterns, a well and a bench" },
];

// What each thing is grown by, in a few words (the readout: "\butterflies = upvotes").
export const GROWS: Record<ElementKey, string> = {
  grass: "words you write",
  sun: "papers: it rises, and the sky warms",
  hills: "papers: green by 25, flowers by 100",
  orchard: "papers: a tree per 10",
  trees: "every hundred papers past the first",
  cottage: "papers: your home grows",
  windmill: "50 papers",
  mountains: "more than 100 papers",
  butterflies: "upvotes",
  bees: "people building on your work",
  wildflowers: "followers",
  birds: "ideas you post",
  pond: "writing: a streak makes it flow",
  lilies: "your papers on reading lists",
  mushrooms: "margin notes you leave",
  dew: "days you wrote, of the last 30",
  petals: "upvotes on your ideas",
  smoke: "writing today",
  clouds: "how lately you wrote",
};

// So many of a thing, at 1 per `base`, never more than `most`: past it, each stands for more.
export function tally(n: number, base: number, most: number): { count: number; per: number } {
  const have = Math.max(0, Math.floor(n));
  const per = Math.max(base, Math.ceil(have / most));
  return { count: Math.min(most, Math.floor(have / per)), per };
}

const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many);
const num = (n: number) => n.toLocaleString("en-US");
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

// How far the sun is up: a sliver at the first paper, all the way at RULES.sun.full.
export function sunOf(papers: number): number {
  return papers <= 0 ? 0 : Math.min(1, Math.sqrt(papers / RULES.sun.full));
}
// How many great trees stand: one for every full hundred papers once the hundred-and-first is out.
export function treesOf(papers: number): number {
  return papers <= RULES.trees.every ? 0 : Math.min(RULES.trees.most, Math.ceil(papers / RULES.trees.every) - 1);
}
// How many of the cottage's parts there are (COTTAGE), at so many papers.
export function cottageOf(papers: number): number {
  return COTTAGE.filter((c) => papers >= c.at).length;
}
// How far the grass has spread: a little round the flower at the first draft, to the edges at RULES.grass.full words.
export function reachOf(words: number, drafted: boolean): number {
  if (!drafted && words <= 0) return 0;
  return Math.max(0.08, clamp01(Math.pow(Math.max(0, words) / RULES.grass.full, 0.45)));
}

// Everything that opens at a number of papers (or followers), in order: what the readout says is next, what a ghost
// outline shows, and what "new:" names after publishing.
export type Unlock = { key: ElementKey; at: number; unit: "papers" | "followers"; what: string };
export function unlocks(): Unlock[] {
  const out: Unlock[] = [
    ...COTTAGE.map((c): Unlock => ({ key: "cottage", at: c.at, unit: "papers", what: c.what })),
    { key: "sun", at: 1, unit: "papers", what: "the sun, over the hills" },
    { key: "hills", at: RULES.hills.green, unit: "papers", what: "green hills" },
    { key: "hills", at: RULES.hills.blossom, unit: "papers", what: "flowers on the hills" },
    { key: "windmill", at: RULES.windmill.at, unit: "papers", what: "a windmill on the hill" },
    { key: "mountains", at: RULES.mountains.past + 1, unit: "papers", what: "mountains and a river" },
    { key: "wildflowers", at: RULES.wildflowers.meadow, unit: "followers", what: "a meadow of wildflowers" },
  ];
  for (let k = 1; k <= RULES.orchard.most; k++) out.push({ key: "orchard", at: k * RULES.orchard.every, unit: "papers", what: k === 1 ? "an orchard's first tree" : `orchard tree ${k}` });
  for (let k = 1; k <= 3; k++) out.push({ key: "trees", at: k * RULES.trees.every + 1, unit: "papers", what: k === 1 ? "the first great tree" : `great tree ${k}` });
  return out.sort((a, b) => a.at - b.at);
}
const have = (input: Pick<WorldInput, "papers" | "followers">, u: Unlock) => (u.unit === "papers" ? input.papers : input.followers);
// The next thing to open (by papers first: that's what a person can do most about), or null with everything open.
export function nextUnlock(input: Pick<WorldInput, "papers" | "followers">): (Unlock & { left: number }) | null {
  const ahead = unlocks()
    .filter((u) => have(input, u) < u.at)
    .map((u) => ({ ...u, left: u.at - have(input, u) }))
    .sort((a, b) => (a.unit === b.unit ? a.left - b.left : a.unit === "papers" ? -1 : 1));
  return ahead[0] ?? null;
}
// What opened between two visits (the counts then, and now), newest last.
export function openedSince(before: Pick<WorldInput, "papers" | "followers">, now: Pick<WorldInput, "papers" | "followers">): Unlock[] {
  return unlocks().filter((u) => have(before, u) < u.at && have(now, u) >= u.at);
}
const left = (n: number, unit: string) => `${num(n)} more ${n === 1 ? unit.replace(/s$/, "") : unit}`;

// `theirs`: someone else's locus, so the readout says "their" where it would say "your".
export function worldOf(input: WorldInput, theirs = false): World {
  const R = RULES;
  const p = Math.max(0, Math.floor(input.papers));
  const nextBy = (key: ElementKey) => {
    const u = unlocks().find((x) => x.key === key && have(input, x) < x.at);
    return u ? `${u.what}: ${left(u.at - have(input, u), u.unit)}` : null;
  };
  // "\butterflies 12, 1 per 5 upvotes"; "\wildflowers 3, 1 per follower"
  const counted = (key: ElementKey, n: number, rule: { per: number; most: number }, one: string, many: string, next: string | null = null): Element => {
    const { count, per } = tally(n, rule.per, rule.most);
    const need = per - (Math.floor(n) % per);
    return { key, count, per, unit: many, most: rule.most, line: `\\${key} ${num(count)}, 1 per ${per === 1 ? one : `${num(per)} ${many}`}`, next: next ?? (count < rule.most ? `one more: ${left(need, many)}` : null) };
  };
  const one = (key: ElementKey, on: boolean, yes: string, no: string, next: string | null = null): Element => ({ key, count: on ? 1 : 0, per: 1, unit: "", most: 1, line: `\\${key} ${on ? yes : no}`, next: on ? null : next });

  // grass: the first blades come with the first draft, however few words it has
  const g = tally(input.words, R.grass.per, R.grass.most);
  const blades = input.drafted || input.words > 0 ? Math.max(R.grass.first, g.count) : 0;
  const reach = reachOf(input.words, input.drafted);
  const grass: Element = {
    key: "grass",
    count: blades,
    per: g.per,
    unit: "words",
    most: R.grass.most,
    line: blades ? `\\grass ${num(blades)} ${plural(blades, "blade")}, 1 per ${num(g.per)} words written, ${Math.round(reach * 100)}% of the ground` : `\\grass none yet: the first blades come with your first draft`,
    next: blades ? (reach < 1 ? "it spreads to the edges as you write" : null) : "your first draft",
  };
  const up = sunOf(p);
  const sun: Element = {
    key: "sun",
    count: up > 0 ? 1 : 0,
    per: 1,
    unit: "papers",
    most: 1,
    line: up >= 1 ? `\\sun fully up, ${num(p)} papers` : up > 0 ? `\\sun ${Math.round(up * 100)}% up, full at ${R.sun.full} papers` : `\\sun below the hills: your first paper raises it`,
    next: up >= 1 ? null : `fully up: ${left(R.sun.full - p, "papers")}`,
  };
  const green = clamp01(p / R.hills.green);
  const blossom = clamp01((p - R.hills.green) / (R.hills.blossom - R.hills.green));
  const hills: Element = { key: "hills", count: p > 0 ? 1 : 0, per: 1, unit: "papers", most: 1, line: blossom >= 1 ? `\\hills green and in flower` : green >= 1 ? `\\hills green, flowering by ${R.hills.blossom} papers` : `\\hills ${p ? "turning green" : "bare"}, green at ${R.hills.green} papers`, next: nextBy("hills") };
  const orchard = Math.min(R.orchard.most, Math.floor(p / R.orchard.every));
  const fullness = clamp01((p - R.orchard.every * R.orchard.most) / (R.orchard.full - R.orchard.every * R.orchard.most));
  const orchardLine: Element = { key: "orchard", count: orchard, per: R.orchard.every, unit: "papers", most: R.orchard.most, line: orchard ? `\\orchard ${orchard} ${plural(orchard, "tree")}, 1 per ${R.orchard.every} papers${fullness > 0 ? `, ${Math.round(fullness * 100)}% grown` : ""}` : `\\orchard none yet: its first tree at ${R.orchard.every} papers`, next: nextBy("orchard") ?? (fullness < 1 ? "the trees fill out as you publish" : null) };
  const trees = treesOf(p);
  const treeLine: Element = { key: "trees", count: trees, per: R.trees.every, unit: "papers", most: R.trees.most, line: trees ? `\\trees ${trees} great ${plural(trees, "tree")}, 1 per ${R.trees.every} papers past the first ${R.trees.every}` : `\\trees none yet: at paper ${R.trees.every + 1} your plant becomes the first`, next: `${trees ? "the next great tree" : "the first great tree"}: ${left((trees + 1) * R.trees.every + 1 - p, "papers")}` };
  const cottage = cottageOf(p);
  const cottageLine: Element = { key: "cottage", count: cottage, per: 1, unit: "papers", most: COTTAGE.length, line: cottage ? `\\cottage ${COTTAGE.slice(0, cottage).map((c) => c.what.replace(/^a small /, "a ")).join(", ")}` : `\\cottage not yet: your first paper builds it`, next: nextBy("cottage") };
  const windmill = one("windmill", p >= R.windmill.at, "turning on the hill", `at ${R.windmill.at} papers`, nextBy("windmill"));
  const mountains = one("mountains", p > R.mountains.past, "and a river, on the far side", `past ${R.mountains.past} papers`, nextBy("mountains"));
  const bfly = counted("butterflies", input.upvotes, R.butterflies, "upvote", "upvotes");
  const bright = bfly.per > R.butterflies.per ? clamp01((bfly.per - R.butterflies.per) / 30) : 0;
  if (bfly.count >= R.butterflies.most) bfly.line += ", brighter for each";
  const bees = counted("bees", input.builds, R.bees, "build on your work", "builds on your work");
  if (input.builds > 0) bees.line += ", and their hive";
  const meadow = input.followers >= R.wildflowers.meadow;
  const flowers = counted("wildflowers", input.followers, R.wildflowers, "follower", "followers", meadow ? null : `a whole meadow: ${left(R.wildflowers.meadow - input.followers, "followers")}`);
  if (meadow) flowers.line += ", a meadow of them";
  const pond = input.streak >= R.pond.fills || input.daysWritten >= R.pond.fills;
  const flowing = input.streak >= R.pond.fills;
  const pondLine: Element = {
    key: "pond",
    count: pond ? 1 : 0,
    per: 1,
    unit: "days",
    most: 1,
    line: flowing ? `\\pond flowing, a ${input.streak}-day streak` : pond ? `\\pond still: a streak of ${R.pond.fills} days makes it flow` : `\\pond dry: ${R.pond.fills} days of writing fill it`,
    next: flowing ? (input.streak < R.pond.widest ? `faster: ${left(R.pond.widest - input.streak, "days")} in a row` : null) : pond ? "write two days in a row" : `write on ${R.pond.fills} days`,
  };
  const days = Math.max(0, Math.min(R.dew.days, Math.floor(input.daysWritten)));
  const dew: Element = { key: "dew", count: days, per: 1, unit: "days", most: R.dew.days, line: `\\dew ${days} ${plural(days, "drop")} by day, ${days} ${plural(days, "firefly", "fireflies")} by night, 1 per day written of the last ${R.dew.days}`, next: days < R.dew.days ? "write today" : null };
  const today = !!input.today && !input.dormant;
  const smoke = one("smoke", today && cottage > 0, "from the chimney: you wrote today", cottage > 0 ? "none: write today and the chimney smokes" : "none yet: it needs the cottage", cottage > 0 ? "write today" : null);
  const clouds: Element = { key: "clouds", count: input.dormant ? 9 : 3, per: 1, unit: "", most: 9, line: input.dormant ? "\\clouds overcast: 30 days without writing. it clears when you write" : "\\clouds fair weather", next: null };
  const elements: Element[] = [
    grass,
    sun,
    hills,
    cottageLine,
    orchardLine,
    treeLine,
    windmill,
    mountains,
    bfly,
    bees,
    flowers,
    counted("birds", input.ideas, R.birds, "idea", "ideas"),
    pondLine,
    counted("lilies", input.listed, R.lilies, "place on a reading list", "places on reading lists"),
    counted("mushrooms", input.notesLeft, R.mushrooms, "margin note you left", "margin notes you left"),
    dew,
    counted("petals", input.ideaUpvotes, R.petals, "upvote on your ideas", "upvotes on your ideas"),
    smoke,
    clouds,
  ];
  if (theirs) for (const e of elements) for (const k of ["line", "next"] as const) if (e[k]) e[k] = (e[k] as string).replace(/\byour\b/g, "their").replace(/\byou\b/g, "they");
  const of = Object.fromEntries(elements.map((e) => [e.key, e])) as Record<ElementKey, Element>;
  // how alive it all looks: mostly the papers (the sun), then the grass, then everything else that's been given
  const given = clamp01((input.upvotes / 5 + input.followers + input.builds / 2 + input.ideas) / 120);
  const spring = input.papers <= 0 && !input.drafted ? 0 : clamp01(0.58 * up + 0.22 * reach + 0.2 * given);
  return {
    elements,
    of,
    sun: up,
    blazing: up >= 1,
    spring,
    reach,
    green,
    blossom,
    orchard,
    fullness,
    trees,
    cottage,
    meadow,
    hive: input.builds > 0,
    pond,
    flow: flowing ? clamp01((input.streak - R.pond.fills + 1) / (R.pond.widest - R.pond.fills + 1)) : 0,
    smoke: smoke.count > 0,
    bright,
    dormant: input.dormant,
  };
}
