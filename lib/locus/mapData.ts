// Reading someone's writing for their map (lib/locus/map/), in the browser. Read only: nothing is written.
//
// Papers: their published LaTeX (public). Ideas: their text and the paper they build on (public). Drafts: the
// documents in your own library that aren't published (yours alone: the documents table lets only their owner read
// them, and they are asked for only when `own` is true, for your own \locus). Someone else's map, a profile, the
// signed-out sample and a \share picture are made from papers and ideas alone (lib/locus/map/sources.ts: the view).
import { createClient } from "@/lib/supabase/client";
import { listIdeasBy, listIdeas, type Idea } from "@/lib/ideas";
import { forgetUnpublished, isNoUnpublished, upOnly } from "@/lib/publications/unpublished";
import { documentStore } from "@/lib/documents";
import type { Source, Writing } from "@/lib/locus/map";

const MOST_PAPERS = 200;

type Row = { id: string; slug: string; title: string | null; abstract: string | null; field: string | null; published_at: string; source: string | null; document_id: string | null; author_id: string };

const paperOf = (r: Row): Source => ({ id: `paper:${r.id}`, kind: "paper", title: r.title ?? "", field: r.field, date: Date.parse(r.published_at) || 0, href: `/p/${r.slug}`, latex: r.source ?? "", abstract: r.abstract ?? "" });
const ideaOf = (i: Idea): Source => ({ id: `idea:${i.id}`, kind: "idea", title: "", field: i.field, date: i.createdAt, href: null, text: i.body, buildsOn: i.buildsOn ? `paper:${i.buildsOn}` : null });

async function papersBy(who: string | null): Promise<Row[]> {
  const read = () => {
    let q = createClient().from("publications").select("id, slug, title, abstract, field, published_at, source, document_id, author_id");
    if (who) q = q.eq("author_id", who);
    return upOnly(q).order("published_at", { ascending: false }).limit(who ? MOST_PAPERS : 40);
  };
  let { data, error } = await read();
  // (the column isn't there yet: remembered, and not asked about again; another read on the page may have found out first)
  if (forgetUnpublished(error) || isNoUnpublished(error)) ({ data, error } = await read());
  if (error) throw error;
  return (data ?? []) as Row[];
}

// Someone's writing. own: it's yours, so your drafts are read too.
export async function readWriting(who: string, own: boolean): Promise<Writing> {
  const [rows, ideas] = await Promise.all([papersBy(who), listIdeasBy(who).catch(() => [] as Idea[])]);
  const papers = rows.map(paperOf);
  let drafts: Source[] = [];
  if (own) {
    const published = new Set(rows.map((r) => r.document_id).filter(Boolean));
    const docs = await documentStore.list().catch(() => []);
    drafts = docs
      .filter((d) => !published.has(d.id) && d.source.trim().length > 0)
      .slice(0, 100)
      .map((d) => ({ id: `draft:${d.id}`, kind: "draft" as const, title: d.metadata?.title ?? "", field: d.metadata?.field ?? null, date: d.updatedAt, href: `/documents/${d.id}`, latex: d.source }));
  }
  return { papers, ideas: ideas.map(ideaOf), drafts };
}

// The signed-out sample: the newest public papers and ideas on locus, everyone's. Never a draft.
export async function readSample(): Promise<Writing> {
  const [rows, ideas] = await Promise.all([papersBy(null), listIdeas().catch(() => [] as Idea[])]);
  return { papers: rows.map(paperOf), ideas: ideas.slice(0, 30).map(ideaOf), drafts: [] };
}

// Their name, for the title ("Ada's locus.").
export async function nameOf(who: string): Promise<string> {
  const { data } = await createClient().from("profiles").select("display_name").eq("id", who).maybeSingle();
  return (data?.display_name as string | undefined) ?? "";
}
