import { openingOf } from "@/lib/tex/opening";
import { countWords } from "@/lib/tex/words";

// /api/opening/<paper id>: a published paper's abstract, whole (or the start of its words), and how many words it has. Read
// from its LaTeX with the public key, as /api/excerpt is; nothing is written.
const BASE = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(_request: Request, { params }: RouteContext<"/api/opening/[id]">) {
  const { id } = await params;
  const none = (status: number) => Response.json({ error: "no opening" }, { status, headers: { "cache-control": status === 404 ? "public, max-age=60" : "no-store" } });
  if (!UUID.test(id)) return none(404);
  try {
    const res = await fetch(`${BASE}/rest/v1/publications?select=source,abstract&id=eq.${id}&limit=1`, { headers: { apikey: KEY }, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return none(503);
    const [row] = (await res.json()) as { source: string | null; abstract: string | null }[];
    if (!row) return none(404);
    const source = row.source ?? "";
    return Response.json({ text: openingOf(source, row.abstract ?? "").slice(0, 3000), words: countWords(source) }, { headers: { "cache-control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400" } });
  } catch {
    return none(503);
  }
}
