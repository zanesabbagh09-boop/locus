import { siteChanged } from "@/app/actions/site";

// When something has just been made, changed or deleted here (in this tab), what was read of the site before is
// out of date: here, it's read again the next time it's asked for (lib/locus/data.ts); and the server is told (app/actions/site.ts),
// so the readings it keeps for \locus, the field pages, the profiles and the family trees are read again too.
// (Several changes at once, like publishing, which also sends a pulse, are told once.)
let madeAt = 0;
let telling: ReturnType<typeof setTimeout> | null = null;
export const markStale = () => {
  madeAt = Date.now();
  if (typeof window === "undefined" || telling) return;
  telling = setTimeout(() => {
    telling = null;
    siteChanged().catch(() => {}); // (if it can't be told, the kept readings are an hour old at most)
  }, 250);
};
export const staleSince = () => madeAt;
