import { serveFile } from "@/lib/publications/file";

// /file/<writer>/<paper>.pdf (or .v2.pdf, or .sync.json): a paper's file, for whoever can read the paper.
// ?v= when it last changed · ?download=<name>.pdf to save it instead of opening it.
export async function GET(request: Request, { params }: RouteContext<"/file/[...path]">) {
  const asked = new URL(request.url).searchParams;
  return serveFile(request, (await params).path.join("/"), { v: asked.get("v") ?? "", saveAs: asked.get("download") ?? "" });
}
