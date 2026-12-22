// node --test lib/locus/map/map.test.mjs (npm run test:map): the map of what someone writes. Reading LaTeX, finding
// concepts and topics, the privacy rule for drafts, and the edge cases; then the diagrams and the whole map.
import test from "node:test";
import assert from "node:assert/strict";
import { plain, readLatex } from "./read.ts";
import { docsOf, visible } from "./sources.ts";
import { topicsOf } from "./topics.ts";
import { BANKS, demoWriting, paperFrom, writingOf } from "./fixtures.ts";
import { rng, singular, tokens } from "./text.ts";

const SOURCE = String.raw`\documentclass{article}
\usepackage{amsmath} % a comment that must go
\title{Reliability of \emph{Short} Scales}
\keywords{reliability, item response theory, validity}
\begin{document}
\maketitle
\begin{abstract}
We study the reliability of short scales with $\alpha$ and item response theory.
\end{abstract}
\section{Item response theory}
\begin{definition}[latent trait]
The latent trait $\theta$ is what the items measure \cite{lord1968}.
\end{definition}
Each item loads on a \textbf{latent factor}, and the factor loadings are high (see Figure~\ref{fig:1}).
\begin{equation}
P(X=1 \mid \theta) = \frac{1}{1 + e^{-a(\theta - b)}} \label{eq:irt}
\end{equation}
\subsection{Reliability}
Coefficient alpha estimates reliability: \[ \alpha = \frac{k}{k-1} \] and 50\% of the variance is shared.
\begin{thebibliography}{9}
\bibitem{lord1968} F. Lord. \emph{Statistical theories of mental test scores}. Addison-Wesley, 1968.
\end{thebibliography}
\end{document}`;

test("latex: title, abstract, keywords, sections, terms, cited titles", () => {
  const d = readLatex(SOURCE);
  assert.equal(d.title, "Reliability of Short Scales");
  assert.match(d.abstract, /reliability of short scales with and item response theory/);
  assert.deepEqual(d.keywords, ["reliability", "item response theory", "validity"]);
  assert.deepEqual(d.sections, ["", "Item response theory", "Reliability"]);
  assert.ok(d.terms.includes("latent trait"), "a definition's name is a defined term");
  assert.ok(d.terms.includes("latent factor"), "\\textbf is a term");
  assert.deepEqual(d.cited, ["Statistical theories of mental test scores"]);
});

test("latex: commands, braces and math out of the text; display equations kept apart, as LaTeX", () => {
  const d = readLatex(SOURCE);
  const text = d.paragraphs.map((p) => p.text).join(" ");
  assert.doesNotMatch(text, /\\|[{}$]/, "no command, brace or dollar left");
  assert.doesNotMatch(text, /lord1968|fig:1|eq:irt|amsmath|a comment/, "no citation key, label, package or comment");
  assert.doesNotMatch(text, /theta|frac/, "inline and display math are out of the text");
  assert.match(text, /50% of the variance/, "an escaped percent is a percent");
  assert.equal(d.equations.length, 2);
  assert.equal(d.equations[0].tex, String.raw`P(X=1 \mid \theta) = \frac{1}{1 + e^{-a(\theta - b)}}`);
  assert.equal(d.equations[1].tex, String.raw`\alpha = \frac{k}{k-1}`);
  assert.equal(d.equations[0].section, 1);
  assert.equal(d.equations[1].section, 2);
  assert.equal(plain(String.raw`\emph{a} \cite{x} $y$ \href{http://x}{b}`).replace(/\s+/g, " "), "a b");
});

test("words: lowercase, simple plurals singular, stop words and latex leftovers out", () => {
  assert.equal(singular("theories"), "theory");
  assert.equal(singular("scales"), "scale");
  assert.equal(singular("analysis"), "analysis");
  assert.equal(singular("processes"), "process");
  assert.equal(singular("organizes"), "organize");
  assert.deepEqual(tokens("Let the Items then show Proof in Section 2").filter(Boolean), ["item"]);
});

