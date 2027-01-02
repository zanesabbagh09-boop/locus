// Small checks of the code itself, no server and no database: `npm run test:unit`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { safeNext, welcomeFirst } from "../lib/auth/next.ts";
import { fieldHex } from "../lib/fields.ts";
import * as dates from "../lib/date.ts";
import * as guard from "../lib/http/guard.ts";
import * as sentry from "../lib/monitoring/sentry.ts";
import { plainSummary, texToPlain } from "../lib/tex/plain.ts";
import { abstractFrom, cleanWords, excerptFrom, previewParts, splitTex } from "../lib/tex/abstract.ts";
import * as words from "../lib/tex/words.ts";
import { headings } from "../lib/tex/headings.ts";
import { macrosOf } from "../lib/tex/macros.ts";
import { proofMap } from "../lib/tex/proofmap.ts";
import { glyphOf } from "../lib/dots/glyph.ts";
import { coverFromSource } from "../lib/cover/cover.ts";
import { atom } from "../lib/feed.ts";
import { citedSlugs } from "../lib/publications/index.ts";

test("after signing in you stay on this site", () => {
  for (const path of ["//elsewhere.example", "/\\elsewhere.example", "/.//elsewhere.example", "/x/..//elsewhere.example", "/%2e//elsewhere.example", "/\t/elsewhere.example", "https://elsewhere.example", "javascript:alert(1)"]) {
    const next = safeNext(path);
    assert.equal(new URL(next, "https://locus.pub").host, "locus.pub", path);
    assert.ok(!next.startsWith("//"), `${path} gave ${next}`);
  }
  assert.equal(safeNext("/p/a-paper?x=1#y"), "/p/a-paper?x=1#y");
  const draft = "/documents/03b10e2a-99ed-46e1-8817-6d8dd13d8c41";
  assert.equal(safeNext(`${draft}?publish=1`), `${draft}?publish=1`); // (signing in to publish: back to the draft, not past it to the welcome)
  assert.equal(welcomeFirst(`${draft}?publish=1`, new Date().toISOString()), `${draft}?publish=1`);
  assert.equal(safeNext(draft), "/library");
  for (const path of [null, "", "/", "/about", "/sign-in", "https://elsewhere.example"]) assert.equal(safeNext(path), "/discover", String(path)); // (nowhere in particular: Discover)
  assert.equal(safeNext("/documents/../p/x?publish=1"), "/p/x?publish=1");
});

test("a paper that links to an idea is joined to it, by its address now and by its old one", () => {
  const id = "post-03b10e2a-99ed-46e1-8817-6d8dd13d8c41";
  for (const link of [`https://locus.pub/discover#${id}`, `https://locus.pub/#${id}`, `https://locus.pub/discover\\#${id}`, `https://locus.pub/\\#${id}`]) assert.deepEqual(citedSlugs(`\\url{${link}}`), [id], link);
});

