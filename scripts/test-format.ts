// npx -y tsx scripts/test-format.ts: formatting a selection wraps just that text in the right LaTeX, takes a
// format off when it's applied again, replaces a size or color instead of nesting, uses the math forms in math,
// keeps paragraphs across paragraphs, adds packages once, and never cuts a command or brace pair in two.
import { analyze, applyFormat, activeFormats, unavailable, type Format } from "../lib/latex/formatSelection";
import { withCover, NEW_COVER } from "../lib/cover/cover";

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok || !detail ? "" : `\n     ${detail}`}`);
  if (!ok) failed++;
};
const doc = (body: string) => `\\documentclass{article}\n\\begin{document}\n${body}\n\\end{document}\n`;
const bodyOf = (s: string) => s.slice(s.indexOf("\\begin{document}") + 17, s.indexOf("\n\\end{document}"));
const preambleOf = (s: string) => s.slice(0, s.indexOf("\\begin{document}"));

// select `part` (the n-th time it appears in the body) and apply formats one after another
function run(body: string, part: string, ...formats: Format[]) {
  let src = doc(body);
  const at = src.indexOf(part, src.indexOf("\\begin{document}"));
  let start = at;
  let end = at + part.length;
  for (const f of formats) {
    const a = analyze(src, start, end);
    if (!a.ok) return { src, reason: a.reason, start, end };
    ({ source: src, start, end } = applyFormat(src, a.sel, f));
  }
  return { src, reason: "", start, end };
}

const B: Format = { kind: "bold" };
const I: Format = { kind: "italic" };
const U: Format = { kind: "underline" };

let r = run("Some words here.", "words", B);
check("bold", bodyOf(r.src) === "Some \\textbf{words} here.", bodyOf(r.src));
check("the selection stays on the text", r.src.slice(r.start, r.end) === "words");
r = run("Some words here.", "words", B, B);
check("bold twice: off again", bodyOf(r.src) === "Some words here.", bodyOf(r.src));
r = run("Some \\textbf{words} here.", "\\textbf{words}", B);
check("selecting the wrapper too: off", bodyOf(r.src) === "Some words here.", bodyOf(r.src));
r = run("Some words here.", "words", B, I, U);
check("three formats nest (each new one closest to the text)", bodyOf(r.src) === "Some \\textbf{\\textit{\\underline{words}}} here.", bodyOf(r.src));
r = run("Some words here.", "words", B, I, U, I);
check("taking the middle one off", bodyOf(r.src) === "Some \\textbf{\\underline{words}} here.", bodyOf(r.src));

r = run("Some words here.", "words", { kind: "size", value: "large" });
check("size", bodyOf(r.src) === "Some {\\large words} here.", bodyOf(r.src));
r = run("Some words here.", "words", { kind: "size", value: "large" }, { kind: "size", value: "Huge" });
check("another size replaces it", bodyOf(r.src) === "Some {\\Huge words} here.", bodyOf(r.src));
r = run("Some words here.", "words", { kind: "size", value: "large" }, { kind: "size", value: "14pt" });
check("custom pt size replaces it", bodyOf(r.src) === "Some {\\fontsize{14}{16.8}\\selectfont words} here.", bodyOf(r.src));
r = run("Some words here.", "words", { kind: "size", value: "14pt" }, { kind: "size", value: "14pt" });
check("the same size again: off", bodyOf(r.src) === "Some words here.", bodyOf(r.src));

r = run("Some words here.", "words", { kind: "color", value: "#7a1f1f" });
check("color", bodyOf(r.src) === "Some \\textcolor[HTML]{7A1F1F}{words} here.", bodyOf(r.src));
check("xcolor added", /\\usepackage\{xcolor\}/.test(preambleOf(r.src)));
r = run("Some words here.", "words", { kind: "color", value: "#7a1f1f" }, { kind: "color", value: "#111184" });
check("another color replaces it", bodyOf(r.src) === "Some \\textcolor[HTML]{111184}{words} here.", bodyOf(r.src));
check("xcolor once", (r.src.match(/usepackage\{xcolor\}/g) || []).length === 1);
r = run("Some words here.", "words", { kind: "color", value: "#7a1f1f" }, { kind: "color", value: null });
check("color off", bodyOf(r.src) === "Some words here.", bodyOf(r.src));

r = run("Some words here.", "words", { kind: "highlight", value: "#FFF59D" });
check("highlight one word: colorbox", bodyOf(r.src) === "Some \\colorbox[HTML]{FFF59D}{\\color[HTML]{111111}words} here.", bodyOf(r.src));
r = run("Some words here.", "Some words", { kind: "highlight", value: "#FFF59D" });
check("highlight words: soul's \\hl", bodyOf(r.src) === "{\\definecolor{locushl}{HTML}{FFF59D}\\sethlcolor{locushl}\\color[HTML]{111111}\\hl{Some words}} here.", bodyOf(r.src));
check("soul added", /\\usepackage\{soul\}/.test(preambleOf(r.src)));
r = run("Some words here.", "words", { kind: "highlight", value: "#FFF59D" }, { kind: "highlight", value: "#1E3A5F" });
check("another highlight replaces it, with white words on dark", bodyOf(r.src) === "Some \\colorbox[HTML]{1E3A5F}{\\color[HTML]{FFFFFF}words} here.", bodyOf(r.src));
r = run("Some words here.", "words", { kind: "highlight", value: "#FFF59D" }, { kind: "highlight", value: "#FFF59D" });
check("highlight word off", bodyOf(r.src) === "Some words here.", bodyOf(r.src));
r = run("Some words here.", "Some words", { kind: "highlight", value: "#FFF59D" }, { kind: "highlight", value: "#FFF59D" });
check("highlight words off", bodyOf(r.src) === "Some words here.", bodyOf(r.src));

r = run("Some words here.", "words", { kind: "font", value: "EB Garamond" });
check("font", bodyOf(r.src) === "Some {\\fontencoding{T1}\\fontfamily{EBGaramond-LF}\\selectfont words} here.", bodyOf(r.src));
check("its package in the fonts block", /% fonts for the cover[\s\S]*\\usepackage\{ebgaramond\}[\s\S]*% fonts: end/.test(preambleOf(r.src)));
r = run("Some words here.", "words", { kind: "font", value: "EB Garamond" }, { kind: "font", value: "Charter" });
check("another font replaces it", bodyOf(r.src) === "Some {\\fontencoding{T1}\\fontfamily{XCharter-TLF}\\selectfont words} here.", bodyOf(r.src));
check("the unused font's package goes", !/ebgaramond/.test(r.src) && /XCharter/.test(preambleOf(r.src)));
r = run("Some words here.", "words", { kind: "font", value: "Charter" }, { kind: "font", value: "Charter" });
check("the same font again: off, and the fonts block goes", bodyOf(r.src) === "Some words here." && !/fonts for the cover/.test(r.src), r.src);

// math
r = run("Let $x + y$ be.", "x", B);
check("bold in math: \\boldsymbol", bodyOf(r.src) === "Let $\\boldsymbol{x} + y$ be.", bodyOf(r.src));
check("amsmath added", /\\usepackage\{amsmath\}/.test(preambleOf(r.src)));
r = run("Let $x + y$ be.", "x", I);
check("italic in math: \\mathit", bodyOf(r.src) === "Let $\\mathit{x} + y$ be.", bodyOf(r.src));
r = run("Let $x + y$ be.", "x", { kind: "color", value: "#2F5D3A" });
check("color in math: \\color", bodyOf(r.src) === "Let ${\\color[HTML]{2F5D3A}x} + y$ be.", bodyOf(r.src));
r = run("Let $x + y$ be.", "x", { kind: "color", value: "#2F5D3A" }, { kind: "color", value: "#111111" });
check("math color replaced", bodyOf(r.src) === "Let ${\\color[HTML]{111111}x} + y$ be.", bodyOf(r.src));
r = run("\\begin{equation}\nk = b\n\\end{equation}", "k", B);
check("in an equation too", bodyOf(r.src).includes("\\boldsymbol{k} = b"), bodyOf(r.src));
r = run("\\begin{equation}\nk = b\n\\end{equation}", "uati", B);
check("inside an environment's name: refused", r.reason === "select text, not a name or label", r.reason || bodyOf(r.src));
r = run("See \\ref{sec:intro} now.", "intro", B);
check("inside a label: refused", r.reason === "select text, not a name or label", r.reason || bodyOf(r.src));
{
  const s = doc("Let $x$ be.");
  const at = s.indexOf("$x$") + 1;
  const m = analyze(s, at, at + 1);
  check("size not offered in math", m.ok && unavailable(m.sel, "size") === "not in math");
}
r = run("Let $x$ be.", "$x$", B);
check("all of $x$ in text: \\textbf around it", bodyOf(r.src) === "Let \\textbf{$x$} be.", bodyOf(r.src));

// paragraphs
r = run("First para.\n\nSecond para.", "First para.\n\nSecond para.", B);
check("bold across paragraphs: a group with \\par", bodyOf(r.src) === "{\\bfseries First para.\n\nSecond para.\\par}", bodyOf(r.src));
r = run("First para.\n\nSecond para.", "First para.\n\nSecond para.", B, B);
check("and off again", bodyOf(r.src) === "First para.\n\nSecond para.", bodyOf(r.src));
r = run("First para.\n\nSecond para.", "First para.\n\nSecond para.", { kind: "color", value: "#7A1F1F" });
check("color across paragraphs", bodyOf(r.src) === "{\\color[HTML]{7A1F1F}First para.\n\nSecond para.\\par}", bodyOf(r.src));
r = run("First para.\n\nSecond para.", "First para.\n\nSecond para.", { kind: "size", value: "small" }, { kind: "size", value: "large" });
check("size across paragraphs, replaced", bodyOf(r.src) === "{\\large First para.\n\nSecond para.\\par}", bodyOf(r.src));
{
  const s = doc("First para.\n\nSecond para.");
  const at = s.indexOf("First");
  const m = analyze(s, at, s.indexOf("para.\n\\end") + 5);
  check("no underline across paragraphs", m.ok && unavailable(m.sel, "underline") !== null);
}

// never break the LaTeX
r = run("Some \\textbf{bold words} here.", "bold words} he", I);
check("a selection cutting a brace pair grows to the whole command", bodyOf(r.src) === "Some \\textit{\\textbf{bold words} here}.", bodyOf(r.src));
r = run("See \\cite{knuth} now.", "ite{kn", B);
check("inside a command: the whole command", bodyOf(r.src) === "See \\textbf{\\cite{knuth}} now.", bodyOf(r.src));
r = run("Some words here.", "ords", B);
check("part of a word: the whole word", bodyOf(r.src) === "Some \\textbf{words} here.", bodyOf(r.src));
r = run("Let $x + y$ be big.", "y$ be", B);
check("cutting math: the whole math", bodyOf(r.src) === "Let \\textbf{$x + y$ be} big.", bodyOf(r.src));
r = run("\\begin{itemize}\n\\item one\n\\item two\n\\end{itemize}\nafter", "two\n\\end{itemize}\nafter", B);
check("cutting an environment: refused", r.reason === "select whole words", r.reason || bodyOf(r.src));
r = run("Some words % a note\nmore", "words % a no", B);
check("ending inside a comment: refused", r.reason !== "", r.reason || bodyOf(r.src));
{
  const s = doc("x");
  const m = analyze(s, 0, 10);
  check("the preamble can't be formatted", !m.ok && m.reason === "select text in the paper's body");
}
{
  const s = withCover(doc("Body."), { ...NEW_COVER, layout: "minimal" }, { title: "T", author: "A", abstract: "", pageAspect: 0.77 });
  const at = s.indexOf("\\centering");
  const m = analyze(s, at, at + 5);
  check("the cover's block points to \\cover", !m.ok && m.reason.includes("\\cover"));
}
{
  const s = doc("Some \\textcolor[HTML]{7A1F1F}{\\textbf{words}} here.");
  const at = s.indexOf("words");
  const m = analyze(s, at, at + 5);
  const f = m.ok ? activeFormats(m.sel) : {};
  check("reads the formats already on it", f.bold === true && f.color === "#7A1F1F" && !f.italic, JSON.stringify(f));
}
r = run("\\section{Introduction}\nText.", "section", B);
check("a command's name: with its argument, in the paragraph form", bodyOf(r.src) === "{\\bfseries \\section{Introduction}\\par}\nText.", bodyOf(r.src));
r = run("\\begin{itemize}\n\\item one\n\\item two\n\\end{itemize}", "\\begin{itemize}\n\\item one\n\\item two\n\\end{itemize}", { kind: "color", value: "#7A1F1F" });
check("a whole list: the paragraph form", bodyOf(r.src) === "{\\color[HTML]{7A1F1F}\\begin{itemize}\n\\item one\n\\item two\n\\end{itemize}\\par}", bodyOf(r.src));
{
  // escaped braces and dollars aren't structure
  r = run("Costs \\$5 and \\{a\\} set.", "\\$5 and \\{a\\}", B);
  check("escaped \\$ and \\{ are plain text", bodyOf(r.src) === "Costs \\textbf{\\$5 and \\{a\\}} set.", bodyOf(r.src));
}

console.log(failed ? `\n${failed} failed` : "\nall ok");
process.exit(failed ? 1 : 0);
