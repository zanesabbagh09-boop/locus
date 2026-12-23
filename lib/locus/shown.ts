// What's shown over the rings at \locus: nothing, until it's asked for. \show has a box for each, h turns them both on
// or off, and this browser remembers.
export type Shown = { months: boolean; legend: boolean };
export type ShownKey = keyof Shown;
export const SHOWN_KEYS: ShownKey[] = ["months", "legend"];
export const NOTHING: Shown = { months: false, legend: false };
const KEY = "locus-show";

// (only ever these two, each true or false, whatever was kept)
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
