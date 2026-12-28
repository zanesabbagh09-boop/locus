import { getPaper } from "@/lib/publications/server";
import { serveFile } from "@/lib/publications/file";

// A paper's PDF by its name: /p/<slug>.pdf is rewritten here (proxy.ts).
// Google Scholar wants the PDF beside the page that describes it.
export async function GET(request: Request, { params }: RouteContext<"/pdf/[slug]">) {
  const paper = await getPaper((await params).slug).catch(() => null);
  if (!paper) return new Response("No paper here.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  const [path, v] = paper.pdfUrl.replace("/file/", "").split("?v="); // (it changes with every update, so this is always the latest)
  return serveFile(request, path, { v, name: `${paper.slug}.pdf` });
}
