import { fieldsOf } from "@/lib/fields";
import { forgetUnpublished, upOnly } from "./unpublished";
import { createClient } from "@/lib/supabase/client";
import { knownMissing, rememberMissing } from "@/lib/supabase/missing";
import { documentStore, type TheoremDocument } from "@/lib/documents";
import { draftFromPublished } from "@/lib/documents/library";
import { EMPTY_GRAPHS } from "@/lib/graphs/types";
import { spellOut } from "@/lib/tex/macros";

// Is a draft published, and does the live copy still match it? Both answers come from the database: the
// publications row for the draft (one query for a whole library), compared with the draft as it is stored.
//
// When a draft is published, a fingerprint of everything that goes into the paper (its LaTeX, title, author,
// abstract, field, references, design and graphs) is kept on the row (draft_print). The draft has unpublished
// changes when its own fingerprint no longer matches. Rows published before that column existed (or while the
// database doesn't have it yet: supabase/migrations/20261211000600_draft_print.sql) are compared field by field
// with the frozen copy the row keeps: title, author, abstract, field, LaTeX and design. (Graphs and references
// aren't kept on those rows, so a change to only those shows once the paper has been updated once.)

// JSON with its keys in order (and undefined left out), so the same content always reads the same.
function stable(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map((v) => (v === undefined ? "null" : stable(v))).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stable(v)}`).join(",")}}`;
}

// A 53-bit string hash (cyrb53), twice with different seeds: 106 bits, as 27 hex characters.
function hash(text: string, seed: number) {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, "0");
}

// The design as it is saved: the graph ink is only written down when it isn't the default.
function savedDesign(design: TheoremDocument["design"]) {
  const { graphInk, ...rest } = design as typeof design & { fields?: unknown; hook?: unknown };
  delete rest.hook; // (chosen as it's published, and kept there)
  delete rest.fields; // (a published copy keeps its fields there: they're compared on their own)
  return graphInk === "field" ? { ...rest, graphInk } : rest;
}

// What goes into the published paper, and nothing else (not when it was edited, not where the draft lives).
export function draftPrint(doc: Pick<TheoremDocument, "source" | "metadata" | "design" | "graphs">): string {
  const m = doc.metadata;
  const text = stable({
    source: doc.source,
    title: m.title.trim(),
    author: m.author.trim(),
    abstract: m.abstract.trim(),
    field: m.field,
    fields: fieldsOf(m).length > 1 ? fieldsOf(m) : undefined, // (only when there are several: older prints stay as they were)
    references: m.references?.trim() || undefined,
    design: savedDesign(doc.design),
    graphs: doc.graphs ?? EMPTY_GRAPHS,
  });
  return `v1:${hash(text, 1)}${hash(text, 2)}`;
}

// A draft's publication, as much as the library and the editor need of it.
export type LiveCopy = {
  id: string;
  slug: string;
  documentId: string; // the draft it came from (its own id if none was recorded: see rebuildFromPublished)
  linked: boolean; // the publication records its draft
  publishedAt: number; // first published (ms)
  updatedAt: number; // last updated
  print: string | null; // the draft's fingerprint when it was last published (null: published before it was kept)
  // the frozen copy, to compare against when there's no fingerprint
  title: string;
  authorName: string;
  abstract: string;
  field: string;
  source: string;
  design: unknown;
};

type LiveRow = {
  id: string;
  slug: string;
  document_id: string | null;
  published_at: string;
  updated_at: string;
  draft_print?: string | null;
  title: string;
  author_name: string;
  abstract: string | null;
  field: string;
  source: string;
  design: unknown;
};

const BASE = "id, slug, document_id, published_at, updated_at, title, author_name, abstract, field, source, design";
const COLUMN = "publications.draft_print";
// The database says the column isn't there (until the migration has been run).
export const noPrintColumn = (error: { code?: string; message?: string } | null) => !!error && /draft_print/.test(error.message ?? "");
export const printColumnKnownMissing = () => knownMissing(COLUMN);
export const rememberNoPrintColumn = () => rememberMissing(COLUMN);

function toLive(row: LiveRow): LiveCopy {
  return {
    id: row.id,
    slug: row.slug,
    documentId: row.document_id ?? row.id,
    linked: !!row.document_id,
    publishedAt: Date.parse(row.published_at),
    updatedAt: Date.parse(row.updated_at),
    print: row.draft_print ?? null,
    title: row.title,
    authorName: row.author_name,
    abstract: row.abstract ?? "",
    field: row.field,
    source: row.source,
    design: row.design,
  };
}

// The signed-in writer's publications, every one (one query): a paper whose draft wasn't recorded is still
// yours, and still listed. Signed out: none.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function ask(filter: { documentId?: string }): Promise<LiveRow[]> {
  const supabase = createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return [];
  if (filter.documentId && !UUID.test(filter.documentId)) return [];
  const run = (columns: string) => {
    let q = upOnly(supabase.from("publications").select(columns).eq("author_id", userData.user.id)); // (unpublished ones read as drafts)
    // the draft's publication, or one with no draft recorded that goes by its own id
    if (filter.documentId) q = q.or(`document_id.eq.${filter.documentId},and(document_id.is.null,id.eq.${filter.documentId})`);
    return q;
  };
  if (!printColumnKnownMissing()) {
    let { data, error } = await run(`${BASE}, draft_print`);
    if (forgetUnpublished(error)) ({ data, error } = await run(`${BASE}, draft_print`));
    if (!error) return (data ?? []) as unknown as LiveRow[];
    if (!noPrintColumn(error)) throw error;
    rememberNoPrintColumn();
  }
  let { data, error } = await run(BASE);
  if (forgetUnpublished(error)) ({ data, error } = await run(BASE));
  if (error) throw error;
  return (data ?? []) as unknown as LiveRow[];
}

// Your publications, each by the draft it came from.
export async function getLiveCopies(): Promise<Map<string, LiveCopy>> {
  return new Map((await ask({})).map((row) => [row.document_id ?? row.id, toLive(row)]));
}

// A published paper whose draft is missing: make the draft again from the published copy, save it as yours,
// and (if the paper didn't record its draft) record it. Undefined when there's no such paper of yours.
export async function rebuildFromPublished(documentId: string): Promise<TheoremDocument | undefined> {
  const live = await getLiveCopy(documentId);
  if (!live) return undefined;
  const doc = draftFromPublished(live);
  await documentStore.save(doc);
  if (!live.linked) await createClient().from("publications").update({ document_id: doc.id }).eq("id", live.id);
  return doc;
}

export async function getLiveCopy(documentId: string): Promise<LiveCopy | null> {
  const [row] = await ask({ documentId });
  return row ? toLive(row) : null;
}

// Does the draft have edits the live copy doesn't?
export function hasUnpublishedChanges(doc: Pick<TheoremDocument, "source" | "metadata" | "design" | "graphs">, live: LiveCopy): boolean {
  if (live.print) return draftPrint(doc) !== live.print;
  const m = doc.metadata;
  // (published with the paper's own macros spelled out: lib/publications/index.ts)
  const same = (mine: string, theirs: string) => mine.trim() === theirs || spellOut(mine.trim(), doc.source) === theirs;
  return (
    !same(m.title, live.title) ||
    (m.author.trim() || "Anonymous") !== live.authorName ||
    !same(m.abstract, live.abstract) ||
    fieldsOf(m).join() !== fieldsOf({ field: live.field, fields: (live.design as { fields?: unknown } | null)?.fields }).join() ||
    doc.source !== live.source ||
    stable(savedDesign(doc.design)) !== stable(savedDesign((live.design ?? {}) as TheoremDocument["design"]))
  );
}
