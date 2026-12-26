"use client";

import { useSyncExternalStore } from "react";
import { fullDate, when, whenFull } from "@/lib/date";

// When a paper or an idea came out, everywhere one is listed: "2h ago", "dec 12", "dec 12, 2025", in the reader's own
// time, with the full date and time on hover. The server doesn't know what time it is for whoever's reading, so its
// page has the whole date and this browser puts its own in.
const MINUTE = 60_000;
const watching = new Set<() => void>();
let timer = 0;
const watch = (tell: () => void) => {
  if (watching.size === 0) timer = window.setInterval(() => watching.forEach((f) => f()), MINUTE / 2); // (one clock for the page)
  watching.add(tell);
  return () => {
    watching.delete(tell);
    if (watching.size === 0) window.clearInterval(timer);
  };
};
const minute = () => Math.floor(Date.now() / MINUTE);

// The time to the minute, kept up to date; null in the server's page.
export function useNow(): number | null {
  const at = useSyncExternalStore<number | null>(watch, minute, () => null);
  return at === null ? null : at * MINUTE;
}

export default function When({ at }: { at: number }) {
  const now = useNow();
  if (!Number.isFinite(at)) return null;
  return (
    <time dateTime={new Date(at).toISOString()} title={now === null ? undefined : whenFull(at)} className="whitespace-nowrap">
      {now === null ? fullDate(at) : when(at, now)}
    </time>
  );
}
