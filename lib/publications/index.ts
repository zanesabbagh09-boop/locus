import { createClient } from "@/lib/supabase/client";
import type { GraphSpec } from "@/lib/graphs/types";
import { sanitizeGraph } from "@/lib/graphs/sanitize";
import type { DesignSettings } from "@/lib/design/buildCompileInput";
import type { TheoremDocument } from "@/lib/documents";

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
  publishedAt: number; // ms since 1970
  updatedAt: number;
  pdfUrl: string; // public link to the PDF (with a ?v= cache-buster)
  sections: string[]; // section titles, one dot each in the Discover point cloud
  featuredGraph: GraphSpec | null; // the author’s ★ graph, drawn next to the PDF preview
  excerpt: string; // the start of the paper's own words, for cards when there's no abstract
  coverUrl: string | null; // optional cover image
};

// Everything, for the reading page and the editor.
export type Publication = PublicationSummary & {
  authorId: string;
  documentId: string | null;
  source: string;
  design: DesignSettings;
  pdfPath: string;
  coverPath: string | null;
};

const SUMMARY_COLUMNS = "id, slug, author_id, author_name, title, abstract, field, published_at, updated_at, pdf_path, sections, featured_graph, excerpt, cover_path";
const FULL_COLUMNS = `${SUMMARY_COLUMNS}, document_id, source, design`; // author_id is already in the summary

// The database row shape (snake_case), loosely typed.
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
    publishedAt: Date.parse(row.published_at),
    updatedAt: Date.parse(row.updated_at),
    sections: row.sections ?? [],
    featuredGraph: sanitizeGraph(row.featured_graph),
    excerpt: row.excerpt ?? "",
    coverUrl: row.cover_path ? createClient().storage.from("covers").getPublicUrl(row.cover_path).data.publicUrl : null,
    // new link after every update → no stale PDFs
    pdfUrl: `${createClient().storage.from("publications").getPublicUrl(row.pdf_path).data.publicUrl}?v=${Date.parse(row.updated_at)}`,
  };
}

function toPublication(row: Row): Publication {
  const summary = toSummary(row);
  return {
    ...summary,
    authorId: row.author_id,
    documentId: row.document_id,
    source: row.source,
    design: row.design,
    pdfPath: row.pdf_path,
    coverPath: row.cover_path ?? null,
  };
}

// "\\section{Intro} … \\subsection*{Proof}" → ["Intro", "Proof"] (max 60).
export function extractSections(source: string): string[] {
  return [...source.matchAll(/\\(?:sub)?section\*?\{([^}]*)\}/g)]
    .map((m) => m[1].trim())
    .filter(Boolean)
    .slice(0, 60);
}

// The first ~240 characters of the paper's own words (LaTeX stripped, inline $math$ kept).
export function excerptFrom(source: string): string {
  const body = source.split("\\begin{document}")[1] ?? source;
  const text = body
    .replace(/(^|[^\\])%.*$/gm, "$1") // comments
    .replace(/\\begin\{(figure|table|tikzpicture|axis|equation|align|gather|circuitikz)\*?\}[\s\S]*?\\end\{\1\*?\}/g, " ") // pictures, display math
    .replace(/\\\[[\s\S]*?\\\]/g, " ")
    .replace(/\\(?:sub)*section\*?\{[^}]*\}/g, " ") // headings
    .replace(/\\(?:textbf|textit|emph|underline|text)\{([^}]*)\}/g, "$1") // keep styled words
    .replace(/\\[a-zA-Z]+\*?(\[[^\]]*\])?(\{[^}]*\})?/g, " ") // drop every other command
    .replace(/[{}~]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= 240) return text;
  let cut = text.slice(0, 240);
  if (cut.split("$").length % 2 === 0) cut = cut.slice(0, cut.lastIndexOf("$")); // don't cut inside $math$
  return cut.trim() + "…";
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
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) throw new Error("Sign in first.");
  const blob = await shrinkImage(file, 1600);
  const path = `${userData.user.id}/${publication.id}-${crypto.randomUUID().slice(0, 8)}.jpg`;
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

