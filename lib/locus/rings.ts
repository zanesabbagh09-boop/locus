// Someone's locus as a tree's cross-section: papers in; rings, arcs and dots out. Pure and seeded (from whose it is and
// from each paper's id), so the same papers give the same picture, dot for dot. Nothing here fetches or draws.
//
// A ring is a month, from the first paper's to this one, empty months too. How wide it is: how much was written in it.
// Each grows on the one before, as wood does: two never touch, and what has grown keeps its shape. A paper is an arc on
// its month's ring: as long as it is, in its field's color, near its field's own direction, so a subject's arcs line up
// into a grain that runs outward. An idea is a short, thin arc beside the paper it builds on. A draft is grey, on the
// outermost ring, and only in its writer's own (sources.ts: visible).
//
// Lengths are px at the size it's first seen; angles are radians, counterclockwise from the right; the middle is 0, 0.
import { FIELD_COLORS, FIELDS } from "../fields.ts";
import { monthOf } from "./months.ts";
import { visible, type Source, type View, type Writing } from "./sources.ts";
import { clamp, hashOf, rng } from "./space.ts";

export type Ring = {
  month: number; // (months.ts)
  words: number; // in the papers of that month
  papers: number;
  radius: number; // on average
  bend: number[]; // how it bends in and out from that: a cosine and a sine for each of WAVES
  dots: Float32Array; // x, y, x, y…
};
export type Arc = {
  id: string; // "paper:<id>", "idea:<id>", "draft:<id>"
  kind: Source["kind"];
  title: string;
  field: string;
  color: string;
  href: string | null;
  date: number;
  ring: number; // which ring it's on
  radius: number; // how far out its middle is
  start: number;
  end: number; // (always past start, by less than a turn)
  dots: Float32Array;
};
export type Trunk = {
  rings: Ring[]; // the first month's first
  arcs: Arc[]; // the oldest first
  radius: number; // how far out it goes, at the most
  fields: { field: string; color: string; count: number }[]; // what's written in, papers and ideas, the most first
  drafts: number;
};
type Options = { who: string; now: number; reach: number; colorOf?: (field: string) => string };

export const RING_ALPHA = 0.15; // a ring's dots: faint white
export const DRAFT_ALPHA = 0.36;
export const DRAFT_COLOR = "#ffffff"; // (at that strength, grey)
const TURN = 2 * Math.PI;
const DEG = Math.PI / 180;

// How wide a month's ring is: thin if it's empty, wide if it was busy, by the logarithm of its words.
const [THIN, WIDE, CORE] = [7, 30, 15]; // px; the first ring is a CORE further out, so it's a ring and not a dot
export const widthOf = (words: number) => THIN + (WIDE - THIN) * clamp(Math.log(1 + words / 200) / Math.log(101), 0, 1.2);

// How long a paper's arc is: 15° for a short one, 120° for a long one, and in between by the logarithm of its words (six
// times the words, about twice the arc).
const [SHORT, LONG] = [500, 30_000];
export const lengthOf = (words: number) => 15 * 8 ** clamp(Math.log(Math.max(words, 1) / SHORT) / Math.log(LONG / SHORT)) * DEG;

// The eight fields' own directions, evenly round: mathematics at the top, then clockwise.
export const homeOf = (field: string) => (90 - 45 * Math.max(0, (FIELDS as readonly string[]).indexOf(field))) * DEG;
const fieldOf = (s: Source) => ((FIELDS as readonly string[]).includes(s.field ?? "") ? (s.field as string) : "Other");

const JITTER = 11 * DEG;
const BETWEEN = 5; // px between two arcs on a ring
const LEAST = 7; // px: the shortest arc there's room to give
const RING_STEP = 3; // px from dot to dot
const GRAIN = 0.58; // an arc's dots a px
const SCATTER = 1.6; // px either way at the most, and within one for most of them

const WAVES = [2, 3, 4, 5]; // times round: low, so a ring bends and never ripples
export function radiusAt(ring: Pick<Ring, "radius" | "bend">, angle: number): number {
  let r = ring.radius;
  for (let i = 0; i < WAVES.length; i++) r += ring.bend[2 * i] * Math.cos(WAVES[i] * angle) + ring.bend[2 * i + 1] * Math.sin(WAVES[i] * angle);
  return r;
}

// How wide each ring is drawn: as it is while there's room, then all of them closer, softly, so the whole never passes
// `reach`; and never so close that two touch.
export function fitted(widths: number[], reach: number): number[] {
  const all = widths.reduce((a, b) => a + b, 0);
  const free = 0.6 * reach;
  if (all <= free) return widths;
  const size = reach - (reach - free) * Math.exp((free - all) / (reach - free));
  const least = Math.min(2.8, (0.8 * size) / widths.length);
  let [lo, hi] = [0, 1];
  for (let i = 0; i < 40; i++) {
    const k = (lo + hi) / 2;
    if (widths.reduce((a, w) => a + Math.max(least, k * w), 0) > size) hi = k;
    else lo = k;
  }
  return widths.map((w) => Math.max(least, lo * w));
}

