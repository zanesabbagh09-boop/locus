// Drafts are yours alone: `npm run test:privacy` (LOCUS_URL=http://localhost:3000 by default; a running `next start`).
//
// A writer has one published paper, one idea and one draft. The draft has a word in its title, its tags and its text that
// is nowhere else. Their own \write shows it; the test then looks for that word everywhere anyone else could see it: their
// profile, Discover (signed out too, with a draft waiting in that very browser), and the pictures a link shows.
//
// It can sign in, so it's also where the old addresses of the \locus page are followed (lib/supabase/proxy.ts): to your
// profile, or to Discover signed out.
//
// The database is made up and runs here, on the address CI builds the site with. It keeps no secrets: whoever asks for
// drafts gets them, so what is shown below is what the site itself chose to ask for and show. (That the real one hands a
// draft to nobody but its owner is what `npm run test:db` checks.) No real database is ever reached. To run it by hand:
//
//   export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=ci-placeholder
//   npx next build && npx next start -p 3100 &   LOCUS_URL=http://localhost:3100 npm run test:privacy
//
// Against a site built with any other address every test is skipped (in CI that is a failure).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { chromium } from "playwright";

const BASE = (process.env.LOCUS_URL ?? "http://localhost:3000").replace(/\/$/, "");
const CHANNEL = process.env.PW_CHANNEL ?? (process.env.CI ? undefined : "chrome");
const PORT = 54321;

// --- who, and what they wrote -------------------------------------------------------------------------------------
// (new names every run: the site keeps what it has read for a while, and is to be seen reading it)
const ME = crypto.randomUUID();
const day = (n) => new Date(Date.UTC(2026, 5, n)).toISOString();
const SECRET = "zugzwang";
const OF_IT = /zugzwang|galax|44444444-4444/i; // the draft's own word, what it's about, its address
const PAPER = {
  id: crypto.randomUUID(), slug: `privacy-test-${ME.slice(0, 8)}`, author_id: ME, author_name: "Test Writer", document_id: null,
  title: "Reliability of short scales in psychometrics", abstract: "How reliable are short psychometric scales?", field: "Psychology",
  source: "\\section{Introduction} Psychometrics asks how reliable a short scale is, item by item. ".repeat(20), excerpt: "Psychometrics asks how reliable a short scale is.",
  published_at: day(1), updated_at: day(1), unpublished_at: null, pdf_path: "none.pdf", cover_path: null, sections: ["Introduction"], featured_graph: null, fragments: [], photos: [], design: {},
};
const IDEA = { id: crypto.randomUUID(), author_id: ME, author_name: "Test Writer", field: "Psychology", body: "does reliability survive fewer items?", created_at: day(2), builds_on: PAPER.id };
const DRAFT = {
  id: "44444444-4444-4444-8444-444444444444", owner_id: ME, design: {}, graphs: null, created_at: day(3), updated_at: day(3),
  source: `\\section{The ${SECRET}} In astronomy a ${SECRET} is what galaxies and their redshift do. `.repeat(20),
  metadata: { title: `The ${SECRET} of galaxies`, author: "Test Writer", abstract: `A ${SECRET}.`, keywords: SECRET, field: "Physics" },
};
const USER = { id: ME, aud: "authenticated", role: "authenticated", email: "writer@example.test", app_metadata: {}, user_metadata: {}, factors: [], created_at: day(1) };
const TABLES = { publications: [PAPER], ideas: [IDEA], documents: [DRAFT], profiles: [{ id: ME, display_name: "Test Writer", avatar_path: null, bio: null }] };

