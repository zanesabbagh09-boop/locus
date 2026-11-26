import { createClient } from "@/lib/supabase/client";
import type { DesignSettings } from "@/lib/design/buildCompileInput";
import type { TheoremDocument } from "@/lib/documents";

// ---------- Shapes ----------

// What Discover needs (no LaTeX source: keeps the list fast).
export type PublicationSummary = {
  id: string;
  slug: string;
  authorName: string;
  title: string;
  abstract: string;
  field: string;
  publishedAt: number; // ms since 1970
  updatedAt: number;
};

// Everything, for the reading page and the editor.
export type Publication = PublicationSummary & {
  authorId: string;
  documentId: string | null;
  source: string;
  design: DesignSettings;
  pdfPath: string;
  pdfUrl: string; // public download link (with a ?v= cache-buster)
};

const SUMMARY_COLUMNS = "id, slug, author_name, title, abstract, field, published_at, updated_at";
const FULL_COLUMNS = `${SUMMARY_COLUMNS}, author_id, document_id, source, design, pdf_path`;

// The database row shape (snake_case), loosely typed.
type Row = Record<string, any>;

function toSummary(row: Row): PublicationSummary {
  return {
    id: row.id,
    slug: row.slug,
    authorName: row.author_name,
    title: row.title,
    abstract: row.abstract,
    field: row.field,
    publishedAt: Date.parse(row.published_at),
    updatedAt: Date.parse(row.updated_at),
  };
}

function toPublication(row: Row): Publication {
  const summary = toSummary(row);
  const { data } = createClient().storage.from("publications").getPublicUrl(row.pdf_path);
  return {
    ...summary,
    authorId: row.author_id,
    documentId: row.document_id,
    source: row.source,
    design: row.design,
    pdfPath: row.pdf_path,
    pdfUrl: `${data.publicUrl}?v=${summary.updatedAt}`, // new link after every update → no stale PDFs
  };
}

// "Why Linear Maps Preserve Structure!" → "why-linear-maps-preserve-structure-3f2c"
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
