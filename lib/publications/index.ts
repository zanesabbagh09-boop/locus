import { readDate } from "@/lib/date";
import { safeHttpUrl } from "@/lib/safeUrl";
import { excerptFrom, needsSource } from "@/lib/tex/abstract";
import { headings } from "@/lib/tex/headings";
import { spellOut } from "@/lib/tex/macros";
import { withTrueExcerpts } from "./excerpts";
import { createClient } from "@/lib/supabase/client";
import { myPublicName } from "@/lib/profile/name";
import { sendPulse } from "@/lib/social/pulse";
import type { GraphSpec } from "@/lib/graphs/types";
import { sanitizeGraph } from "@/lib/graphs/sanitize";
import type { DesignSettings } from "@/lib/design/buildCompileInput";
import type { TheoremDocument } from "@/lib/documents";
import type { PaperOrigin } from "@/lib/documents/types";
import { sanitizeFragments, type Fragment } from "./fragments";
import { SITE_URL } from "@/lib/site";
import { knownMissing, rememberMissing } from "@/lib/supabase/missing";
import { markStale } from "@/lib/locus/stale";
import { recordVersion } from "./versions";
import { MAX_PHOTOS, PHOTO_BUCKET, captionFor, sanitizePhotos, type Photo, type StoredPhoto } from "./photos";
import { referencedImages } from "@/lib/images/figure";
import { draftPrint, noPrintColumn, printColumnKnownMissing, rememberNoPrintColumn } from "./status";
import { isPlaceholderAuthor, withAuthorNames } from "./authorName";
import { forgetUnpublished, hasUnpublished, upOnly } from "./unpublished";
import { fieldsOf } from "@/lib/fields";
import { hookText } from "@/lib/tex/opening";
import { signedInTo } from "@/lib/wrong";

export { excerptFrom };

// ---------- Shapes ----------

// What Discover needs (no LaTeX source: keeps the list fast).
export type PublicationSummary = {
  id: string;
  slug: string;
  authorName: string;
  authorId: string; // whose paper (for their photo on Discover)
  title: string;
  abstract: string;
  field: string;
  fields?: string[]; // all of them, when it's in several (fieldsOf, lib/fields.ts)
  publishedAt: number; // ms since 1970
  updatedAt: number;
  pdfUrl: string; // public link to the PDF (with a ?v= cache-buster)
  sections: string[]; // section titles, one dot each in the Discover point cloud
  featuredGraph: GraphSpec | null; // the author’s ★ graph, drawn next to the PDF preview
  hook?: string; // the line its writer chose for people to meet it with
  excerpt: string; // the start of the paper's own words, for cards when there's no abstract
  coverUrl: string | null; // optional cover image
  fragments: Fragment[]; // statements and equations taken from inside the paper, for their own tiles on Discover
  photos: Photo[]; // its uploaded images, public; at most one featured (photos.ts)
};

// Everything, for the reading page and the editor.
export type Publication = PublicationSummary & {
  authorId: string;
  documentId: string | null;
  source: string;
  design: DesignSettings;
  pdfPath: string;
  coverPath: string | null;
  storedPhotos: StoredPhoto[]; // where its photos sit in storage, and which is featured
};

const SUMMARY_COLUMNS = "id, slug, author_id, author_name, title, abstract, field, fields:design->fields, hook:design->hook, published_at, updated_at, pdf_path, sections, featured_graph, excerpt, cover_path";
const FULL_COLUMNS = `${SUMMARY_COLUMNS}, document_id, source, design`; // author_id is already in the summary

// The fragments column was added later (one line of SQL in Supabase). Until it exists, every query that
// mentions it fails, so ask once with it and, if the database doesn't know it yet, carry on without it.
let fragmentsColumn = true;
const isMissingFragments = (error: { code?: string; message?: string } | null) =>
  !!error && (error.code === "42703" || error.code === "PGRST204" || /fragments/.test(error.message ?? ""));
