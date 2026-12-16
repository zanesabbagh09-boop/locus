import { buildLocus, type LocusModel } from "./build";
import { shareOf, type LocusData } from "./data";
import type { PublicationSummary } from "@/lib/publications";
import { sampleLocus } from "./demo";
import { evolutionOf, growthOf, moodsOf, PER_PLANT, standingOf, type Evolution, type Mood, type Moods, type Standing } from "./levels";
import { seedOf } from "@/lib/profile/crest";
import { postKey } from "@/lib/social/endorse";

// A person's own plant: at their level (lib/locus/levels.ts), built by the plant builder with `grow`
// (lib/locus/build.ts). A plant holds 100 papers: past 100 the one in the middle holds the newest hundred, and each
// full hundred before it is a tree on the horizon (`older`, drawn by lib/locus/scene.ts with the rest of the world).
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
export type Grove = { model: LocusModel; standing: Standing; evolution: Evolution | null; moods: Moods; older: PublicationSummary[][] }; // older: each full hundred before the newest, oldest first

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

  // The plant in the middle holds the newest hundred (all of them, up to 100). Each full hundred before it stands on
  // the horizon as a tree (lib/locus/scene.ts): at paper 101 the old plant becomes the first.
  const n = standing.plants.length - 1;
  const count = standing.plants[n];
  const older = Array.from({ length: n }, (_, k) => papers.slice(k * PER_PLANT, (k + 1) * PER_PLANT));
  const chunk = papers.slice(n * PER_PLANT, n * PER_PLANT + count);
  const ids = new Set(chunk.map((p) => p.id));
  const slugs = new Set(chunk.map((p) => p.slug));
  const here = builds.filter((i) => ids.has(i.buildsOn as string));
  const sub: LocusData = {
    ...share,
    papers: chunk,
    accepted: share.accepted.filter((a) => ids.has(a.paperId)),
    reports: [], // (thorns are drawn by the level: the reports they wrote, on anyone's paper)
    notes: share.notes.filter((x) => ids.has(x.paperId)),
    cites: Object.fromEntries(Object.entries(share.cites).filter(([slug]) => slugs.has(slug))),
  };
  const grow = growthOf({
    papers: count,
    builds: here.map((i) => i.field),
    ideas: share.ideas.length,
    reports,
    streak: input.streak,
    evolution,
    moods,
    seed: count === PER_PLANT,
    burst: input.burst,
    phone: input.phone,
  });
  const model = buildLocus(sub, now, { detail: input.phone ? 0.45 : 0.7, grow, seed: seed + n * 7919 });
  return { model, standing, evolution, moods, older };
}

// ?demo=<papers> (development only, on a profile and on /locus?view=mine): a made-up person with that many papers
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
