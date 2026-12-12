import { buildLocus, PLACES, type Entity, type Layout, type LocusModel, type V3 } from "./build";
import { shareOf, type LocusData } from "./data";
import { sampleLocus } from "./demo";
import { evolutionOf, growthOf, moodsOf, PER_PLANT, standingOf, type Evolution, type Mood, type Moods, type Standing } from "./levels";
import { seedOf } from "@/lib/profile/crest";
import { postKey } from "@/lib/social/endorse";

// A person's own locus: their plant at their level (lib/locus/levels.ts), built by the site's plant builder with
// `grow` (lib/locus/build.ts). Past 100 papers it's a grove: each plant holds 100, the next grows from the last
// one's seed, and they stand side by side with their roots tangled, the older ones smaller so all of them fit.
// Seeded from the person's id, so their plant is the same on every visit until something changes.

export type GroveInput = {
  data: LocusData; // the site (loadLocus), or a made-up one (demoPerson)
  who: string;
  now: number;
  streak: number; // days in a row they've written (lib/profile/activity.ts)
  lastWrote?: number | null; // when they last wrote anything (else: their last paper, idea or sitting)
  mood?: Mood | "none" | null; // a preview of one mood (?mood=, in development); "none": no moods (the demo)
  phone?: boolean;
  burst?: boolean; // the level-up flare's sparks
};
export type Grove = { model: LocusModel; standing: Standing; evolution: Evolution | null; moods: Moods };

const NONE: Moods = { dormant: false, fresh: null, streak: false, trending: null };

export function buildGrove(input: GroveInput): Grove | null {
  const { data, who, now } = input;
  const share = shareOf(data, who);
  const papers = [...share.papers].sort((a, b) => a.publishedAt - b.publishedAt);
  if (papers.length === 0) return null;
  const standing = standingOf(papers.length);
  const mine = new Set(papers.map((p) => p.id));
  const builds = data.ideas.filter((i) => i.buildsOn && mine.has(i.buildsOn) && i.authorId !== who);
  const reports = data.reports.filter((r) => r.refereeId === who).length;
  const dates = [...papers.map((p) => p.publishedAt), ...share.ideas.map((i) => i.createdAt), ...share.sittings.map((s) => s.endedAt)];
  const lastWrote = input.lastWrote ?? (dates.length ? Math.max(...dates) : null);
  const moods =
    input.mood === "none"
      ? NONE
      : moodsOf({ now, lastWrote, streak: input.streak, papers: papers.map((p) => ({ id: p.id, publishedAt: p.publishedAt, upvotes: data.upvotes?.[postKey("paper", p.id)] ?? Math.max(0, data.votes[postKey("paper", p.id)] ?? 0) })) }, input.mood || null);
  const evolution = evolutionOf(papers.map((p) => p.field));
  const seed = seedOf(who);
  const many = standing.plants.length;

  const models = standing.plants.map((count, n) => {
    const newest = n === many - 1;
    const chunk = papers.slice(n * PER_PLANT, n * PER_PLANT + count);
    const ids = new Set(chunk.map((p) => p.id));
    const slugs = new Set(chunk.map((p) => p.slug));
    const here = builds.filter((i) => ids.has(i.buildsOn as string));
    const sub: LocusData = {
      ...share,
      papers: chunk,
      ideas: newest ? share.ideas : [], // their ideas are the newest plant's roots
      problems: newest ? share.problems : [],
      journals: newest ? share.journals : [],
      accepted: share.accepted.filter((a) => ids.has(a.paperId)),
      reports: [], // (thorns are drawn by the level: the reports they wrote, on anyone's paper)
      notes: share.notes.filter((x) => ids.has(x.paperId)),
      sittings: newest ? share.sittings : [],
      cites: Object.fromEntries(Object.entries(share.cites).filter(([slug]) => slugs.has(slug))),
      lists: newest ? share.lists : [],
    };
    const moodsHere: Moods = newest ? moods : { ...NONE, dormant: moods.dormant, fresh: moods.fresh && ids.has(moods.fresh) ? moods.fresh : null, trending: moods.trending && ids.has(moods.trending) ? moods.trending : null };
    const grow = growthOf({
      papers: count,
      builds: here.map((i) => i.field),
      ideas: newest ? share.ideas.length : 0,
      reports: newest ? reports : 0,
      streak: newest ? input.streak : 0,
      evolution,
      moods: moodsHere,
      seed: newest && count === PER_PLANT,
      burst: newest && input.burst,
      phone: input.phone,
    });
    grow.cap = Math.round(grow.cap / many); // (a grove shares the ceiling)
    // (an older plant is drawn smaller, so with fewer points)
    return buildLocus(sub, now, { detail: (input.phone ? 0.45 : 0.7) * (newest ? 1 : 0.6), grow, seed: seed + n * 7919 });
  });
  if (models.length === 1) return { model: models[0], standing, evolution, moods };
  return { model: plantTogether(models), standing, evolution, moods };
}

