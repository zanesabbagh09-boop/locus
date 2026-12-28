import { excerptFrom } from "@/lib/tex/abstract";

// /api/excerpt/<paper id>: the start of a published paper's own words, cut from its LaTeX on the server
// (excerptFrom, lib/tex/abstract.ts), math whole. It's what a card shows for a paper with no abstract. The excerpt
// stored beside the paper isn't used for this: ones saved by an older cutter lost the braces and commands inside
// their math, and the source is the only place the math is still whole. Read with the public key (published
// papers are public); nothing is written. A caller adds ?v=<when the paper last changed>, so the answer can be
// kept for a day (a paper taken down is gone from here by then) and a new version asks again.
const BASE = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(_request: Request, { params }: RouteContext<"/api/excerpt/[id]">) {
  const { id } = await params;
  const none = (status: number) => Response.json({ error: "no excerpt" }, { status, headers: { "cache-control": status === 404 ? "public, max-age=60" : "no-store" } });
  if (!UUID.test(id)) return none(404);
  try {
    const res = await fetch(`${BASE}/rest/v1/publications?select=source&id=eq.${id}&limit=1`, { headers: { apikey: KEY }, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return none(503);
    const [row] = (await res.json()) as { source: string | null }[];
    if (!row) return none(404);
    return Response.json({ excerpt: excerptFrom(row.source ?? "") }, { headers: { "cache-control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400" } });
  } catch {
    return none(503);
  }
}
