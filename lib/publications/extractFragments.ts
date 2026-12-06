// Taking fragments out of a paper's LaTeX (see fragments.ts). Each one is checked with KaTeX, which is what
// Discover draws them with, so a piece that wouldn't draw is never saved. Loaded only when publishing.
import katex from "katex";
import "katex/contrib/mhchem"; // the same KaTeX Discover draws with (MathText), \ce{…} included
import { FRAGMENT_LIMITS, type Fragment } from "./fragments";

// The usual theorem-like environments and what they're called. \newtheorem in the paper adds its own.
const KNOWN: Record<string, string> = {
  theorem: "Theorem", thm: "Theorem", lemma: "Lemma", lem: "Lemma", proposition: "Proposition", prop: "Proposition",
  corollary: "Corollary", cor: "Corollary", definition: "Definition", defn: "Definition", def: "Definition",
  conjecture: "Conjecture", conj: "Conjecture", claim: "Claim", axiom: "Axiom", postulate: "Postulate", principle: "Principle", law: "Law",
};

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Drop LaTeX comments (a % that isn't \%) to the end of the line.
const uncomment = (s: string) => s.replace(/(^|[^\\])%.*$/gm, "$1");

// "\\[2pt]" is a line break with extra space, not the start of display math. Drop the spacing,
// so the "\[" inside it can't be read as one. (Reads backslash pairs properly: "\\\[" stays a real "\[".)
function dropBreakSpacing(s: string) {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    if (s[i] !== "\\") {
      out += s[i];
      continue;
    }
    if (s[i + 1] !== "\\") {
      out += s.slice(i, i + 2); // any other command or escape: keep it whole
      i++;
      continue;
    }
    out += "\\\\";
    let j = i + 2;
    if (s[j] === "*") j++;
    let k = j;
    while (s[k] === " ") k++;
    const close = s[k] === "[" ? s.indexOf("]", k) : -1;
    i = close > k && close - k <= 16 ? close : j - 1; // skip "[2pt]"; otherwise carry on after the "\\"
  }
  return out;
}

// Simple macros the paper defines with no arguments (\newcommand{\R}{\mathbb{R}}), so KaTeX can draw them.
function zeroArgMacros(preamble: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of preamble.matchAll(/\\(?:re)?newcommand\*?\s*\{?\\([a-zA-Z]+)\}?\s*\{((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)\}/g)) {
    out[`\\${m[1]}`] = m[2];
  }
  for (const m of preamble.matchAll(/\\DeclareMathOperator\*?\s*\{\\([a-zA-Z]+)\}\s*\{([^{}]*)\}/g)) {
    out[`\\${m[1]}`] = `\\operatorname{${m[2]}}`;
  }
  return out;
}

// Does KaTeX draw this without an error? (With the paper's own simple macros.)
function draws(tex: string, display: boolean, macros: Record<string, string>) {
  try {
    katex.renderToString(tex, { displayMode: display, throwOnError: true, macros: { ...macros }, strict: "ignore" });
    return true;
  } catch {
    return false;
  }
}

// Spell out the paper's zero-argument macros, so the saved piece draws on its own later.
function expand(tex: string, macros: Record<string, string>) {
  let out = tex;
  for (let pass = 0; pass < 3; pass++) {
    for (const [name, body] of Object.entries(macros)) {
      out = out.replace(new RegExp(`${escapeRe(name)}(?![a-zA-Z])`, "g"), () => body);
    }
  }
  return out;
}

// Labels, references and citations mean nothing outside the paper.
const unref = (s: string) =>
  s
    .replace(/\\label\{[^}]*\}/g, "")
    .replace(/(?:,?\s*(?:see|cf\.)\s*)?~?\\(?:cite[pt]?|citep|citet|nocite)(?:\[[^\]]*\])?\{[^}]*\}/g, "")
    .replace(/~?\\(?:eqref|ref|cref|Cref|autoref|pageref)\{[^}]*\}/g, "");

