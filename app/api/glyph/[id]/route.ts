import { glyphOf, pdfPages } from "@/lib/dots/glyph";

// /api/glyph/<paper id>: a published paper's glyph (lib/dots/glyph.ts), worked out from its LaTeX on the server so a
// feed never has to download the source: which marks each section holds, and how many pages its PDF has. Read with
// the public key (published papers are public); nothing is written. A caller adds ?v=<when the paper last changed>,
// so the answer can be kept for a day and a new version asks again.
const BASE = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BIG = 12_000_000; // bytes: a PDF larger than this isn't read for its page count

export async function GET(_request: Request, { params }: RouteContext<"/api/glyph/[id]">) {
  const { id } = await params;
  const none = (status: number) => Response.json({ error: "no glyph" }, { status, headers: { "cache-control": status === 404 ? "public, max-age=60" : "no-store" } });
  if (!UUID.test(id)) return none(404);
  try {
    const res = await fetch(`${BASE}/rest/v1/publications?select=source,pdf_path&id=eq.${id}&limit=1`, { headers: { apikey: KEY }, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return none(503);
    const [row] = (await res.json()) as { source: string | null; pdf_path: string | null }[];
    if (!row) return none(404);
    let pages: number | null = null;
    if (row.pdf_path) {
      const file = await fetch(encodeURI(`${BASE}/storage/v1/object/public/publications/${row.pdf_path.replace(/^\/+/, "")}`), { signal: AbortSignal.timeout(10_000) }).catch(() => null);
      if (file?.ok && Number(file.headers.get("content-length") ?? 0) < BIG) pages = await pdfPages(new Uint8Array(await file.arrayBuffer())).catch(() => null);
      else void file?.body?.cancel().catch(() => {}); // (not waited for: on an answer that failed it never finishes)
    }
    return Response.json(glyphOf(row.source ?? "", pages), { headers: { "cache-control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400" } });
  } catch {
    return none(503);
  }
}
