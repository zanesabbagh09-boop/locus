import { ARXIV_MAX_DOWNLOAD, arxivId, oneTexFile } from "@/lib/arxiv/source";

// /api/arxiv?id=2301.01234: that paper's LaTeX source from arXiv, as one .tex file, for the library's
// "from arXiv" import. The browser can't ask arXiv for it itself (arXiv doesn't allow other sites to), so the
// server does. It only ever fetches arxiv.org, and only for something shaped like an arXiv number.
const say = (status: number, error: string) => Response.json({ error }, { status, headers: { "cache-control": "no-store" } });

export async function GET(request: Request) {
  const id = arxivId(new URL(request.url).searchParams.get("id") ?? "");
  if (!id) return say(400, "That isn't an arXiv link or number. They look like arxiv.org/abs/2301.01234.");
  let got: Response;
  try {
    got = await fetch(`https://arxiv.org/e-print/${id}`, { headers: { "user-agent": "locus.pub (imports a paper's source for its author)" }, signal: AbortSignal.timeout(25_000), redirect: "follow" });
  } catch {
    return say(502, "arXiv didn't answer. Try again in a moment.");
  }
  if (got.status === 404 || got.status === 400) return say(404, `arXiv has no paper numbered ${id}.`);
  if (got.status === 403) return say(404, "arXiv doesn't give out the source of this paper (its author chose that).");
  if (!got.ok) return say(502, "arXiv couldn't send this paper's source just now. Try again in a moment.");
  if (Number(got.headers.get("content-length") ?? 0) > ARXIV_MAX_DOWNLOAD) return say(413, "This paper's source is too big to import (over 30 MB).");
  const bytes = new Uint8Array(await got.arrayBuffer());
  if (bytes.length > ARXIV_MAX_DOWNLOAD) return say(413, "This paper's source is too big to import (over 30 MB).");
  try {
    const { tex, name } = oneTexFile(bytes, id);
    return Response.json({ id, name, tex }, { headers: { "cache-control": "private, max-age=600" } });
  } catch (e) {
    return say(422, e instanceof Error ? e.message : "This paper's source couldn't be read.");
  }
}