// --- a database that tells everyone everything --------------------------------------------------------------------
const asked = []; // { table, by: "browser" | "server" }
const database = http.createServer((req, res) => {
  const url = new URL(req.url, "http://database");
  const open = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "*" };
  const send = (status, body, more) => res.writeHead(status, { "content-type": "application/json", ...open, ...more }).end(req.method === "HEAD" ? undefined : JSON.stringify(body));
  if (req.method === "OPTIONS") return res.writeHead(204, open).end();
  if (url.pathname === "/auth/v1/user") return /\./.test(req.headers.authorization ?? "") ? send(200, USER) : send(401, {});
  if (url.pathname === "/auth/v1/token") return send(400, { code: "refresh_token_not_found", message: "Invalid Refresh Token" });
  if (url.pathname.startsWith("/auth/")) return send(200, { keys: [] });
  const table = url.pathname.replace("/rest/v1/", "");
  asked.push({ table, by: req.headers.origin ? "browser" : "server" });
  let rows = TABLES[table] ?? [];
  for (const [column, rule] of url.searchParams) {
    const [, op, value] = /^(eq|in|is)\.(.*)$/s.exec(rule) ?? [];
    if (op === "eq") rows = rows.filter((r) => String(r[column]) === value);
    if (op === "in") rows = rows.filter((r) => value.includes(String(r[column])));
    if (op === "is") rows = rows.filter((r) => (r[column] ?? null) === null);
  }
  const range = { "content-range": `${rows.length ? `0-${rows.length - 1}` : "*"}/${rows.length}` };
  if (!(req.headers.accept ?? "").includes("vnd.pgrst.object")) return send(200, rows, range);
  return rows.length === 1 ? send(200, rows[0], range) : send(406, { code: "PGRST116", message: "0 rows", details: "", hint: null });
});
const askedForDrafts = (by, from = 0) => asked.slice(from).filter((a) => a.table === "documents" && (!by || a.by === by)).length;

// --- the browser --------------------------------------------------------------------------------------------------
const part = (o) => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");
function signedIn(lasts = 36_000) {
  const ends = Math.floor(Date.now() / 1000) + lasts;
  const access_token = `${part({ alg: "HS256", typ: "JWT" })}.${part({ sub: ME, aud: USER.aud, role: USER.role, email: USER.email, aal: "aal1", exp: ends })}.${part("made up")}`;
  return { name: "sb-127-auth-token", value: `base64-${part({ access_token, refresh_token: "made-up", token_type: "bearer", expires_in: 36_000, expires_at: ends, user: USER })}`, url: BASE };
}
let browser;
let why = "";
before(async () => {
  why = await new Promise((done) => database.once("error", (e) => done(`port ${PORT} is taken (${e.code})`)).listen(PORT, "127.0.0.1", () => done("")));
  if (!why) why = await fetch(`${BASE}/about`, { signal: AbortSignal.timeout(90_000) }).then((r) => (r.ok ? "" : `${BASE} answered ${r.status}`), () => `no server at ${BASE} (set LOCUS_URL)`);
  if (!why) {
    // (no real GPU in CI: Chromium's own software one)
    browser = await chromium.launch({ channel: CHANNEL, headless: true, args: process.env.CI ? ["--enable-unsafe-swiftshader"] : [] });
    const { close } = await visit(`/u/${ME}`); // (signed out: a read of one person's public papers, whichever database it goes to)
    await close();
    if (!asked.some((a) => a.table === "publications")) why = `${BASE} isn't built against http://127.0.0.1:${PORT}`;
  }
  if (why && process.env.CI) throw new Error(why);
  if (why) console.log(`# ${why}: every test is skipped`);
});
after(async () => {
  await browser?.close();
  database.closeAllConnections();
  database.close();
});
const it = (name, fn) => test(name, { timeout: 120_000 }, (t) => (why ? t.skip(why) : fn(t)));

