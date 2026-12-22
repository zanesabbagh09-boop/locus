// Reading a LaTeX source for its author's world: what it says, without the commands. Pure, and never throws: broken
// LaTeX (a brace left open, an environment never closed) is read as far as it goes.
//
// From a source it keeps: the title, the abstract and keywords; the \section, \subsection and \paragraph titles;
// \emph, \textbf and \textit words and the names in brackets of definitions, theorems, models, propositions
// (defined terms); the titles of the works in the bibliography; the text of each paragraph, with its math taken
// out; and every display equation (\[ \], $$ $$, equation, align…), kept as LaTeX.

export type ReadDoc = {
  title: string;
  abstract: string;
  keywords: string[];
  sections: string[]; // [0] is "" (before the first section)
  terms: string[]; // \emph'd, \textbf'd and defined terms
  cited: string[]; // titles of works cited
  paragraphs: { text: string; section: number }[];
  equations: { tex: string; section: number }[];
  words: number; // paragraph words read (capped)
};

const DISPLAY_ENVS = "equation|equation\\*|align|align\\*|alignat|alignat\\*|gather|gather\\*|multline|multline\\*|eqnarray|eqnarray\\*|displaymath|flalign|flalign\\*";
const NAMED_ENVS = /\\begin\{(definition|theorem|lemma|proposition|corollary|model|conjecture|assumption|hypothesis|axiom|principle|claim|law)\*?\}\s*\[([^\]]{1,120})\]/gi;
// Commands whose arguments aren't words (dropped, arguments and all).
const DROP_ARG = new Set(
  "href cite citep citet citealp citeauthor citeyear ref eqref autoref cref Cref pageref label url includegraphics input include usepackage documentclass bibliographystyle bibliography vspace hspace setlength addtolength newcommand renewcommand providecommand def newtheorem theoremstyle hypersetup geometry pagestyle thispagestyle setcounter addtocounter footnotemark color textcolor colorbox fbox rule raisebox phantom hphantom vphantom kern newenvironment renewenvironment DeclareMathOperator graphicspath captionsetup".split(
    " ",
  ),
);

// The text inside the braces that open at s[i] ("{"), and where they close. Unclosed: to the end (never past a cap).
function group(s: string, i: number): [string, number] {
  if (s[i] !== "{") return ["", i];
  let depth = 0;
  for (let j = i; j < s.length && j < i + 20000; j++) {
    const ch = s[j];
    if (ch === "\\") {
      j++;
      continue;
    }
    if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return [s.slice(i + 1, j), j + 1];
  }
  const end = Math.min(s.length, i + 20000);
  return [s.slice(i + 1, end), end];
}

// The argument of the first \name{…} in s.
function arg(s: string, name: string): string {
  const at = s.search(new RegExp(`\\\\${name}\\*?\\s*(\\[[^\\]]*\\])?\\s*\\{`));
  if (at < 0) return "";
  const open = s.indexOf("{", at);
  return group(s, open)[0];
}

function env(s: string, name: string): string {
  const m = new RegExp(`\\\\begin\\{${name}\\}([\\s\\S]*?)(\\\\end\\{${name}\\}|$)`).exec(s);
  return m ? m[1] : "";
}

