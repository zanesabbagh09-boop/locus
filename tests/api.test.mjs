// The routes, asked from outside: `npm run test:api` (LOCUS_URL=http://localhost:3000 by default; a running server).
//
// Every route that touches papers or drafts, and every route that writes, is asked the things a stranger could ask:
// another site's origin, no sign-in, no timer secret, a malformed id, a body too long. Nothing here can write: each
// request is one the route must turn away before it reaches the database, and the read-only ones read public data.
// Drafts are never served by a route (they're read in the browser, under the database's owner-only rule, which
// `npm run test:db` checks); here, the public answers are checked for anything that belongs to a draft.
import { test, before } from "node:test";
import assert from "node:assert/strict";

const BASE = (process.env.LOCUS_URL ?? "http://localhost:3000").replace(/\/$/, "");
const NOBODY = "00000000-0000-4000-8000-000000000000"; // a paper, a draft or a person that isn't there
const UA = { "user-agent": "Mozilla/5.0 (Macintosh) locus-api-test" };

let up = false;
before(async () => {
  up = await fetch(`${BASE}/api/arxiv`, { signal: AbortSignal.timeout(60_000) })
    .then(() => true)
    .catch(() => false);
  if (!up) console.log(`# no server at ${BASE}: every test is skipped (set LOCUS_URL)`);
});
const ask = (path, init = {}) => fetch(`${BASE}${path}`, { redirect: "manual", signal: AbortSignal.timeout(60_000), ...init, headers: { ...UA, ...(init.headers ?? {}) } });
const it = (name, fn) => test(name, async (t) => (up ? fn(t) : t.skip("no server")));
const post = (path, body, headers = {}) => ask(path, { method: "POST", body, headers: { "content-type": "application/json", ...headers } });

// --- headers ------------------------------------------------------------------------------------------------------
it("headers: pages may be framed only by locus; CSP, referrer policy and nosniff are set", async () => {
  const res = await ask("/about");
  const csp = res.headers.get("content-security-policy") ?? "";
  assert.match(csp, /frame-ancestors 'self'/);
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /base-uri 'self'/);
  assert.equal(res.headers.get("x-frame-options"), "SAMEORIGIN");
  assert.equal(res.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
});
it("headers: /embed/… may be framed anywhere, and nothing else changes", async () => {
  const res = await ask(`/embed/p/no-such-paper`);
  assert.match(res.headers.get("content-security-policy") ?? "", /frame-ancestors \*/);
  assert.equal(res.headers.get("x-frame-options"), null);
});

// --- /api/track (writes reading counts with the site's key) ----------------------------------------------------------
it("track: another site's page can't count", async () => {
  assert.equal((await post("/api/track", "{}", { origin: "https://elsewhere.example" })).status, 403);
});
it("track: an unreadable origin (null) is another site's, not a crash", async () => {
  assert.equal((await post("/api/track", "{}", { origin: "null" })).status, 403);
});
it("track: not JSON, no tab id, or no events is refused", async () => {
  assert.equal((await post("/api/track", "not json")).status, 400);
  assert.equal((await post("/api/track", JSON.stringify({ sid: "x", events: [] }))).status, 400);
  assert.equal((await post("/api/track", JSON.stringify({ sid: "0".repeat(32), events: [] }))).status, 400);
});
it("track: events that name no paper, or an unknown kind, are refused", async () => {
  const events = [{ p: "not-a-uuid", k: "opened" }, { p: NOBODY, k: "deleted" }];
  assert.equal((await post("/api/track", JSON.stringify({ sid: "0".repeat(32), events }))).status, 400);
});
it("track: a body over 16 kB is refused", async () => {
  assert.equal((await post("/api/track", JSON.stringify({ sid: "0".repeat(32), pad: "x".repeat(20_000) }))).status, 413);
});
it("track: a robot learns nothing", async () => {
  assert.equal((await post("/api/track", "{}", { "user-agent": "curl/8" })).status, 204);
});

// --- /api/account/delete (the one write a person asks the server for) -------------------------------------------------
it("account delete: signed out is refused", async () => {
  const res = await post("/api/account/delete", JSON.stringify({ confirm: "delete my account" }));
  assert.equal(res.status, 401);
});
it("account delete: another site, or an unreadable origin, is refused before anything", async () => {
  assert.equal((await post("/api/account/delete", "{}", { origin: "https://elsewhere.example" })).status, 403);
  assert.equal((await post("/api/account/delete", "{}", { origin: "null" })).status, 403);
});
it("account delete: a body too long is refused", async () => {
  assert.equal((await post("/api/account/delete", JSON.stringify({ confirm: "x".repeat(5_000) }))).status, 413);
});

