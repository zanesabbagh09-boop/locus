// Reading someone's writing for their locus, in the browser. Read only: nothing is written.
//
// Papers: when they came out, their field, and how many words are in their LaTeX (public). Ideas: how they begin, and
// the paper they build on (public). Drafts: the documents in your own library that aren't published (yours alone: the
// documents table lets only their owner read them, and they are asked for only when `own` is true, for your own
// \locus). A locus at ?who=, a profile, the signed-out sample and a \share picture are made from papers and ideas
// alone (sources.ts: the view).
import { createClient } from "@/lib/supabase/client";
import { listIdeasBy, listIdeas, type Idea } from "@/lib/ideas";
import { forgetUnpublished, isNoUnpublished, upOnly } from "@/lib/publications/unpublished";
import { documentStore } from "@/lib/documents";
import { hiddenAuthors } from "@/lib/settings/hidden";
import { beginning, wordsIn, type Source, type Writing } from "./sources";

const PAGE = 100; // papers in one read (their LaTeX comes too, to be counted)
const MOST = 1000;
const SAMPLE = 40;

type Row = { id: string; slug: string; title: string | null; field: string | null; published_at: string; source: string | null; document_id: string | null; author_id: string };

const paperOf = (r: Row): Source => ({ id: `paper:${r.id}`, kind: "paper", title: r.title ?? "", field: r.field, date: Date.parse(r.published_at) || 0, href: `/p/${r.slug}`, words: wordsIn(r.source ?? "") });
const ideaOf = (i: Idea): Source => ({ id: `idea:${i.id}`, kind: "idea", title: beginning(i.body), field: i.field, date: i.createdAt, href: `/#post-${i.id}`, words: i.body.split(/\s+/).filter(Boolean).length, buildsOn: i.buildsOn ? `paper:${i.buildsOn}` : null });

async function papersBy(who: string | null): Promise<Row[]> {
  const rows: Row[] = [];
  const page = who ? PAGE : SAMPLE;
  while (rows.length < MOST) {
    const read = () => {
      let q = createClient().from("publications").select("id, slug, title, field, published_at, source, document_id, author_id");
      if (who) q = q.eq("author_id", who);
      return upOnly(q).order("published_at", { ascending: false }).order("id").range(rows.length, rows.length + page - 1);
    };
    let { data, error } = await read();
    // (the column isn't there yet: remembered, and not asked about again; another read on the page may have found out first)
    if (forgetUnpublished(error) || isNoUnpublished(error)) ({ data, error } = await read());
    if (error) throw error;
    rows.push(...((data ?? []) as Row[]));
    if (!who || (data ?? []).length < page) break;
  }
  return rows;
}

// Someone's writing. own: it's yours, so your drafts are read too.
export async function readWriting(who: string, own: boolean): Promise<Writing> {
  const [rows, ideas, docs] = await Promise.all([papersBy(who), listIdeasBy(who).catch(() => [] as Idea[]), own ? documentStore.list().catch(() => []) : []]);
  let drafts: Source[] = [];
  if (own) {
    const published = new Set(rows.map((r) => r.document_id).filter(Boolean));
    drafts = docs
      .filter((d) => !published.has(d.id) && d.source.trim().length > 0)
      .slice(0, 100)
      .map((d) => ({ id: `draft:${d.id}`, kind: "draft" as const, title: d.metadata?.title ?? "", field: d.metadata?.field ?? null, date: d.updatedAt, href: `/documents/${d.id}`, words: wordsIn(d.source) }));
  }
  return { papers: rows.map(paperOf), ideas: ideas.map(ideaOf), drafts };
}

// The signed-out sample: the newest public papers and ideas on locus, everyone's but those who asked not to be shown on
// Discover (\settings → \privacy). Never a draft.
export async function readSample(): Promise<Writing> {
  const [rows, ideas, hidden] = await Promise.all([papersBy(null), listIdeas().catch(() => [] as Idea[]), hiddenAuthors().catch(() => new Set<string>())]);
  const papers = rows.filter((r) => !hidden.has(r.author_id));
  const thoughts = ideas.filter((i) => !hidden.has(i.authorId)).slice(0, 30);
  return { papers: papers.map(paperOf), ideas: thoughts.map(ideaOf), drafts: [] };
}

// Their name: what's written under their rings.
export async function nameOf(who: string): Promise<string> {
  const { data } = await createClient().from("profiles").select("display_name").eq("id", who).maybeSingle();
  return (data?.display_name as string | undefined) ?? "";
}
