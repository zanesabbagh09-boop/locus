// The papers you've opened: a reading list fills in their dots. Kept in this browser only (nothing is sent anywhere),
// newest last. (It used to keep people, journals, lists and problems too: those are dropped.)
const KEY = "locus-seen";
const MOST = 6000;

export function seenSet(): Set<string> {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return new Set(Array.isArray(kept) ? kept.filter((k): k is string => typeof k === "string" && k.startsWith("paper:")) : []);
  } catch {
    return new Set();
  }
}
// Remember having opened this one ("paper:<id>").
export function markSeen(id: string) {
  try {
    const seen = seenSet();
    if (seen.has(id)) return;
    seen.add(id);
    localStorage.setItem(KEY, JSON.stringify([...seen].slice(-MOST)));
  } catch {
    // no storage: nothing is remembered
  }
}
