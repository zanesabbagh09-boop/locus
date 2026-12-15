// Everything public on locus, read once, for the map of everything (/locus): papers and the statements
// inside them, ideas, open problems, journals and what they've accepted, referee reports, notes in margins,
// sittings in the scriptorium, citations, upvotes and comments. Each part that isn't set up yet (or
// fails) is simply empty: the map draws what there is.
import { hiddenAuthors } from "@/lib/settings/hidden";
import { listIdeas, IDEAS_PAGE, type Idea } from "@/lib/ideas";
import { listCitations, listPublications, PUBLICATIONS_PAGE, type PublicationSummary } from "@/lib/publications";
import { commentCountsFor } from "@/lib/social/comments";
import { listCredences, type Credence } from "@/lib/social/credence";
import { endorsementsFor, postKey } from "@/lib/social/endorse";
import { listAcceptedPapers, listJournals, type Journal, type JournalPaper } from "@/lib/social/journals";
import { listAllMarginNotes } from "@/lib/social/margin";
import { listProblems, type Problem } from "@/lib/social/problems";
import { FEATURES } from "@/lib/features";
import { listAllReports } from "@/lib/social/referee";
import type { Verdict } from "@/lib/social/referee";
import { listAllSessions } from "@/lib/social/sessions";
import { listReadingLists, type ReadingList } from "@/lib/social/lists";
import { staleSince } from "./stale";

export type LocusData = {
  papers: PublicationSummary[];
  ideas: Idea[];
  problems: Problem[];
  credences: Credence[];
  journals: Journal[];
  accepted: JournalPaper[];
  reports: { paperId: string; refereeId: string; refereeName: string; verdict: Verdict; createdAt: number }[];
  notes: { paperId: string; authorId: string; createdAt: number }[];
  sittings: { userId: string; minutes: number; words: number; endedAt: number }[];
  cites: Record<string, string[]>; // slug → the slugs it cites
  votes: Record<string, number>; // "paper:<id>" / "idea:<id>" → score (ups − downs): for ordering, never shown
  upvotes?: Record<string, number>; // the same keys → upvotes alone: what a page shows
  downvotes?: Record<string, number>; // …and downvotes alone
  talk: Record<string, number>; // the same keys → comments
  lists?: ReadingList[]; // reading lists, each with its papers in order
  // a field's page (fieldSnapshot): how many papers and ideas the field holds in all (`papers` and `ideas` are its
  // newest few pages), and how many papers cite each of the papers here (slug → count)
  fieldCounts?: { papers: number; ideas: number };
  citedBy?: Record<string, number>;
};

const PAGES = 6; // how far back it reads (Discover reads one page)
export async function pages<T>(read: (before?: number) => Promise<T[]>, size: number, when: (item: T) => number): Promise<T[]> {
  const all: T[] = [];
  for (let page = 0; page < PAGES; page++) {
    const batch = await read(all.length ? when(all[all.length - 1]) : undefined);
    all.push(...batch);
    if (batch.length < size) break;
  }
  return all;
}
export const or = <T>(work: Promise<T>, fallback: T) => work.catch(() => fallback);

// Everything, read once and kept for a few minutes: the map, the small plants in the sidebar and on profiles,
// and the pages built from the same data all ask for it, often one after another.
const KEEP = 4 * 60 * 1000;
let kept: { at: number; data: Promise<LocusData> } | null = null;
export function loadLocus(fresh = false): Promise<LocusData> {
  if (kept && !fresh && Date.now() - kept.at < KEEP && kept.at > staleSince()) return kept.data;
  // Something made here since the last reading means the server's kept copy is out of date too: ask past it, once.
  const outOfDate = staleSince() > (kept?.at ?? 0);
  const data = typeof window === "undefined" ? readLocus() : fetchLocus(fresh || outOfDate);
  kept = { at: Date.now(), data };
  data.catch(() => {
    if (kept?.data === data) kept = null; // (a failed read isn't kept)
  });
  return data;
}

