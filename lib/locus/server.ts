// What the pages built from the site's data read, on the server, so a visitor's browser doesn't read the whole
// site to draw one of them: a field's page reads that field; a person's page, that person; a paper's family tree,
// that paper's relatives. Each is read once and kept, and read again only when something is published, changed or
// deleted (app/actions/site.ts), or at the latest an hour on. All are tagged "locus", so one change anywhere
// refreshes them all.
import { cacheLife, cacheTag } from "next/cache";
import { pages, or, type LocusData } from "./data";
import { FEATURES } from "@/lib/features";
import { FIELDS } from "@/lib/fields";
import { citationCounts, citesOf, countPublicationsBy, countPublicationsInField, getPublicationsByIds, listPublicationsBy, listPublicationsBySlugs, listPublicationsCiting, listPublicationsInField, PUBLICATIONS_PAGE, type PublicationSummary } from "@/lib/publications";
import { ideaOfRef, postRef } from "@/lib/ideas/sparks";
import { countIdeasBy, countIdeasInField, getIdeasByIds, listIdeas, listIdeasBuildingOn, listIdeasBuildingOnIdeas, listIdeasBy, IDEAS_PAGE, type Idea } from "@/lib/ideas";
import { listProblems } from "@/lib/social/problems";
import { listJournals } from "@/lib/social/journals";
import { endorsementsFor, postKey } from "@/lib/social/endorse";
import { commentCountsFor } from "@/lib/social/comments";
import { getPublicProfile } from "@/lib/profile/avatar";
import { hiddenAuthors } from "@/lib/settings/hidden";

import { SITE_TAG } from "./tag";
const empty = (): LocusData => ({ papers: [], ideas: [], problems: [], journals: [], accepted: [], reports: [], sittings: [], cites: {}, votes: {}, talk: {} });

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

// A field's page: its papers (the newest few pages), its ideas, and its problems and journals when those are on.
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
    // (not people who asked not to be on Discover: \settings → \privacy)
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
    return { ...empty(), readAt: Date.now(), papers, ideas, problems: problems ?? [], journals: journals ?? [], votes, upvotes, citedBy, fieldCounts: { papers: Math.max(papersCount, papers.length), ideas: Math.max(ideasCount, ideas.length) } };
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

// A paper's idea tree (lib/locus/lineage.ts): what it cites and the questions it answers, three generations up; what
// cites it, the ideas that build on it, and what was built on those, three down. A query or two per generation, not per paper.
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
    // Up: what each paper cites (papers, and the questions it answers), and what each of those ideas builds on.
    let up: { papers: PublicationSummary[]; ideas: Idea[] } = { papers: [me], ideas: [] };
    for (let g = 0; g < REACH && up.papers.length + up.ideas.length > 0; g++) {
      const cited = await citesOf(up.papers.map((p) => p.slug));
      Object.assign(data.cites, cited);
      const refs = Object.values(cited).flat();
      const asked = [...refs.flatMap((ref) => ideaOfRef(ref) ?? []), ...up.ideas.flatMap((i) => i.buildsOnIdea ?? [])].filter((id) => !ideas.has(id));
      const known = new Set([...papers.values()].map((p) => p.id));
      const [bySlug, byId, thoughts] = await Promise.all([
        listPublicationsBySlugs(refs.filter((ref) => !ideaOfRef(ref) && !papers.has(ref))),
        or(getPublicationsByIds(up.ideas.flatMap((i) => (i.buildsOn && !known.has(i.buildsOn) ? [i.buildsOn] : []))), []),
        or(getIdeasByIds(asked), []),
      ]);
      const found = [...bySlug, ...byId];
      found.forEach((p) => papers.set(p.slug, p));
      thoughts.forEach((i) => ideas.set(i.id, i));
      up = { papers: found, ideas: thoughts };
    }
    // Down: the papers that cite any of them, the ideas that build on them, and the ideas on those ideas.
    let down: { papers: PublicationSummary[]; ideas: Idea[] } = { papers: [me], ideas: [] };
    for (let g = 0; g < REACH && down.papers.length + down.ideas.length > 0; g++) {
      const [citing, built, onIdeas] = await Promise.all([
        listPublicationsCiting([...down.papers.map((p) => p.slug), ...down.ideas.map((i) => postRef(i.id))]),
        or(listIdeasBuildingOn(down.papers.map((p) => p.id)), []),
        or(listIdeasBuildingOnIdeas(down.ideas.map((i) => i.id)), []),
      ]);
      const thoughts = [...built, ...onIdeas].filter((i) => !ideas.has(i.id));
      thoughts.forEach((i) => ideas.set(i.id, i));
      const fresh = citing.filter(({ paper }) => !papers.has(paper.slug));
      for (const { paper, cites } of citing) {
        papers.set(paper.slug, paper);
        data.cites[paper.slug] = cites;
      }
      down = { papers: fresh.map(({ paper }) => paper), ideas: thoughts };
    }
    const problems = FEATURES.problems ? await or(listProblems(), null) : null;
    cacheLife("hours");
    return { ...data, papers: [...papers.values()], ideas: [...ideas.values()], problems: problems ?? [] };
  } catch {
    cacheLife("seconds");
    return null;
  }
}
