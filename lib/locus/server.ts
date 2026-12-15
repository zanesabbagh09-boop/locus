// What the pages built from the site's data read, on the server, so a visitor's browser doesn't read the whole
// site to draw one of them. \locus gets one snapshot of everything (read once, kept, and read again only when
// something is published, changed or deleted: app/actions/site.ts, or at the latest an hour on); a field's
// page reads that field; a person's page, that person; a paper's family tree, that paper's relatives.
// Each is tagged "locus", so one change anywhere refreshes them all.
import { cacheLife, cacheTag } from "next/cache";
import { readLocus, pages, or, type LocusData } from "./data";
import { FEATURES } from "@/lib/features";
import { FIELDS } from "@/lib/fields";
import { citationCounts, citesOf, countPublicationsBy, countPublicationsInField, getPublicationsByIds, listPublicationsBy, listPublicationsBySlugs, listPublicationsCiting, listPublicationsInField, PUBLICATIONS_PAGE, type PublicationSummary } from "@/lib/publications";
import { countIdeasBy, countIdeasInField, listIdeas, listIdeasBuildingOn, listIdeasBy, IDEAS_PAGE, type Idea } from "@/lib/ideas";
import { listProblems } from "@/lib/social/problems";
import { listJournals } from "@/lib/social/journals";
import { endorsementsFor, postKey } from "@/lib/social/endorse";
import { commentCountsFor } from "@/lib/social/comments";
import { getPublicProfile } from "@/lib/profile/avatar";
import { hiddenAuthors } from "@/lib/settings/hidden";

import { SITE_TAG } from "./tag";
const empty = (): LocusData => ({ papers: [], ideas: [], problems: [], credences: [], journals: [], accepted: [], reports: [], notes: [], sittings: [], cites: {}, votes: {}, talk: {}, lists: [] });

// Upvotes and comments on these posts: { "paper:<id>": n }. One query each, however many posts.
async function countsFor(papers: PublicationSummary[], ideas: Idea[]) {
  const posts = [...papers.map((p) => ({ kind: "paper" as const, id: p.id })), ...ideas.map((i) => ({ kind: "idea" as const, id: i.id }))];
  const [states, talk] = await Promise.all([or(endorsementsFor(posts, null), {}), or(commentCountsFor(posts), {})]);
  const votes: Record<string, number> = {}; // the score, for ordering
  const upvotes: Record<string, number> = {}; // what's shown
  const downvotes: Record<string, number> = {};
  for (const post of posts) votes[postKey(post.kind, post.id)] = (states as Record<string, { count: number }>)[postKey(post.kind, post.id)]?.count ?? 0;
  for (const post of posts) upvotes[postKey(post.kind, post.id)] = (states as Record<string, { up: number }>)[postKey(post.kind, post.id)]?.up ?? 0;
  for (const post of posts) downvotes[postKey(post.kind, post.id)] = (states as Record<string, { down: number }>)[postKey(post.kind, post.id)]?.down ?? 0;
  return { votes, upvotes, downvotes, talk };
}

// \locus: everything. (A reading that fails isn't kept: the page asks again on the next visit.)
export async function locusSnapshot(): Promise<LocusData | null> {
  "use cache";
  cacheTag(SITE_TAG);
  try {
    const data = await readLocus();
    cacheLife("hours");
    return data;
  } catch {
    cacheLife("seconds");
    return null;
  }
}

// A field's page: its papers (as far back as the map reads), its ideas, and its problems and journals when those are on.
export async function fieldSnapshot(field: string): Promise<LocusData | null> {
  "use cache";
  cacheTag(SITE_TAG);
  try {
    const [allPapers, allIdeas, problems, journals, hidden] = await Promise.all([
      pages((before) => listPublicationsInField(field, FIELDS, before), PUBLICATIONS_PAGE, (p) => p.publishedAt),
      or(
        pages((before) => listIdeas(field, before), IDEAS_PAGE, (i) => i.createdAt),
        [] as Idea[],
      ),
      FEATURES.problems ? or(listProblems(), null) : null,
      FEATURES.journals ? or(listJournals(), null) : null,
      or(hiddenAuthors(), new Set<string>()),
    ]);
    // (people who asked not to be on Discover and the map: \settings → \privacy)
    const papers = allPapers.filter((p) => !hidden.has(p.authorId));
    const ideas = allIdeas.filter((i) => !hidden.has(i.authorId));
    // (the field's whole size, and who is cited most among what's here: counts, asked of the database)
    const [{ votes, upvotes }, papersCount, ideasCount, citedBy] = await Promise.all([
      countsFor(papers, []),
      or(countPublicationsInField(field, FIELDS), papers.length),
      or(countIdeasInField(field), ideas.length),
      or(citationCounts(papers.slice(0, 200).map((p) => p.slug)), {} as Record<string, number>),
    ]);
    cacheLife("hours");
    return { ...empty(), papers, ideas, problems: problems ?? [], journals: journals ?? [], votes, upvotes, citedBy, fieldCounts: { papers: Math.max(papersCount, papers.length), ideas: Math.max(ideasCount, ideas.length) } };
  } catch {
    cacheLife("seconds");
    return null;
  }
}

