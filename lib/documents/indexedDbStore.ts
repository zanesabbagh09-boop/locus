import { createStore, del, get, set, values, type UseStore } from "idb-keyval";
import type { DocumentStore, TheoremDocument } from "./types";

// IndexedDB only exists in the browser. Next.js also runs page code on the server
// to pre-render it, so we open the database lazily: only when first used,
// which is always in the browser.
let db: UseStore | null = null;

function getDb(): UseStore {
  if (!db) db = createStore("theorem", "documents"); // database "theorem", table "documents"
  return db;
}

export const indexedDbStore: DocumentStore = {
  async list() {
    const all = await values<TheoremDocument>(getDb());
    return all.sort((a, b) => b.updatedAt - a.updatedAt); // most recently edited first
  },

  get(id) {
    return get<TheoremDocument>(id, getDb());
  },

  save(doc) {
    return set(doc.id, doc, getDb()); // keyed by id, so saving again overwrites
  },

  remove(id) {
    return del(id, getDb());
  },
};