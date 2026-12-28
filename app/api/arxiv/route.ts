import { ARXIV_MAX_DOWNLOAD, arxivId, oneTexFile } from "@/lib/arxiv/source";
import { bytesOf, tooMany } from "@/lib/http/guard";
import { arxivLicenseUrl, judgeLicense, refusal } from "@/lib/arxiv/license";

// /api/arxiv?id=2301.01234: that paper's LaTeX source from arXiv, as one .tex file, for the library's
// "from arXiv" import. The browser can't ask arXiv for it itself (arXiv doesn't allow other sites to), so the
// server does. It only ever fetches arxiv.org, and only for something shaped like an arXiv number.
// Only papers whose license lets anyone share and adapt them come in (lib/arxiv/license.ts); the license goes back
// with the source, so the draft (and the paper, once published) can show it and link the original.
const say = (status: number, error: string) => Response.json({ error }, { status, headers: { "cache-control": "no-store" } });

export async function GET(request: Request) {
  const id = arxivId(new URL(request.url).searchParams.get("id") ?? "");
  if (!id) return say(400, "That isn't an arXiv link or number. They look like arxiv.org/abs/2301.01234.");
  if (tooMany(request, "arxiv", 10)) return say(429, "That's a lot of imports at once. Wait a minute, then try again.");
  let license;
  try {
    license = judgeLicense(await arxivLicenseUrl(id));
  } catch (e) {
    if (e instanceof Error && e.message === "no such paper") return say(404, `arXiv has no paper numbered ${id}.`);
    return say(502, "Couldn't check this paper's license with arXiv just now, so it wasn't imported. Try again in a moment.");
  }
  if (!license.allowed) return say(403, refusal(license));
  let got: Response;
  try {
    got = await fetch(`https://arxiv.org/e-print/${id}`, { headers: { "user-agent": "locus.pub (imports a paper's source for its author)" }, signal: AbortSignal.timeout(25_000), redirect: "follow" });
  } catch {
    return say(502, "arXiv didn't answer. Try again in a moment.");
  }
  if (got.status === 404 || got.status === 400) return say(404, `arXiv has no paper numbered ${id}.`);
  if (got.status === 403) return say(404, "arXiv doesn't give out the source of this paper (its author chose that).");
  if (!got.ok) return say(502, "arXiv couldn't send this paper's source just now. Try again in a moment.");
  const bytes = await bytesOf(got, ARXIV_MAX_DOWNLOAD).catch(() => undefined);
  if (bytes === undefined) return say(502, "arXiv stopped answering partway. Try again in a moment.");
  if (bytes === null) return say(413, "This paper's source is too big to import (over 30 MB).");
  try {
    const { tex, name } = oneTexFile(bytes, id);
    return Response.json({ id, name, tex, license: { name: license.name, url: license.url } }, { headers: { "cache-control": "private, max-age=600" } });
  } catch (e) {
    return say(422, e instanceof Error ? e.message : "This paper's source couldn't be read.");
  }
}