// The photos column came later still: the same, on its own flag. (Checked first: a missing column's error
// names it, and the fragments check above would take any missing column for its own.)
let photosColumn = true;
const isMissingPhotos = (error: { code?: string; message?: string } | null) => !!error && /photos/.test(error.message ?? "");
// The optional columns a list asks for, as far as the database is known to have them.
const optionalColumns = () => [fragmentsColumn && "fragments", photosColumn && "photos"].filter(Boolean).join(", ");
const withOptional = (columns: string) => (optionalColumns() ? `${columns}, ${optionalColumns()}` : columns);
// A query failed on a column the database doesn't have yet: stop asking for it. True if there was one to drop.
function dropMissing(error: { code?: string; message?: string } | null): boolean {
  if (photosColumn && isMissingPhotos(error)) return !(photosColumn = false);
  if (fragmentsColumn && isMissingFragments(error)) return !(fragmentsColumn = false);
  return false;
}
const photoUrl = (path: string) => createClient().storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
const storedPhotosOf = (raw: unknown): StoredPhoto[] =>
  Array.isArray(raw) ? raw.filter((r) => r && typeof r.path === "string").map((r) => ({ path: r.path, caption: String(r.caption ?? ""), featured: r.featured === true })) : [];

// The paper's fragments. The extractor (and the KaTeX it checks them with) loads only now, when publishing.
// Never let a fragment stop a paper from publishing: if reading them fails, publish without.
async function fragmentsOf(source: string): Promise<Fragment[]> {
  try {
    const { extractFragments } = await import("./extractFragments");
    return extractFragments(source);
  } catch {
    return [];
  }
}

// The database row shape (snake_case), loosely typed.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a database row, checked field by field below
type Row = Record<string, any>;

function toSummary(row: Row): PublicationSummary {
  return {
    id: row.id,
    slug: row.slug,
    authorName: row.author_name,
    authorId: row.author_id,
    title: row.title,
    abstract: row.abstract,
    field: row.field,
    ...(row.fields ? { fields: fieldsOf(row as { field: string; fields: unknown }) } : {}),
    ...(hookText(row.hook) ? { hook: hookText(row.hook) } : {}),
    publishedAt: readDate(row.published_at),
    updatedAt: readDate(row.updated_at),
    sections: Array.isArray(row.sections) ? row.sections.filter((s) => typeof s === "string") : [], // (a row says what its writer sent: words here broke every list the paper was in)
    featuredGraph: sanitizeGraph(row.featured_graph),
    excerpt: row.excerpt ?? "",
    coverUrl: row.cover_path ? createClient().storage.from("covers").getPublicUrl(row.cover_path).data.publicUrl : null,
    fragments: sanitizeFragments(row.fragments),
    photos: sanitizePhotos(row.photos, photoUrl),
    // new link after every update → no stale PDFs
    pdfUrl: `/file/${row.pdf_path}?v=${readDate(row.updated_at)}`,
  };
}

// Public names for accounts (for papers stored under the starter's placeholder author): id → name.
async function accountNames(ids: string[]): Promise<Record<string, string>> {
  const { data } = await createClient().from("profiles").select("id, display_name").in("id", ids.slice(0, 200));
  return Object.fromEntries((data ?? []).filter((r) => r.display_name).map((r) => [r.id as string, r.display_name as string]));
}
const withNames = <T extends { authorId: string; authorName: string }>(rows: T[]) => withAuthorNames(rows, accountNames);
// Rows ready to show: the account's name where the placeholder was stored, and an excerpt cut from the paper itself.
const ready = async <T extends PublicationSummary>(rows: T[]) => withTrueExcerpts(await withNames(rows));

function toPublication(row: Row): Publication {
  const summary = toSummary(row);
  return {
    ...summary,
    excerpt: needsSource(summary.abstract, summary.excerpt) && row.source ? excerptFrom(row.source) : summary.excerpt, // (the stored one may be an old, damaged cut)
    authorId: row.author_id,
    documentId: row.document_id,
    source: row.source,
    design: row.design,
    pdfPath: row.pdf_path,
    coverPath: row.cover_path ?? null,
    storedPhotos: storedPhotosOf(row.photos),
  };
}

// "\\section{Intro} … \\subsection*{Proof}" → ["Intro", "Proof"] (max 60).
export function extractSections(source: string): string[] {
  return headings(source).map((h) => h.title);
}

