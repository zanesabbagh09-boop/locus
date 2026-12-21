import { readLocus, type LocusData } from "@/lib/locus/data";

// /api/locus: everything public on locus, read once on the server and handed out as one answer. The plants on
// \locus and on profiles, the family tree, the field pages and the gazette all start from it. Before, each visitor's browser read it itself, a dozen queries and up to six pages
// at a time; now a visitor makes one request, and the server reads the site at most once a minute.
// ?fresh=1 skips the copy kept here (after something has just been published), but anyone can ask for it, so a
// copy younger than FRESH is still handed out: however often it's asked, the site is read at most once in that time.
const KEEP = 60 * 1000;
const FRESH = 5 * 1000;
let kept: { at: number; data: Promise<LocusData> } | null = null;

function read(fresh: boolean): Promise<LocusData> {
  if (kept && Date.now() - kept.at < (fresh ? FRESH : KEEP)) return kept.data;
  const data = readLocus();
  kept = { at: Date.now(), data };
  data.catch(() => {
    if (kept?.data === data) kept = null; // (a failed read isn't kept)
  });
  return data;
}

export async function GET(request: Request) {
  const fresh = new URL(request.url).searchParams.get("fresh") === "1";
  try {
    const data = await read(fresh);
    return Response.json(data, {
      headers: { "cache-control": fresh ? "no-store" : "public, max-age=0, s-maxage=60, stale-while-revalidate=600" },
    });
  } catch {
    return Response.json({ error: "the site couldn't be read just now" }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
