// What's shown over the world at \locus: nothing, until it's asked for. \show has a box for each, h turns them all on or
// off, and this browser remembers.
export type Shown = { labels: boolean; links: boolean; stats: boolean; arrangements: boolean };
export type ShownKey = keyof Shown;
export const SHOWN_KEYS: ShownKey[] = ["labels", "links", "stats", "arrangements"];
export const NOTHING: Shown = { labels: false, links: false, stats: false, arrangements: false };
const KEY = "locus-show";

// (only ever these four, each true or false, whatever was kept)
export function shownFrom(kept: string | null): Shown {
  try {
    const was = JSON.parse(kept ?? "null") as Partial<Record<ShownKey, unknown>> | null;
    return Object.fromEntries(SHOWN_KEYS.map((k) => [k, was?.[k] === true])) as Shown;
  } catch {
    return NOTHING;
  }
}
export const allOrNone = (now: Shown): Shown => {
  const any = SHOWN_KEYS.some((k) => now[k]);
  return Object.fromEntries(SHOWN_KEYS.map((k) => [k, !any])) as Shown;
};
export function readShown(): Shown {
  try {
    return shownFrom(localStorage.getItem(KEY));
  } catch {
    return NOTHING;
  }
}
export function keepShown(now: Shown) {
  try {
    localStorage.setItem(KEY, JSON.stringify(now));
  } catch {
    // no storage: it's as it was next time
  }
}
