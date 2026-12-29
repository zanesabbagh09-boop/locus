// What the library lists: every document you own, and every paper you've published, even one whose draft isn't
// among your documents (deleted, saved on another device's browser, or under another account). Such a paper is
// listed from its published copy, and opening it rebuilds the draft from that copy (rebuildFromPublished in
// lib/publications/status.ts). The counts come from the same list, so they can't disagree with it.
import type { TheoremDocument } from "./types";
import { DEFAULT_DESIGN, DEFAULT_METADATA } from "./defaults";
import { fieldsOf } from "@/lib/fields";
import { EMPTY_GRAPHS } from "@/lib/graphs/types";
import type { DesignSettings } from "@/lib/design/buildCompileInput";

// The part of a publication the library needs (lib/publications/status.ts LiveCopy has it all).
export type PublishedCopy = {
  documentId: string; // the draft it came from (or, if none was recorded, the publication's own id)
  publishedAt: number;
  updatedAt: number;
  title: string;
  authorName: string;
  abstract: string;
  field: string;
  source: string;
  design: unknown;
};

export type Standing = "draft" | "published" | "changed" | "unknown";
export type LibraryEntry<C extends PublishedCopy> = {
  doc: TheoremDocument;
  live: C | undefined;
  status: Standing;
  rebuilt: boolean; // no draft: listed from the published copy
};

// A draft made from a published copy (its LaTeX, title, author, abstract, field and design; graphs and references
// weren't kept on the copy, though the graphs are still in the LaTeX).
export function draftFromPublished(copy: PublishedCopy): TheoremDocument {
  // (its other fields are kept in with its design: lib/publications/index.ts)
  const { fields, ...design } = (copy.design && typeof copy.design === "object" ? copy.design : {}) as Partial<DesignSettings> & { fields?: unknown; hook?: unknown };
  delete design.hook;
  const all = fieldsOf({ field: copy.field, fields });
  return {
    id: copy.documentId,
    createdAt: copy.publishedAt,
    updatedAt: copy.updatedAt,
    source: copy.source,
    metadata: { ...DEFAULT_METADATA, title: copy.title, author: copy.authorName === "Anonymous" ? "" : copy.authorName, abstract: copy.abstract, field: copy.field, ...(all.length > 1 ? { fields: all } : {}) },
    design: { ...DEFAULT_DESIGN, ...design },
    graphs: EMPTY_GRAPHS,
  };
}

// documents: yours. live: your publications (null: couldn't ask, so nothing can be said about publishing).
// changed: does a draft differ from its published copy.
export function libraryEntries<C extends PublishedCopy>(
  documents: TheoremDocument[],
  live: C[] | null,
  changed: (doc: TheoremDocument, copy: C) => boolean,
): LibraryEntry<C>[] {
  const byDraft = new Map((live ?? []).map((c) => [c.documentId, c]));
  const entries: LibraryEntry<C>[] = documents.map((doc) => {
    const copy = byDraft.get(doc.id);
    return { doc, live: copy, status: !live ? "unknown" : !copy ? "draft" : changed(doc, copy) ? "changed" : "published", rebuilt: false };
  });
  const drafts = new Set(documents.map((d) => d.id));
  for (const copy of live ?? []) {
    if (!drafts.has(copy.documentId)) entries.push({ doc: draftFromPublished(copy), live: copy, status: "published", rebuilt: true });
  }
  return entries.sort((a, b) => b.doc.updatedAt - a.doc.updatedAt);
}

export function libraryCounts(entries: LibraryEntry<PublishedCopy>[]) {
  return {
    documents: entries.length,
    published: entries.filter((e) => e.live).length,
    drafts: entries.filter((e) => !e.live && e.status === "draft").length,
  };
}
