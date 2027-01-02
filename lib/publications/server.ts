// Papers and authors, read on the server: the reading page's first paint, page titles and link previews,
// the sitemap, the PDF at /p/<slug>.pdf. Plain REST with the public key and no cookies, so the answers
// are the same for everyone and can be cached (for a few minutes: an update shows up soon after).
import { readDate } from "@/lib/date";
import { fieldsOf } from "@/lib/fields";
import { inField } from "@/lib/publications";
import { coverFromSource } from "@/lib/cover/cover";
import { countWords } from "@/lib/tex/words";
import { cacheLife, cacheTag } from "next/cache";
import { hiddenAuthors } from "@/lib/settings/hidden";
import { SITE_TAG } from "@/lib/locus/tag";
import { sanitizeGraph } from "@/lib/graphs/sanitize";
import type { PaperPage } from "@/lib/publications";
import { sanitizeFragments, type Fragment } from "@/lib/publications/fragments";
import { isPlaceholderAuthor, withAuthorNames } from "@/lib/publications/authorName";
import { abstractFrom, excerptFrom, needsSource } from "@/lib/tex/abstract";
import { hookText } from "@/lib/tex/opening";
import { glyphOf, type Glyph } from "@/lib/dots/glyph";

const BASE = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const COLUMNS = "id,slug,author_id,author_name,title,abstract,field,fields:design->fields,hook:design->hook,published_at,updated_at,pdf_path,sections,featured_graph,excerpt,cover_path,document_id";
const SLUG = /^[a-z0-9-]{1,120}$/; // makeSlug's alphabet
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The same link supabase-js's getPublicUrl builds, character for character.
export const storageUrl = (bucket: string, path: string) => encodeURI(`${BASE}/storage/v1/object/public/${bucket}/${path.replace(/^\/+/, "")}`);

async function rest<T>(query: string): Promise<T> {
  const res = await fetch(`${BASE}/rest/v1/${query}`, { headers: { apikey: KEY } });
  if (!res.ok) throw new Error(`The database answered ${res.status}.`);
  return (await res.json()) as T;
}

// Public names for accounts (for papers stored under the starter's placeholder author): id → name.
async function accountNames(ids: string[]): Promise<Record<string, string>> {
  const ok = ids.filter((id) => UUID.test(id)).slice(0, 100);
  if (ok.length === 0) return {};
  const rows = await rest<{ id: string; display_name: string | null }[]>(`profiles?select=id,display_name&id=in.(${ok.join(",")})`);
  return Object.fromEntries(rows.filter((r) => r.display_name).map((r) => [r.id, r.display_name as string]));
}

// A preview with no abstract is the start of the paper's own words, and the stored excerpt can't be trusted once
// there's math in it (needsSource, lib/tex/abstract.ts): those are cut again from the papers' sources, read here in
// one request. The stored rows are left alone. If the sources can't be read, the stored excerpts stand.
async function withTrueExcerpts<T extends { id: string; abstract: string; excerpt: string }>(rows: T[]): Promise<T[]> {
  const need = rows.filter((r) => UUID.test(r.id) && needsSource(r.abstract, r.excerpt)).slice(0, 100);
  if (need.length === 0) return rows;
  try {
    const sources = await rest<{ id: string; source: string | null }[]>(`publications?select=id,source&id=in.(${need.map((r) => r.id).join(",")})`);
    const fresh = new Map(sources.filter((r) => r.source).map((r) => [r.id, excerptFrom(r.source as string)]));
    return rows.map((r) => (fresh.has(r.id) ? { ...r, excerpt: fresh.get(r.id) as string } : r));
  } catch {
    return rows;
  }
}

type Row = Record<string, unknown> & { pdf_path: string; updated_at: string; published_at: string };

function toPaper(r: Row): PaperPage {
  const updated = readDate(r.updated_at);
  return {
    id: String(r.id),
    slug: String(r.slug),
    authorName: String(r.author_name ?? ""),
    authorId: String(r.author_id ?? ""),
    title: String(r.title ?? ""),
    abstract: String(r.abstract ?? ""),
    field: String(r.field ?? "Other"),
    ...(r.fields ? { fields: fieldsOf({ field: String(r.field ?? "Other"), fields: r.fields }) } : {}),
    ...(hookText(r.hook) ? { hook: hookText(r.hook) } : {}),
    publishedAt: readDate(r.published_at),
    updatedAt: updated,
    sections: Array.isArray(r.sections) ? r.sections.filter((s): s is string => typeof s === "string") : [],
    featuredGraph: sanitizeGraph(r.featured_graph),
    excerpt: String(r.excerpt ?? ""),
    coverUrl: typeof r.cover_path === "string" && r.cover_path ? storageUrl("covers", r.cover_path) : null,
    fragments: [], // Discover's pieces; the reading page doesn't show them
    photos: [],
    pdfUrl: `/file/${r.pdf_path}?v=${updated}`, // new link after every update, like the client's
    documentId: typeof r.document_id === "string" ? r.document_id : null,
  };
}