// LaTeX to plain words: math out, commands out (their word arguments kept), braces out.
export function plain(tex: string): string {
  let s = tex;
  s = s.replace(/\$\$[\s\S]*?\$\$/g, " ").replace(/\\\[[\s\S]*?\\\]/g, " ");
  s = s.replace(/\\\([\s\S]*?\\\)/g, " ");
  s = s.replace(/(^|[^\\])\$(?:\\\$|[^$])*?\$/g, "$1 ");
  s = s.replace(/\\(begin|end)\{[^}]*\}(\[[^\]]*\])?/g, " ");
  // commands that drop their argument
  s = s.replace(/\\([a-zA-Z@]+)\*?\s*((?:\[[^\]]*\])*)\s*(\{)?/g, (all, name: string, _opt: string, brace: string, offset: number) => {
    if (DROP_ARG.has(name) && brace) return `\u0000DROP${offset}\u0000{`;
    return brace ? " {" : " ";
  });
  // remove dropped groups
  let out = "";
  for (let i = 0; i < s.length; ) {
    if (s[i] === "\u0000") {
      const close = s.indexOf("\u0000", i + 1);
      const open = close < 0 ? -1 : close + 1;
      if (open > 0 && s[open] === "{") {
        i = group(s, open)[1];
        continue;
      }
      i = close < 0 ? s.length : close + 1;
      continue;
    }
    out += s[i++];
  }
  s = out;
  s = s.replace(/\\[%&_#$]/g, (m) => m[1]).replace(/\\\\/g, " ").replace(/[{}~^]/g, " ").replace(/``|''/g, '"').replace(/---?/g, " – ");
  s = s.replace(/\\./g, " ");
  return s.replace(/[ \t\r\f\v]+/g, " ").trim();
}

function stripComments(s: string): string {
  return s.replace(/(^|[^\\])%[^\n]*/g, "$1");
}

// The titles of cited works: in \emph or quotes if marked, else the part between the first and second full stop.
function citedTitles(bib: string): string[] {
  const out: string[] = [];
  for (const entry of bib.split(/\\bibitem/).slice(1)) {
    const body = entry.replace(/^\s*(\[[^\]]*\])?\s*\{[^}]*\}/, "");
    const marked = /\\(?:emph|textit|textsl)\s*\{([^}]{3,200})\}|``([^']{3,200})''|"([^"]{3,200})"/.exec(body);
    let title = marked ? (marked[1] ?? marked[2] ?? marked[3]) : "";
    if (!title) {
      const parts = plain(body).split(/\.\s+/);
      title = parts.length > 2 ? parts[1] : (parts[0] ?? "");
    }
    title = plain(title);
    if (title.length >= 3) out.push(title.slice(0, 200));
    if (out.length >= 200) break;
  }
  // BibTeX kept alongside (title = {…})
  for (const m of bib.matchAll(/title\s*=\s*[{"]([^}"]{3,200})[}"]/gi)) if (out.length < 200) out.push(plain(m[1]));
  return out;
}

export function readLatex(source: string, maxWords = 2500): ReadDoc {
  const doc: ReadDoc = { title: "", abstract: "", keywords: [], sections: [""], terms: [], cited: [], paragraphs: [], equations: [], words: 0 };
  if (typeof source !== "string" || !source) return doc;
  let s = stripComments(source.length > 400_000 ? source.slice(0, 400_000) : source);

  doc.title = plain(arg(s, "title"));
  doc.abstract = plain(env(s, "abstract") || arg(s, "abstract"));
  const keys = arg(s, "keywords") || env(s, "keywords") || (/\\textbf\{\s*key\s*words?:?\s*\}([^\n]*)/i.exec(s)?.[1] ?? "");
  doc.keywords = plain(keys)
    .split(/[,;·]|\\and/)
    .map((k) => k.trim())
    .filter((k) => k.length > 1)
    .slice(0, 20);

  // the body: after \begin{document}, without the abstract and the bibliography (read apart)
  const begin = s.indexOf("\\begin{document}");
  if (begin >= 0) s = s.slice(begin + 16);
  s = s.replace(/\\begin\{abstract\}[\s\S]*?(\\end\{abstract\}|$)/, " ");
  const bibAt = s.search(/\\begin\{thebibliography\}/);
  if (bibAt >= 0) {
    doc.cited = citedTitles(s.slice(bibAt));
    s = s.slice(0, bibAt);
  }
  s = s.replace(/\\end\{document\}[\s\S]*$/, "");

  // defined terms: the names in brackets, and \emph / \textbf / \textit words (short ones: terms, not sentences)
  for (const m of s.matchAll(NAMED_ENVS)) doc.terms.push(plain(m[2]));
  for (const m of s.matchAll(/\\(?:emph|textbf|textit)\s*\{/g)) {
    const [inner] = group(s, (m.index ?? 0) + m[0].length - 1);
    const words = plain(inner);
    if (words && words.split(/\s+/).length <= 5) doc.terms.push(words);
    if (doc.terms.length > 400) break;
  }

  // display equations out, kept (their own short macros written out: \perf is P); the place each one was is a
  // marker, so it's known which section holds it
  const macros = macrosOf(source);
  const eqs: string[] = [];
  const keep = (tex: string) => {
    const clean = expand(tex, macros).replace(/\\label\{[^}]*\}/g, "").replace(/\\(nonumber|notag)\b/g, "").trim();
    eqs.push(clean);
    return ` \u0001${eqs.length - 1}\u0001 `;
  };
  s = s.replace(new RegExp(`\\\\begin\\{(${DISPLAY_ENVS})\\}([\\s\\S]*?)(\\\\end\\{\\1\\}|$)`, "g"), (_a, _n, body: string) => keep(body));
  s = s.replace(/\\\[([\s\S]*?)(\\\]|$)/g, (_a, body: string) => keep(body));
  s = s.replace(/\$\$([\s\S]*?)(\$\$|$)/g, (_a, body: string) => keep(body));

  // sections
  const heads = /\\(section|subsection|subsubsection|paragraph)\*?\s*(\[[^\]]*\])?\s*\{/g;
  const cuts: { at: number; end: number; title: string }[] = [];
  for (const m of s.matchAll(heads)) {
    const open = (m.index ?? 0) + m[0].length - 1;
    const [title, end] = group(s, open);
    cuts.push({ at: m.index ?? 0, end, title: plain(title) });
    if (cuts.length > 500) break;
  }
  const pieces: { text: string; section: number }[] = [];
  let from = 0;
  cuts.forEach((cut, n) => {
    pieces.push({ text: s.slice(from, cut.at), section: n === 0 ? 0 : n });
    doc.sections.push(cut.title);
    from = cut.end;
  });
  pieces.push({ text: s.slice(from), section: cuts.length });

  // paragraphs and equations, in order, until enough words are read
  for (const piece of pieces) {
    for (const m of piece.text.matchAll(/\u0001(\d+)\u0001/g)) {
      const tex = eqs[Number(m[1])];
      if (tex && doc.equations.length < 400) doc.equations.push({ tex, section: piece.section });
    }
    if (doc.words >= maxWords) continue;
    for (const raw of piece.text.split(/\n\s*\n|\\par\b/)) {
      const text = plain(raw.replace(/\u0001\d+\u0001/g, " "));
      if (!text) continue;
      const n = text.split(/\s+/).length;
      if (n < 3) continue;
      doc.paragraphs.push({ text, section: piece.section });
      doc.words += n;
      if (doc.words >= maxWords) break;
    }
  }
  return doc;
}

// The short macros someone defined with no arguments (\newcommand{\perf}{P}, \def\En{E}): name to what it writes.
function macrosOf(source: string): Map<string, string> {
  const out = new Map<string, string>();
  const re = /\\(?:(?:re)?newcommand\*?|providecommand|DeclareMathOperator\*?)\s*\{?\\([a-zA-Z]+)\}?\s*(\[\d\])?\s*\{|\\def\s*\\([a-zA-Z]+)\s*\{/g;
  for (const m of source.slice(0, 200_000).matchAll(re)) {
    const name = m[1] ?? m[3];
    if (m[2] && m[2] !== "[0]") continue; // (takes arguments: left as it is)
    const open = (m.index ?? 0) + m[0].length - 1;
    const [body] = group(source, open);
    if (body.length <= 60 && !body.includes("#") && out.size < 200) out.set(name, body.trim());
  }
  return out;
}

// Writes someone's macros out in a piece of LaTeX (a few rounds, for one made of another).
function expand(tex: string, macros: Map<string, string>): string {
  if (!macros.size) return tex;
  let s = tex;
  for (let round = 0; round < 3; round++) {
    const next = s.replace(/\\([a-zA-Z]+)(?![a-zA-Z])/g, (all, name: string) => (macros.has(name) ? (/^(\\?[a-zA-Z]+|[a-zA-Z](_\{?\w+\}?)?)$/.test(macros.get(name)!) ? ` ${macros.get(name)} ` : `{${macros.get(name)}}`) : all));
    if (next === s) break;
    s = next;
  }
  return s;
}