test("broken latex and other languages never crash", () => {
  const broken = [String.raw`\section{Open \emph{never closed`, String.raw`\begin{equation} x = 1`, "}}}{{{\\\\", "$$", "\\", String.raw`\title{`, "%".repeat(1000), String.raw`\bibitem`, "\u0000\u0001\u0002"];
  for (const b of broken) assert.doesNotThrow(() => readLatex(b));
  const other = String.raw`\title{Über die Zuverlässigkeit} \begin{document} Die Zuverlässigkeit der Skala wurde geschätzt. Fiabilité et validité de l'échelle. 信頼性と妥当性の研究。 Надёжность шкалы. \end{document}`;
  const d = readLatex(other);
  assert.equal(d.title, "Über die Zuverlässigkeit");
  const words = tokens(d.paragraphs.map((p) => p.text).join(" ")).filter(Boolean);
  assert.ok(words.includes("zuverlässigkeit") && words.includes("fiabilité") && words.includes("надёжность"), "accents and other scripts are kept as words");
  assert.doesNotThrow(() => topicsOf(docsOf({ papers: [{ id: "paper:x", kind: "paper", title: "x", field: null, date: 0, href: null, latex: other }], ideas: [], drafts: [] }, "public").docs, 1));
  assert.doesNotThrow(() => readLatex(undefined));
});

const twoFields = () => {
  const r = rng(5);
  const paper = (kind, i) => ({ id: `paper:${kind}`, kind: "paper", title: BANKS[kind].titles[0], field: BANKS[kind].field, date: i, href: null, latex: paperFrom(BANKS[kind], r, i) });
  return { papers: [paper("psychometrics", 0), paper("physics", 1)], ideas: [], drafts: [] };
};

test("topics: a psychometrics paper and a physics paper are two topics, named sensibly", () => {
  const g = topicsOf(docsOf(twoFields(), "public").docs, 3);
  assert.equal(g.topics.length, 2);
  const names = g.topics.map((t) => t.name);
  const psych = g.topics.find((t) => t.docs[0].doc === 0);
  const phys = g.topics.find((t) => t.docs[0].doc === 1);
  assert.ok(psych && phys, `each paper leads its own topic (${names})`);
  assert.match(psych.name, /item response|reliability|latent|factor|measurement|validity/);
  assert.match(phys.name, /electric|charge|field|quantum|magnetic|energy/);
  assert.ok(psych.name.includes(" ") || psych.name.includes(","), "a phrase (or two words), not a lone word");
});

test("topics: a real phrase over the single word ('item response theory' over 'item')", () => {
  const w = writingOf(["psychometrics"], 4, 3);
  const g = topicsOf(docsOf(w, "public").docs, 3);
  const terms = g.concepts.map((c) => c.term);
  assert.ok(terms.includes("item response theory"));
  assert.ok(terms.indexOf("item response theory") < (terms.indexOf("item") < 0 ? Infinity : terms.indexOf("item")));
});

test("determinism: the same writing gives the same topics, every time", () => {
  const w = demoWriting("mixed");
  const a = topicsOf(docsOf(w, "own").docs, 99);
  const b = topicsOf(docsOf(structuredClone(w), "own").docs, 99);
  assert.deepEqual(JSON.stringify({ c: a.concepts, t: a.topics, e: a.edges }), JSON.stringify({ c: b.concepts, t: b.topics, e: b.edges }));
});

test("privacy: drafts are read only for the person's own map", () => {
  const w = writingOf(["psychometrics", "physics"], 4, 1, { drafts: 2 });
  w.drafts[0].latex += " secretdraftword secretdraftword secretdraftword";
  // a draft filed among papers or ideas by mistake is still a draft
  w.papers.push({ ...w.drafts[1], id: "draft:misfiled", kind: "draft" });
  w.ideas.push({ id: "draft:as-idea", kind: "idea", title: "", field: null, date: 0, href: null, text: "secretdraftword secretdraftword" });
  const shown = visible(w, "public");
  assert.ok(shown.every((s) => s.kind !== "draft" && !s.id.startsWith("draft:")), "no draft in a public view");
  const pub = topicsOf(docsOf(w, "public").docs, 1);
  assert.ok(!pub.concepts.some((c) => c.term.includes("secretdraftword")), "nothing a draft says is in a public map");
  const own = docsOf(w, "own");
  assert.ok(own.sources.some((s) => s.kind === "draft"), "the owner's map reads their drafts");
});

