import { arxivId } from "@/lib/arxiv/source";
import { tooMany } from "@/lib/http/guard";
import { tidyEntry, whatIs } from "@/lib/references/lookup";

// /api/cite?q=…: a DOI, an arXiv link or a title, for the \references tab. The DOI registries (Crossref, DataCite) keep
// the BibTeX of everything they number; the server asks them, so they see locus and not the person writing. Titles are also
// looked for on arXiv. It only ever asks those three, and is only sent what was typed in the box.
const say = (status: number, error: string) => Response.json({ error }, { status, headers: { "cache-control": "no-store" } });
// (an answer with one of the registries missing isn't kept)
const found = (entries: string[], whole = true) => Response.json({ entries }, { headers: { "cache-control": whole ? "public, max-age=3600, s-maxage=86400" : "no-store" } });

async function ask(url: string, again = true): Promise<Response> {
  const got = await fetch(url, { headers: { "user-agent": "reference-lookup/1.0" }, signal: AbortSignal.timeout(9_000), redirect: "error" });
  if (got.status !== 429 || !again) return got;
  await new Promise((r) => setTimeout(r, 900)); // one at a time, they ask: wait and try once more
  return ask(url, false);
}
const good = async (url: string) => {
  const got = await ask(url);
  if (!got.ok) throw new Error(String(got.status));
  return got;
};

async function byDoi(doi: string): Promise<string | null> {
  const crossref = `https://api.crossref.org/works/${encodeURIComponent(doi)}/transform/application/x-bibtex`;
  const datacite = `https://api.datacite.org/dois/application/x-bibtex/${doi.split("/").map(encodeURIComponent).join("/")}`;
  let down = false;
  for (const url of /^10\.(48550|5281|6084|17605)\//.test(doi) ? [datacite] : [crossref, datacite]) {
    const got = await ask(url).catch(() => null);
    if (got?.ok) {
      const entry = tidyEntry(await got.text());
      if (entry) return entry;
    } else if (!got || got.status === 429 || got.status >= 500) down = true;
  }
  if (down) throw new Error("down");
  return null;
}

// A search's own answer has all an entry needs, so nothing is asked for twice.
type Hit = { title: string; entry: string | null };
const clean = (s: unknown) => String(s ?? "").replace(/[{}]/g, "").replace(/\s+/g, " ").trim();
const make = (type: string, fields: Record<string, unknown>): Hit => ({
  title: clean(fields.title),
  entry: tidyEntry(`@${type}{x, ${Object.entries(fields).filter(([, v]) => clean(v)).map(([k, v]) => `${k} = {${clean(v)}}`).join(", ")}}`),
});

type Work = { DOI: string; type: string; title?: string[]; author?: { given?: string; family?: string; name?: string }[]; issued?: { "date-parts"?: (number | null)[][] }; "container-title"?: string[]; volume?: string; issue?: string; page?: string; publisher?: string };
const TYPES: Record<string, string> = { "journal-article": "article", book: "book", monograph: "book", "book-chapter": "incollection", "proceedings-article": "inproceedings" };
async function crossref(title: string): Promise<Hit[]> {
  const url = `https://api.crossref.org/works?rows=6&select=DOI,type,title,author,issued,container-title,volume,issue,page,publisher&query.title=${encodeURIComponent(title)}`;
  const { message } = (await (await good(url)).json()) as { message: { items: Work[] } };
  return message.items.map((w) => {
    const type = TYPES[w.type] ?? "misc";
    const inside = w["container-title"]?.[0];
    return make(type, {
      title: w.title?.[0],
      author: w.author?.map((a) => a.name ?? `${a.family}, ${a.given ?? ""}`.replace(/, $/, "")).join(" and "),
      [type === "article" ? "journal" : "booktitle"]: inside,
      volume: w.volume,
      number: w.issue,
      pages: w.page,
      publisher: type === "article" ? "" : w.publisher,
      year: w.issued?.["date-parts"]?.[0]?.[0],
      doi: w.DOI,
    });
  });
}
const xml = (s = "") => s.replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
async function arxiv(words: string): Promise<Hit[]> {
  const feed = await (await good(`https://export.arxiv.org/api/query?max_results=4&sortBy=relevance&search_query=${encodeURIComponent(`ti:"${words}"`)}`)).text();
  return feed.split("<entry>").slice(1).map((e) => {
    const one = (tag: string) => xml(new RegExp(`<${tag}[^>]*>([^]*?)</${tag}>`).exec(e)?.[1]);
    const id = arxivId(one("id"))?.replace(/v\d+$/, "");
    const names = [...e.matchAll(/<name>([^<]*)<\/name>/g)].map((m) => xml(m[1]));
    return make("misc", { title: one("title"), author: names.join(" and "), year: one("published").slice(0, 4), doi: id && `10.48550/arXiv.${id}` });
  });
}

const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
async function byTitle(title: string): Promise<{ entries: string[]; whole: boolean }> {
  const words = plain(title);
  if (!words) return { entries: [], whole: true };
  const [a, b] = await Promise.all([crossref(title).catch(() => null), arxiv(words).catch(() => null)]);
  if (!a && !b) throw new Error("down");
  // the very title first, then the closest: how many of its words are the ones typed
  const typed = new Set(words.split(" "));
  const score = (t: string) => {
    const its = plain(t).split(" ");
    const hits = new Set(its.filter((w) => typed.has(w))).size;
    return plain(t) === words ? 2 : (2 * hits) / (its.length + typed.size);
  };
  const all = [...(b ?? []), ...(a ?? [])].filter((h) => h.entry && score(h.title) > 0.4).sort((x, y) => score(y.title) - score(x.title));
  const key = (entry: string) => entry.slice(0, entry.indexOf(","));
  const entries = all.map((h) => h.entry!).filter((e, i, list) => list.findIndex((o) => key(o) === key(e)) === i);
  return { entries: entries.slice(0, 4), whole: a !== null && b !== null };
}

export async function GET(request: Request) {
  const asked = whatIs((new URL(request.url).searchParams.get("q") ?? "").slice(0, 500));
  if (tooMany(request, "cite", 40)) return say(429, "that's a lot of lookups at once. wait a minute, then try again.");
  try {
    if (asked.kind === "doi") {
      const entry = await byDoi(asked.doi);
      return entry ? found([entry]) : say(404, "no source has that doi. check it, or type the title.");
    }
    if (asked.kind === "title") {
      const { entries, whole } = await byTitle(asked.title);
      return entries.length ? found(entries, whole) : say(404, "nothing found with that title. try its doi, or paste its bibtex.");
    }
  } catch {
    return say(502, "the lookup didn't answer. try again in a moment, or paste its bibtex.");
  }
  return say(400, "that isn't a doi, an arxiv link or a title.");
}
