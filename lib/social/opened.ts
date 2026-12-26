// When you last opened each paper or idea, so \later can grey the ones you've read since saving them. Kept in this
// browser only: nothing is sent anywhere.
import { useSyncExternalStore } from "react";
import { postKey, type PostKind } from "@/lib/social/endorse";

const KEY = "locus-opened";
const MOST = 3000;
type Opened = Record<string, number>; // "paper:<id>" → ms since 1970

let kept: Opened | null = null;
const listeners = new Set<() => void>();
const NONE: Opened = {};

function opened(): Opened {
  if (kept) return kept;
  try {
    const said: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    kept = said && typeof said === "object" && !Array.isArray(said) ? (said as Opened) : {};
  } catch {
    kept = {};
  }
  return kept;
}
function write(next: Opened) {
  kept = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(Object.entries(next).sort((a, b) => b[1] - a[1]).slice(0, MOST))));
  } catch {
    // no storage: it's remembered until you leave
  }
  listeners.forEach((tell) => tell());
}
export const markOpened = (kind: PostKind, id: string) => write({ ...opened(), [postKey(kind, id)]: Date.now() });
export function forgetOpened(kind: PostKind, id: string) {
  const next = { ...opened() };
  delete next[postKey(kind, id)];
  write(next);
}

function subscribe(tell: () => void) {
  const other = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    kept = null; // opened in another tab
    tell();
  };
  listeners.add(tell);
  window.addEventListener("storage", other);
  return () => {
    listeners.delete(tell);
    window.removeEventListener("storage", other);
  };
}
export const useOpened = () => useSyncExternalStore(subscribe, opened, () => NONE);
