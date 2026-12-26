"use client";

import { useSyncExternalStore } from "react";

// ?v=a or ?v=b, in development only: the two versions of the calmer Discover and paper page, to choose from.
// In production it is always null: the pages are as they were.
export type Calm = "a" | "b" | null;
const never = () => () => {};
function asked(): Calm {
  if (process.env.NODE_ENV === "production") return null;
  const v = new URLSearchParams(window.location.search).get("v");
  return v === "a" || v === "b" ? v : null;
}
export const useCalm = (): Calm => useSyncExternalStore(never, asked, () => null);
// a link that stays in the version being looked at
export const stay = (href: string, v: Calm) => (v ? `${href}${href.includes("?") ? "&" : "?"}v=${v}` : href);
