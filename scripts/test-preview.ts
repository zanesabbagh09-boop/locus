// npx -y tsx scripts/test-preview.ts: math in a preview of a paper (a feed row, a card, a search result, a share
// image, an email) is drawn from the math's own LaTeX, whole. The case that started it: a paper whose first line
// holds $1.01^{365} \approx 37.8$ showed "1.01³6537.8" on Discover, because the excerpt stored beside it had been
// cut by an older cutter that took the braces and the commands out of math.
//   - cutting: excerptFrom keeps math whole, and never ends inside it;
//   - which previews are cut again from the source, and that a list asks the server for exactly those;
//   - drawing: ^{…}, _{…}, \approx, \frac and \sqrt each reach KaTeX as written and come back as real math;
//   - where KaTeX's HTML can't go (a share image, an email, a page's description): the same math as characters.
import { abstractFrom, excerptFrom, needsSource, previewParts } from "../lib/tex/abstract";
import { headings } from "../lib/tex/headings";
import { inSource } from "../lib/design/inSource";
import { spellOut } from "../lib/tex/macros";
import { extractFragments } from "../lib/publications/extractFragments";
import { drawPreview } from "../lib/tex/draw";
import { plainSummary, texToPlain } from "../lib/tex/plain";
import { withTrueExcerpts } from "../lib/publications/excerpts";

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok || !detail ? "" : `\n     ${detail}`}`);
  if (!ok) failed++;
};

// ---------- cutting ----------

const SOURCE = String.raw`\documentclass{article}
\usepackage{amsmath}
\title{there IS a skill ceiling}
\author{A. Writer}
\begin{document}
\maketitle
\section{The claim}
A popular claim says that if you get 1\% better every day, you will be about 37 times better after a year. The
arithmetic is right: $1.01^{365} \approx 37.8$. With $x_{ij}$ for day $i$ and skill $j$, the mean is
$\frac{a+b}{c}$ and its spread $\sqrt{x+1}$.
\end{document}`;
const cut = excerptFrom(SOURCE);
check("an excerpt keeps its math whole", cut.includes(String.raw`$1.01^{365} \approx 37.8$`), cut);
check("…and its words lose only their LaTeX (\\% stays for the card to read)", cut.startsWith(String.raw`A popular claim says that if you get 1\% better every day`), cut);
check("…headings and the title block aren't in it", !/skill ceiling|Writer|The claim/.test(cut), cut);
const long = excerptFrom(String.raw`\begin{document}${"word ".repeat(46)}$\frac{a+b}{c} \approx \sqrt{x_{ij}^{365}+1}$ and more words after it.\end{document}`);
check("an excerpt never ends inside math", (long.match(/\$/g) ?? []).length % 2 === 0, long);

// What the older cutter stored for that paper (read from the live row; nothing rewrites it).
const STORED = "A popular claim says that if you get 1\\% better every day, you will be about 37 times better after a year. The arithmetic is right: $1.01^ 365 37.8$.";
check("a stored excerpt with math is cut again from the source", needsSource("", STORED));
check("…one with no math is used as it is", !needsSource("", "Begin writing your article here."));
check("…and a paper with an abstract never needs it", !needsSource("We show $x^2$ is convex.", STORED));

// ---------- a list asks the server for exactly the excerpts it can't trust ----------

async function lists() {
  const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
  const rows = [
    { id: id(1), updatedAt: 5, abstract: "", excerpt: STORED },
    { id: id(2), updatedAt: 5, abstract: "An abstract with $x^{2}$.", excerpt: "$y^ 22$" },
    { id: id(3), updatedAt: 5, abstract: "", excerpt: "Only words here." },
    { id: id(4), updatedAt: 5, abstract: "", excerpt: "$z^ 10$ again" },
  ];
  const asked: string[] = [];
  const world = globalThis as unknown as { window?: unknown; fetch: unknown };
  const real = world.fetch;
  world.window = {}; // (the list code runs in a browser; on the server lib/publications/server.ts reads the sources itself)
  world.fetch = async (url: string) => {
    asked.push(url);
    return url.includes(id(4)) ? new Response("no", { status: 503 }) : Response.json({ excerpt: cut });
  };
  const out = await withTrueExcerpts(rows);
  check("a list asks the server only for excerpts with math and no abstract", asked.length === 2 && asked[0] === `/api/excerpt/${id(1)}?v=5` && asked[1] === `/api/excerpt/${id(4)}?v=5`, asked.join(" "));
  check("…and shows the one cut from the source", out[0].excerpt === cut && out[1].excerpt === "$y^ 22$" && out[2].excerpt === "Only words here.");
  check("…keeping the stored one when the server can't be reached", out[3].excerpt === "$z^ 10$ again");
  check("…without changing the rows it was given", rows[0].excerpt === STORED);
  await withTrueExcerpts(rows);
  check("…and asks once a paper (a failure is asked again)", asked.length === 3 && asked[2] === `/api/excerpt/${id(4)}?v=5`, asked.join(" "));
  world.fetch = real;
  world.window = undefined;
}

// ---------- drawing ----------

// KaTeX writes what it understood beside what it draws (MathML, for screen readers): that's what is checked here,
// so a pass means KaTeX read the script, the fraction and the root as such, not that some characters came out.
const understood = (tex: string) => {
  const m = drawPreview(`$${tex}$`).find((p) => p.math);
  return m && m.math && m.html ? m.html : "";
};
function drawing() {
  const sup = understood(String.raw`1.01^{365} \approx 37.8`);
  check("^{365}: one superscript holding all three digits", sup.includes("<msup><mn>1.01</mn><mn>365</mn></msup>"), sup.slice(0, 300));
  check("\\approx: the relation, not dropped", sup.includes("<mo>≈</mo>") && sup.includes("<mn>37.8</mn>"));
  check("…and it's drawn, not only described", sup.includes('class="katex-html"') && sup.includes("msupsub"));
  const sub = understood(String.raw`x_{ij}`);
  check("_{ij}: one subscript holding both letters", sub.includes("<msub><mi>x</mi><mrow><mi>i</mi><mi>j</mi></mrow></msub>"), sub.slice(0, 300));
  const frac = understood(String.raw`\frac{a+b}{c}`);
  check("\\frac: a fraction with its numerator and denominator", frac.includes("<mfrac><mrow><mi>a</mi><mo>+</mo><mi>b</mi></mrow><mi>c</mi></mfrac>") && frac.includes("frac-line"), frac.slice(0, 300));
  const root = understood(String.raw`\sqrt{x+1}`);
  check("\\sqrt: a root over its whole argument", root.includes("<msqrt><mrow><mi>x</mi><mo>+</mo><mn>1</mn></mrow></msqrt>") && root.includes("sqrt"), root.slice(0, 300));
  const all = understood(String.raw`\frac{a_{ij}^{365}}{\sqrt{b}} \approx c`);
  check("all five together", ["<mfrac>", "<msubsup>", "<msqrt>", "<mo>≈</mo>"].every((x) => all.includes(x)), all.slice(0, 400));

  const row = drawPreview(cut);
  const drawn = row.filter((p) => p.math);
  check("the excerpt from the source: every piece of math drawn by KaTeX", drawn.length >= 2 && drawn.every((p) => p.math && p.html !== null), JSON.stringify(row.map((p) => (p.math ? "math" : p.text))));
  check("…the first as 1.01 to the 365, about 37.8", drawn[0].math && !!drawn[0].html && drawn[0].html.includes("<msup><mn>1.01</mn><mn>365</mn></msup><mo>≈</mo><mn>37.8</mn>"));
  check("…its period kept with it", drawn[0].math && drawn[0].after === ".");
  check("…and \\% in the words is a percent sign", row[0].math === false && row[0].text.includes("1% better"));
  check("math is never cut up on the way to KaTeX", previewParts(String.raw`so $\frac{a_{ij}^{365}}{\sqrt{b}} \approx c$.`).some((p) => p.math && p.tex === String.raw`\frac{a_{ij}^{365}}{\sqrt{b}} \approx c`));

  // The stored excerpt itself, if the source couldn't be read: never "1.01³65", never half-drawn.
  const old = drawPreview(STORED).find((p) => p.math);
  check("the old stored excerpt, if it must be shown: readable text, the exponent whole", !!old && old.math && old.html === null && old.text === "1.01³⁶⁵ 37.8", JSON.stringify(old));
  const broken = drawPreview(String.raw`so $\frac{a}{$ it goes`);
  check("math KaTeX can't draw is text too", broken.every((p) => !p.math || p.html === null) && !JSON.stringify(broken).includes("katex-error"));
}

// ---------- where KaTeX's HTML can't go: share images, emails, descriptions ----------

function characters() {
  check("^{365} and \\approx as characters", texToPlain(String.raw`$1.01^{365} \approx 37.8$`) === "1.01³⁶⁵ ≈ 37.8", texToPlain(String.raw`$1.01^{365} \approx 37.8$`));
  check("_{ij}", texToPlain(String.raw`$x_{ij}$`) === "xᵢⱼ", texToPlain(String.raw`$x_{ij}$`));
  check("\\frac", texToPlain(String.raw`$\frac{a+b}{c}$`) === "(a+b)/c", texToPlain(String.raw`$\frac{a+b}{c}$`));
  check("\\sqrt", texToPlain(String.raw`$\sqrt{x+1}$`) === "√(x+1)" && texToPlain(String.raw`$\sqrt{x}$`) === "√x", `${texToPlain(String.raw`$\sqrt{x+1}$`)} ${texToPlain(String.raw`$\sqrt{x}$`)}`);
  const summary = plainSummary(cut, 400);
  check("a share image's summary, from the source", summary.includes("1.01³⁶⁵ ≈ 37.8") && summary.includes("1% better") && !/[\\$]/.test(summary), summary);
}

// ---------- a paper's own abstract, read from its source for its page ----------

function abstracts() {
  const source = String.raw`\documentclass{article}
\newtheorem{proposition}{Proposition}
\begin{document}
\begin{abstract}
The arithmetic is right: $1.01^{365} \approx 37.8$. % not this
A ceiling leaves 110 days (Proposition~\ref{p:budget}), as Section~\ref{s:curves} and \eqref{eq:law} show.
\end{abstract}
\section{The claim}\label{s:claim}
\begin{equation}\label{eq:law} a = b \end{equation}
\section*{An aside}
\section{Three honest curves}\label{s:curves}
\begin{proposition}\label{p:budget} b \end{proposition}
\end{document}`;
  const read = abstractFrom(source);
  check("an abstract from the source: math untouched, comments gone", read.startsWith(String.raw`The arithmetic is right: $1.01^{365} \approx 37.8$. A ceiling`), read);
  check("…its references given the paper's own numbers", read.includes("(Proposition 1)") && read.includes("Section 2 and"), read);
  check("…one it can't number just goes, never a ?", !read.includes("eqref") && !read.includes("?") && read.endsWith("show."), read);
  check("no abstract in the source: nothing", abstractFrom(String.raw`\begin{document}hello\end{document}`) === "");
}

// ---------- the paper's own macros, outside the paper ----------

function macros() {
  const source = String.raw`\documentclass{article}
% \newcommand{\no}{wrong}
\newcommand{\norm}[1]{\left\lVert #1\right\rVert}
\newcommand{\inner}[2]{\langle #1, #2 \rangle}
\newcommand{\Lp}[1][2]{L^{#1}}
\newcommand\R{\mathbb{R}}
\def\half#1{\frac{#1}{2}}
\DeclareMathOperator{\tr}{tr}
\DeclareMathOperator*{\argmax}{arg\,max}
\DeclarePairedDelimiter{\abs}{\lvert}{\rvert}
\newcommand{\again}{\again x}
\begin{document}
\begin{abstract}We prove $\norm{Au} \le C\,\abs{\tr A}$ on $\R^n$.\end{abstract}
\begin{theorem}For all $u$, $\norm{Au} \le \norm{u}$.\end{theorem}
\end{document}`;
  const out = (t: string) => spellOut(t, source);
  const read = abstractFrom(source);
  check("macros: an abstract keeps its norms, bars and operators", read === String.raw`We prove $\left\lVert Au\right\rVert \le C\,\left\lvert \operatorname{tr} A \right\rvert$ on $\mathbb{R}^n$.`, read);
  check("macros: …and KaTeX draws every piece of it", drawPreview(read).every((p) => !p.math || p.html !== null));
  check("macros: two arguments, one inside another", out(String.raw`\inner{\norm{a}}{b}`) === String.raw`\langle \left\lVert a\right\rVert, b \rangle`, out(String.raw`\inner{\norm{a}}{b}`));
  check("macros: a default argument, given or not", out(String.raw`\Lp, \Lp[p]`) === "L^{2}, L^{p}", out(String.raw`\Lp, \Lp[p]`));
  check("macros: \\def, a bare argument, a starred operator", out(String.raw`\half x \argmax`) === String.raw`\frac{x}{2} \operatorname*{arg\,max}`, out(String.raw`\half x \argmax`));
  check("macros: one in a comment isn't one; longer names aren't it", out(String.raw`\no \Rho`) === String.raw`\no \Rho`);
  check("macros: one that calls itself stops", out(String.raw`\again`).length < 100);
  const card = extractFragments(source)[0];
  check("macros: a theorem that uses them gets its card", card?.kind === "theorem" && card.tex.includes(String.raw`\lVert Au`), JSON.stringify(card));
}

// ---------- a paper's headings, and what it says about its own page ----------

function structure() {
  const list = headings(String.raw`\documentclass{article}
\begin{document}
\section*{Preface}
\section{Why \emph{bread} rises}\label{s:why}
\subsection[Short]{Yeast} % \section{not this}
\subsection{Sugar}
\section{Ovens}
\subsubsection{Skipped a level}
\appendix
\section{Tables}
\subsection{More}
\end{document}`).map((h) => `${h.number}|${h.level}|${h.title}`);
  check("headings: numbered as LaTeX does, braces inside a title kept", list.join(";") === String.raw`|1|Preface;1|1|Why \emph{bread} rises;1.1|2|Yeast;1.2|2|Sugar;2|1|Ovens;2.0.1|3|Skipped a level;A|1|Tables;A.1|2|More`, list.join(";"));
  const own = (cls: string, pre = "") => JSON.stringify(inSource(`\\documentclass${cls}{article}\n${pre}\n\\begin{document}\\setlength{\\textwidth}{3in}`));
  check("the page: nothing said, nothing taken over", own("") === "{}" && own("[twocolumn]", "\\usepackage{geometry}") === "{}", own("[twocolumn]", "\\usepackage{geometry}"));
  check("the page: class options", own("[11pt, a4paper,landscape]") === '{"size":"11pt","paper":"a4paper","landscape":true}', own("[11pt, a4paper,landscape]"));
  check("the page: one margin is named, several are by hand", own("", "\\usepackage[margin=2cm]{geometry}") === '{"margins":"2cm"}' && own("", "\\geometry{left=2cm, right=3cm, letterpaper}") === '{"margins":"by hand","paper":"letterpaper"}', own("", "\\geometry{left=2cm, right=3cm, letterpaper}"));
  check("the page: a comment sets nothing", own("", "% \\usepackage[margin=2cm]{geometry}") === "{}");
  check("the page: lengths and fullpage", own("", "\\setlength{\\textwidth}{6in}") === '{"margins":"by hand","byHand":true}' && own("", "\\usepackage{amsmath,fullpage}") === '{"margins":"by hand","byHand":true}');
}

lists().then(() => {
  structure();
  macros();
  drawing();
  characters();
  abstracts();
  console.log(failed ? `\n${failed} failed` : "\nall ok");
  process.exit(failed ? 1 : 0);
});