// A person's page: who they are, what they've published and posted, the papers their ideas build on, and the
// upvotes and comments on all of it. null: there's no one here.
export type PersonSnapshot = {
  profile: Awaited<ReturnType<typeof getPublicProfile>>;
  papers: PublicationSummary[];
  ideas: Idea[];
  builtOn: PublicationSummary[]; // the papers their ideas build on (for the ideas' "on <paper>" line)
  papersCount?: number; // all of their papers and ideas: `papers` and `ideas` are one page each, the newest
  ideasCount?: number;
  votes: Record<string, number>; // the score, for ordering
  upvotes?: Record<string, number>; // upvotes alone, for showing
  downvotes?: Record<string, number>; // downvotes alone, for showing
  talk: Record<string, number>;
};
const PAGE_PAPERS = 100; // (listPublicationsBy's and listIdeasBy's own page sizes)
const PAGE_IDEAS = 200;
export async function personSnapshot(id: string): Promise<PersonSnapshot | null | "failed"> {
  "use cache";
  cacheTag(SITE_TAG, `person:${id}`);
  try {
    const [profile, papers, ideas] = await Promise.all([getPublicProfile(id), listPublicationsBy(id), listIdeasBy(id)]);
    if (!profile.name && !profile.avatarUrl && papers.length === 0 && ideas.length === 0) {
      cacheLife("minutes");
      return null;
    }
    const mine = new Set(papers.map((p) => p.id));
    // (the whole count is only asked for when the page of rows came back full)
    const [counts, builtOn, papersCount, ideasCount] = await Promise.all([
      countsFor(papers, ideas),
      or(getPublicationsByIds(ideas.flatMap((i) => (i.buildsOn && !mine.has(i.buildsOn) ? [i.buildsOn] : []))), []),
      papers.length >= PAGE_PAPERS ? or(countPublicationsBy(id), papers.length) : papers.length,
      ideas.length >= PAGE_IDEAS ? or(countIdeasBy(id), ideas.length) : ideas.length,
    ]);
    cacheLife("hours");
    return { profile, papers, ideas, builtOn, papersCount, ideasCount, ...counts };
  } catch {
    cacheLife("seconds");
    return "failed";
  }
}

// A paper's family tree (lib/locus/lineage.ts): what it cites, and what they cite, three generations up; what
// cites it, and the ideas that build on any of them, three down. A query or two per generation, not per paper.
const REACH = 3;
export async function familySnapshot(slug: string): Promise<LocusData | null> {
  "use cache";
  cacheTag(SITE_TAG);
  try {
    const [me] = await listPublicationsBySlugs([slug]);
    const data = empty();
    if (!me) {
      cacheLife("minutes");
      return data;
    }
    const papers = new Map([[me.slug, me]]);
    const ideas = new Map<string, Idea>();
    let up = [me.slug];
    for (let g = 0; g < REACH && up.length > 0; g++) {
      const cited = await citesOf(up);
      Object.assign(data.cites, cited);
      const found = await listPublicationsBySlugs(Object.values(cited).flat().filter((s) => !papers.has(s)));
      found.forEach((p) => papers.set(p.slug, p));
      up = found.map((p) => p.slug);
    }
    let down = [me];
    for (let g = 0; g < REACH && down.length > 0; g++) {
      const [citing, built] = await Promise.all([listPublicationsCiting(down.map((p) => p.slug)), or(listIdeasBuildingOn(down.map((p) => p.id)), [])]);
      built.forEach((i) => ideas.set(i.id, i));
      const fresh = citing.filter(({ paper }) => !papers.has(paper.slug));
      for (const { paper, cites } of citing) {
        papers.set(paper.slug, paper);
        data.cites[paper.slug] = cites;
      }
      down = fresh.map(({ paper }) => paper);
    }
    const problems = FEATURES.problems ? await or(listProblems(), null) : null;
    cacheLife("hours");
    return { ...data, papers: [...papers.values()], ideas: [...ideas.values()], problems: problems ?? [] };
  } catch {
    cacheLife("seconds");
    return null;
  }
}