export async function removeCover(publication: Publication): Promise<void> {
  if (!publication.coverPath) return;
  const supabase = createClient();
  const { error } = await supabase.from("publications").update({ cover_path: null }).eq("id", publication.id);
  if (error) throw error;
  await supabase.storage.from("covers").remove([publication.coverPath]);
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

export async function listPublications(field?: string): Promise<PublicationSummary[]> {
  let query = createClient()
    .from("publications")
    .select(SUMMARY_COLUMNS)
    .order("published_at", { ascending: false })
    .limit(50);
  if (field) query = query.eq("field", field);

  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map(toSummary);
}

export async function getPublicationBySlug(slug: string): Promise<Publication | undefined> {
  const { data, error } = await createClient()
    .from("publications")
    .select(FULL_COLUMNS)
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw error;
  return data ? toPublication(data) : undefined;
}

export async function getPublicationForDocument(documentId: string): Promise<Publication | undefined> {
  const { data, error } = await createClient()
    .from("publications")
    .select(FULL_COLUMNS)
    .eq("document_id", documentId)
    .maybeSingle();
  if (error) throw error;
  return data ? toPublication(data) : undefined;
}

// ---------- Writing ----------

// First publish, or update an existing publication of the same draft.
export async function publishDocument(doc: TheoremDocument, pdf: Blob): Promise<Publication> {
  const supabase = createClient();
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) throw new Error("Sign in to publish.");

  const title = doc.metadata.title.trim();
  if (!title) throw new Error("Add a title before publishing.");
  if (!doc.metadata.field) throw new Error("Choose a field before publishing.");

  const existing = await getPublicationForDocument(doc.id);
  const id = existing?.id ?? crypto.randomUUID();
  const slug = existing?.slug ?? makeSlug(title); // the link never changes on update
  const pdfPath = `${user.id}/${id}.pdf`; // inside the author's own folder (storage rules require it)
  const now = new Date().toISOString();

  // 1) Upload the PDF (replaces the old file on update).
  const { error: uploadError } = await supabase.storage
    .from("publications")
    .upload(pdfPath, pdf, { upsert: true, contentType: "application/pdf" });
  if (uploadError) throw uploadError;

  // 2) Save the public record (frozen copy of the draft).
  const { data, error } = await supabase
    .from("publications")
    .upsert({
      id,
      slug,
      author_name: doc.metadata.author.trim() || "Anonymous",
      document_id: doc.id,
      title,
      abstract: doc.metadata.abstract.trim(),
      field: doc.metadata.field,
      source: doc.source,
      design: doc.design,
      sections: extractSections(doc.source),
      excerpt: excerptFrom(doc.source),
      featured_graph: doc.graphs?.list.find((g) => g.id === doc.graphs?.featuredId) ?? null,
      pdf_path: pdfPath,
      published_at: existing ? new Date(existing.publishedAt).toISOString() : now,
      updated_at: now,
    })
    .select(FULL_COLUMNS)
    .single();
  if (error) throw error;

  return toPublication(data);
}

export async function unpublish(publication: Publication): Promise<void> {
  const supabase = createClient();
  const { error: fileError } = await supabase.storage.from("publications").remove([publication.pdfPath]);
  if (fileError) throw fileError;
  if (publication.coverPath) await supabase.storage.from("covers").remove([publication.coverPath]);
  const { error } = await supabase.from("publications").delete().eq("id", publication.id);
  if (error) throw error;
}
// Which of my drafts are published? One query for the whole library: documentId → slug.
export async function getPublishedSlugsByDocument(): Promise<Map<string, string>> {
  const supabase = createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return new Map();
  const { data, error } = await supabase
    .from("publications")
    .select("document_id, slug")
    .eq("author_id", userData.user.id)
    .not("document_id", "is", null);
  if (error) throw error;
  return new Map((data ?? []).map((row) => [row.document_id as string, row.slug as string]));
}
