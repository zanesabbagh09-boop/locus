import { createClient } from "@/lib/supabase/server";

// A paper's files (its PDF, its earlier versions, its line map) are in a private bucket and come through the site: /file/<path>
// (app/file) and /p/<slug>.pdf (app/pdf). Before each one the database is asked whether whoever is asking can read the paper;
// storage then asks again by its own rule (supabase/migrations/20261228000100_private_pdfs.sql). No server key is involved.
const BASE = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const ID = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
const PATH = new RegExp(`^(${ID})/(${ID})(?:\\.v\\d{1,6})?\\.(pdf|sync\\.json)$`);

const as = (token: string) => ({ apikey: KEY, ...(token === KEY ? {} : { authorization: `Bearer ${token}` }) });

// The file as storage answers it, or null when it isn't one of a paper's. `v`: when the paper last changed, so storage's
// own cache never answers with the version before.
export async function fromStorage(path: string, { token = KEY, v = "", range = "", wait = 20_000 } = {}): Promise<Response | null> {
  if (!PATH.test(path)) return null;
  const stamp = /^\d{1,16}$/.test(v) ? `?v=${v}` : "";
  return fetch(`${BASE}/storage/v1/object/authenticated/publications/${path}${stamp}`, {
    headers: { ...as(token), authorization: `Bearer ${token}`, "accept-encoding": "identity", ...(range ? { range } : {}) },
    cache: "no-store",
    signal: AbortSignal.timeout(wait),
  }).catch(() => null);
}

async function canRead(path: string, token: string): Promise<boolean> {
  const [, writer, paper] = PATH.exec(path) ?? [];
  if (!paper) return false;
  const res = await fetch(`${BASE}/rest/v1/publications?select=id&id=eq.${paper}&author_id=eq.${writer}&limit=1`, { headers: as(token), cache: "no-store", signal: AbortSignal.timeout(10_000) }).catch(() => null);
  return !!res?.ok && ((await res.json()) as unknown[]).length === 1;
}

const plain = (status: number, words: string) => new Response(words, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });

// `saveAs`: the name to download it under (without one it opens in the browser, named `name`).
export async function serveFile(request: Request, path: string, { v = "", name = "", saveAs = "" } = {}): Promise<Response> {
  if (!PATH.test(path)) return plain(404, "No paper here.");
  // As a stranger first; if a stranger can't, as whoever is signed in (your own paper, unpublished).
  let token = KEY;
  let open = await canRead(path, KEY);
  const everyone = open;
  if (!open) {
    const mine = (await (await createClient()).auth.getSession()).data.session?.access_token;
    if (mine) open = await canRead(path, (token = mine));
  }
  if (!open) return plain(404, "No paper here.");

  const asked = request.headers.get("range") ?? "";
  const file = await fromStorage(path, { token, v, range: /^bytes=\d*-\d*$/.test(asked) ? asked : "" });
  if (!file?.ok || !file.body) {
    void file?.body?.cancel().catch(() => {});
    return plain(502, "The PDF couldn't be loaded.");
  }
  const headers = new Headers({
    "content-type": path.endsWith(".pdf") ? "application/pdf" : "application/json", // (never what the file says it is)
    // Kept by the reader's own browser for a few minutes, and by nobody in between: a paper taken down is down.
    "cache-control": everyone ? "private, max-age=300" : "no-store",
    "accept-ranges": "bytes",
  });
  const called = saveAs || name;
  if (/^[a-z0-9-]{1,120}\.pdf$/.test(called)) headers.set("content-disposition", `${saveAs ? "attachment" : "inline"}; filename="${called}"`);
  // Its size, except on a big one sent whole: Vercel caps an answer at 4.5 MB unless it's streamed, with no size set.
  const part = file.status === 206 ? (file.headers.get("content-range") ?? "") : "";
  const size = file.headers.get("content-length");
  if (size && (part || Number(size) < 4_000_000)) headers.set("content-length", size);
  if (part) headers.set("content-range", part);
  return new Response(file.body, { status: file.status, headers });
}