// Shrink an image in the browser (max width, JPEG). Re-drawing it also drops hidden data like GPS.
async function shrinkImage(file: File, maxWidth: number): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("Choose an image file.");
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxWidth / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't read that image."))), "image/jpeg", 0.85),
  );
}

// Add or replace a paper's cover. New file name each time, so no one sees a stale cached cover.
export async function setCover(publication: Publication, file: File): Promise<string> {
  const supabase = createClient();
  const user = await signedInTo("change a paper");
  const blob = await shrinkImage(file, 1600);
  const path = `${user.id}/${publication.id}-${crypto.randomUUID().slice(0, 8)}.jpg`;
  const { error: uploadError } = await supabase.storage.from("covers").upload(path, blob, { contentType: "image/jpeg" });
  if (uploadError) throw uploadError;
  const { error } = await supabase.from("publications").update({ cover_path: path }).eq("id", publication.id);
  if (error) {
    await supabase.storage.from("covers").remove([path]);
    throw error;
  }
  if (publication.coverPath) await supabase.storage.from("covers").remove([publication.coverPath]);
  return path;
}

// "Why Linear Maps Preserve Structure!\" → "why-linear-maps-preserve-structure-3f2c"
function makeSlug(title: string): string {
  const base =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-") // anything that isn't a-z or 0-9 becomes "-"
      .replace(/^-+|-+$/g, "") // no dashes at the start or end
      .slice(0, 80) || "untitled";
  const suffix = crypto.randomUUID().slice(0, 4); // keeps same-titled works apart
  return `${base}-${suffix}`;
}

// ---------- Reading ----------

export const PUBLICATIONS_PAGE = 50; // how many listPublications returns: Discover's first page

// A paper's fields after its first have no column of their own: they're kept in its design (JSON), so a paper can be in
// several with nothing to change in the database. This finds the papers in a field, whether it's their first or not.
export const inField = (field: string) => `field.eq."${field}",design->fields.cs."[\\"${field}\\"]"`;

// `before`: only papers published earlier than this (ms since 1970): the next page, going back in time.
export async function listPublications(field?: string, before?: number): Promise<PublicationSummary[]> {
  const ask = () => {
    let query = createClient()
      .from("publications")
      .select(withOptional(SUMMARY_COLUMNS))
      .order("published_at", { ascending: false })
      .limit(PUBLICATIONS_PAGE);
    if (field) query = query.or(inField(field));
    if (before) query = query.lt("published_at", new Date(before).toISOString());
    return query;
  };
  let { data, error } = await ask();
  while (dropMissing(error)) ({ data, error } = await ask()); // a column not added yet: list without it
  if (error) throw error;
  return ready(((data ?? []) as Row[]).map(toSummary));
}

// One author's papers, newest first.
// How many papers someone has published (a head request: no rows).
export async function countPublicationsBy(authorId: string): Promise<number> {
  const ask = () => upOnly(createClient().from("publications").select("id", { count: "exact", head: true }).eq("author_id", authorId));
  let { count, error } = await ask();
  if (error && hasUnpublished() && forgetUnpublished(error)) ({ count, error } = await ask());
  if (error) throw error;
  return count ?? 0;
}

export async function listPublicationsBy(authorId: string, limit = 100, includeUnpublished = false): Promise<PublicationSummary[]> {
  // (their own unpublished papers come back to the author: they're left out, as they are for everyone else,
  // except for the export, which takes everything)
  const ask = () => {
    const q = createClient().from("publications").select(withOptional(SUMMARY_COLUMNS)).eq("author_id", authorId);
    return (includeUnpublished ? q : upOnly(q)).order("published_at", { ascending: false }).limit(limit);
  };
  let { data, error } = await ask();
  while (forgetUnpublished(error) || dropMissing(error)) ({ data, error } = await ask());
  if (error) throw error;
  return ready(((data ?? []) as Row[]).map(toSummary));
}