// A statement's words, outside its $math$: keep the words of styled text, drop other commands.
function plainText(s: string) {
  return s
    .replace(/\\(?:ldots|dots|textellipsis)\b/g, "…")
    .replace(/\\([&%#_])/g, "$1")
    .replace(/``/g, "“")
    .replace(/''/g, "”")
    .replace(/\\(?:textbf|textit|emph|textrm|textsf|texttt|underline|text|mbox)\{([^{}]*)\}/g, "$1")
    .replace(/\\\\(?:\[[^\]]*\])?/g, " ")
    .replace(/\\(?:item)\b/g, " • ")
    .replace(/\\begin\{(?:itemize|enumerate)\}|\\end\{(?:itemize|enumerate)\}/g, " ")
    .replace(/\\(?:quad|qquad|noindent|medskip|smallskip|bigskip|par)\b/g, " ")
    .replace(/\\[a-zA-Z]+\*?(?:\[[^\]]*\])?(?:\{([^{}]*)\})?/g, (_, arg) => arg ?? "")
    .replace(/[{}]/g, "")
    .replace(/~/g, " ");
}

// Display math inside a statement → $$…$$ (MathText draws it); its words cleaned around the math.
function statementText(body: string) {
  const s = unref(body)
    .replace(/\\\[([\s\S]*?)\\\]/g, (_, m) => `$$${m}$$`)
    .replace(/\\begin\{(equation|align|gather|multline)(\*?)\}([\s\S]*?)\\end\{\1\2\}/g, (_, env, _star, m) => `$$${env === "equation" ? m : `\\begin{${env === "align" ? "aligned" : "gathered"}}${m}\\end{${env === "align" ? "aligned" : "gathered"}}`}$$`)
    .replace(/\\nonumber|\\notag/g, "");
  // Split into math and words; clean only the words.
  const parts = s.split(/(\$\$[\s\S]*?\$\$|\$[^$]*\$)/g);
  return parts
    .map((p) => (p.startsWith("$") ? p : plainText(p)))
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

// Every math piece in a statement draws?
function statementDraws(text: string, macros: Record<string, string>) {
  for (const m of text.matchAll(/\$\$([\s\S]*?)\$\$|\$([^$]*)\$/g)) {
    if (!draws(m[1] ?? m[2] ?? "", m[1] !== undefined, macros)) return false;
  }
  return true;
}

export function extractFragments(source: string): Fragment[] {
  const clean = dropBreakSpacing(uncomment(source));
  const [preamble, rest] = clean.includes("\\begin{document}") ? clean.split("\\begin{document}", 2) : ["", clean];
  const body = rest.split("\\end{document}")[0];
  const macros = zeroArgMacros(preamble);

  // Theorem-like environments: the usual names, plus the paper's own \newtheorem{name}{Title}.
  const names: Record<string, string> = { ...KNOWN };
  for (const m of preamble.matchAll(/\\newtheorem\*?\s*\{([a-zA-Z]+)\}(?:\[[^\]]*\])?\s*\{([^}]+)\}/g)) names[m[1]] = m[2].trim();
  const envPattern = Object.keys(names).map(escapeRe).join("|");

  const found: { at: number; fragment: Fragment }[] = [];

  // 1) Statements.
  const theoremRe = new RegExp(`\\\\begin\\{(${envPattern})(\\*?)\\}\\s*(?:\\[([^\\]]*)\\])?([\\s\\S]*?)\\\\end\\{\\1\\2\\}`, "g");
  for (const m of body.matchAll(theoremRe)) {
    if (found.length >= 2) break; // enough statements
    const text = expand(statementText(m[4]), macros);
    if (!text || text.length > FRAGMENT_LIMITS.statement || !statementDraws(text, macros)) continue;
    const named = m[3] ? expand(statementText(m[3]), macros) : ""; // its name can have math in it too: "Theorem ($p$-adic bound)"
    const title = named.length <= FRAGMENT_LIMITS.title && statementDraws(named, macros) ? named : "";
    found.push({ at: m.index ?? 0, fragment: { kind: "theorem", env: names[m[1]], title, tex: text } });
  }

  // 2) Short display equations, outside the statements (those already show their math).
  const outside = body.replace(theoremRe, (whole) => " ".repeat(whole.length)); // same positions, statements blanked
  const displayRe = /\\begin\{(equation|align|gather|multline)(\*?)\}([\s\S]*?)\\end\{\1\2\}|\\\[([\s\S]*?)\\\]|\$\$([\s\S]*?)\$\$/g;
  let shortOnes = 0;
  for (const m of outside.matchAll(displayRe)) {
    if (shortOnes >= 2) break; // enough equations
    let tex = unref(m[3] ?? m[4] ?? m[5] ?? "")
      .replace(/\\nonumber|\\notag|\\tag\*?\{[^}]*\}/g, "")
      .replace(/\s+/g, " ")
      .trim();
    // The sentence's own punctuation at the end of the display goes (but not the "." of an invisible \right.).
    if (!/\\right\s*\.$/.test(tex)) tex = tex.replace(/(?:\s|~|\\[,;:!]|\\q?quad)*[.,;:]+(?:\s|\\[,;:!])*$/, "").trim();
    if (!tex) continue;
    if (m[1] === "align") tex = `\\begin{aligned}${tex}\\end{aligned}`;
    else if (m[1] === "gather" || m[1] === "multline") tex = `\\begin{gathered}${tex}\\end{gathered}`;
    tex = expand(tex, macros);
    const lines = tex.split("\\\\").length;
    if (tex.length > FRAGMENT_LIMITS.equation || lines > 3 || /\\(?:includegraphics|tikz|begin\{tikzpicture)/.test(tex)) continue;
    if (tex.replace(/[^a-zA-Z0-9]/g, "").length < 3) continue; // too slight to be worth a tile
    if (!draws(tex, true, macros)) continue;
    found.push({ at: m.index ?? 0, fragment: { kind: "equation", tex } });
    shortOnes++;
  }

  // Statements first (they say the most), then equations; each in the paper's order.
  const theorems = found.filter((f) => f.fragment.kind === "theorem").sort((a, b) => a.at - b.at);
  const equations = found.filter((f) => f.fragment.kind === "equation").sort((a, b) => a.at - b.at);
  return [...theorems.slice(0, 2), ...equations.slice(0, 2)].slice(0, FRAGMENT_LIMITS.count).map((f) => f.fragment);
}

