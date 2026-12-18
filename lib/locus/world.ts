// The world round a person's plant on \locus (DESIGN.md, The Locus): what grows as they write, publish and share,
// like spring coming in. Plain arithmetic on counts, with no imports, so it's tested on its own
// (lib/locus/levels.test.mjs) and the readout under the plant costs nothing. The dots are drawn by lib/locus/scene.ts.
//
//   grass         words written (drafts count)        1 blade per 100 words, the first blades at the first draft
//   the sun       papers published                    a sliver at paper 1, fully up and blazing at 50
//   butterflies   upvotes on their papers             1 per 5
//   bees          others building on their work       1 per 2 (ideas built on their papers, citations of them,
//                                                     margin notes and comments others left on them)
//   wildflowers   followers                           1 per follower
//   trees         every 100 papers past the first     at paper 101 the old plant becomes the first tree
//   clouds        ideas they've shared                1 per 2
//   birds         their papers on reading lists       1 per listing
//   the stream    a writing streak                    runs from 2 days in a row, widest at 30
//   mushrooms     margin notes they left on others'   1 per note
//   dew           days written, of the last 30        a drop for each
//   petals        upvotes on their ideas              1 per 2, carried on the wind
//
// Each has a most (so a plant with everything grown stays quick to draw). Past it the rule itself changes, so what the
// readout says stays true: a hundred wildflowers for 3,700 followers is "1 per 37 followers".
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
  dormant: boolean;
};

export type ElementKey = "grass" | "sun" | "butterflies" | "bees" | "wildflowers" | "trees" | "clouds" | "birds" | "stream" | "mushrooms" | "dew" | "petals";
export type Element = {
  key: ElementKey;
  count: number; // how many are drawn (the sun and the stream: 0 or 1; how far up and how wide are below)
  per: number; // how much of `unit` each one takes now (1 per `per`)
  unit: string;
  most: number;
  line: string; // the readout: "\butterflies 12, 1 per 5 upvotes"
};
export type World = {
  elements: Element[];
  of: Record<ElementKey, Element>;
  sun: number; // 0 (below the horizon) … 1 (fully up)
  blazing: boolean;
  stream: number; // 0 (none) … 1 (widest)
  trees: number;
  dormant: boolean;
};

export const RULES = {
  grass: { per: 100, most: 1200, first: 8 },
  sun: { full: 50 },
  butterflies: { per: 5, most: 40 },
  bees: { per: 2, most: 40 },
  wildflowers: { per: 1, most: 120 },
  trees: { every: 100, most: 24 },
  clouds: { per: 2, most: 8 },
  birds: { per: 1, most: 16 },
  stream: { from: 2, widest: 30 },
  mushrooms: { per: 1, most: 20 },
  dew: { days: 30 },
  petals: { per: 2, most: 30 },
} as const;

// What grows each thing, in a few words (the readout on /about: "\butterflies = upvotes").
export const GROWS: Record<ElementKey, string> = {
  grass: "words you write",
  sun: "papers, fully up at 50",
  butterflies: "upvotes",
  bees: "people building on your work",
  wildflowers: "followers",
  trees: "every hundred papers past the first",
  clouds: "ideas you share",
  birds: "your papers on reading lists",
  stream: "days in a row you write",
  mushrooms: "margin notes you leave",
  dew: "days you wrote, of the last 30",
  petals: "upvotes on your ideas",
};

// So many of a thing, at 1 per `base`, never more than `most`: past it, each stands for more.
export function tally(n: number, base: number, most: number): { count: number; per: number } {
  const have = Math.max(0, Math.floor(n));
  const per = Math.max(base, Math.ceil(have / most));
  return { count: Math.min(most, Math.floor(have / per)), per };
}

const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many);
const num = (n: number) => n.toLocaleString("en-US");

// How far the sun is up: a sliver at the first paper, all the way at RULES.sun.full.
export function sunOf(papers: number): number {
  return papers <= 0 ? 0 : Math.min(1, Math.sqrt(papers / RULES.sun.full));
}
// How many trees stand on the horizon: one for every full hundred papers once the hundred-and-first is out.
export function treesOf(papers: number): number {
  return papers <= RULES.trees.every ? 0 : Math.min(RULES.trees.most, Math.ceil(papers / RULES.trees.every) - 1);
}

