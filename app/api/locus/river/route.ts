import { readRiver, type River } from "@/lib/locus/river";

// /api/locus/river: the river's reading (lib/locus/river.ts), a few words per paper. Read on the server at most once a
// minute and kept at the edge too, like /api/locus. ?fresh=1 skips the copy kept here.
const KEEP = 60 * 1000;
let kept: { at: number; river: Promise<River> } | null = null;

function read(fresh: boolean): Promise<River> {
  if (!fresh && kept && Date.now() - kept.at < KEEP) return kept.river;
  const river = readRiver();
  kept = { at: Date.now(), river };
  river.catch(() => {
    if (kept?.river === river) kept = null; // (a failed read isn't kept)
  });
  return river;
}

export async function GET(request: Request) {
  const fresh = new URL(request.url).searchParams.get("fresh") === "1";
  try {
    const river = await read(fresh);
    return Response.json(river, {
      headers: { "cache-control": fresh ? "no-store" : "public, max-age=0, s-maxage=60, stale-while-revalidate=600" },
    });
  } catch {
    return Response.json({ error: "the river couldn't be read just now" }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