// Opens a page and waits until what it's about is there (their paper, or the words given). at: the address it ended on;
// there: whether it's on the page; all(): the whole page, words and addresses alike; under(): the same without the site's
// own bar; sent: the page as the server sent it.
async function visit(path, { signed = false, waiting = false, until = PAPER.title } = {}) {
  const context = await browser.newContext({ viewport: { width: 1200, height: 800 }, reducedMotion: "reduce", acceptDownloads: true });
  if (signed) await context.addCookies([signedIn()]);
  const page = await context.newPage();
  if (waiting) {
    // a draft in this browser's own library, as someone signed out has them (lib/documents/indexedDbStore.ts)
    await page.goto(`${BASE}/terms`);
    await page.evaluate((doc) => new Promise((done, failed) => {
      const opening = indexedDB.open("theorem");
      opening.onupgradeneeded = () => opening.result.createObjectStore("documents");
      opening.onerror = () => failed(opening.error);
      opening.onsuccess = () => {
        const put = opening.result.transaction("documents", "readwrite").objectStore("documents").put(doc, doc.id);
        put.onsuccess = () => (opening.result.close(), done());
        put.onerror = () => failed(put.error);
      };
    }), { ...DRAFT, createdAt: Date.parse(DRAFT.created_at), updatedAt: Date.parse(DRAFT.updated_at) });
  }
  const from = asked.length;
  const res = await page.goto(BASE + path, { waitUntil: "load", timeout: 90_000 });
  const about = page.locator("main").getByText(until).first();
  await about.waitFor({ state: "attached", timeout: 45_000 }).catch(() => {}); // (if it never is, the test says so)
  const read = (bar) =>
    page.evaluate((bar) => {
      const copy = document.documentElement.cloneNode(true);
      if (!bar) copy.querySelectorAll("header.locus-bar").forEach((e) => e.remove());
      return copy.outerHTML;
    }, bar);
  return { from, at: page.url().replace(BASE, ""), there: (await about.count()) > 0, sent: await res.text(), all: () => read(true), under: () => read(false), close: () => context.close() };
}

// Says where it is, not the whole page it's in.
function none(text, of, where) {
  const found = of.exec(text);
  assert.ok(!found, found ? `${where}: …${text.slice(Math.max(0, found.index - 90), found.index + 60)}…` : "");
}

// --- the tests ----------------------------------------------------------------------------------------------------
it("your own \\write has your draft", async () => {
  const { there, close } = await visit("/library", { signed: true, until: DRAFT.metadata.title });
  try {
    assert.ok(there);
  } finally {
    await close();
  }
});

const PROFILE = `/u/${ME}`;
for (const [name, path, options, lands] of [
  ["your profile, as everyone sees it", PROFILE, {}, PROFILE],
  ["your profile, signed in as you", PROFILE, { signed: true }, PROFILE],
  ["Discover, signed in as you, at /", "/", { signed: true }, "/"],
  ["Discover, signed in as you", "/discover", { signed: true }, "/discover"],
  ["Discover, signed out, with a draft waiting in this browser", "/discover", { waiting: true }, "/discover"],
  ["/locus, signed in: your profile", "/locus", { signed: true }, PROFILE],
  ["/locus with an old query, signed in: your profile", `/locus?who=${crypto.randomUUID()}&at=paper:${PAPER.id}`, { signed: true }, PROFILE],
  ["/garden, signed in: your profile", "/garden", { signed: true }, PROFILE],
  ["/locus, signed out, with a draft waiting in this browser: Discover", "/locus", { waiting: true }, "/discover"],
  ["/locus with an old query, signed out: Discover", `/locus?who=${ME}&at=paper:${PAPER.id}`, {}, "/discover"],
  ["/garden, signed out: Discover", "/garden?view=garden", {}, "/discover"],
]) {
  it(`${name}; the paper, and no trace of the draft`, async () => {
    const { all, under, there, at, sent, from, close } = await visit(path, options);
    try {
      assert.equal(at, lands, "where it opened");
      assert.ok(there, "the paper is there");
      none(sent, OF_IT, "sent by the server");
      // (where the draft is within reach, signed in or in this browser, the site's own bar has it in its \write menu, for
      // you alone: there, it's what's under the bar that's asked about)
      none(await (options.signed || options.waiting ? under() : all()), OF_IT, "written on the page");
      if (!options.signed) assert.equal(askedForDrafts("browser", from), 0, "drafts were asked for");
    } finally {
      await close();
    }
  });
}

