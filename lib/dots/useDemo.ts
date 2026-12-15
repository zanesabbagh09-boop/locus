"use client";

import { useSyncExternalStore } from "react";

// ?demo=<n>, in development only: the n asked for (0 is an answer: the empty site), else null. In production it is
// always null, and the made-up data (lib/dots/demo.ts) is only ever imported behind this, so it isn't in the build.
const never = () => () => {};
function asked(): number | null {
  if (process.env.NODE_ENV === "production") return null;
  const said = new URLSearchParams(window.location.search).get("demo");
  if (said === null || said === "") return null;
  const n = Number(said);
  return Number.isFinite(n) && n >= 0 ? Math.min(Math.round(n), 10_000_000) : null;
}

export function useDemo(): number | null {
  return useSyncExternalStore(never, asked, () => null);
}