// The LaTeX of each of these papers, and the keywords set on its cover: for the search index (lib/searchIndex.ts).
export async function paperTexts(ids: string[]): Promise<Map<string, { source: string; keywords: string }>> {
  const ok = ids.filter((id) => UUID.test(id));
  const parts = Array.from({ length: Math.ceil(ok.length / 50) }, (_, i) => ok.slice(i * 50, i * 50 + 50));
  const found = new Map<string, { source: string; keywords: string }>();
  for (const part of parts) {
    const rows = await rest<{ id: string; source: string | null }[]>(`publications?select=id,source&id=in.(${part.join(",")})`);
    for (const r of rows) found.set(r.id, { source: r.source ?? "", keywords: coverFromSource(r.source ?? "")?.keywords ?? "" });
  }
  return found;
}

// What's kept of a paper goes when its writer changes something (app/actions/site.ts), so one that's taken down is down at
// once. (No such paper: it may be put back up, by anybody.)
const keptFor = (author: unknown) => cacheTag(author ? `person:${author}` : SITE_TAG);

// One paper by its slug; null when there's no such paper.
export async function getPaper(slug: string): Promise<PaperPage | null> {
  "use cache";
  cacheLife("minutes");
  if (!SLUG.test(slug)) return null;
  const rows = await rest<Row[]>(`publications?select=${COLUMNS}&slug=eq.${slug}&limit=1`);
  keptFor(rows[0]?.author_id);
  const paper = rows[0] ? (await withTrueExcerpts(await withAuthorNames([toPaper(rows[0])], accountNames)))[0] : null;
  if (!paper || paper.abstract.trim()) return paper;
  // No abstract was stored with it: its page shows the one in its source, if it wrote one. (Read, never written back.)
  const kept = await rest<{ source?: string }[]>(`publications?select=source&slug=eq.${slug}&limit=1`).catch(() => []);
  const found = abstractFrom(kept[0]?.source ?? "");
  return found ? { ...paper, abstract: found } : paper;
}

// A paper's glyph (lib/dots/glyph.ts), read from its LaTeX here, so its page arrives with the map it will keep: the
// browser's own reading (/api/glyph) only adds the page count, and nothing on the page changes size when it lands.
export async function getPaperGlyph(slug: string): Promise<{ glyph: Glyph; words: number } | null> {
  "use cache";
  cacheLife("minutes");
  if (!SLUG.test(slug)) return null;
  const rows = await rest<{ source?: string | null; author_id?: string }[]>(`publications?select=source,author_id&slug=eq.${slug}&limit=1`);
  keptFor(rows[0]?.author_id);
  return rows[0] ? { glyph: glyphOf(rows[0].source ?? ""), words: countWords(rows[0].source ?? "") } : null; // (its words: for how long it takes to read)
}

// The statements and equations taken from inside a paper (for their cards). None if the column isn't there.
export async function getPaperFragments(slug: string): Promise<Fragment[]> {
  "use cache";
  cacheLife("minutes");
  if (!SLUG.test(slug)) return [];
  try {
    const rows = await rest<{ fragments?: unknown; author_id?: string }[]>(`publications?select=fragments,author_id&slug=eq.${slug}&limit=1`);
    keptFor(rows[0]?.author_id);
    return sanitizeFragments(rows[0]?.fragments);
  } catch {
    return [];
  }
}

// How many ideas build on a paper (its results are named after its author once enough do: lib/publications/named.ts).
export async function countBuilds(paperId: string): Promise<number> {
  "use cache";
  cacheLife("minutes");
  if (!UUID.test(paperId)) return 0;
  try {
    return (await rest<unknown[]>(`ideas?select=id&builds_on=eq.${paperId}&limit=50`)).length;
  } catch {
    return 0;
  }
}

// A journal's name and what it's about (for its page's title). null when there's no such journal (or no journals yet).
export async function getJournalName(slug: string): Promise<{ name: string; about: string; editorName: string } | null> {
  "use cache";
  cacheLife("minutes");
  if (!SLUG.test(slug)) return null;
  try {
    const rows = await rest<Record<string, unknown>[]>(`journals?select=name,about,editor_name&slug=eq.${slug}&limit=1`);
    return rows[0] ? { name: String(rows[0].name ?? ""), about: String(rows[0].about ?? ""), editorName: String(rows[0].editor_name ?? "") } : null;
  } catch {
    return null;
  }
}