// Where things of these half-widths go round a circle: each as near to where it wants to be as it can, none over another
// (they have to fit: their widths come to a turn at the most).
export function settled(want: { at: number; half: number }[]): number[] {
  if (!want.length) return [];
  const round = (a: number) => ((a % TURN) + TURN) % TURN;
  const order = want.map((w, i) => ({ i, at: round(w.at), half: w.half })).sort((a, b) => a.at - b.at || a.i - b.i);
  // the circle is cut open where it's emptiest
  let [cut, widest] = [0, -Infinity];
  order.forEach((w, j) => {
    const before = order[(j + order.length - 1) % order.length];
    const gap = w.at - w.half - (before.at + before.half) + (j ? 0 : TURN);
    if (gap > widest) [cut, widest] = [j, gap];
  });
  const line = [...order.slice(cut), ...order.slice(0, cut).map((w) => ({ ...w, at: w.at + TURN }))];
  // (measured from the first, each has to be this far along)
  const along = line.map(() => 0);
  for (let j = 1; j < line.length; j++) along[j] = along[j - 1] + line[j - 1].half + line[j].half;
  // neighbours that would lie on each other move apart together, about the middle of where they wanted to be
  const groups: { sum: number; n: number }[] = [];
  line.forEach((w, j) => {
    groups.push({ sum: w.at - along[j], n: 1 });
    while (groups.length > 1) {
      const [a, b] = groups.slice(-2);
      if (a.sum / a.n <= b.sum / b.n) break;
      groups.splice(-2, 2, { sum: a.sum + b.sum, n: a.n + b.n });
    }
  });
  let at = groups.flatMap((g) => Array.from({ length: g.n }, () => g.sum / g.n)).map((a, j) => a + along[j]);
  const last = line.length - 1;
  const over = at[last] + line[last].half - (at[0] - line[0].half + TURN);
  if (over > 1e-9) {
    // (they run right round into each other: spread out evenly instead, in the same order)
    const spare = (TURN - (along[last] + line[0].half + line[last].half)) / line.length;
    const from = line.reduce((a, w, j) => a + w.at - along[j] - j * spare, 0) / line.length;
    at = line.map((_, j) => from + along[j] + j * spare);
  }
  const out = want.map(() => 0);
  line.forEach((w, j) => (out[w.i] = at[j]));
  return out;
}

