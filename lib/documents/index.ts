import { indexedDbStore } from "./indexedDbStore";
import { DEFAULT_DESIGN, DEFAULT_METADATA, STARTER_SOURCE } from "./defaults";
import type { DocumentStore, TheoremDocument } from "./types";

// ===== THE SWITCH =====
// Browser storage for now; a real server database (with accounts) in Phase 6.
export const documentStore: DocumentStore = indexedDbStore;

// A brand-new document, not saved yet: call documentStore.save(doc) to keep it.
export function newDocument(): TheoremDocument {
  const now = Date.now();
  return {
    id: crypto.randomUUID(), // built-in browser function for a random unique id
    createdAt: now,
    updatedAt: now,
    source: STARTER_SOURCE,
    metadata: { ...DEFAULT_METADATA },
    design: { ...DEFAULT_DESIGN },
  };
}

export type { DocumentStore, TheoremDocument } from "./types";
export { DEFAULT_DESIGN, DEFAULT_METADATA, STARTER_SOURCE } from "./defaults";