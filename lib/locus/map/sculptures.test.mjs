// node --test lib/locus/map/sculptures.test.mjs (npm run test:map): the dictionary and the sculptures in it. Every word
// in it can be found, every subject's words lead to it, and every sculpture is a solid thing made of points.
import test from "node:test";
import assert from "node:assert/strict";
import { FIELD_NAMES } from "./classify.ts";
import { plotOf } from "./equation.ts";
import { bankOf, demoWriting, writingOf } from "./fixtures.ts";
import { emptyCast } from "./sculpt.ts";
import { OF_FIELD, sculpt, SCULPTURES, SUBJECTS } from "./sculptures.ts";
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

test("every subject has a field, a sculpture and a name of its own; every field has one that is the whole of it", () => {
  assert.equal(new Set(SUBJECTS.map((s) => s.name)).size, SUBJECTS.length);
  for (const s of SUBJECTS) assert.ok(FIELD_NAMES.includes(s.field) && SCULPTURES[s.is], s.name);
  for (const f of FIELD_NAMES) {
    assert.ok(SUBJECTS.some((s) => s.general && s.field === f), f);
    assert.ok(OF_FIELD[f].every((k) => SCULPTURES[k]), f);
  }
  // the ones the world was asked for
  const is = Object.fromEntries(SUBJECTS.map((s) => [s.name, s.is]));
  assert.deepEqual([is.psychometrics, is.psychology, is.neuroscience], ["brain", "brain", "brain"]);
  assert.deepEqual([is["computer science"], is.networks, is["machine learning"], is["number theory"], is.astronomy, is.genetics, is.medicine, is.chemistry, is.logic, is.history], ["chip", "net", "net", "primes", "galaxy", "helix", "heart", "molecule", "truth", "hourglass"]);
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
  assert.equal(own.is, "sphere");
  assert.ok(list.some((s) => s.name === "physics" && s.is === "atom"));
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
  assert.equal(line.is, "surface");
  const brain = subjects({ papers: [paper("a", "Psychology", "Reliability", `Item response theory and test reliability. ${text}`)], ideas: [], drafts: [] }).list[0];
  assert.deepEqual([brain.is, brain.plot], ["brain", null]);
});

test("?demo=mixed has every subject in the dictionary, and ?demo=psychometrics mostly one", () => {
  const mixed = subjects(demoWriting("mixed"));
  assert.deepEqual(mixed.list.map((s) => s.name).sort(), SUBJECTS.map((s) => s.name).sort());
  const one = subjects(demoWriting("psychometrics")).list;
  assert.equal(one[0].name, "psychometrics");
  assert.ok(one[0].docs.length > 3 * one[1].docs.length);
  assert.ok(bankOf("psychometrics").titles.length);
});

test("every sculpture is a real thing in three dimensions, made of points, the same every time", () => {
  for (const key of Object.keys(SCULPTURES)) {
    const ask = { parts: ["a", "b", "c", "d", "e", "f"], plot: key === "plot" ? plotOf(String.raw`z = \sin(x) \cos(y)`) : null };
    const made = sculpt(key, ask, 3);
    const n = 6000;
    const cast = emptyCast(n);
    made.draw(cast, 2000);
    made.draw(cast, n);
    assert.equal(cast.count, n, `${key}: ${cast.count} points`);
    const again = emptyCast(n);
    sculpt(key, ask, 3).draw(again, n);
    assert.deepEqual(cast.pos.subarray(0, 4000), again.pos.subarray(0, 4000), `${key}: not the same twice`);
    // it has depth: however it's turned, it's never flat
    const mean = [0, 0, 0];
    const cov = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) mean[k] += cast.pos[i * 4 + k] / 32767 / n;
    for (let i = 0; i < n; i++) {
      const [x, y, z] = [0, 1, 2].map((k) => cast.pos[i * 4 + k] / 32767 - mean[k]);
      [x * x, y * y, z * z, x * y, x * z, y * z].forEach((v, k) => (cov[k] += v / n));
    }
    const [a, b, c, d, e, f] = cov;
    const thinnest = leastOf(a, b, c, d, e, f);
    assert.ok(Math.sqrt(thinnest) > 0.045, `${key}: only ${Math.sqrt(thinnest).toFixed(3)} deep`);
    assert.ok(Math.hypot(...mean) < 0.4, `${key}: its middle isn't in the middle (${mean.map((v) => v.toFixed(2))})`);
    // its papers have places to sit, within reach
    assert.ok(made.seats.every((p) => p.every(Number.isFinite) && Math.hypot(...p) < 1.5), key);
    assert.ok(key === "sphere" || made.seats.length >= 14, `${key}: ${made.seats.length} seats`);
  }
});
// the least eigenvalue of a symmetric 3×3 matrix: how thin a cloud of points is, the way it's thinnest
function leastOf(a, b, c, d, e, f) {
  const q = (a + b + c) / 3;
  const p = Math.sqrt(((a - q) ** 2 + (b - q) ** 2 + (c - q) ** 2 + 2 * (d * d + e * e + f * f)) / 6) || 1e-9;
  const [A, B, C, D, E, F] = [(a - q) / p, (b - q) / p, (c - q) / p, d / p, e / p, f / p];
  const det = A * (B * C - F * F) - D * (D * C - F * E) + E * (D * F - B * E);
  return q + 2 * p * Math.cos(Math.acos(Math.max(-1, Math.min(1, det / 2))) / 3 + (2 * Math.PI) / 3);
}

test("subtopics end somewhere: a nerve of the brain, a limb of the tree, for each", () => {
  const parts = ["item response theory", "reliability", "validity"];
  for (const key of ["brain", "tree"]) assert.equal(sculpt(key, { parts, plot: null }, 1).tips.length, 3, key);
});

test("a paper with nothing to go on, broken latex, no field at all: still a subject", () => {
  const w = { papers: [paper("a", null, "", ""), paper("b", "Nonsense", "\\", "}}{{\\section{")], ideas: [{ id: "idea:1", kind: "idea", title: "", field: null, date: 0, href: null, text: "", buildsOn: "paper:gone" }], drafts: [] };
  const { main, list } = subjects(w);
  assert.ok(main.every((m) => list[m]), JSON.stringify(main));
  assert.deepEqual(saysOf(new Map(), null), []);
  assert.equal(subjects({ papers: [], ideas: [], drafts: [] }).list.length, 0);
});