export function trunkOf(writing: Writing, view: View, { who, now, reach, colorOf = (f) => FIELD_COLORS[f] }: Options): Trunk {
  const sources = visible(writing, view).sort((a, b) => a.date - b.date || (a.id < b.id ? -1 : 1));
  const papers = sources.filter((s) => s.kind === "paper");
  const ideas = sources.filter((s) => s.kind === "idea");
  const drafts = sources.filter((s) => s.kind === "draft");
  const chance = (what: string) => rng(hashOf(`${who}|${what}`));

  // the months: from the first paper's (nothing published: the first idea's) to this one
  const thisMonth = monthOf(now);
  const first = Math.min(thisMonth, ...(papers.length ? papers : ideas).map((s) => monthOf(s.date)));
  const last = Math.max(thisMonth, ...[...papers, ...ideas].map((s) => monthOf(s.date)));
  const rings: Ring[] = Array.from({ length: last - first + 1 }, (_, i) => ({ month: first + i, words: 0, papers: 0, radius: 0, bend: WAVES.flatMap(() => [0, 0]), dots: new Float32Array() }));
  for (const p of papers) {
    const ring = rings[monthOf(p.date) - first];
    ring.words += p.words;
    ring.papers++;
  }
  // each grows on the last: as wide as its month, a little more here and a little less there
  const widths = fitted(rings.map((r, i) => widthOf(r.words) + (i ? 0 : CORE)), reach);
  rings.forEach((ring, i) => {
    const before = i ? rings[i - 1] : null;
    const [r, w] = [chance(`ring ${ring.month}`), widths[i]];
    ring.radius = (before?.radius ?? 0) + w;
    if (before) ring.bend = [...before.bend];
    for (const [wave, much] of [[r() < 0.5 ? 0 : 1, 0.24], [r() < 0.5 ? 2 : 3, 0.14]]) {
      // (never more than a share of its width, so it can't touch the last; nor of its size, so a young one is nearly round)
      const [turn, high] = [r() * TURN, much * Math.min(before ? w : Infinity, 0.08 * ring.radius) * (0.7 + 0.3 * r())];
      ring.bend[2 * wave] += high * Math.cos(turn);
      ring.bend[2 * wave + 1] += high * Math.sin(turn);
    }
    const n = Math.max(12, Math.round((TURN * ring.radius) / RING_STEP));
    const from = r();
    ring.dots = new Float32Array(2 * n);
    for (let j = 0; j < n; j++) {
      const a = ((j + from) / n) * TURN;
      const out = radiusAt(ring, a);
      ring.dots[2 * j] = out * Math.cos(a);
      ring.dots[2 * j + 1] = out * Math.sin(a);
    }
  });

  // what's on each ring: a paper with the ideas that build on it, an idea by itself, and on the outermost, the drafts
  const on: Source[][][] = rings.map(() => []);
  const home = new Map<string, Source[]>();
  for (const p of papers) {
    const block = [p];
    home.set(p.id, block);
    on[monthOf(p.date) - first].push(block);
  }
  for (const s of ideas) {
    const beside = s.buildsOn ? home.get(s.buildsOn) : undefined;
    if (beside) beside.push(s);
    else on[Math.max(0, monthOf(s.date) - first)].push([s]);
  }
  for (const d of drafts) on[rings.length - 1].push([d]);

  const arcs: Arc[] = [];
  on.forEach((blocks, i) => {
    if (!blocks.length) return;
    const [ring, about] = [rings[i], TURN * rings[i].radius];
    const all = blocks.flat();
    const between = Math.min(BETWEEN, (0.3 * about) / all.length);
    const natural = (s: Source) => Math.max(LEAST, (s.kind === "idea" ? 8.5 * DEG : lengthOf(s.words)) * ring.radius);
    const [unfinished, rest] = [all.filter((s) => s.kind === "draft"), all.filter((s) => s.kind !== "draft")].map((list) => list.reduce((a, s) => a + natural(s), 0));
    // a month with more than fits: every arc in it is shorter, by the same share. (Drafts take up some of what the
    // papers leave, however many there are.)
    const room = about - between * all.length;
    const forDrafts = Math.min(unfinished, Math.max(0.6 * (room - rest), 0.12 * room));
    const forRest = Math.min(rest, room - forDrafts);
    const long = (s: Source) => natural(s) * (s.kind === "draft" ? forDrafts / unfinished : forRest / rest);
    const wide = blocks.map((block) => block.reduce((a, s) => a + long(s) + between, 0) / ring.radius);
    const middles = settled(blocks.map((block, b) => ({ at: homeOf(fieldOf(block[0])) + JITTER * (2 * chance(`at ${block[0].id}`)() - 1), half: wide[b] / 2 })));
    blocks.forEach((block, b) => {
      let at = middles[b] - wide[b] / 2;
      for (const s of block) {
        const start = at + between / 2 / ring.radius;
        const end = start + long(s) / ring.radius;
        at = end + between / 2 / ring.radius;
        const field = fieldOf(s);
        const r = chance(s.id);
        const n = Math.max(3, Math.round(long(s) * GRAIN * (s.kind === "idea" ? 0.5 : 1)));
        const loose = Math.min(SCATTER, widths[i] / 2.4); // (rings that are close keep their arcs narrower)
        const dots = new Float32Array(2 * n);
        for (let j = 0; j < n; j++) {
          const a = start + clamp((j + 2 * r() - 0.5) / n) * (end - start); // (evenly, but not one by one: grain, not a line)
          const out = radiusAt(ring, a) + loose * (r() + r() - 1);
          dots[2 * j] = out * Math.cos(a);
          dots[2 * j + 1] = out * Math.sin(a);
        }
        arcs.push({ id: s.id, kind: s.kind, title: s.title, field, color: s.kind === "draft" ? DRAFT_COLOR : colorOf(field), href: s.href, date: s.date, ring: i, radius: radiusAt(ring, (start + end) / 2), start, end, dots });
      }
    });
  });
  arcs.sort((a, b) => a.date - b.date || (a.id < b.id ? -1 : 1));

  const count = new Map<string, number>();
  for (const s of [...papers, ...ideas]) count.set(fieldOf(s), (count.get(fieldOf(s)) ?? 0) + 1);
  const outer = rings[rings.length - 1];
  return {
    rings,
    arcs,
    radius: Math.max(...Array.from({ length: 72 }, (_, i) => radiusAt(outer, i * 5 * DEG))),
    fields: [...count].map(([field, n]) => ({ field, color: colorOf(field), count: n })).sort((a, b) => b.count - a.count || (FIELDS as readonly string[]).indexOf(a.field) - (FIELDS as readonly string[]).indexOf(b.field)),
    drafts: drafts.length,
  };
}

// What's at a point of the trunk: the arc there, or if there's none within `near` px, the ring.
export function hit(trunk: Trunk, x: number, y: number, near: number): { arc: number } | { ring: number } | null {
  const [far, angle] = [Math.hypot(x, y), Math.atan2(y, x)];
  let [arc, best] = [-1, near];
  trunk.arcs.forEach((a, i) => {
    const past = (((angle - a.start) % TURN) + TURN) % TURN;
    const beyond = past <= a.end - a.start ? 0 : Math.min(past - (a.end - a.start), TURN - past) * far; // px off its end
    const off = Math.hypot(far - radiusAt(trunk.rings[a.ring], angle), beyond);
    if (off < best) [arc, best] = [i, off];
  });
  if (arc >= 0) return { arc };
  let ring = -1;
  best = near;
  trunk.rings.forEach((r, i) => {
    const off = Math.abs(far - radiusAt(r, angle));
    if (off < best) [ring, best] = [i, off];
  });
  return ring >= 0 ? { ring } : null;
}
