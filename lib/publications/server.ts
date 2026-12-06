// Papers and authors, read on the server: the reading page's first paint, page titles and link previews,
// the sitemap, the PDF at /p/<slug>.pdf. Plain REST with the public key and no cookies, so the answers
// are the same for everyone and can be cached (for a few minutes: an update shows up soon after).
import { cacheLife } from "next/cache";
import { sanitizeGraph } from "@/lib/graphs/sanitize";
import type { PaperPage } from "@/lib/publications";

const BASE = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const COLUMNS = "id,slug,author_id,author_name,title,abstract,field,published_at,updated_at,pdf_path,sections,featured_graph,excerpt,cover_path,document_id";
const SLUG = /^[a-z0-9-]{1,120}$/; // makeSlug's alphabet
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The same link supabase-js's getPublicUrl builds, character for character.
export const storageUrl = (bucket: string, path: string) => encodeURI(`${BASE}/storage/v1/object/public/${bucket}/${path.replace(/^\/+/, "")}`);

async function rest<T>(query: string): Promise<T> {
  const res = await fetch(`${BASE}/rest/v1/${query}`, { headers: { apikey: KEY } });
  if (!res.ok) throw new Error(`The database answered ${res.status}.`);
  return (await res.json()) as T;
}

type Row = Record<string, unknown> & { pdf_path: string; updated_at: string; published_at: string };

function toPaper(r: Row): PaperPage {
  const updated = Date.parse(r.updated_at);
  const file = storageUrl("publications", r.pdf_path);
  return {
    id: String(r.id),
    slug: String(r.slug),
    authorName: String(r.author_name ?? ""),
    authorId: String(r.author_id ?? ""),
    title: String(r.title ?? ""),
    abstract: String(r.abstract ?? ""),
    field: String(r.field ?? "Other"),
    publishedAt: Date.parse(r.published_at),
    updatedAt: updated,
    sections: Array.isArray(r.sections) ? r.sections.filter((s): s is string => typeof s === "string") : [],
    featuredGraph: sanitizeGraph(r.featured_graph),
    excerpt: String(r.excerpt ?? ""),
    coverUrl: typeof r.cover_path === "string" && r.cover_path ? storageUrl("covers", r.cover_path) : null,
    fragments: [], // Discover's pieces; the reading page doesn't show them
    pdfUrl: `${file}?v=${updated}`, // new link after every update, like the client's
    documentId: typeof r.document_id === "string" ? r.document_id : null,
  };
}

// One paper by its slug; null when there's no such paper.
export async function getPaper(slug: string): Promise<PaperPage | null> {
  "use cache";
  cacheLife("minutes");
  if (!SLUG.test(slug)) return null;
  const rows = await rest<Row[]>(`publications?select=${COLUMNS}&slug=eq.${slug}&limit=1`);
  return rows[0] ? toPaper(rows[0]) : null;
}

// Every paper's link and when it last changed, newest first (for the sitemap).
export async function listPaperLinks(): Promise<{ slug: string; updatedAt: number; authorId: string }[]> {
  "use cache";
  cacheLife("hours");
  const rows = await rest<{ slug: string; updated_at: string; author_id: string }[]>(`publications?select=slug,updated_at,author_id&order=published_at.desc&limit=5000`);
  return rows.map((r) => ({ slug: r.slug, updatedAt: Date.parse(r.updated_at), authorId: r.author_id }));
}

// Someone's public name, bio and how much they've shared; null when there's no one by that id.
export async function getAuthor(id: string): Promise<{ name: string; bio: string | null; papers: number; ideas: number } | null> {
  "use cache";
  cacheLife("hours");
  if (!UUID.test(id)) return null;
  const [profiles, papers, ideas] = await Promise.all([
    rest<{ display_name: string | null; bio: string | null }[]>(`profiles?select=display_name,bio&id=eq.${id}&limit=1`),
    rest<{ author_name: string }[]>(`publications?select=author_name&author_id=eq.${id}&order=published_at.desc&limit=500`),
    rest<{ author_name: string }[]>(`ideas?select=author_name&author_id=eq.${id}&order=created_at.desc&limit=500`),
  ]);
  const name = profiles[0]?.display_name?.trim() || papers[0]?.author_name || ideas[0]?.author_name || "";
  if (!name && papers.length === 0 && ideas.length === 0) return null;
  return { name: name || "Anonymous", bio: profiles[0]?.bio?.trim() || null, papers: papers.length, ideas: ideas.length };
}