// / is two pages at one address: which one is the server's to say, from the session.
it("/: Discover when signed in; what locus is when the session has run out, or can't be read", async () => {
  const cookie = ({ name, value }) => ({ cookie: `${name}=${value}` });
  const good = signedIn();
  const front = async (headers, path = "/") => {
    const res = await fetch(BASE + path, { headers, redirect: "manual", signal: AbortSignal.timeout(30_000) });
    const html = await res.text();
    return { status: res.status, is: html.includes("a place to publish your ideas.") ? "about" : html.includes("calm-home") ? "discover" : "neither", kept: res.headers.get("cache-control") ?? "" };
  };
  for (const [name, headers, is] of [
    ["signed in", cookie(good), "discover"],
    ["nobody", {}, "about"],
    ["signed in again", cookie(good), "discover"], // (neither answer was kept for the other)
    ["run out", cookie(signedIn(-3600)), "about"],
    ["cut short", cookie({ ...good, value: good.value.slice(0, 60) }), "about"],
    ["not a session", cookie({ ...good, value: "base64-!!!" }), "about"],
    ["nonsense", cookie({ ...good, value: "%7Bnope" }), "about"],
    ["empty", cookie({ ...good, value: "" }), "about"],
  ]) {
    const got = await front(headers);
    assert.equal(got.status, 200, name);
    assert.equal(got.is, is, name);
    assert.match(got.kept, /private/, name);
  }
  assert.equal((await front(cookie(good), "/about")).is, "about");
});

it("signed in, the logo opens Discover from another page without a reload, and / opened in a browser is Discover", async () => {
  const context = await browser.newContext({ viewport: { width: 1200, height: 800 }, reducedMotion: "reduce" });
  await context.addCookies([signedIn()]);
  const page = await context.newPage();
  try {
    await page.goto(`${BASE}/terms`);
    await page.evaluate(() => (window.same = true));
    await page.getByRole("link", { name: "locus: home" }).first().click();
    await page.locator("main.calm-home:visible").getByText(PAPER.title).first().waitFor({ timeout: 30_000 });
    assert.equal(page.url(), `${BASE}/`);
    assert.equal(await page.evaluate(() => window.same), true);
    assert.equal(await page.getByText("a place to publish your ideas.").count(), 0);
  } finally {
    await context.close();
  }
});

it("the pictures a link shows are made without asking for a draft", async () => {
  const from = asked.length;
  for (const path of ["/opengraph-image", `/p/${PAPER.slug}/opengraph-image`, `/p/${PAPER.slug}/card/1/opengraph-image`]) {
    const res = await fetch(BASE + path, { signal: AbortSignal.timeout(60_000) });
    assert.equal(res.status, 200, path);
    assert.match(res.headers.get("content-type") ?? "", /^image\/png/, path);
  }
  assert.ok(asked.slice(from).some((a) => a.table === "publications" && a.by === "server"), "the paper's was made from the paper");
  assert.equal(askedForDrafts(null, from), 0);
});

it("search finds the paper by a word deep in it, and has never heard of the draft", async () => {
  const from = asked.length;
  const look = async (q) => (await fetch(`${BASE}/api/search?q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(60_000) })).json();
  const paper = await look("item by item");
  assert.ok(paper.hits.some((h) => h.id === PAPER.id), "the paper is found by its text");
  for (const q of [SECRET, DRAFT.metadata.title, "redshift", DRAFT.id]) {
    const found = await look(q);
    none(JSON.stringify(found.hits), OF_IT, `searching for ${q}`);
    assert.equal(found.hits.some((h) => h.id === DRAFT.id), false);
  }
  assert.equal(askedForDrafts(null, from), 0);
});

it("the server never asked for a draft, whatever page it was making", () => {
  assert.ok(asked.some((a) => a.by === "server"), "it did ask for something");
  assert.equal(askedForDrafts("server"), 0);
  assert.ok(askedForDrafts("browser") > 0, "your own browser did, for your own \\write");
});
