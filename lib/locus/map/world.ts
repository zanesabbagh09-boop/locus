// The world at \locus, worked out: which sculptures stand in it, how big, how dense, and where, in each of its three
// arrangements; and every paper, idea and draft, on the sculpture of its subject. Numbers and names only: lib/locus/
// scene.ts draws it, components/locus/World.tsx is what you move through. Pure and deterministic.
import { constellation, shelves, timeline, type Spot, type Tick } from "./arrange.ts";
import { FIELD_NAMES, type FieldName } from "./classify.ts";
import { clamp, mix, type V3 } from "./sculpt.ts";
import { REACH } from "./sculptures.ts";
import { wordsIn, type Source } from "./sources.ts";
import type { Standing, Subjects } from "./subjects.ts";
import { hashOf, rng } from "./text.ts";

export type Arrangement = "constellation" | "timeline" | "shelves";
export const ARRANGEMENTS: Arrangement[] = ["constellation", "timeline", "shelves"];

export type Thing = {
  id: string; // "paper:…", "idea:…", "draft:…"
  kind: Source["kind"];
  title: string; // an idea: its first words
  date: number;
  href: string | null;
  about: string; // its abstract, or an idea's text (LaTeX in it)
  field: FieldName;
  subject: number;
  touches: number[]; // the other subjects it's about
  words: number;
  glow: number; // 0 … 1: how much it's been upvoted, next to the rest
  on: number; // an idea: the paper it goes round (−1: none)
  r: number; // how big its node is, in the world's units
};
export type Placed = Omit<Standing, "docs"> & {
  things: number[];
  papers: number;
  ideas: number;
  drafts: number;
  words: number;
  full: number; // 0 … 1: how much is written in it, next to a lifetime's and to their most
  reach: [side: number, up: number, down: number]; // how far it goes each way, for a size of 1
  points: number; // how many points it's made of, at most
  seed: number;
  spots: Record<Arrangement, Spot>;
};
export type World = {
  subjects: Placed[];
  things: Thing[];
  core: { r: number; fields: FieldName[]; at: Record<Arrangement, V3> };
  axis: { y: number; from: number; to: number };
  ticks: Tick[];
  whens: number[]; // each paper's place along the timeline (things' order)
  between: number[][];
  activity: { from: number; to: number; dates: number[] }; // when everything was written
  counts: { subjects: number; papers: number; ideas: number; drafts: number; words: number };
  seed: number;
};

// How much there is in a subject, 0 … 1: half against a lifetime's work (about 75,000 words), half against the most
// they've written in any one. So the first paper already makes something to look at, and every one after adds to it.
const share = (words: number) => clamp(Math.log2(1 + words / 300) / 8);
export const fullness = (words: number, most: number) => (words <= 0 ? 0 : 0.5 * share(words) + 0.5 * (share(words) / (share(most) || 1)) * Math.min(1, 0.35 + share(most) * 2));

const first = (text: string, n: number) => (text.length > n ? `${text.slice(0, n - 1).replace(/\s+\S*$/, "")}…` : text);

