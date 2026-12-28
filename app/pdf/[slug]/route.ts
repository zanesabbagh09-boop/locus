import { getPaper } from "@/lib/publications/server";

// A paper's PDF, served from locus.pub itself: /p/<slug>.pdf is rewritten here (proxy.ts).
// Google Scholar wants the PDF beside the page that describes it, not on another host (our storage).
const BIG = 4_000_000; // bytes

export async function GET(_request: Request, { params }: RouteContext<"/pdf/[slug]">) {
  const { slug } = await params;
  const paper = await getPaper(slug).catch(() => null);
  if (!paper) return new Response("No paper here.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  const file = await fetch(paper.pdfUrl, { signal: AbortSignal.timeout(20_000) }).catch(() => null); // the link changes with every update, so this is always the latest version
  if (!file?.ok || !file.body) return new Response("The PDF couldn't be loaded.", { status: 502, headers: { "content-type": "text/plain; charset=utf-8" } });
  // Vercel caps a function's whole response at 4.5 MB unless it's streamed. This one streams (no length set), but a
  // very big file goes straight to storage instead, to be safe. (Scholar skips files over 5 MB anyway.)
  if (Number(file.headers.get("content-length") ?? 0) > BIG) {
    void file.body.cancel().catch(() => {});
    return Response.redirect(paper.pdfUrl, 302);
  }
  return new Response(file.body, {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename="${paper.slug}.pdf"`,
      "cache-control": "public, max-age=300, s-maxage=900",
    },
  });
}
