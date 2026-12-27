import type { DesignSettings, DocumentMetadata } from "@/lib/design/buildCompileInput";
import type { DocumentGraphs } from "@/lib/graphs/types";

// Where a paper came from when it wasn't written here (an arXiv import): its number, its license, and the license's
// address. Shown on the published paper, which links the original. (Kept on the draft, copied when it's published.)
export type PaperOrigin = { arxiv: string; license: string; licenseUrl: string | null };

// One document in the user's library.
// Named TheoremDocument (not "Document") because browsers already have a built-in type called Document.
export type TheoremDocument = {
  id: string; // unique, random, e.g. "3f2c9a…"
  createdAt: number; // milliseconds since 1970 (how JavaScript stores dates)
  updatedAt: number;
  source: string; // the LaTeX
  metadata: DocumentMetadata & { field: string; fields?: string[]; references?: string; origin?: PaperOrigin; kind?: "coursework" }; // title, author, abstract + field (e.g. Mathematics; fields: all of them, when it is in several) + the references, as BibTeX (+ where it came from, if imported) (+ "coursework" when made from a coursework template; papers otherwise)
  design: DesignSettings; // every Design panel setting
  graphs?: DocumentGraphs; // graphs from the GRAPHS tab (missing on older documents)
};

// The "contract" for saving documents. The app only talks to this,
// so switching from browser storage to a real server database later is one file.
export interface DocumentStore {
  list(): Promise<TheoremDocument[]>; // all documents, most recently edited first
  get(id: string): Promise<TheoremDocument | undefined>; // undefined = no such document
  save(doc: TheoremDocument): Promise<void>; // creates it, or overwrites the old version
  remove(id: string): Promise<void>;
}