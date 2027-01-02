import type { Idea } from "@/lib/ideas";
import type { PublicationSummary } from "@/lib/publications";

// How one thing on locus leads to another: a paper cites a paper, an idea builds on a paper or an idea, a paper answers
// a question. A row's spark line (components/SparkLine.tsx) shows what it came from and what came from it.
export type Spark = { key: string; kind: "paper" | "idea"; id: string; title: string; by: string; who: string; field: string; at: number; href: string };
export type Sparks = { on: Spark[]; grew: Spark[] }; // (who: its author's id) on: what it builds on; grew: what built on it. Oldest first.

// A paper that answers a question, or builds on an idea, names it among what it cites by its post: "post-<the idea's id>".
export const postRef = (ideaId: string) => `post-${ideaId}`;
export const ideaOfRef = (ref: string) => /^post-([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/.exec(ref)?.[1] ?? null;
export const isQuestion = (body: string) => body.trim().endsWith("?");

export const paperSpark = (p: PublicationSummary): Spark => ({ key: `paper:${p.id}`, kind: "paper", id: p.id, title: p.title || "Untitled", by: p.authorName, who: p.authorId, field: p.field, at: p.publishedAt, href: `/p/${p.slug}` });
export const ideaSpark = (i: Idea): Spark => ({ key: `idea:${i.id}`, kind: "idea", id: i.id, title: i.body, by: i.authorName, who: i.authorId, field: i.field, at: i.createdAt, href: `/discover#post-${i.id}` });

// Every one of these posts' links, from the posts and what each paper cites ({ slug: [slugs and post-ids] }).
export function sparksOf(papers: PublicationSummary[], ideas: Idea[], cites: Record<string, string[]>): Map<string, Sparks> {
  const all = new Map<string, Sparks>();
  const bySlug = new Map(papers.map((p) => [p.slug, p]));
  const byId = new Map<string, Spark>([...papers.map((p) => [p.id, paperSpark(p)] as const), ...ideas.map((i) => [i.id, ideaSpark(i)] as const)]);
  const of = (id: string) => all.get(id) ?? (all.set(id, { on: [], grew: [] }), all.get(id)!);
  const join = (older: string | null | undefined, newer: string) => {
    const [a, b] = [older ? byId.get(older) : undefined, byId.get(newer)];
    if (!a || !b || a === b || of(a.id).grew.includes(b)) return;
    of(a.id).grew.push(b);
    of(b.id).on.push(a);
  };
  for (const [slug, list] of Object.entries(cites)) {
    const from = bySlug.get(slug);
    if (from) for (const ref of list) join(bySlug.get(ref)?.id ?? ideaOfRef(ref), from.id);
  }
  for (const i of ideas) join(i.buildsOn ?? i.buildsOnIdea, i.id);
  for (const s of all.values()) [s.on, s.grew].forEach((list) => list.sort((a, b) => a.at - b.at));
  return all;
}