// The latest papers (for the feeds): all of them, one field's, or one author's.
export type FeedPaper = { slug: string; title: string; summary: string; authorName: string; authorId: string; field: string; publishedAt: number; updatedAt: number };
export async function listRecentPapers(only: { field?: string; authorId?: string } = {}): Promise<FeedPaper[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(SITE_TAG);
  if (only.authorId && !UUID.test(only.authorId)) return [];
  const filter = only.authorId ? `&author_id=eq.${only.authorId}` : only.field ? `&or=${encodeURIComponent(`(${inField(only.field)})`)}` : "";
  const read = await rest<Record<string, unknown>[]>(`publications?select=id,slug,title,abstract,excerpt,author_name,author_id,field,published_at,updated_at&order=published_at.desc&limit=50${filter}`);
  type Read = Record<string, unknown> & { id: string; abstract: string; excerpt: string };
  const rows = await withTrueExcerpts(read.map((r): Read => ({ ...r, id: String(r.id), abstract: String(r.abstract ?? ""), excerpt: String(r.excerpt ?? "") })));
  return withAuthorNames(rows.map((r) => ({
    slug: String(r.slug),
    title: String(r.title ?? ""),
    summary: r.abstract || r.excerpt,
    authorName: String(r.author_name ?? ""),
    authorId: String(r.author_id ?? ""),
    field: String(r.field ?? "Other"),
    publishedAt: readDate(r.published_at),
    updatedAt: readDate(r.updated_at),
  })), accountNames);
}

// The newest papers, as Discover has them (its order, and nobody who asked not to be there): for the front page.
// None when the database doesn't answer; it's asked again a minute later.
export async function newestPapers(most: number): Promise<PaperPage[]> {
  "use cache";
  cacheTag(SITE_TAG);
  try {
    const [rows, hidden] = await Promise.all([rest<Row[]>(`publications?select=${COLUMNS},fragments&order=published_at.desc&limit=${most + 20}`), hiddenAuthors()]);
    const shown = rows.filter((r) => !hidden.has(String(r.author_id))).slice(0, most);
    const papers = await withAuthorNames(shown.map((r) => ({ ...toPaper(r), fragments: sanitizeFragments(r.fragments) })), accountNames);
    cacheLife("minutes");
    return papers;
  } catch {
    cacheLife({ stale: 60, revalidate: 60, expire: 600 });
    return [];
  }
}

// Every paper's link and when it last changed, newest first (for the sitemap).
export async function listPaperLinks(): Promise<{ slug: string; updatedAt: number; authorId: string }[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(SITE_TAG);
  const rows = await rest<{ slug: string; updated_at: string; author_id: string }[]>(`publications?select=slug,updated_at,author_id&order=published_at.desc&limit=5000`);
  return rows.map((r) => ({ slug: r.slug, updatedAt: readDate(r.updated_at), authorId: r.author_id }));
}

// Someone's public name, bio and how much they've shared; null when there's no one by that id.
export async function getAuthor(id: string): Promise<{ name: string; bio: string | null; papers: number; ideas: number } | null> {
  "use cache";
  if (!UUID.test(id)) return cacheLife("hours"), null;
  cacheTag(`person:${id}`);
  const [profiles, papers, ideas] = await Promise.all([
    rest<{ display_name: string | null; bio: string | null }[]>(`profiles?select=display_name,bio&id=eq.${id}&limit=1`),
    rest<{ author_name: string }[]>(`publications?select=author_name&author_id=eq.${id}&order=published_at.desc&limit=500`),
    rest<{ author_name: string }[]>(`ideas?select=author_name&author_id=eq.${id}&order=created_at.desc&limit=500`),
  ]);
  const name = profiles[0]?.display_name?.trim() || papers.find((p) => !isPlaceholderAuthor(p.author_name))?.author_name || ideas[0]?.author_name || "";
  if (!name && papers.length === 0 && ideas.length === 0) {
    cacheLife({ stale: 60, revalidate: 60, expire: 600 }); // (somebody new: their page shouldn't be titled "no one here" for the next hour)
    return null;
  }
  cacheLife("hours");
  return { name: name || "Anonymous", bio: profiles[0]?.bio?.trim() || null, papers: papers.length, ideas: ideas.length };
}

// /u/<x>: the account it names. An id as it is; a username (profiles.username) looked up. Null: no one.
const USERNAME = /^[a-z0-9_]{3,30}$/;
export async function resolveAuthor(param: string): Promise<string | null> {
  "use cache";
  cacheLife("minutes");
  const x = decodeURIComponent(param).toLowerCase();
  if (UUID.test(x)) return x;
  if (!USERNAME.test(x)) return null;
  try {
    const rows = await rest<{ id: string }[]>(`profiles?select=id&username=eq.${x}&limit=1`);
    return rows[0]?.id ?? null;
  } catch {
    return null; // (before usernames exist, the column isn't there)
  }
}

// Whether someone lets search engines index their page (\settings → \privacy). Yes unless they said no.
export async function authorIndexable(id: string): Promise<boolean> {
  "use cache";
  cacheLife("minutes");
  if (!UUID.test(id)) return true;
  try {
    const res = await fetch(`${BASE}/rest/v1/rpc/public_prefs`, { method: "POST", headers: { apikey: KEY, "content-type": "application/json" }, body: JSON.stringify({ ids: [id] }) });
    if (!res.ok) return true;
    const rows = (await res.json()) as { indexable?: boolean }[];
    return rows[0]?.indexable !== false;
  } catch {
    return true;
  }
}
