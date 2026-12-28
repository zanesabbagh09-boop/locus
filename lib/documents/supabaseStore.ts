import { createClient } from "@/lib/supabase/client";
import { deleteAllImages } from "@/lib/images/store";
import { DEFAULT_DESIGN } from "./defaults";
import type { DocumentStore, TheoremDocument } from "./types";
import { EMPTY_GRAPHS, type DocumentGraphs } from "@/lib/graphs/types";

// How a document looks as a database row (snake_case names, timestamps as text).
type DocumentRow = {
  id: string;
  source: string;
  metadata: TheoremDocument["metadata"];
  design: TheoremDocument["design"];
  graphs: DocumentGraphs | null;
  created_at: string;
  updated_at: string;
};

const COLUMNS = "id, source, metadata, design, graphs, created_at, updated_at";

const EMPTY = { title: "", author: "", abstract: "", field: "" };

// Database row → the TheoremDocument shape the rest of the app uses.
function toDocument(row: DocumentRow): TheoremDocument {
  return {
    id: row.id,
    source: row.source,
    metadata: { ...EMPTY, ...(row.metadata as Partial<TheoremDocument["metadata"]>) }, // (a draft missing one of them still opens)
    design: { ...DEFAULT_DESIGN, ...row.design },
    graphs: row.graphs ?? EMPTY_GRAPHS,
    createdAt: Date.parse(row.created_at),
    updatedAt: Date.parse(row.updated_at),
  };
}

// And back.
export const toRow = (doc: TheoremDocument) => ({
  id: doc.id,
  source: doc.source,
  metadata: doc.metadata,
  design: doc.design,
  graphs: doc.graphs ?? EMPTY_GRAPHS,
  created_at: new Date(doc.createdAt).toISOString(),
  updated_at: new Date(doc.updatedAt).toISOString(),
});

// Documents saved in the signed-in user's Supabase account.
// We never filter by user here: the database's security rules (RLS)
// only ever return or change the signed-in user's own rows.
export const supabaseStore: DocumentStore = {
  async list() {
    const { data, error } = await createClient()
      .from("documents")
      .select(COLUMNS)
      .order("updated_at", { ascending: false });
    if (error) throw error;
    return (data as DocumentRow[]).map(toDocument);
  },

  async get(id) {
    const { data, error } = await createClient()
      .from("documents")
      .select(COLUMNS)
      .eq("id", id)
      .maybeSingle(); // one row, or null if not found (no error)
    if (error) throw error;
    return data ? toDocument(data as DocumentRow) : undefined;
  },

  async save(doc) {
    // "upsert" = insert if new, update if it already exists (matched by id).
    // owner_id is filled in by the database from whoever is signed in.
    const { error } = await createClient()
      .from("documents")
      .upsert(toRow(doc));
    if (error) throw error;
  },

  async remove(id) {
    const { error } = await createClient().from("documents").delete().eq("id", id);
    if (!error) await deleteAllImages(id).catch(() => {}); // its uploaded images go too (best effort: the paper is already gone)
    if (error) throw error;
  },
};