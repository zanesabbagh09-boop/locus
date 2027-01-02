// The site in a browser: `npm run test:e2e` (LOCUS_URL=http://localhost:3000 by default; a running server, dev or
// `next start`). Reads only: it opens pages, follows links and presses keys; it never signs in, posts or saves.
//
// - every page answers, has its one h1, logs no error to the console and fits a 375px phone;
// - a crawl from the front pages: every link to this site it finds (a few of each kind) opens, and isn't a not-found;
// - the addresses of the \locus page, which is gone, open Discover (signed in, your profile: tests/privacy.test.mjs);
// - the keys: ? opens the sheet of them, / goes to the search.
// It passes on an empty site too (CI builds without the database's keys): what isn't there is skipped, not failed.
// LOCUS_PAPER=<a published paper's slug> adds that paper's own pages to the list.
// Locally it drives the system's Chrome (PW_CHANNEL=chrome); in CI, Playwright's own Chromium (npx playwright install).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";

const BASE = (process.env.LOCUS_URL ?? "http://localhost:3000").replace(/\/$/, "");
const CHANNEL = process.env.PW_CHANNEL ?? (process.env.CI ? undefined : "chrome");
const PAPER = process.env.LOCUS_PAPER;
const PAGES = [
  "/", "/about", "/discover", "/library", "/create", "/templates", "/later", "/privacy", "/terms",
  "/copyright", "/licenses", "/search", "/sign-in", "/publish", "/settings", "/notifications", "/f/mathematics",
  ...(PAPER ? [`/p/${PAPER}`, `/p/${PAPER}/tree`, `/p/${PAPER}/card/1`, `/embed/p/${PAPER}`, `/embed/card/${PAPER}/1`] : []),
];
// What a page may say in the console without failing: the browser's own lines about a missing resource (checked
// separately, by status), and what the dev server adds.
const NOISE = /Failed to load resource|Download the React DevTools|\[HMR\]|\[Fast Refresh\]|webpack-hmr|turbopack-hmr/;

let browser;
let up = false;
before(async () => {
  up = await fetch(`${BASE}/about`, { signal: AbortSignal.timeout(90_000) })
    .then((r) => r.ok)
    .catch(() => false);
  if (!up) return console.log(`# no server at ${BASE}: every test is skipped (set LOCUS_URL)`);
  browser = await chromium.launch({ channel: CHANNEL, headless: true });
});
after(() => browser?.close());
const it = (name, fn) => test(name, { timeout: 600_000 }, async (t) => (up ? fn(t) : t.skip("no server")));

async function open(path, { width = 1440, height = 900 } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: "reduce" });
  const page = await context.newPage();
  const errors = [];
  page.on("console", (m) => m.type() === "error" && !NOISE.test(m.text()) && errors.push(m.text().slice(0, 200)));
  page.on("pageerror", (e) => errors.push(`uncaught: ${String(e.message).slice(0, 200)}`));
  const res = await page.goto(BASE + path, { waitUntil: "load", timeout: 90_000 });
  await page.waitForTimeout(1500); // (what the page draws in the browser, after it loads)
  return { page, res, errors, close: () => context.close() };
}
// A not-found page answers 200 when it streams (Next's documented behavior), so it's told by what it says.
const notFound = (page) => page.evaluate(() => /nothing here|no (paper|card|one|list|journal) here|not found/i.test(document.querySelector("h1")?.textContent ?? ""));

for (const path of PAGES) {
  it(`${path}: answers, one h1, no console errors`, async () => {
    const { page, res, errors, close } = await open(path);
    try {
      assert.ok(res && res.status() < 400, `${path} answered ${res?.status()}`);
      assert.equal(await notFound(page), false, `${path} is a not-found page`);
      assert.equal(await page.locator("h1").count(), 1, `${path} should have exactly one h1`);
      assert.deepEqual(errors, [], `${path} logged errors`);
    } finally {
      await close();
    }
  });
}