// `theirs`: someone else's locus, so the readout says "their" where it would say "your".
export function worldOf(input: WorldInput, theirs = false): World {
  const R = RULES;
  // "\butterflies 12, 1 per 5 upvotes"; "\wildflowers 3, 1 per follower"
  const counted = (key: ElementKey, n: number, rule: { per: number; most: number }, one: string, many: string): Element => {
    const { count, per } = tally(n, rule.per, rule.most);
    return { key, count, per, unit: many, most: rule.most, line: `\\${key} ${num(count)}, 1 per ${per === 1 ? one : `${num(per)} ${many}`}` };
  };
  // grass: the first blades come with the first draft, however few words it has
  const g = tally(input.words, R.grass.per, R.grass.most);
  const blades = input.drafted || input.words > 0 ? Math.max(R.grass.first, g.count) : 0;
  const grass: Element = { key: "grass", count: blades, per: g.per, unit: "words", most: R.grass.most, line: blades ? `\\grass ${num(blades)} ${plural(blades, "blade")}, 1 per ${num(g.per)} words written` : `\\grass none yet: the first blades come with your first draft` };
  const up = sunOf(input.papers);
  const sun: Element = {
    key: "sun",
    count: up > 0 ? 1 : 0,
    per: 1,
    unit: "paper",
    most: 1,
    line: up >= 1 ? `\\sun fully up, ${num(input.papers)} papers` : up > 0 ? `\\sun ${Math.round(up * 100)}% up, full at ${R.sun.full} papers` : `\\sun below the horizon: your first paper raises it`,
  };
  const trees = treesOf(input.papers);
  const treeLine: Element = { key: "trees", count: trees, per: R.trees.every, unit: "papers", most: R.trees.most, line: trees ? `\\trees ${trees}, 1 per ${R.trees.every} papers past the first ${R.trees.every}` : `\\trees none yet: at paper ${R.trees.every + 1} your plant becomes the first` };
  const flowing = input.streak >= R.stream.from;
  const stream: Element = {
    key: "stream",
    count: flowing ? 1 : 0,
    per: 1,
    unit: "day",
    most: 1,
    line: flowing ? `\\stream a ${input.streak}-day streak, widest at ${R.stream.widest}` : `\\stream dry: it runs from ${R.stream.from} days of writing in a row`,
  };
  const days = Math.max(0, Math.min(R.dew.days, Math.floor(input.daysWritten)));
  const dew: Element = { key: "dew", count: days, per: 1, unit: "day", most: R.dew.days, line: `\\dew ${days} ${plural(days, "drop")}, 1 per day written of the last ${R.dew.days}` };
  const elements: Element[] = [
    grass,
    sun,
    counted("butterflies", input.upvotes, R.butterflies, "upvote", "upvotes"),
    counted("bees", input.builds, R.bees, "build on your work", "builds on your work"),
    counted("wildflowers", input.followers, R.wildflowers, "follower", "followers"),
    treeLine,
    counted("clouds", input.ideas, R.clouds, "idea", "ideas"),
    counted("birds", input.listed, R.birds, "place on a reading list", "places on reading lists"),
    stream,
    counted("mushrooms", input.notesLeft, R.mushrooms, "margin note you left", "margin notes you left"),
    dew,
    counted("petals", input.ideaUpvotes, R.petals, "upvote on your ideas", "upvotes on your ideas"),
  ];
  if (theirs) for (const e of elements) e.line = e.line.replace(/\byour\b/g, "their").replace(/\byou\b/g, "they");
  const of = Object.fromEntries(elements.map((e) => [e.key, e])) as Record<ElementKey, Element>;
  return {
    elements,
    of,
    sun: up,
    blazing: up >= 1,
    stream: flowing ? Math.min(1, (input.streak - R.stream.from + 1) / (R.stream.widest - R.stream.from + 1)) : 0,
    trees,
    dormant: input.dormant,
  };
}
