import type { DesignSettings } from "@/lib/design/buildCompileInput";
import { createClient } from "@/lib/supabase/client";
import { indexedDbStore } from "./indexedDbStore";
import { supabaseStore } from "./supabaseStore";
import { DEFAULT_DESIGN, DEFAULT_METADATA, STARTER_SOURCE } from "./defaults";
import type { DocumentStore, TheoremDocument } from "./types";

// ===== THE SWITCH =====
// Signed in  → documents live in your Supabase account (any device).
// Signed out → documents live in this browser (IndexedDB).
async function currentStore(): Promise<DocumentStore> {
  const { data } = await createClient().auth.getSession(); // local check, no network call
  return data.session ? supabaseStore : indexedDbStore;
}

// Every page keeps using documentStore exactly as before; each call picks the right store.
export const documentStore: DocumentStore = {
  list: async () => (await currentStore()).list(),
  get: async (id) => (await currentStore()).get(id),
  save: async (doc) => (await currentStore()).save(doc),
  remove: async (id) => (await currentStore()).remove(id),
};

// A brand-new document, not saved yet: call documentStore.save(doc) to keep it. `author`: the account's name,
// when someone is signed in (else the starter's placeholder, which publishing asks them to replace).
// `start`: the writer's defaults from \settings (a design to start from, a field), when they have them.
export function newDocument(author?: string, start: { design?: Partial<DesignSettings>; field?: string } = {}): TheoremDocument {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
    source: STARTER_SOURCE,
    metadata: { ...DEFAULT_METADATA, ...(author?.trim() ? { author: author.trim() } : {}), ...(start.field ? { field: start.field } : {}) },
    design: { ...DEFAULT_DESIGN, ...(start.design ?? {}) },
  };
}

export { indexedDbStore, supabaseStore };
export type { DocumentStore, TheoremDocument } from "./types";
export { DEFAULT_DESIGN, DEFAULT_METADATA, STARTER_SOURCE } from "./defaults";