test("edge cases: no writing, one paper, only ideas, only math", () => {
  const none = topicsOf([], 1);
  assert.equal(none.topics.length, 0);
  const one = topicsOf(docsOf(writingOf(["physics"], 1, 2, { ideasPer: 0 }), "public").docs, 1);
  assert.equal(one.topics.length, 1, "one paper is one small topic");
  const ideas = { papers: [], drafts: [], ideas: BANKS.psychometrics.ideas.map((text, i) => ({ id: `idea:${i}`, kind: "idea", title: "", field: "Psychology", date: i, href: null, text })) };
  assert.doesNotThrow(() => topicsOf(docsOf(ideas, "public").docs, 1));
  const math = { papers: [{ id: "paper:m", kind: "paper", title: "", field: "Mathematics", date: 0, href: null, latex: String.raw`\begin{document}\[ y = x^2 \] \begin{align} f(x) &= \sin(x) \\ g &= 2 \end{align} $$ z = x y $$\end{document}` }], ideas: [], drafts: [] };
  const docs = docsOf(math, "public").docs;
  assert.equal(docs[0].read.equations.length, 3);
  assert.doesNotThrow(() => topicsOf(docs, 1));
});

test("a 30-page paper is read only as far as the cap, quickly", () => {
  const r = rng(4);
  const long = paperFrom(BANKS.physics, r, 0, 60);
  const t = performance.now();
  const d = readLatex(long, 3000);
  assert.ok(d.words <= 3100 && d.words >= 2900, `read ${d.words} words`);
  assert.ok(performance.now() - t < 200);
});

// ---- drawing: each topic in its field's diagram, the whole map ----
import { diagramOf } from "./classify.ts";
import { plotOf } from "./equation.ts";
import { draw } from "./diagrams.ts";
import { buildMap, writingHash } from "./index.ts";

test("psychometrics and physics: two topics, classified and drawn as their fields draw things", () => {
  const map = buildMap(twoFields(), "public");
  assert.equal(map.topics.length, 2);
  const byField = Object.fromEntries(map.topics.map((t) => [t.field, t]));
  assert.ok(byField.Psychology && byField.Physics, map.topics.map((t) => t.field).join(", "));
  assert.ok(["factor", "bell"].includes(byField.Psychology.diagram));
  assert.equal(byField.Physics.diagram, "field-lines");
  // every topic is many small points with dust, its papers bright points, light on black: no fills, nothing else
  for (const t of map.topics) {
    const mine = [...map.model.group].filter((g) => g === t.index).length;
    assert.ok(mine > 300, `${t.name}: ${mine} points`);
  }
  assert.equal(map.things.length, 2);
  assert.ok(map.spots.some((s) => s.text.includes(BANKS.physics.titles[0].slice(0, 20))), "a paper is named with its date");
});

test("with no tags, a topic's words decide its field", () => {
  const w = twoFields();
  for (const p of w.papers) p.field = null;
  const fields = buildMap(w, "public").topics.map((t) => t.field).sort();
  assert.deepEqual(fields, ["Physics", "Psychology"]);
});

test("math: their own equation is plotted, in their own letters (parameters held); anything else is a lattice", () => {
  const curve = plotOf(String.raw`f(x) = x^3 - 3x + 1`);
  assert.ok(curve && !curve.surface);
  assert.ok(plotOf(String.raw`z = \sin(x) \cos(y)`)?.surface);
  // a real paper's: E(L) = E_0 e^{-βL} − L, with the author's macros already written out
  const real = plotOf(String.raw`{E_{\max}}(L) = E_0\, e^{-\beta L}, \qquad \boxed{\;E(L) = E_0\, e^{-\beta L} - L\;}`);
  assert.ok(real, "a function of L, with E_0 and β held");
  assert.ok(plotOf(String.raw`P(n) = K - (K - 1)\left(1 + \frac{n}{\tau}\right)^{-\alpha} .`), "a function of n");
  assert.equal(plotOf(String.raw`x_{n+1} = r x_n (1 - x_n)`), null, "a recurrence isn't a curve");
  assert.equal(plotOf(String.raw`\sum_{i=1}^n a_i = S`), null);
  assert.equal(plotOf(String.raw`\loopvar{i} = \begin{cases} 1 \\ 0 \end{cases}`), null);
  assert.equal(diagramOf("Mathematics", [], false), "lattice");
  assert.equal(diagramOf("Mathematics", [], true), "plot");
  // drawn: the curve's points follow f
  const d = draw("plot", { weights: [1, 0.5], links: [], budget: 800, random: rng(1), plot: curve });
  assert.ok(d.pts.length > 500 && d.anchors.length === 2);
  const lattice = draw("lattice", { weights: [1], links: [], budget: 800, random: rng(1), plot: null });
  assert.ok(lattice.pts.length > 300);
});