test("a field that isn't one still has a color", () => {
  for (const field of ["constructor", "__proto__", "toString", "nothing"]) assert.match(String(fieldHex(field)), /^#/);
});

test("a date that can't be read is a date all the same", () => {
  for (const value of ["infinity", "-infinity", "", null, "tomorrow"]) assert.doesNotThrow(() => new Date(dates.readDate(value)).toISOString());
  assert.equal(dates.readDate("2026-01-02T00:00:00Z"), Date.UTC(2026, 0, 2));
});

// Papers are written by anybody and read by the server for everybody: nothing in one may make it wait, or fall over.
const PIECES = ["\\begin{tikzpicture}", "\\begin{abstract}", "\\begin{equation}", "\\section{", "\\section[", "{", "$", "$$", "$a", "\\(", "\\[", "\\", " ", "\n", "%", "\\a{", "\\a ", "\\cite{", "\\cite[", "^{", "_{", "\\frac{", "\\text{", "\\newcommand{\\a}{", "\\begin{tabular}{", "\\begin{", "\\newtheorem{", "\\label{", "\\ref{", "a", "% ---", "\\begin{figure}", "\\usepackage["];
const READERS: Record<string, (s: string) => unknown> = { texToPlain, plainSummary, cleanWords: (s) => cleanWords(s), previewParts, splitTex, abstractFrom, excerptFrom, countWords: words.countWords, proseOf: words.proseOf, headings, macrosOf, proofMap, glyphOf: (s) => glyphOf(s), coverFromSource };
for (const [name, read] of Object.entries(READERS))
  test(`reading a hostile paper: ${name}`, () => {
    for (const piece of PIECES)
      for (const before of ["", "\\begin{document}"]) {
        const started = performance.now();
        read(before + piece.repeat(Math.ceil(120_000 / piece.length)));
        const took = performance.now() - started;
        assert.ok(took < 700, `${JSON.stringify(before + piece)} took ${Math.round(took)} ms`);
      }
  });

test("an ordinary paper reads as it did", () => {
  const paper = "\\documentclass{article}\\newcommand{\\R}{\\mathbb{R}}\\begin{document}\n\\begin{abstract}We bound $\\R$ by \\emph{two} things~\\cite{a}.\\end{abstract}\n\\section{One}\nLet $x$ be. % no\n\\begin{equation}\\label{e} a=b \\end{equation}\n\\[ c \\]\nThen \\textbf{done}, 50\\% of it.\n\\end{document}";
  assert.match(abstractFrom(paper), /^We bound \$.*mathbb\{R\}.*\$ by \\emph\{two\} things/);
  assert.equal(words.countWords(paper), 16);
  assert.match(excerptFrom(paper), /Let \$x\$ be\.\s+Then done, 50\\% of it\./);
  assert.match(words.proseOf(paper), /Let \$x\$ be/);
  assert.doesNotMatch(words.proseOf(paper), /no\n|cite/);
  assert.equal(headings(paper)[0].title, "One");
  assert.equal(texToPlain("a  \n b, $x^2$ {c}"), "a b, x² c");
});

test("a feed holds whatever a paper says", async () => {
  const xml = await atom([{ slug: 'x"/><script>', title: "\\a{".repeat(4000), summary: "^{".repeat(6000), authorName: "<b>", authorId: "a", field: "Other", publishedAt: 0, updatedAt: 0 }], "t", "/feed.xml").text();
  assert.doesNotMatch(xml, /<script|<b>/);
});

test("an answer from elsewhere is read no further than it may be", async () => {
  const endless = () => new Response(new ReadableStream({ pull: (c) => c.enqueue(new Uint8Array(100_000)) }));
  assert.equal(await guard.bytesOf(endless(), 1_000_000), null);
  assert.equal((await guard.bytesOf(new Response("hello"), 10))?.length, 5);
});

test("one address can't ask without end, and the next one still can", () => {
  const from = (ip: string) => new Request("https://locus.pub/", { headers: { "x-forwarded-for": ip } });
  for (let i = 0; i < 10; i++) assert.equal(guard.tooMany(from("192.0.2.1"), "test", 10), false);
  assert.equal(guard.tooMany(from("192.0.2.1"), "test", 10), true);
  assert.equal(guard.tooMany(from("192.0.2.2"), "test", 10), false);
});

test("an error report says what broke, not what somebody wrote", () => {
  const sent = JSON.stringify(
    sentry.withoutWords({
      message: `Unexpected token 'S', "SECRET words" is not valid JSON`,
      exception: { values: [{ type: "ParseError", value: "KaTeX parse error: Expected 'EOF' at position 3: SECRET" }, { type: "TypeError", value: "x.map is not a function" }] },
      request: { url: "https://locus.pub/search?q=SECRET", method: "GET", cookies: "SECRET", data: "SECRET" },
      breadcrumbs: [{ message: "SECRET" }], user: { email: "SECRET" }, contexts: { nextjs: { request_path: "/search?q=SECRET" } }, extra: { a: "SECRET" },
    }),
  );
  assert.doesNotMatch(sent, /SECRET/);
  assert.match(sent, /x\.map is not a function/);
  assert.match(sent, /locus\.pub\/search/);
});

// ---------- what a story on Discover says (lib/tex/opening.ts) ----------
test("a paper's opening is its whole abstract, without pointers into the paper or the starter's words", async () => {
  const { openingOf } = await import("../lib/tex/opening");
  const tex = (abstract: string, body = "") => `\\documentclass{article}\\begin{document}${abstract && `\\begin{abstract}${abstract}\\end{abstract}`}${body}\\end{document}`;
  const long = "Words of it. ".repeat(60).trim();
  assert.equal(openingOf(tex(long)), long);
  assert.equal(openingOf(tex("You get 110 of them, ever (Proposition~\\ref{p}). It holds (see Section 3).")), "You get 110 of them, ever. It holds.");
  assert.equal(openingOf(tex("", "\\section{Introduction} Begin writing your article here.")), "");
  assert.equal(openingOf(tex("From the source."), "The stored one."), "The stored one.");
});

test("the line a writer chooses is one short line, and the ones offered are the paper's own", async () => {
  const { hooksOf, hookText } = await import("../lib/tex/opening");
  assert.equal(hookText("  a\n  line "), "a line");
  assert.equal(hookText({ a: 1 }), "");
  assert.equal(hookText("x".repeat(900)).length, 160);
  const text = "This paper is about running. A year of it would turn a 30-minute 5k into a 48-second one. We prove $x$ is small.";
  assert.equal(hooksOf(text)[0], "A year of it would turn a 30-minute 5k into a 48-second one.");
  assert.deepEqual(hooksOf("A year of 1\\% days is more than you think."), ["A year of 1% days is more than you think."]);
  for (const line of hooksOf(text)) assert.ok(text.includes(line));
});

test("words between dollars keep their spaces, and math stays math", async () => {
  const { wordsNotMath } = await import("../lib/tex/plainText");
  assert.equal(wordsNotMath("$factor of improvement$"), "factor of improvement");
  for (const math of ["$x$", "$f(x)$", "$x y$", "$\\sin x$", "$days$", "from $x$ to $y$"]) assert.equal(wordsNotMath(math), math);
});

test("the fields named in an idea are found, whole words only", async () => {
  const { fieldsSaid } = await import("../lib/fieldWords");
  const named = (s: string) => fieldsSaid(s).map((w) => `${s.slice(w.from, w.to)}=${w.field}`);
  assert.deepEqual(named("Biology, then computer science and maths."), ["Biology=Biology", "computer science=Computer Science", "maths=Mathematics"]);
  assert.deepEqual(named("the other physicsy microbiology aftermath csv"), []);
});

test("an idea's fields and what it builds on are kept in its last lines, and never shown", async () => {
  const { ideaMax, splitIdea } = await import("../lib/ideas");
  const id = "03b10e2a-99ed-46e1-8817-6d8dd13d8c41";
  assert.deepEqual(splitIdea(`words\n\\fields{biology,computer-science}\n\\buildson{${id}}`), { text: "words", on: id, fields: ["Biology", "Computer Science"] });
  assert.deepEqual(splitIdea("words\n\\fields{biology,nonsense}"), { text: "words", on: null, fields: ["Biology"] });
  assert.deepEqual(splitIdea("just words"), { text: "just words", on: null, fields: [] });
  assert.equal(ideaMax(["Biology"]), 1000);
  assert.equal(ideaMax(["Biology", "Physics"]), 1000 - "\n\\fields{biology,physics}".length);
});

test("an idea's looks: read, written back the same, and gone from its plain words", async () => {
  const { plainOf, readRich, writeRich } = await import("../lib/ideas/rich");
  const rich = "\\subsection*{A title}\nsome \\textbf{bold}, \\textit{slanted} and \\textbf{\\textit{both}} words, $\\textbf{x}^{2}$";
  assert.equal(writeRich(readRich(rich)), rich);
  assert.equal(plainOf(readRich(rich)), "A title\nsome bold, slanted and both words, $\\textbf{x}^{2}$");
  assert.equal(writeRich(readRich("a \\textcolor{biology}{\\textbf{green}} word")), "a \\textbf{green} word"); // (the color button is gone)
  for (const plain of ["", "just words", "a {brace", "\\textbf{never closed", "\\textcolor{url(x)}{no}", "$$\na\n$$\nb", "one\n\ntwo\n"]) assert.equal(plainOf(readRich(plain)), plain);
  assert.equal(writeRich([{ sub: false, runs: [{ text: "a } b", bold: true }] }]), "a } b"); // (it can't be put in a group)
  const { splitIdea } = await import("../lib/ideas");
  assert.deepEqual(splitIdea(`${rich.split("\n")[0]}\n\\fields{biology,physics}`), { text: "A title", rich: "\\subsection*{A title}", on: null, fields: ["Biology", "Physics"] });
  const nested = "\\textbf{".repeat(4000);
  const began = performance.now();
  plainOf(readRich(nested.slice(0, 1000)));
  assert.ok(performance.now() - began < 300);
});
