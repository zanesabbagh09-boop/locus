"use client";

import { useSyncExternalStore } from "react";

// Which optional tabs show in the editor. Chemistry and physics are off until you turn them on in \settings.
// Kept in this browser (so it works without an account), and every open tab updates the moment it changes.
export type EditorPrefs = { chemistry: boolean; physics: boolean };

const KEY = "locus-editor";
const CHANGED = "locus:editor-prefs";
const DEFAULTS: EditorPrefs = { chemistry: false, physics: false };

// The same object back until the stored value changes (useSyncExternalStore needs that).
let cache: { raw: string | null; value: EditorPrefs } = { raw: null, value: DEFAULTS };
function read(): EditorPrefs {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return DEFAULTS; // storage blocked (private mode): just use the defaults
  }
  if (raw === cache.raw) return cache.value;
  let value = DEFAULTS;
  try {
    const p = raw ? JSON.parse(raw) : null;
    if (p && typeof p === "object") value = { chemistry: p.chemistry === true, physics: p.physics === true };
  } catch {}
  cache = { raw, value };
  return value;
}

function subscribe(onChange: () => void) {
  const handler = (e: Event) => {
    if (!(e instanceof StorageEvent) || e.key === KEY) onChange();
  };
  window.addEventListener("storage", handler); // other tabs
  window.addEventListener(CHANGED, handler); // this tab
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(CHANGED, handler);
  };
}

export function useEditorPrefs(): EditorPrefs {
  return useSyncExternalStore(subscribe, read, () => DEFAULTS);
}

export function setEditorPrefs(change: Partial<EditorPrefs>) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...read(), ...change }));
  } catch {}
  window.dispatchEvent(new Event(CHANGED));
}