// Several plants side by side (oldest on the left), the older ones smaller, close enough that their roots tangle,
// and the whole grove shrunk to stand where one plant does.
function plantTogether(models: LocusModel[]): LocusModel {
  const soil = PLACES.soil;
  const n = models.length;
  const scales = models.map((_, k) => 0.62 + (0.38 * (k + 1)) / n);
  const spread = (m: LocusModel) => {
    let far = 1;
    for (let i = 0; i < m.count; i += 7) far = Math.max(far, Math.hypot(m.pos.plant[i * 3], m.pos.plant[i * 3 + 2]));
    return Math.min(far, 2.8);
  };
  const halves = models.map((m, k) => spread(m) * scales[k]);
  const xs: number[] = [0];
  for (let k = 1; k < n; k++) xs.push(xs[k - 1] + (halves[k - 1] + halves[k]) * 0.62);
  const mid = (xs[0] - halves[0] + xs[n - 1] + halves[n - 1]) / 2;
  const half = (xs[n - 1] + halves[n - 1] - (xs[0] - halves[0])) / 2;
  const fit = Math.min(1, 2.6 / half);

  const count = models.reduce((a, m) => a + m.count, 0);
  const pos = new Float32Array(count * 3);
  const f32 = () => new Float32Array(count);
  const [size, alpha, born, spin, only] = [f32(), f32(), f32(), f32(), f32()];
  const owner = new Int32Array(count);
  const owner2 = new Int32Array(count);
  const kindOf = new Uint8Array(count);
  const base = new Float32Array(count * 3);
  const move = new Float32Array(count * 4);
  const entities: Entity[] = [];
  const span: [number, number] = [Math.min(...models.map((m) => m.span[0])), Math.max(...models.map((m) => m.span[1]))];
  const length = Math.max(1, span[1] - span[0]);
  const counts = { ...models[n - 1].counts };
  (Object.keys(counts) as (keyof typeof counts)[]).forEach((key) => (counts[key] = models.reduce((a, m) => a + (m.counts[key] ?? 0), 0)));
  let at = 0;
  let labels: LocusModel["labels"]["plant"] = [];
  models.forEach((m, k) => {
    const s = scales[k] * fit;
    const dx = (xs[k] - mid) * fit;
    const place = (p: ArrayLike<number>, i = 0): V3 => [p[i] * s + dx, (p[i + 1] - soil) * s + soil, p[i + 2] * s];
    const first = entities.length;
    for (let i = 0; i < m.count; i++) {
      const j = at + i;
      pos.set(place(m.pos.plant, i * 3), j * 3);
      size[j] = m.size[i] * Math.max(0.55, s);
      alpha[j] = m.alpha[i];
      born[j] = (m.span[0] + m.born[i] * (m.span[1] - m.span[0]) - span[0]) / length;
      spin[j] = m.spin[i];
      only[j] = m.only[i];
      owner[j] = m.owner[i] < 0 ? -1 : m.owner[i] + first;
      owner2[j] = m.owner2[i] < 0 ? -1 : m.owner2[i] + first;
      kindOf[j] = m.kindOf[i];
      base.set(m.base.subarray(i * 3, i * 3 + 3), j * 3);
      if (m.move) {
        const w = m.move[i * 4 + 3];
        // (a power circle's points carry the place they widen from, which moves with the plant; the rest a direction)
        const v = Math.floor(w) === 4 ? place(m.move, i * 4) : [m.move[i * 4] * s, m.move[i * 4 + 1] * s, m.move[i * 4 + 2] * s];
        move.set([v[0], v[1], v[2], w], j * 4);
      }
    }
    for (const e of m.entities) {
      const where = place(e.at.plant);
      entities.push({ ...e, i: e.i + first, links: e.links.map((l) => l + first), at: { plant: where, fields: where, time: where, people: where } });
    }
    if (k === n - 1) labels = m.labels.plant.map((l) => ({ ...l, at: place(l.at) }));
    at += m.count;
  });
  const same = <T,>(value: T) => ({ plant: value, fields: value, time: value, people: value }) as Record<Layout, T>;
  return { ...models[n - 1], entities, count, pos: same(pos), size, alpha, born, spin, only, owner, owner2, kindOf, base, move, span, labels: { ...same([]), plant: labels }, counts };
}

// ?demo=<papers> (development only, on a profile and on /locus?view=yours): a made-up person with that many papers
// on a made-up site, so every level can be looked at. Nothing is read from or written to the database.
export const DEMO_ID = "00000000-0000-4000-8000-00000000d3e0";
export function demoPerson(papers: number, now: number): LocusData {
  const n = Math.max(1, Math.min(400, Math.round(papers)));
  const site = sampleLocus(Math.max(60, n * 2), now);
  const byDate = [...site.papers].sort((a, b) => b.publishedAt - a.publishedAt);
  const take = new Set(byDate.slice(0, n).map((p) => p.id));
  // their last paper five days ago, the rest spread back from it, so no mood shows unless asked for (?mood=)
  const step = (400 * 86_400_000) / Math.max(1, n);
  let k = 0;
  const papersOut = site.papers.map((p) => (take.has(p.id) ? { ...p, authorId: DEMO_ID, authorName: "a demo", publishedAt: now - 5 * 86_400_000 - step * k++ } : p));
  let m = 0;
  const ideas = site.ideas.map((i) => (!i.buildsOn || !take.has(i.buildsOn) ? (m++ % 3 === 0 && m < n ? { ...i, authorId: DEMO_ID, authorName: "a demo", createdAt: Math.min(i.createdAt, now - 6 * 86_400_000) } : i) : i));
  const reports = site.reports.map((r, j) => (j < Math.floor(n / 8) ? { ...r, refereeId: DEMO_ID, refereeName: "a demo" } : r));
  return { ...site, papers: papersOut, ideas, reports, sittings: site.sittings.filter((s) => s.userId !== DEMO_ID) };
}