// One person's share of it: what they wrote, posed, edited, refereed, noted and sat for. Their own plant.
export function shareOf(data: LocusData, who: string): LocusData {
  const papers = data.papers.filter((p) => p.authorId === who);
  const ideas = data.ideas.filter((i) => i.authorId === who);
  const mine = new Set(papers.map((p) => p.id));
  const slugs = new Set(papers.map((p) => p.slug));
  const journals = data.journals.filter((j) => j.editorId === who);
  return {
    papers,
    ideas,
    problems: data.problems.filter((p) => ideas.some((i) => i.id === p.ideaId)),
    credences: [],
    journals,
    accepted: data.accepted.filter((a) => mine.has(a.paperId) && journals.some((j) => j.id === a.journalId)),
    reports: data.reports.filter((r) => r.refereeId === who && mine.has(r.paperId)),
    notes: data.notes.filter((n) => n.authorId === who && mine.has(n.paperId)),
    sittings: data.sittings.filter((s) => s.userId === who),
    cites: Object.fromEntries(Object.entries(data.cites).filter(([slug]) => slugs.has(slug))),
    votes: data.votes,
    upvotes: data.upvotes,
    downvotes: data.downvotes,
    talk: data.talk,
    lists: (data.lists ?? []).filter((l) => l.ownerId === who),
  };
}

// In the browser: one request to the server's reading of the site (app/api/locus/route.ts), which keeps it for a
// minute and lets the edge keep it too. If that request fails, the browser reads the site itself, as it used to.
async function fetchLocus(fresh: boolean): Promise<LocusData> {
  try {
    const got = await fetch(fresh ? "/api/locus?fresh=1" : "/api/locus", { cache: fresh ? "no-store" : "default" });
    if (!got.ok) throw new Error(`locus: ${got.status}`);
    return (await got.json()) as LocusData;
  } catch {
    return readLocus();
  }
}

// The reading itself: on the server for /api/locus and the gazette's email, and in the browser only as a fallback.
export async function readLocus(): Promise<LocusData> {
  const [allPapers, allIdeas, problems, credences, journals, accepted, reports, notes, sittings, cites, lists, hidden] = await Promise.all([
    pages((before) => listPublications(undefined, before), PUBLICATIONS_PAGE, (p) => p.publishedAt),
    or(
      pages((before) => listIdeas(undefined, before), IDEAS_PAGE, (i) => i.createdAt),
      [] as Idea[],
    ),
    // (a part that's switched off in lib/features.ts isn't read, so it's nowhere on the map)
    FEATURES.problems ? or(listProblems(), null) : null,
    FEATURES.problems ? or(listCredences(), null) : null,
    FEATURES.journals ? or(listJournals(), null) : null,
    FEATURES.journals ? or(listAcceptedPapers(), []) : [],
    or(listAllReports(), []),
    or(listAllMarginNotes(), []),
    or(listAllSessions(), []),
    or(listCitations(), {}),
    or(listReadingLists(), null),
    or(hiddenAuthors(), new Set<string>()),
  ]);
  // (people who asked not to be on Discover and the map: \settings → \privacy)
  const papers = allPapers.filter((p) => !hidden.has(p.authorId));
  const ideas = allIdeas.filter((i) => !hidden.has(i.authorId));
  const posts = [...papers.map((p) => ({ kind: "paper" as const, id: p.id })), ...ideas.map((i) => ({ kind: "idea" as const, id: i.id }))];
  const [states, talk] = await Promise.all([or(endorsementsFor(posts, null), {}), or(commentCountsFor(posts), {})]);
  const votes: Record<string, number> = {};
  const upvotes: Record<string, number> = {};
  const downvotes: Record<string, number> = {};
  for (const post of posts) votes[postKey(post.kind, post.id)] = (states as Record<string, { count: number }>)[postKey(post.kind, post.id)]?.count ?? 0;
  for (const post of posts) upvotes[postKey(post.kind, post.id)] = (states as Record<string, { up: number }>)[postKey(post.kind, post.id)]?.up ?? 0;
  for (const post of posts) downvotes[postKey(post.kind, post.id)] = (states as Record<string, { down: number }>)[postKey(post.kind, post.id)]?.down ?? 0;
  return { papers, ideas, problems: problems ?? [], credences: credences ?? [], journals: journals ?? [], accepted, reports, notes, sittings, cites, votes, upvotes, downvotes, talk, lists: lists ?? [] };
}
