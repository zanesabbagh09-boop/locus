// What you've explored, for the map's fog: the papers you've opened, the profiles and journals you've been to,
// the problems you've looked at. Kept in this browser only (nothing is sent anywhere), newest last.
const KEY = "locus-seen";
const MOST = 6000;

export function seenSet(): Set<string> {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return new Set(Array.isArray(kept) ? kept.filter((k): k is string => typeof k === "string") : []);
  } catch {
    return new Set();
  }
}
// Remember having been to these ("paper:<id>", "person:<id>", "journal:<id>", "problem:<no>", "idea:<id>", "list:<id>").
export function markSeen(...ids: (string | null | undefined)[]) {
  try {
    const seen = seenSet();
    let grew = false;
    for (const id of ids) {
      if (!id || seen.has(id)) continue;
      seen.add(id);
      grew = true;
    }
    if (!grew) return;
    localStorage.setItem(KEY, JSON.stringify([...seen].slice(-MOST)));
    window.dispatchEvent(new Event("locus-seen"));
  } catch {
    // no storage: nothing is remembered
  }
}