test("a topic's own macros are written out in its equations", () => {
  const d = readLatex(String.raw`\newcommand{\perf}{P} \def\En{E} \newcommand{\loopvar}[1]{x_{#1}} \begin{document} \[ \perf(n) = \perf_0 (1+r)^n \] \[ \Delta\En = 1 \] \end{document}`);
  assert.match(d.equations[0].tex, /^\s*P\s*\(n\) = \s*P\s*_0 \(1\+r\)\^n$/);
  assert.match(d.equations[1].tex, /\\Delta E/);
  assert.ok(plotOf(d.equations[0].tex));
});

test("every diagram draws without trouble, for a topic of one concept or of many", () => {
  for (const kind of ["bell", "factor", "field-lines", "network", "equilibrium", "helix", "tree", "argument", "plot", "lattice", "cluster"]) {
    for (const K of [1, 2, 18]) {
      const links = K > 1 ? Array.from({ length: K - 1 }, (_, i) => ({ a: i, b: i + 1, w: 3 })) : [];
      const d = draw(kind, { weights: Array.from({ length: K }, (_, i) => 1 - i / (K + 1)), links, budget: 600, random: rng(K), plot: null });
      assert.equal(d.anchors.length, K, kind);
      assert.ok(d.pts.every((p) => p.at.every(Number.isFinite) && p.size > 0 && p.alpha >= 0), `${kind}: finite points`);
    }
  }
});

test("the whole map is the same every time, and kept by what was written", () => {
  const w = demoWriting("mixed");
  const a = buildMap(w, "own");
  const b = buildMap(structuredClone(w), "own");
  assert.equal(a, b, "the same writing is the kept map");
  assert.equal(writingHash(w, "own"), writingHash(structuredClone(w), "own"));
  const c = buildMap({ ...w, papers: [...w.papers].reverse().reverse() }, "public");
  const d = buildMap(structuredClone({ ...w, papers: [...w.papers] }), "public");
  assert.deepEqual([...c.model.pos.home.slice(0, 3000)], [...d.model.pos.home.slice(0, 3000)]);
  assert.notEqual(writingHash(w, "own"), writingHash({ ...w, papers: w.papers.slice(1) }, "own"));
});

test("privacy: a public map (someone else's, signed out, a profile, \\share) has no draft in it, anywhere", () => {
  const w = writingOf(["psychometrics", "physics"], 3, 7, { drafts: 2 });
  w.drafts[0].title = "My secret draft title";
  w.drafts[0].latex += " secretdraftword ".repeat(30);
  const pub = buildMap(w, "public");
  const text = JSON.stringify({ topics: pub.topics, things: pub.things, spots: pub.spots });
  assert.doesNotMatch(text, /secret|draft:/i);
  assert.equal(pub.counts.drafts, 0);
  assert.ok(pub.things.every((t) => t.kind !== "draft"));
  const own = buildMap(w, "own");
  assert.equal(own.counts.drafts, 2, "the owner's own map has their drafts");
  assert.ok(own.spots.some((s) => s.text.includes("My secret draft title")));
});

test("edge cases: nothing, one paper, 200 papers in under 300ms", () => {
  const none = buildMap({ papers: [], ideas: [], drafts: [] }, "own");
  assert.equal(none.topics.length, 0);
  assert.equal(none.model.count, 0);
  const one = buildMap(writingOf(["biology"], 1, 3, { ideasPer: 0 }), "public");
  assert.equal(one.topics.length, 1);
  assert.equal(one.things.length, 1);
  assert.ok(one.model.count > 300, "one paper still draws");
  const many = demoWriting("200");
  const t = performance.now();
  const map = buildMap(many, "own", { phone: true });
  const ms = performance.now() - t;
  assert.ok(ms < 300, `200 papers took ${ms.toFixed(0)}ms`);
  assert.ok(map.topics.length >= 6 && map.topics.length <= 12);
  assert.ok(map.model.count < 45000, `${map.model.count} points`);
});