it("every page fits a 375px phone (nothing wider than the screen outside a scroller)", async () => {
  const wide = [];
  for (const path of PAGES) {
    const { page, close } = await open(path, { width: 375, height: 812 });
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    if (width > 375) wide.push(`${path}: ${width}px`);
    await close();
  }
  assert.deepEqual(wide, []);
});

it("links: every page a crawl from the front pages reaches opens, and none is a not-found", async () => {
  const origin = new URL(BASE).origin;
  const queue = ["/", "/discover", "/about", "/templates", "/later"];
  const seen = new Set(queue);
  const perShape = new Map();
  const shape = (p) => p.replace(/\?.*$/, "").replace(/\/[0-9a-f-]{36}/g, "/:id").replace(/\/p\/[^/]+/, "/p/:slug").replace(/\/(f|feed|j|l|gazette)\/[^/]+/, "/$1/:x");
  const broken = [];
  let opened = 0;
  while (queue.length && opened < 80) {
    const path = queue.shift();
    const key = shape(path);
    if ((perShape.get(key) ?? 0) >= 4) continue; // (a few of each kind: one paper's page is much like another's)
    perShape.set(key, (perShape.get(key) ?? 0) + 1);
    opened++;
    const { page, res, close } = await open(path);
    try {
      if (!res || res.status() >= 400) broken.push(`${path}: ${res?.status()}`);
      else if (await notFound(page)) broken.push(`${path}: not found`);
      // (read as the attribute: an <a> inside an SVG chart has no string .href)
      const hrefs = await page.evaluate(() => [...document.querySelectorAll("a[href]")].map((a) => new URL(a.getAttribute("href"), location.href).href));
      for (const href of hrefs) {
        const url = new URL(href);
        if (url.origin !== origin) continue;
        const next = url.pathname + url.search;
        // (not /documents/: a draft lives in the browser that made it, and each page here opens in a fresh one)
        if (/^\/(api|_next|documents)\//.test(next) || /\.(pdf|xml|txt|png|svg|zip|tex|bib)$/.test(url.pathname) || url.searchParams.has("download")) continue;
        if (!seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    } finally {
      await close();
    }
  }
  console.log(`# opened ${opened} pages, ${seen.size} addresses seen`);
  assert.deepEqual(broken, []);
});

it("old links to \\locus open Discover, with nothing left of the link", async () => {
  for (const path of ["/locus", "/locus?who=00000000-0000-4000-8000-000000000000&at=paper:1", "/locus?view=map&field=Physics", "/garden", "/garden?day=2026-12-01"]) {
    const { page, res, errors, close } = await open(path);
    try {
      assert.equal(page.url(), `${BASE}/discover`, path);
      assert.equal(res?.status(), 200, path);
      assert.equal(res.request().redirectedFrom()?.redirectedFrom() ?? null, null, `${path} took more than one step`);
      assert.deepEqual(errors, [], `${path} logged errors`);
    } finally {
      await close();
    }
  }
});

it("old links to the book and the reading lists open \\later; an old order shows newest", async () => {
  for (const path of ["/book", "/lists", "/l/some-list", "/book?field=physics"]) {
    const { page, res, errors, close } = await open(path);
    try {
      assert.equal(page.url(), `${BASE}/later`, path);
      assert.equal(res?.status(), 200, path);
      assert.deepEqual(errors, [], `${path} logged errors`);
    } finally {
      await close();
    }
  }
  const { page, close } = await open("/?sort=controversial");
  try {
    assert.equal(await page.getByRole("button", { name: "newest", exact: true }).getAttribute("aria-pressed"), "true");
    assert.equal(await page.getByText("controversial").count(), 0);
  } finally {
    await close();
  }
});

const FRONT = "a place to publish your ideas.";
it("signed out, / is what locus is, sent by the server, and kept by nothing in between", async () => {
  const res = await fetch(`${BASE}/`, { redirect: "manual" });
  assert.equal(res.status, 200);
  assert.match(res.headers.get("cache-control") ?? "", /private/);
  const html = await res.text();
  assert.ok(html.includes(FRONT), "its headline is in the page as sent");
  assert.match(html, /<link rel="canonical" href="https:\/\/locus\.pub\/?"/);
  const { page, close } = await open("/");
  try {
    assert.equal(page.url(), `${BASE}/`);
    assert.equal(await page.locator("header nav a.locus-bar-link[aria-current=page]:visible").first().textContent(), "\\about");
    await page.getByRole("link", { name: "read what’s here" }).click();
    await page.waitForURL("**/discover");
    await page.locator("main.calm-home:visible h1").waitFor();
    assert.equal(await page.locator("header nav a.locus-bar-link[aria-current=page]:visible").first().textContent(), "\\discover");
  } finally {
    await close();
  }
});

it("a link from when Discover was at / goes to /discover with everything kept", async () => {
  for (const query of ["?field=physics", "?sort=top&field=computer-science", "?sort=top&from=a+friend"]) {
    const res = await fetch(`${BASE}/${query}`, { redirect: "manual" });
    assert.equal(res.status, 307, query);
    assert.equal(new URL(res.headers.get("location"), BASE).href, `${BASE}/discover${query}`);
  }
  const { page, close } = await open("/#post-00000000-0000-4000-8000-000000000000"); // (a server never sees this one)
  try {
    assert.equal(page.url(), `${BASE}/discover#post-00000000-0000-4000-8000-000000000000`);
  } finally {
    await close();
  }
});

it("read later, signed out: kept in this browser, listed on \\later, grey once opened, and removed with an undo", async () => {
  const { page, close } = await open("/discover");
  try {
    const row = page.locator("article[data-post-key^='paper:']").first();
    if (!(await row.waitFor({ timeout: 15000 }).then(() => true, () => false))) return; // (a site with no papers)
    const save = row.getByRole("button", { name: "read later" });
    await save.click();
    assert.equal(await save.getAttribute("aria-pressed"), "true");
    await page.getByRole("status").getByRole("link", { name: "\\later" }).click();
    await page.waitForURL("**/later");
    const saved = page.locator("[aria-label='Saved to read later'] > li");
    await saved.first().waitFor();
    assert.equal(await saved.count(), 1);
    assert.equal(await saved.first().getAttribute("data-read"), null);
    await saved.first().locator("[data-open]").click();
    await page.waitForURL("**/p/**");
    await page.locator("[data-page-key]").waitFor();
    await page.goBack();
    await page.locator("li[data-read]").waitFor();
    await page.getByRole("button", { name: "mark unread" }).click();
    assert.equal(await page.locator("li[data-read]").count(), 0);
    await page.getByRole("button", { name: /^Remove/ }).click();
    await page.getByText("nothing saved yet").waitFor();
    await page.getByRole("button", { name: "undo" }).click();
    assert.equal(await saved.count(), 1);
    await saved.first().focus();
    await page.keyboard.press("l"); // the key does the same
    await page.getByText("nothing saved yet").waitFor();
    await page.keyboard.press("l"); // nothing on screen to save now (the paper just visited is still in the document, hidden)
    await page.waitForTimeout(300);
    assert.equal(await saved.count(), 0);
  } finally {
    await close();
  }
});

it("keys: ? opens the sheet of keys and esc closes it; / goes to the search", async () => {
  const { page, close } = await open("/about");
  try {
    await page.keyboard.press("Shift+Slash");
    await page.locator("[data-keys]").waitFor({ state: "visible", timeout: 5000 });
    await page.keyboard.press("Escape");
    await page.locator("[data-keys]").waitFor({ state: "hidden", timeout: 5000 });
    await page.keyboard.press("/");
    await page.waitForFunction(() => document.activeElement?.matches("input[type=search], input[role=searchbox], input[name=q]"), null, { timeout: 15_000 });
  } finally {
    await close();
  }
});

// lib/features.ts: while a feature is off, its address is the ordinary 404
for (const off of ["/seminars", "/journals", "/problems", "/gazette"])
  test(`${off} is switched off`, async (t) => {
    if (!up) return t.skip("no server");
    assert.equal((await fetch(`${BASE}${off}`)).status, 404);
  });