// One field's papers, newest first, a page at a time (before: published before this moment). "Other" is
// every paper whose field isn't one of the named ones, as the field pages have always counted it.
// How many papers a field holds (a head request: no rows). "Other" is every paper in none of the named fields.
export async function countPublicationsInField(field: string, named: readonly string[]): Promise<number> {
  const ask = () => {
    const query = upOnly(createClient().from("publications").select("id", { count: "exact", head: true }));
    return query.or(field === "Other" ? `field.is.null,field.not.in.(${named.filter((f) => f !== "Other").map((f) => `"${f}"`).join(",")}),${inField(field)}` : inField(field));
  };
  let { count, error } = await ask();
  if (error && hasUnpublished() && forgetUnpublished(error)) ({ count, error } = await ask());
  if (error) throw error;
  return count ?? 0;
}

export async function listPublicationsInField(field: string, named: readonly string[], before?: number, limit = PUBLICATIONS_PAGE): Promise<PublicationSummary[]> {
  const ask = () => {
    let query = createClient().from("publications").select(withOptional(SUMMARY_COLUMNS)).order("published_at", { ascending: false }).limit(limit);
    // (no field at all counts as Other too: "not in" alone would leave those out)
    query = query.or(field === "Other" ? `field.is.null,field.not.in.(${named.filter((f) => f !== "Other").map((f) => `"${f}"`).join(",")}),${inField(field)}` : inField(field));
    if (before) query = query.lt("published_at", new Date(before).toISOString());
    return query;
  };
  let { data, error } = await ask();
  while (dropMissing(error)) ({ data, error } = await ask());
  if (error) throw error;
  return ready(((data ?? []) as Row[]).map(toSummary));
}

// Papers by slug (a paper's family: what it cites). Ones that are gone are simply missing.
export async function listPublicationsBySlugs(slugs: string[]): Promise<PublicationSummary[]> {
  const unique = [...new Set(slugs)].slice(0, 200);
  if (unique.length === 0) return [];
  const ask = () => createClient().from("publications").select(withOptional(SUMMARY_COLUMNS)).in("slug", unique);
  let { data, error } = await ask();
  while (dropMissing(error)) ({ data, error } = await ask());
  if (error) throw error;
  return ready(((data ?? []) as Row[]).map(toSummary));
}

// Papers by id, in no particular order (for the library's saved list). Ones that are gone are simply missing.
export async function getPublicationsByIds(ids: string[]): Promise<PublicationSummary[]> {
  const unique = [...new Set(ids)].slice(0, 200);
  if (unique.length === 0) return [];
  const { data, error } = await createClient().from("publications").select(SUMMARY_COLUMNS).in("id", unique);
  if (error) throw error;
  return ready(((data ?? []) as Row[]).map(toSummary));
}

// What the reading page shows: the summary, plus the draft it came from (for the author's \edit button).
// Lighter than getPublicationBySlug: no LaTeX source.
export type PaperPage = PublicationSummary & { documentId: string | null };

export async function getPaperPage(slug: string): Promise<PaperPage | undefined> {
  const { data, error } = await createClient()
    .from("publications")
    .select(`${SUMMARY_COLUMNS}, document_id`)
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw error;
  return data ? (await ready([{ ...toSummary(data), documentId: (data as Row).document_id ?? null }]))[0] : undefined;
}

// Where a paper came from, if it was imported (an arXiv number and its license), else null. Asked separately so
// a database without the origin column (supabase/migrations/…_paper_origin.sql) still shows every paper.
export async function getPaperOrigin(id: string): Promise<PaperOrigin | null> {
  if (knownMissing("publications.origin")) return null;
  const { data, error } = await createClient().from("publications").select("origin").eq("id", id).maybeSingle();
  if (error) {
    rememberMissing("publications.origin");
    return null;
  }
  const o = (data as { origin?: Partial<PaperOrigin> | null } | null)?.origin;
  return o && typeof o.arxiv === "string" && typeof o.license === "string" ? { arxiv: o.arxiv, license: o.license, licenseUrl: safeHttpUrl(typeof o.licenseUrl === "string" ? o.licenseUrl : null) } : null;
}

export async function getPublicationBySlug(slug: string): Promise<Publication | undefined> {
  const { data, error } = await createClient()
    .from("publications")
    .select(FULL_COLUMNS)
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw error;
  return data ? (await withNames([toPublication(data)]))[0] : undefined;
}

