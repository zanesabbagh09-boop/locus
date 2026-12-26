import { search } from "@/lib/searchIndex";
import { PAGE, readFilters } from "@/lib/searchResults";

// /api/search?q=…: what matches, a page at a time (?skip=20). The same words as /search's address (lib/searchResults.ts).
// It reads what's published and nothing else (lib/searchIndex.ts), so the answer is the same for everyone.
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const skip = Math.min(10_000, Math.max(0, Math.floor(Number(params.get("skip")) || 0)));
  const most = Math.min(PAGE, Math.max(1, Math.floor(Number(params.get("most")) || PAGE)));
  try {
    return Response.json(await search(readFilters(params), skip, most), { headers: { "cache-control": "public, max-age=15, s-maxage=30" } });
  } catch (e) {
    console.error("search:", e instanceof Error ? e.message : e);
    return Response.json({ error: "search is unavailable" }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
