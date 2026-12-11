import { getPaperSource } from "@/lib/publications";

// A published paper's LaTeX source, as plain text: the [source] link on Discover.
// (Published papers are public; the reading page already loads this same source for its proof map.)
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const text = (body: string, status: number, extra: Record<string, string> = {}) =>
    new Response(body, { status, headers: { "content-type": "text/plain; charset=utf-8", ...extra } });
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) return text("no paper here.\n", 404);
  try {
    const source = await getPaperSource(slug);
    if (source === null) return text("no paper here.\n", 404);
    return text(source, 200, {
      "content-disposition": `inline; filename="${slug}.tex"`,
      "cache-control": "public, max-age=0, s-maxage=300, stale-while-revalidate=3600",
    });
  } catch {
    return text("the source couldn't be read just now. try again in a moment.\n", 503, { "cache-control": "no-store" });
  }
}