// Your paper made from this draft. (Yours only: somebody else's row could claim your draft's id.)
export async function getPublicationForDocument(documentId: string): Promise<Publication | undefined> {
  const { data: session } = await createClient().auth.getSession();
  if (!session.session) return undefined;
  const me = session.session.user.id;
  const ask = () =>
    createClient()
      .from("publications")
      .select(photosColumn ? `${FULL_COLUMNS}, photos` : FULL_COLUMNS) // its photos: which is featured, what to tidy away
      .eq("document_id", documentId)
      .eq("author_id", me)
      .order("published_at", { ascending: true })
      .limit(1)
      .maybeSingle();
  let { data, error } = await ask();
  while (photosColumn && dropMissing(error)) ({ data, error } = await ask());
  if (error) throw error;
  return data ? toPublication(data) : undefined;
}

// ---------- Writing ----------

// The license a paper goes out under: the writer's default (\settings → \writing), read when publishing. Null when
// the settings table isn't there yet. (publications.license: supabase/migrations/20261213000000_settings.sql.)
let licenseColumn = true;
async function myLicense(): Promise<string | null> {
  const { data: auth } = await createClient().auth.getUser();
  if (!auth.user) return null;
  const { data, error } = await createClient().from("user_settings").select("default_license").eq("user_id", auth.user.id).maybeSingle();
  if (error) return null;
  return (data?.default_license as string | undefined) ?? "cc-by-4.0";
}
// A paper's license, for its page. Null for papers from before licenses (or before the column exists).
export async function getPaperLicense(id: string): Promise<string | null> {
  if (!licenseColumn || knownMissing("license")) return null;
  const { data, error } = await createClient().from("publications").select("license").eq("id", id).maybeSingle();
  if (error) {
    if (/license/.test(error.message ?? "")) {
      licenseColumn = false;
      rememberMissing("license"); // (asked once in this tab, not on every paper)
    }
    return null;
  }
  return (data?.license as string | null) ?? null;
}

// First publish, or update an existing publication of the same draft.
// Where each line of a paper's source landed in its PDF: [page, points down from the top of that page], or
// null for a line that set nothing. Saved beside the PDF when a paper is published, for \replay.
// A paper's LaTeX source by itself (for the proof map).
export async function getPaperSource(slug: string): Promise<string | null> {
  const { data, error } = await createClient().from("publications").select("source").eq("slug", slug).maybeSingle();
  if (error) throw error;
  return typeof data?.source === "string" ? data.source : null;
}