export function worldOf(found: Subjects, sources: Source[], { wide, seed }: { wide: number; seed: number }): World {
  const things: Thing[] = sources.map((s, i) => {
    const words = s.kind === "idea" ? (s.text ?? "").split(/\s+/).filter(Boolean).length : wordsIn(s.latex ?? "");
    const field = (FIELD_NAMES as readonly string[]).includes(s.field ?? "") ? (s.field as FieldName) : found.list[found.main[i]].field;
    return {
      id: s.id,
      kind: s.kind,
      title: s.kind === "idea" ? first((s.text ?? "").replace(/\s+/g, " ").trim(), 72) : s.title,
      date: s.date,
      href: s.href,
      about: s.kind === "idea" ? (s.text ?? "") : (s.abstract ?? ""),
      field,
      subject: found.main[i],
      touches: s.kind === "idea" ? [] : found.touches[i],
      words,
      glow: 0,
      on: s.kind === "idea" && s.buildsOn ? sources.findIndex((p) => p.id === s.buildsOn) : -1,
      r: s.kind === "idea" ? 0.034 : mix(0.052, 0.13, clamp(Math.log2(1 + words / 400) / 6.5)),
    };
  });
  const liked = Math.max(0, ...sources.map((s) => s.liked ?? 0));
  things.forEach((t, i) => (t.glow = liked ? clamp(Math.sqrt((sources[i].liked ?? 0) / Math.max(4, liked))) : 0));

  const words = found.list.map((s) => s.docs.reduce((n, d) => n + things[d].words, 0));
  const most = Math.max(1, ...words);
  const subjects = found.list.map((s, i): Placed => {
    const full = fullness(words[i], most);
    const { docs, ...rest } = s;
    const of = (kind: Source["kind"]) => docs.filter((d) => things[d].kind === kind).length;
    return {
      ...rest,
      things: docs,
      papers: of("paper"),
      ideas: of("idea"),
      drafts: of("draft"),
      words: words[i],
      full,
      reach: REACH[s.is],
      points: Math.round(mix(7000, 170_000, Math.pow(full, 2.1))),
      seed: hashOf(s.key), // (its own, so a sculpture stays the same one as more is written)
      spots: {} as Placed["spots"],
    };
  });

  // ---- where they stand ----
  const bodies = subjects.map(({ full, reach: [side, up, down] }) => {
    // (a tall thin one is made a little bigger, a wide deep one smaller: each looks as big as what's written in it)
    const r = mix(0.5, 2.3, Math.pow(full, 1.5)) * clamp(Math.pow(0.82 / Math.sqrt((side * (up + down)) / 2), 0.6), 0.85, 1.3);
    return { r, side: side * r, up: up * r, down: down * r };
  });
  const total = words.reduce((a, b) => a + b, 0);
  const core = (0.3 + 0.2 * share(total)) * clamp(Math.sqrt(bodies.reduce((a, d) => a + d.side * (d.up + d.down), 0)) / 5.5, 1, 2);
  const datesOf = (list: number[]) => {
    const papers = list.filter((d) => things[d].kind !== "idea");
    return (papers.length ? papers : list).map((d) => things[d].date).sort((a, b) => a - b);
  };
  const round = constellation(bodies, found.between, core, wide, seed);
  const along = timeline(bodies, subjects.map((s) => datesOf(s.things)), wide, seed);
  const reach = Math.max(4, Math.sqrt(bodies.reduce((a, d) => a + d.side * (d.up + d.down) * 2, 0)) * 1.05);
  const boxes = shelves(subjects.map((s) => 0.16 + Math.pow(s.words / most, 0.6)), Math.max(0.55, Math.min(2.4, wide)), reach);
  subjects.forEach((s, i) => (s.spots = { constellation: round[i], timeline: along.spots[i], shelves: boxes[i] }));

  // the core is as much each color as its field is of what they've written
  const by = new Map<FieldName, number>();
  subjects.forEach((s) => by.set(s.field, (by.get(s.field) ?? 0) + s.words + 1));
  const dates = things.map((t) => t.date).sort((a, b) => a - b);
  const count = (kind: Source["kind"]) => things.filter((t) => t.kind === kind).length;
  return {
    subjects,
    things,
    core: { r: core, fields: [...by.entries()].sort((a, b) => b[1] - a[1]).map(([f]) => f), at: { constellation: [0, 0, 0], timeline: wide < 1 ? [0, along.axis.y - core - 0.85, 0] : [along.axis.from - core - 0.12, along.axis.y, 0], shelves: [0, 0, 0] } }, // (on the timeline, at the start of the line, or under it; the shelves haven't one)
    axis: along.axis,
    ticks: along.ticks,
    whens: things.map((t) => along.when(t.date)),
    between: found.between,
    activity: { from: dates[0] ?? 0, to: dates[dates.length - 1] ?? 0, dates },
    counts: { subjects: subjects.length, papers: count("paper"), ideas: count("idea"), drafts: count("draft"), words: total },
    seed,
  };
}

// ---- where the papers sit on a sculpture ---------------------------------------------------------------------------
// Each as far from the others as it can get, in the order they were written: so a new one never moves the old.
export function seatsOf(places: V3[], n: number, seed: number): V3[] {
  const r = rng(seed ^ 0x5ea7);
  if (!places.length || n <= 0) return [];
  // (some front, some back: but the first is where you see it)
  let at = 0;
  let best = Infinity;
  places.forEach((p, i) => {
    const score = p[2] + 0.4 * Math.hypot(p[0], p[1]) + r() * 0.2;
    if (score < best) [best, at] = [score, i];
  });
  const out: V3[] = [places[at]];
  const near = places.map((p) => Math.hypot(p[0] - places[at][0], p[1] - places[at][1], p[2] - places[at][2]));
  while (out.length < n) {
    let next = 0;
    let far = -1;
    for (let i = 0; i < places.length; i++) {
      const d = near[i] - 0.12 * places[i][2]; // (of two as far, the nearer to whoever is looking)
      if (d > far) [far, next] = [d, i];
    }
    const p = places[next];
    // (more papers than places: they stand close by)
    out.push(near[next] > 1e-3 ? p : [p[0] + (r() - 0.5) * 0.14, p[1] + (r() - 0.5) * 0.14, p[2] + (r() - 0.5) * 0.14]);
    for (let i = 0; i < places.length; i++) near[i] = Math.min(near[i], Math.hypot(places[i][0] - p[0], places[i][1] - p[1], places[i][2] - p[2]));
  }
  return out;
}
