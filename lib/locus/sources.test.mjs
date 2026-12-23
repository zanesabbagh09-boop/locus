// node --test lib/locus/sources.test.mjs (npm run test:rings): what a locus is made from, and the privacy rule for drafts.
import test from "node:test";
import assert from "node:assert/strict";
import { demoWriting, writingOf } from "./fixtures.ts";
import { monthName, monthOf } from "./months.ts";
import { beginning, visible, wordsIn } from "./sources.ts";

test("privacy: drafts are read only for the person's own locus", () => {
  const w = writingOf(4, { months: 3, drafts: 2 });
  // a draft filed among papers or ideas by mistake is still a draft
  w.papers.push({ ...w.drafts[1], id: "draft:misfiled", kind: "draft" }, { ...w.drafts[0], id: "draft:as-paper", kind: "paper" });
  w.ideas.push({ ...w.drafts[0], id: "draft:as-idea", kind: "idea" });
  const shown = visible(w, "public");
  assert.ok(shown.every((s) => s.kind !== "draft" && !s.id.startsWith("draft:")), "no draft in a public view");
  assert.equal(shown.filter((s) => s.kind === "paper").length, 4, "and every paper");
  assert.equal(visible(w, "own").filter((s) => s.kind === "draft").length, 2, "the owner's own has their drafts");
});

test("words: without commands, math or comments, in any script", () => {
  assert.equal(wordsIn("\\documentclass{article}\\begin{document}\\section{Two words} of $x^2 + y$ text. % not this\nand on"), 6);
  assert.equal(wordsIn("Надёжность измерений в психологии"), 3, "(a word is two letters or more)");
  assert.equal(wordsIn(""), 0);
});

test("an idea's title is how it begins: whole words, never half a formula", () => {
  assert.equal(beginning("  short\nenough "), "short enough");
  const long = beginning("the bound still holds for every odd number of walkers when $\\sqrt{n} + \\frac{1}{2} \\le k$ and more");
  assert.equal(long, "the bound still holds for every odd number of walkers when…");
});

test("months: one number each, a year is twelve, the name is the calendar's", () => {
  assert.equal(monthName(monthOf(Date.UTC(2026, 11, 31, 23, 59))), "dec 2026");
  assert.equal(monthOf(Date.UTC(2027, 0, 1)) - monthOf(Date.UTC(2026, 11, 31, 23, 59)), 1);
  assert.equal(monthOf(Date.UTC(2028, 5, 9)) - monthOf(Date.UTC(2026, 5, 9)), 24);
});

test("the made-up writers: as many papers as asked, the same ones every time, quiet months quiet", () => {
  for (const n of [0, 1, 2, 10, 50, 500]) assert.equal(demoWriting(String(n)).papers.length, n);
  assert.deepEqual(demoWriting("50"), demoWriting("50"));
  assert.equal(demoWriting("nobody"), null);
  assert.deepEqual([...new Set(demoWriting("one-field").papers.map((p) => p.field))], ["Psychology"]);
  const gaps = new Set(demoWriting("gaps").papers.map((p) => monthOf(p.date)));
  const [first, last] = [Math.min(...gaps), Math.max(...gaps)];
  assert.ok(last - first + 1 - gaps.size >= 12, `${last - first + 1 - gaps.size} months with nothing`);
});