// Citations between papers here. When a paper is published, every link to another locus paper in its source
// or its references (locus.pub/p/<slug>: what "copy BibTeX" writes) is saved in its cites column, so the
// cited paper can list who cites it. The column (run once in Supabase's SQL editor: supabase/migrations/20261203000000_academy.sql):
//   alter table publications add column if not exists cites text[] not null default '{}';
let citesColumn = true;
const HOSTS = [...new Set([SITE_URL.replace(/^https?:\/\//, ""), "locus.pub"])];
export function citedSlugs(source: string, references = ""): string[] {
  const found = new Set<string>();
  for (const host of HOSTS) {
    const link = new RegExp(`${host.replace(/\./g, "\\.")}/p/([a-z0-9-]{1,120})`, "g");
    for (const m of `${source}\n${references}`.matchAll(link)) found.add(m[1]);
    // …and a question it answers, or an idea it builds on: locus.pub/discover#post-<id> (locus.pub/#post-<id> in older papers) is kept as "post-<id>" (lib/ideas/sparks.ts)
    const post = new RegExp(`${host.replace(/\./g, "\\.")}(?:/discover)?/?\\\\?#(post-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})`, "g");
    for (const m of `${source}\n${references}`.matchAll(post)) found.add(m[1]);
  }
  return [...found].slice(0, 200);
}
// The papers that cite this one, newest first. None if the column isn't there yet.
export async function listCitedBy(slug: string, limit = 50): Promise<PublicationSummary[]> {
  if (!citesColumn || knownMissing("cites")) return [];
  const { data, error } = await createClient().from("publications").select(SUMMARY_COLUMNS).contains("cites", [slug]).order("published_at", { ascending: false }).limit(limit);
  if (error) {
    citesColumn = false;
    rememberMissing("cites");
    return [];
  }
  return (await ready(((data ?? []) as Row[]).map(toSummary))).filter((p) => p.slug !== slug);
}
// How many papers here cite this one: counted by the database, so it's right however many there are (the list above
// stops at 50). null when it can't be told.
export async function countCitedBy(slug: string): Promise<number | null> {
  if (!citesColumn || knownMissing("cites")) return null;
  const { count, error } = await createClient().from("publications").select("id", { count: "exact", head: true }).contains("cites", [slug]);
  return error ? null : (count ?? null);
}
// Every citation between papers here: { the citing paper's slug: the slugs it cites }.
export async function listCitations(): Promise<Record<string, string[]>> {
  if (!citesColumn || knownMissing("cites")) return {};
  const { data, error } = await createClient().from("publications").select("slug, cites").neq("cites", "{}").limit(2000);
  if (error) {
    citesColumn = false;
    rememberMissing("cites");
    return {};
  }
  return Object.fromEntries(((data ?? []) as { slug: string; cites: string[] | null }[]).map((r) => [r.slug, r.cites ?? []]));
}
// What each of these papers cites: { slug: [the slugs it cites] }.
export async function citesOf(slugs: string[]): Promise<Record<string, string[]>> {
  const unique = [...new Set(slugs)].slice(0, 200);
  if (!citesColumn || knownMissing("cites") || unique.length === 0) return {};
  const { data, error } = await createClient().from("publications").select("slug, cites").in("slug", unique);
  if (error) {
    citesColumn = false;
    rememberMissing("cites");
    return {};
  }
  return Object.fromEntries(((data ?? []) as { slug: string; cites: string[] | null }[]).map((r) => [r.slug, r.cites ?? []]));
}
// The papers that cite any of these, each with everything it cites (newest first, at most `limit`).
export async function listPublicationsCiting(slugs: string[], limit = 200): Promise<{ paper: PublicationSummary; cites: string[] }[]> {
  const unique = [...new Set(slugs)].slice(0, 200);
  if (!citesColumn || knownMissing("cites") || unique.length === 0) return [];
  const ask = () => createClient().from("publications").select(`${withOptional(SUMMARY_COLUMNS)}, cites`).overlaps("cites", unique).order("published_at", { ascending: false }).limit(limit);
  let { data, error } = await ask();
  while (dropMissing(error)) ({ data, error } = await ask());
  if (error) {
    citesColumn = false;
    rememberMissing("cites");
    return [];
  }
  const rows = (data ?? []) as Row[];
  const papers = await ready(rows.map(toSummary));
  return rows.map((row, i) => ({ paper: papers[i], cites: (row.cites as string[] | null) ?? [] }));
}
// How many papers cite each of these: { slug: count }.
export async function citationCounts(slugs: string[]): Promise<Record<string, number>> {
  if (!citesColumn || knownMissing("cites") || slugs.length === 0) return {};
  const { data, error } = await createClient().from("publications").select("slug, cites").overlaps("cites", slugs.slice(0, 200)).limit(500);
  if (error) {
    citesColumn = false;
    rememberMissing("cites");
    return {};
  }
  const counts: Record<string, number> = {};
  for (const row of (data ?? []) as { slug: string; cites: string[] | null }[]) for (const cited of new Set(row.cites ?? [])) if (slugs.includes(cited) && cited !== row.slug) counts[cited] = (counts[cited] ?? 0) + 1;
  return counts;
}

export type SyncLine = [number, number] | null;
// The map's address, from the PDF's: …/<id>.pdf?v=… → …/<id>.sync.json?v=…
export const syncUrlFor = (pdfUrl: string) => pdfUrl.replace(/\.pdf(\?|$)/, ".sync.json$1");

// `note`: one line on what changed (kept with this version: lib/publications/versions.ts).
// hook: the line people meet it with ("": none; left out: the one it has).
// featuredPhoto: the image name ("i3kd92x.jpg") the author ticked "feature this photo" for, if any.
export async function publishDocument(doc: TheoremDocument, pdf: Blob, sync?: SyncLine[] | null, note = "", featuredPhoto: string | null = null, hook?: string): Promise<Publication> {
  const supabase = createClient();
  const user = await signedInTo("publish");

  const title = doc.metadata.title.trim();
  if (!title) throw new Error("Add a title before publishing.");
  if (!doc.metadata.field) throw new Error("Choose a field before publishing.");

  const existing = await getPublicationForDocument(doc.id);
  const id = existing?.id ?? crypto.randomUUID();
  const slug = existing?.slug ?? makeSlug(title); // the link never changes on update
  const pdfPath = `${user.id}/${id}.pdf`; // inside the author's own folder (storage rules require it)
  const now = new Date().toISOString();
  const line = hookText(hook ?? existing?.hook);

  // 1) Upload the PDF (replaces the old file on update).
  const { error: uploadError } = await supabase.storage
    .from("publications")
    .upload(pdfPath, pdf, { upsert: true, contentType: "application/pdf", cacheControl: "60" });
  if (uploadError) throw uploadError;
  // …and, beside it, where each line of the source landed (for \replay). Best effort: a paper without it still replays, less exactly.
  if (sync?.some((line) => line)) {
    await supabase.storage
      .from("publications")
      .upload(`${user.id}/${id}.sync.json`, new Blob([JSON.stringify(sync)], { type: "application/json" }), { upsert: true, contentType: "application/json", cacheControl: "60" })
      .catch(() => {});
  }

  // …and its photos: the uploaded images it uses, copied where readers can see them. Best effort, one by one:
  // a photo that won't copy is left out, never the paper.
  const photos: StoredPhoto[] = [];
  if (photosColumn) {
    for (const name of referencedImages(doc.source).slice(0, MAX_PHOTOS)) {
      try {
        const { data: file, error } = await supabase.storage.from("figures").download(`${user.id}/${doc.id}/${name}`);
        if (error || !file) continue;
        const path = `${user.id}/${id}/${name}`;
        const { error: copyError } = await supabase.storage.from(PHOTO_BUCKET).upload(path, file, { upsert: true, contentType: name.endsWith(".png") ? "image/png" : "image/jpeg" });
        if (copyError) continue;
        photos.push({ path, caption: captionFor(doc.source, name), featured: name === featuredPhoto });
      } catch {
        // left out
      }
    }
  }

  // 2) Save the public record (frozen copy of the draft), with the fragments Discover shows from inside it.
  const record: Row = {
    id,
    slug,
    author_name: (isPlaceholderAuthor(doc.metadata.author) ? await myPublicName() : doc.metadata.author.trim()) || "Anonymous",
    document_id: doc.id,
    // (with the paper's own macros spelled out: nothing outside its PDF knows them)
    title: spellOut(title, doc.source),
    abstract: spellOut(doc.metadata.abstract.trim(), doc.source),
    field: doc.metadata.field,
    source: doc.source,
    design: { ...doc.design, ...(fieldsOf(doc.metadata).length > 1 ? { fields: fieldsOf(doc.metadata) } : {}), ...(line ? { hook: line } : {}) },
    sections: extractSections(doc.source),
    excerpt: excerptFrom(doc.source),
    featured_graph: doc.graphs?.list.find((g) => g.id === doc.graphs?.featuredId) ?? null,
    pdf_path: pdfPath,
    published_at: existing ? new Date(existing.publishedAt).toISOString() : now,
    updated_at: now,
    // An imported paper carries where it came from and its license, which its page must show (null otherwise).
    ...(doc.metadata.origin ? { origin: doc.metadata.origin } : {}),
  };
  const save = (row: Row) => supabase.from("publications").upsert(row).select(FULL_COLUMNS).single();
  // Two columns were added later (fragments, cites). Whichever the database doesn't have yet is left out.
  const extra: Row = {};
  if (fragmentsColumn) extra.fragments = await fragmentsOf(doc.source);
  if (citesColumn) extra.cites = citedSlugs(doc.source, doc.metadata.references ?? "").filter((cited) => cited !== slug);
  if (photosColumn) extra.photos = photos;
  // what the draft was when it went out, so the library and the editor can tell when it has moved on (status.ts)
  if (!printColumnKnownMissing()) extra.draft_print = draftPrint(doc);
  if (hasUnpublished()) extra.unpublished_at = null; // publishing again brings back a paper taken down
  if (licenseColumn) extra.license = (await myLicense()) ?? undefined;
  if (extra.license === undefined) delete extra.license;
  let { data, error } = await save({ ...record, ...extra });
  if (error && record.origin && /origin/.test(error.message ?? ""))
    throw new Error("This paper came from arXiv, and its page has to show its license: the database needs supabase/migrations/20261211000500_paper_origin.sql first.");
  for (let tries = 0; error && tries < 4; tries++) {
    // (draft_print first: a missing column's code would otherwise be taken for fragments')
    const missing = noPrintColumn(error)
      ? "draft_print"
      : forgetUnpublished(error)
        ? "unpublished_at"
        : /license/.test(error.message ?? "")
          ? "license"
          : /cites/.test(error.message ?? "")
            ? "cites"
            : isMissingPhotos(error)
              ? "photos"
              : isMissingFragments(error)
                ? "fragments"
                : null;
    if (!missing || !(missing in extra)) break;
    if (missing === "draft_print") rememberNoPrintColumn();
    else if (missing === "unpublished_at") {
      // (forgotten above)
    } else if (missing === "license") licenseColumn = false;
    else if (missing === "cites") citesColumn = false;
    else if (missing === "photos") photosColumn = false;
    else fragmentsColumn = false;
    delete extra[missing];
    ({ data, error } = await save({ ...record, ...extra }));
  }
  if (error || !data) throw error ?? new Error("Publishing failed.");
  // Photos the paper no longer uses (or all of them, if the database has no photos column yet): take their
  // public copies away.
  const kept = new Set("photos" in extra ? photos.map((photo) => photo.path) : []);
  if (!("photos" in extra) && photos.length) await supabase.storage.from(PHOTO_BUCKET).remove(photos.map((photo) => photo.path)).catch(() => {});
  const gone = (existing?.storedPhotos ?? []).map((photo) => photo.path).filter((path) => !kept.has(path));
  if (gone.length) await supabase.storage.from(PHOTO_BUCKET).remove(gone).catch(() => {});

  // 3) Keep this state as a version (its own copy of the PDF, the source, what changed).
  await recordVersion({ id, title, source: doc.source }, user.id, pdf, note, !!existing);

  sendPulse("paper", String(data.id));
  return toPublication(data);
}

export async function unpublish(publication: Publication): Promise<void> {
  const supabase = createClient();
  const { error: fileError } = await supabase.storage.from("publications").remove([publication.pdfPath]);
  if (fileError) throw fileError;
  if (publication.coverPath) await supabase.storage.from("covers").remove([publication.coverPath]);
  if (publication.storedPhotos.length) await supabase.storage.from(PHOTO_BUCKET).remove(publication.storedPhotos.map((photo) => photo.path)).catch(() => {});
  // …and what was kept beside it: its line map (for \replay) and the PDFs of its earlier versions. Best effort.
  try {
    const kept = knownMissing("publication_versions") ? { data: null } : await supabase.from("publication_versions").select("pdf_path").eq("publication_id", publication.id);
    await supabase.storage.from("publications").remove([publication.pdfPath.replace(/\.pdf$/, ".sync.json"), ...((kept.data ?? []) as { pdf_path: string }[]).map((r) => r.pdf_path)]);
  } catch {
    // the paper is still unpublished below
  }
  const { error } = await supabase.from("publications").delete().eq("id", publication.id);
  if (error) throw error;
  markStale(); // (it's gone from its field and its author's page)
}
// Which of my drafts are published? One query for the whole library: documentId → slug.
export async function getPublishedSlugsByDocument(): Promise<Map<string, string>> {
  const supabase = createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return new Map();
  const ask = () => upOnly(supabase.from("publications").select("document_id, slug").eq("author_id", userData.user.id).not("document_id", "is", null));
  let { data, error } = await ask();
  if (forgetUnpublished(error)) ({ data, error } = await ask());
  if (error) throw error;
  return new Map((data ?? []).map((row) => [row.document_id as string, row.slug as string]));
}