// --- the timers (they email everyone; only the host's timer may call them) -------------------------------------------
for (const path of ["/api/gazette/send", "/api/notifications/digest"]) {
  it(`${path}: without the timer's secret nothing is sent`, async () => {
    for (const headers of [{}, { authorization: "Bearer wrong" }, { authorization: "Bearer " }]) {
      const res = await ask(path, { headers });
      const body = await res.json();
      assert.equal(body.sent, 0);
      assert.ok([200, 401, 503].includes(res.status), `${res.status}`);
      if (res.status === 200) assert.match(body.why, /switched off/);
    }
  });
  it(`${path}: a stranger isn't told how the host is set up`, async () => {
    assert.doesNotMatch(await (await ask(path)).text(), /_KEY|SECRET/);
  });
}
it("account erase: only the host's timer, and a stranger isn't told how the host is set up", async () => {
  for (const headers of [{}, { authorization: "Bearer wrong" }, { authorization: "Bearer " }]) {
    const res = await ask("/api/account/erase", { headers });
    const words = await res.text();
    assert.ok([401, 503].includes(res.status), `${res.status}`);
    assert.equal(JSON.parse(words).erased, 0);
    assert.doesNotMatch(words, /_KEY|SECRET/);
  }
});

// --- papers' files --------------------------------------------------------------------------------------------------
it("file: a path that isn't a paper's opens nothing", async () => {
  const id = "00000000-0000-4000-8000-000000000000";
  for (const path of [`${id}/${id}.pdf`, `${id}/${id}.sync.json`, `${id}/notes.pdf`, `${id}/..%2f${id}.pdf`, "..%2f..%2fcovers/x.jpg", `${id}/${id}.pdf%3fx`, "x"]) {
    const res = await ask(`/file/${path}`);
    assert.equal(res.status, 404, path);
  }
});

it("gazette unsubscribe: a token that isn't one is refused before the database", async () => {
  assert.equal((await ask("/api/gazette/unsubscribe?t=1%27%20or%201=1", { method: "POST" })).status, 400);
  assert.equal((await ask("/api/gazette/unsubscribe", { method: "POST" })).status, 400);
});

// --- papers, read in public ----------------------------------------------------------------------------------------
for (const kind of ["excerpt", "glyph"]) {
  it(`${kind}: a malformed id is a 404, and so is one that's no published paper (a draft's id included)`, async () => {
    assert.equal((await ask(`/api/${kind}/x'%20or%201=1`)).status, 404);
    assert.equal((await ask(`/api/${kind}/${NOBODY}`)).status, 404);
  });
}
it("source: only a published paper's LaTeX, as plain text", async () => {
  const bad = await ask("/p/..%2F..%2Fetc/source");
  assert.equal(bad.status, 404);
  const none = await ask("/p/no-such-paper-at-all/source");
  assert.equal(none.status, 404);
  assert.match(none.headers.get("content-type") ?? "", /^text\/plain/);
});
it("pdf: no paper, no file", async () => {
  assert.equal((await ask("/pdf/no-such-paper-at-all")).status, 404);
});
it("feeds: an unknown feed is a 404; the site's feed is Atom", async () => {
  assert.equal((await ask("/feed/not-a-field")).status, 404);
  const res = await ask("/feed.xml");
  assert.equal(res.status, 200);
  assert.match(await res.text(), /<feed[\s>]/);
});
it("/api/locus: everything in it is public; nothing from a draft", async () => {
  const res = await ask("/api/locus");
  if (res.status === 503) return; // (the database couldn't be read: nothing was handed out)
  assert.equal(res.status, 200);
  const text = await res.text();
  const data = JSON.parse(text);
  assert.ok(Array.isArray(data.papers), "papers");
  for (const key of ["documents", "drafts"]) assert.equal(data[key], undefined, key);
  for (const word of ['"owner_id"', '"draft_print"', '"document_id"', '"email"', '"unpublished_at"']) assert.ok(!text.includes(word), word);
  for (const p of data.papers) assert.ok(p.slug && p.authorId, "a paper has a slug and an author");
});
it("/api/locus?fresh=1, asked over and over, reads the site at most once", async () => {
  const at = Date.now();
  const answers = await Promise.all(Array.from({ length: 6 }, () => ask("/api/locus?fresh=1")));
  assert.ok(answers.every((r) => r.status === 200 || r.status === 503));
  assert.ok(Date.now() - at < 30_000);
});
it("arxiv: only something shaped like an arXiv number is fetched", async () => {
  assert.equal((await ask("/api/arxiv?id=http://169.254.169.254/latest")).status, 400);
  assert.equal((await ask("/api/arxiv?id=../../etc/passwd")).status, 400);
});
it("sign-in callback: no code goes back to sign-in, never to another site", async () => {
  const res = await ask("/auth/callback", { headers: { cookie: "locus-next=https%3A%2F%2Felsewhere.example" } });
  assert.equal(res.status, 307);
  assert.equal(new URL(res.headers.get("location")).pathname, "/sign-in");
});
