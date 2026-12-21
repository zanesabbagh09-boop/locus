// What search engines and reference managers read, checked on a running server: `npm run test:api` runs this too
// (LOCUS_URL=http://localhost:3000 by default). Asked as Googlebot, which gets the whole <head> before the page
// (next.config.ts: htmlLimitedBots). Read-only: it takes the first public paper and its author from /api/locus.
import { test, before } from "node:test";
import assert from "node:assert/strict";

const BASE = (process.env.LOCUS_URL ?? "http://localhost:3000").replace(/\/$/, "");
const BOT = { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" };
let paper = null;

before(async () => {
  const res = await fetch(`${BASE}/api/locus`, { signal: AbortSignal.timeout(90_000) }).catch(() => null);
  const data = res?.ok ? await res.json() : null;
  paper = data?.papers?.[0] ?? null;
  if (!paper) console.log(`# no server, or no public paper, at ${BASE}: every test is skipped`);
});
const it = (name, fn) => test(name, async (t) => (paper ? fn(t) : t.skip("no paper")));
const page = (path) => fetch(`${BASE}${path}`, { headers: BOT, signal: AbortSignal.timeout(90_000) }).then(async (r) => ({ status: r.status, html: await r.text() }));
const head = (html) => html.slice(0, html.indexOf("</head>") + 7);
const meta = (html, name) => [...head(html).matchAll(/<meta\s+([^>]*)>/g)].map((m) => m[1]).filter((a) => new RegExp(`(name|property)="${name}"`).test(a)).map((a) => /content="([^"]*)"/.exec(a)?.[1]);
const canonical = (html) => /<link rel="canonical" href="([^"]+)"/.exec(head(html))?.[1];
const ld = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));

it("a paper: Highwire tags Google Scholar and Zotero read, in the head", async () => {
  const { status, html } = await page(`/p/${paper.slug}`);
  assert.equal(status, 200);
  assert.ok(meta(html, "citation_title")[0], "citation_title");
  assert.ok(meta(html, "citation_author").length >= 1, "citation_author");
  assert.match(meta(html, "citation_publication_date")[0] ?? "", /^\d{4}\/\d{2}\/\d{2}$/);
  assert.equal(meta(html, "citation_pdf_url")[0], `https://locus.pub/p/${paper.slug}.pdf`);
  assert.equal(meta(html, "citation_abstract_html_url")[0], `https://locus.pub/p/${paper.slug}`);
  assert.ok(meta(html, "citation_keywords")[0], "citation_keywords");
});
it("a paper: canonical, Open Graph with its own picture, a large card", async () => {
  const { html } = await page(`/p/${paper.slug}`);
  assert.equal(canonical(html), `https://locus.pub/p/${paper.slug}`);
  assert.equal(meta(html, "og:type")[0], "article");
  assert.match(meta(html, "og:image")[0] ?? "", new RegExp(`/p/${paper.slug}/opengraph-image`));
  assert.equal(meta(html, "twitter:card")[0], "summary_large_image");
});
it("a paper: ScholarlyArticle JSON-LD with what Google asks for", async () => {
  const { html } = await page(`/p/${paper.slug}`);
  const article = ld(html).find((d) => d["@type"] === "ScholarlyArticle");
  assert.ok(article, "ScholarlyArticle");
  assert.equal(article["@context"], "https://schema.org");
  assert.ok(article.headline && article.headline.length <= 110, "headline ≤ 110");
  assert.ok(article.author?.[0]?.name && article.author[0]["@type"] === "Person");
  assert.ok(!Number.isNaN(Date.parse(article.datePublished)) && !Number.isNaN(Date.parse(article.dateModified)));
  assert.equal(article.url, `https://locus.pub/p/${paper.slug}`);
  assert.match(article.image, /opengraph-image$/);
  assert.equal(article.encoding?.encodingFormat, "application/pdf");
});
it("a paper's og picture is an image", async () => {
  const res = await fetch(`${BASE}/p/${paper.slug}/opengraph-image`, { signal: AbortSignal.timeout(90_000) });
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type") ?? "", /^image\//);
});
it("a profile: one canonical address, a ProfilePage with its Person", async () => {
  const { status, html } = await page(`/u/${paper.authorId}`);
  assert.equal(status, 200);
  assert.equal(canonical(html), `https://locus.pub/u/${paper.authorId}`);
  assert.equal(meta(html, "og:type")[0], "profile");
  assert.ok(meta(html, "og:image")[0], "og:image");
  const robots = meta(html, "robots")[0] ?? "";
  const profile = ld(html).find((d) => d["@type"] === "ProfilePage");
  if (/noindex/.test(robots)) assert.equal(profile, undefined, "no JSON-LD when they asked not to be indexed");
  else {
    assert.ok(profile, "ProfilePage");
    assert.equal(profile.mainEntity["@type"], "Person");
    assert.ok(profile.mainEntity.name);
    assert.equal(profile.mainEntity.url, `https://locus.pub/u/${paper.authorId}`);
  }
});
it("the sitemap lists papers and people, and nothing private", async () => {
  const { status, html: xml } = await page("/sitemap.xml");
  assert.equal(status, 200);
  assert.ok(xml.includes(`/p/${paper.slug}</loc>`), "the paper");
  assert.ok(xml.includes(`/u/${paper.authorId}</loc>`), "its author");
  for (const word of ["/documents/", "/library", "/settings", "/create", "/publish", "/dashboard"]) assert.ok(!xml.includes(word), word);
});
it("robots.txt keeps crawlers out of drafts and private pages", async () => {
  const { html: txt } = await page("/robots.txt");
  for (const path of ["/documents/", "/library", "/settings", "/create", "/publish"]) assert.ok(txt.includes(`Disallow: ${path}`), path);
  assert.match(txt, /Sitemap: https:\/\/locus\.pub\/sitemap\.xml/);
});
it("private pages say noindex even when reached", async () => {
  for (const path of ["/library", "/settings", "/create", "/publish", "/sign-in", "/documents/00000000-0000-4000-8000-000000000000"]) {
    const { html } = await page(path);
    assert.match(meta(html, "robots")[0] ?? "", /noindex/, path);
  }
});
