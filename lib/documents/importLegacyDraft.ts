import { DEFAULT_DESIGN, DEFAULT_METADATA } from "./defaults";
import type { DesignSettings } from "@/lib/design/buildCompileInput";
import type { DocumentStore } from "./types";

const IMPORTED_MARKER = "theorem-legacy-draft-imported";

// If two calls happen at once (React runs effects twice in development), both share this one run.
let running: Promise<void> | null = null;

// Before the library existed, the editor kept ONE draft in localStorage.
// The first time the library opens, import it as a normal document.
// The old localStorage keys are left in place: nothing is deleted.
export function importLegacyDraft(store: DocumentStore): Promise<void> {
  running ??= doImport(store);
  return running;
}

async function doImport(store: DocumentStore): Promise<void> {
  if (localStorage.getItem(IMPORTED_MARKER)) return; // already done once

  const source = localStorage.getItem("theorem-article-draft");
  if (source === null) {
    localStorage.setItem(IMPORTED_MARKER, "nothing-to-import");
    return;
  }

  let saved: Record<string, unknown> = {};
  try {
    saved = JSON.parse(localStorage.getItem("theorem-article-metadata") ?? "{}");
  } catch {
    // unreadable settings: fall back to defaults below
  }

  // Start from the defaults, then copy over every setting the old draft had.
  const design: DesignSettings = { ...DEFAULT_DESIGN };
  for (const key of Object.keys(design) as (keyof DesignSettings)[]) {
    if (saved[key] !== undefined) (design as Record<string, unknown>)[key] = saved[key];
  }

  const now = Date.now();
  await store.save({
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
    source,
    metadata: {
      title: typeof saved.title === "string" ? saved.title : DEFAULT_METADATA.title,
      author: typeof saved.author === "string" ? saved.author : DEFAULT_METADATA.author,
      abstract: typeof saved.abstract === "string" ? saved.abstract : "",
      classification: typeof saved.classification === "string" ? saved.classification : "",
    },
    design,
  });

  localStorage.setItem(IMPORTED_MARKER, String(now)); // only marked AFTER a successful save
}