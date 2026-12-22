// node --test lib/locus/map/dictionary.test.mjs (npm run test:map): every word in the dictionary can be found, and every
// subject's words lead to it.
import test from "node:test";
import assert from "node:assert/strict";
import { FIELD_NAMES } from "./classify.ts";
import { bankOf, demoWriting, writingOf } from "./fixtures.ts";
import { CURVE_KEYS } from "./curves.ts";
import { OF_FIELD, SUBJECTS } from "./dictionary.ts";
import { docsOf } from "./sources.ts";
import { saysOf, subjectsOf } from "./subjects.ts";
import { grams, tokens } from "./text.ts";
import { topicsOf } from "./topics.ts";

const subjects = (writing, view = "public") => {
  const { docs, sources } = docsOf(writing, view);
  return { ...subjectsOf(topicsOf(docs, 1), docs, sources), docs, sources };
};
const paper = (id, field, title, text) => ({ id: `paper:${id}`, kind: "paper", title, field, date: 0, href: null, latex: `\\title{${title}}\\begin{document}${text}\\end{document}` });

test("every word in the dictionary is one the reader can find", () => {
  for (const s of SUBJECTS)
    for (const raw of s.words.split(",")) {
      const word = raw.replace("?", "").trim();
      const read = tokens(word);
      assert.ok(read.length && !read.includes(null), `${s.name}: "${word}" has a word the reader drops (a set phrase goes in WHOLE, in text.ts)`);
      assert.ok(grams(read).includes(read.join(" ")), `${s.name}: "${word}" is never read as a phrase (put it in WHOLE, in text.ts, or a noun in -ing in THINGS)`);
    }
});

test("every subject has a field, a curve and a name of its own; every field has one that is the whole of it", () => {
  assert.equal(new Set(SUBJECTS.map((s) => s.name)).size, SUBJECTS.length);
  for (const s of SUBJECTS) assert.ok(FIELD_NAMES.includes(s.field) && CURVE_KEYS.includes(s.is), s.name);
  for (const f of FIELD_NAMES) {
    assert.ok(SUBJECTS.some((s) => s.general && s.field === f), f);
    assert.ok(OF_FIELD[f].every((k) => CURVE_KEYS.includes(k)), f);
  }
  // (no two subjects stand as the same curve)
  assert.equal(new Set(SUBJECTS.map((s) => s.is)).size, SUBJECTS.length);
});

test("a paper made of a subject's words is about that subject, tagged or not", () => {
  for (const s of SUBJECTS) {
    const writing = writingOf([s.name], 1, 5, { ideasPer: 0 });
    for (const field of [writing.papers[0].field, null]) {
      const { list } = subjects({ ...writing, papers: [{ ...writing.papers[0], field }] });
      assert.equal(list.length, 1);
      // (a bank's papers may be about something more exact than its name: philosophy's about ethics)
      const near = SUBJECTS.find((x) => x.name === list[0].name);
      assert.ok(list[0].name === s.name || near?.field === s.field, `${s.name}${field ? "" : ", untagged"}: ${list[0].name}`);
    }
  }
});

test("the more exact subject wins; an author's own tag is believed; a word in passing says nothing", () => {
  const one = (field, title, text) => subjects({ papers: [paper("a", field, title, text)], ideas: [], drafts: [] }).list[0];
  assert.equal(one("Mathematics", "Twin primes", "Mathematics of prime numbers. Every prime number has a prime gap after it, and twin primes have the least prime gap.").name, "number theory");
  assert.equal(one("Physics", "The spiral galaxy", "The physics of a galaxy: its dark matter, its stars, and the black hole in the galaxy. Dark matter has mass.").name, "astronomy");
  assert.equal(one("Philosophy", "Free will", "Free will and determinism. Without free will there is no blame.").field, "Philosophy");
  const passing = one("Mathematics", "Growth of a recurrence", `The recurrence has a fixed point. ${"The polynomial grows. The matrix has an eigenvalue. ".repeat(12)} A habit is like that, and so is memory.`);
  assert.equal(passing.field, "Mathematics");
});

test("what the dictionary hasn't got is a subject of someone's own, under its own name; too short to say, its field", () => {
  const text = "The knot in a bakery queue. A sourdough starter rises, and the sourdough starter falls. Sourdough bread needs a sourdough starter and flour. Flour and water feed the sourdough starter. ".repeat(4);
  const { list } = subjects({ papers: [paper("a", "Other", "The sourdough starter", text), paper("b", "Physics", "test", "test")], ideas: [], drafts: [] });
  const own = list.find((s) => s.key.startsWith("own:"));
  assert.match(own.name, /sourdough/);
  assert.equal(own.is, "circles");
  assert.ok(list.some((s) => s.name === "physics" && s.is === "orbits"));
});

test("an idea stands with the paper it builds on; the subjects a paper touches are known", () => {
  const w = writingOf(["psychometrics", "statistics", "physics"], 9, 3, { ideasPer: 1 });
  const { main, sources, touches, list } = subjects(w);
  sources.forEach((s, i) => s.kind === "idea" && assert.equal(main[i], main[sources.findIndex((p) => p.id === s.buildsOn)]));
  assert.ok(touches.every((t, i) => !t.includes(main[i]) && t.every((k) => list[k])));
});

test("mathematics stands as an equation from its own papers when there's one to plot; nothing else does", () => {
  const text = String.raw`The power series and its derivative. The integral of the derivative. \[ y = 2x + 1 \] \[ y = e^{-x/4} \cos(2x) \] The derivative of a power series is a power series.`;
  const maths = subjects({ papers: [paper("a", "Mathematics", "A power series", text)], ideas: [], drafts: [] }).list[0];
  assert.equal(maths.is, "plot");
  assert.match(maths.plot.tex, /cos/, "a wave, not a straight line");
  const line = subjects({ papers: [paper("a", "Mathematics", "A power series", text.replace(String.raw`\[ y = e^{-x/4} \cos(2x) \]`, ""))], ideas: [], drafts: [] }).list[0];
  assert.equal(line.is, "saddle");
  const mind = subjects({ papers: [paper("a", "Psychology", "Reliability", `Item response theory and test reliability. ${text}`)], ideas: [], drafts: [] }).list[0];
  assert.deepEqual([mind.is, mind.plot], ["response", null]);
});

test("?demo=mixed has every subject in the dictionary, and ?demo=psychometrics mostly one", () => {
  const mixed = subjects(demoWriting("mixed"));
  assert.deepEqual(mixed.list.map((s) => s.name).sort(), SUBJECTS.map((s) => s.name).sort());
  const one = subjects(demoWriting("psychometrics")).list;
  assert.equal(one[0].name, "psychometrics");
  assert.ok(one[0].docs.length > 3 * one[1].docs.length);
  assert.ok(bankOf("psychometrics").titles.length);
});

test("a paper with nothing to go on, broken latex, no field at all: still a subject", () => {
  const w = { papers: [paper("a", null, "", ""), paper("b", "Nonsense", "\\", "}}{{\\section{")], ideas: [{ id: "idea:1", kind: "idea", title: "", field: null, date: 0, href: null, text: "", buildsOn: "paper:gone" }], drafts: [] };
  const { main, list } = subjects(w);
  assert.ok(main.every((m) => list[m]), JSON.stringify(main));
  assert.deepEqual(saysOf(new Map(), null), []);
  assert.equal(subjects({ papers: [], ideas: [], drafts: [] }).list.length, 0);
});
