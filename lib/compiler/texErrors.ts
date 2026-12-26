// Reads a failed compile's log and says what went wrong in plain words, and where.
// The compiler stops at the first error (--halt-on-error). Errors are written as "file:line: message" or
// "! message", and TeX often adds a generic "Emergency stop" after the real one: the first real error is
// the one that matters. An "l.<line> <text>" line shows the source up to the exact spot TeX gave up.

import { isInvisible } from "@/lib/tex/plainText";
import { TEXT_SYMBOLS_FILE } from "@/lib/tex/textSymbols";

export type TexProblem = {
  file: string; // "source.tex" = the editor's text; anything else is generated (design settings, helpers)
  line: number | null; // line in that file, if known
  message: string; // TeX's own words
  friendly: string; // the same, said plainly
  near: string; // the source text right before the spot TeX stopped (often ends with the culprit)
};

const lastCommand = (s: string) => s.match(/\\[a-zA-Z@]+\*?(?![\s\S]*\\[a-zA-Z@])/)?.[0] ?? null;

// ---------- spelling suggestions ----------

// Edits between two words (insert, delete, replace, or swap two neighbours: "alpah" → "alpha" is 1).
function distance(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i++) d[i][0] = i;
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

// The known name a typo most likely meant: 1 edit away for short names, 2 for longer ones, and no tie.
// Case counts as an edit, so \lamda means \lambda and \Lamda means \Lambda.
function closest(word: string, known: readonly string[]): string | null {
  const w = word;
  let best: string | null = null;
  let bestD = Infinity;
  let tie = false;
  for (const k of known) {
    const dd = distance(w, k);
    if (dd < bestD) {
      best = k;
      bestD = dd;
      tie = false;
    } else if (dd === bestD && k !== best) tie = true;
  }
  return best !== null && !tie && bestD <= (w.length <= 4 ? 1 : 2) ? best : null;
}

const COMMANDS = [
  // Greek
  "alpha", "beta", "gamma", "delta", "epsilon", "varepsilon", "zeta", "eta", "theta", "vartheta", "iota", "kappa", "lambda", "mu", "nu", "xi", "pi", "varpi", "rho", "varrho", "sigma", "varsigma", "tau", "upsilon", "phi", "varphi", "chi", "psi", "omega",
  "Gamma", "Delta", "Theta", "Lambda", "Xi", "Pi", "Sigma", "Upsilon", "Phi", "Psi", "Omega",
  // math
  "frac", "dfrac", "tfrac", "sqrt", "sum", "prod", "int", "iint", "iiint", "oint", "lim", "limsup", "liminf", "infty", "partial", "nabla", "cdot", "cdots", "ldots", "vdots", "ddots", "times", "div", "pm", "mp",
  "leq", "geq", "neq", "approx", "equiv", "sim", "simeq", "propto", "ll", "gg", "in", "notin", "subset", "subseteq", "supset", "supseteq", "cup", "cap", "setminus", "emptyset", "varnothing", "forall", "exists", "neg", "land", "lor",
  "rightarrow", "leftarrow", "Rightarrow", "Leftarrow", "leftrightarrow", "Leftrightarrow", "implies", "iff", "mapsto", "to", "uparrow", "downarrow",
  "sin", "cos", "tan", "sec", "csc", "cot", "arcsin", "arccos", "arctan", "sinh", "cosh", "tanh", "log", "ln", "exp", "det", "dim", "ker", "max", "min", "sup", "inf", "arg", "deg", "gcd", "Pr",
  "mathbb", "mathcal", "mathbf", "mathrm", "mathit", "mathsf", "mathtt", "mathfrak", "boldsymbol", "operatorname", "text", "vec", "hat", "bar", "tilde", "dot", "ddot", "overline", "underline", "overbrace", "underbrace", "widehat", "widetilde",
  "left", "right", "big", "Big", "bigg", "Bigg", "langle", "rangle", "lfloor", "rfloor", "lceil", "rceil", "quad", "qquad", "binom", "choose", "not", "circ", "angle", "perp", "parallel", "star", "ast", "dagger", "hbar", "ell", "Re", "Im", "aleph",
  // text and structure
  "documentclass", "usepackage", "begin", "end", "section", "subsection", "subsubsection", "paragraph", "chapter", "part", "maketitle", "title", "author", "date", "tableofcontents", "abstract",
  "textbf", "textit", "texttt", "textsc", "textrm", "textsf", "emph", "underline", "footnote", "item", "label", "ref", "eqref", "pageref", "cite", "citep", "citet", "url", "href",
  "includegraphics", "caption", "centering", "hline", "cline", "multicolumn", "newline", "linebreak", "newpage", "clearpage", "pagebreak", "noindent", "indent", "vspace", "hspace", "vfill", "hfill", "smallskip", "medskip", "bigskip",
  "newcommand", "renewcommand", "newenvironment", "newtheorem", "setlength", "addtolength", "today", "LaTeX", "TeX", "small", "large", "Large", "LARGE", "huge", "Huge", "tiny", "footnotesize", "normalsize",
  "bibliography", "bibliographystyle", "printbibliography", "input", "include", "appendix", "qedhere", "displaystyle", "textstyle", "limits", "nolimits", "mathrel", "stackrel", "overset", "underset", "substack",
] as const;

const ENVIRONMENTS = [
  "itemize", "enumerate", "description", "equation", "equation*", "align", "align*", "aligned", "gather", "gather*", "multline", "multline*", "split", "cases", "array",
  "matrix", "pmatrix", "bmatrix", "Bmatrix", "vmatrix", "Vmatrix", "smallmatrix", "figure", "figure*", "table", "table*", "tabular", "tabular*", "tabularx", "center", "flushleft", "flushright",
  "abstract", "quote", "quotation", "verse", "verbatim", "minipage", "proof", "theorem", "lemma", "definition", "corollary", "proposition", "remark", "example", "document", "thebibliography",
  "tikzpicture", "axis", "subfigure", "wrapfigure", "lstlisting", "minted", "algorithm", "algorithmic", "titlepage", "appendices", "multicols",
] as const;

const PACKAGES = [
  "amsmath", "amssymb", "amsthm", "amsfonts", "mathtools", "graphicx", "xcolor", "color", "hyperref", "geometry", "tikz", "pgfplots", "booktabs", "siunitx", "mhchem", "chemfig", "circuitikz", "physics",
  "enumitem", "caption", "subcaption", "float", "listings", "algorithm", "algpseudocode", "algorithm2e", "natbib", "biblatex", "cleveref", "bm", "fancyhdr", "titlesec", "setspace", "multicol", "multirow",
  "array", "tabularx", "longtable", "wrapfig", "url", "xspace", "cancel", "mathrsfs", "esint", "braket", "tcolorbox", "microtype", "lmodern", "fontenc", "inputenc", "babel", "csquotes", "appendix",
  "parskip", "lipsum", "blindtext", "todonotes", "verbatim", "makeidx", "glossaries", "pdfpages", "standalone", "tensor", "slashed", "empheq", "nicefrac", "xfrac", "units", "textcomp", "gensymb",
  "upgreek", "stmaryrd", "bbm", "dsfont", "mathpazo", "newtxtext", "newtxmath", "helvet", "courier", "minted", "forest", "tikz-cd", "pgf", "chemformula", "nicematrix", "systeme", "mathabx", "graphics",
  "epstopdf", "subfig", "sidecap", "rotating", "pdflscape", "afterpage", "placeins", "etoolbox", "xparse", "ifthen", "calc", "keyval", "kvoptions", "datetime", "titling", "abstract", "authblk", "footmisc",
] as const;

// Commands that exist, but only once their package is loaded.
const NEEDS: Record<string, string> = {
  text: "amsmath", dfrac: "amsmath", tfrac: "amsmath", binom: "amsmath", operatorname: "amsmath", eqref: "amsmath", boldsymbol: "amsmath", iint: "amsmath", iiint: "amsmath",
  tag: "amsmath", overset: "amsmath", underset: "amsmath", substack: "amsmath", xrightarrow: "amsmath", xleftarrow: "amsmath", intertext: "amsmath", DeclareMathOperator: "amsmath", numberwithin: "amsmath",
  mathbb: "amssymb", mathfrak: "amssymb", checkmark: "amssymb", therefore: "amssymb", because: "amssymb", varnothing: "amssymb", blacksquare: "amssymb", lesssim: "amssymb", gtrsim: "amssymb",
  qedhere: "amsthm", mathscr: "mathrsfs", bm: "bm", includegraphics: "graphicx", textcolor: "xcolor", color: "xcolor", colorbox: "xcolor", href: "hyperref", url: "hyperref", autoref: "hyperref",
  cref: "cleveref", Cref: "cleveref", toprule: "booktabs", midrule: "booktabs", bottomrule: "booktabs", SI: "siunitx", si: "siunitx", num: "siunitx", qty: "siunitx", unit: "siunitx",
  ce: "mhchem", chemfig: "chemfig", cancel: "cancel", lipsum: "lipsum", citep: "natbib", citet: "natbib", printbibliography: "biblatex", addbibresource: "biblatex", degree: "gensymb", celsius: "gensymb",
  multirow: "multirow", draw: "tikz", node: "tikz", ket: "braket", bra: "braket", braket: "braket", dv: "physics", pdv: "physics", abs: "physics", norm: "physics", expval: "physics", vb: "physics",
  lstinline: "listings", doublespacing: "setspace", onehalfspacing: "setspace", fancyhead: "fancyhdr", fancyfoot: "fancyhdr", geometry: "geometry", captionof: "caption", subcaption: "subcaption",
};

// Misspellings too far off for the spelling check to catch.
const ALIASES: Record<string, string> = {
  infinity: "infty", arrow: "rightarrow", squareroot: "sqrt", root: "sqrt", fraction: "frac", bold: "textbf", italic: "textit", italics: "textit", integral: "int", summation: "sum", degrees: "circ",
};

// Capital Greek letters that look like Latin ones have no command of their own.
const LOOKALIKES: Record<string, string> = {
  Alpha: "A", Beta: "B", Epsilon: "E", Zeta: "Z", Eta: "H", Iota: "I", Kappa: "K", Mu: "M", Nu: "N", Omicron: "O", Rho: "P", Tau: "T", Chi: "X", omicron: "o",
};

function unknownCommand(near: string): string {
  const cmd = lastCommand(near);
  if (!cmd) return "There's a command LaTeX doesn't know. Check the spelling, or load the package that defines it.";
  const name = cmd.replace(/^\\/, "").replace(/\*$/, "");
  if (LOOKALIKES[name]) return `${cmd} isn't a LaTeX command: it looks just like ${LOOKALIKES[name]}, so write ${LOOKALIKES[name]}.`;
  if (NEEDS[name]) return `${cmd} comes from the ${NEEDS[name]} package: add \\usepackage{${NEEDS[name]}} before \\begin{document}.`;
  if (/^[RNZQCFEP]$/.test(name)) return `${cmd} isn't defined yet. For the number set, add \\newcommand{${cmd}}{\\mathbb{${name}}} before \\begin{document}.`;
  if (ALIASES[name]) return `${cmd} isn't a command LaTeX knows. Did you mean \\${ALIASES[name]}?`;
  const guess = closest(name, COMMANDS);
  if (guess && guess !== name) return `${cmd} isn't a command LaTeX knows. Did you mean \\${guess}?`;
  return `${cmd} isn't a command LaTeX knows. Check the spelling, or load the package that defines it.`;
}

// Environments that exist once their package is loaded, and theorem-like ones you define yourself.
const ENV_NEEDS: Record<string, string> = {
  align: "amsmath", "align*": "amsmath", aligned: "amsmath", gather: "amsmath", "gather*": "amsmath", multline: "amsmath", "multline*": "amsmath", "equation*": "amsmath", split: "amsmath", cases: "amsmath",
  matrix: "amsmath", pmatrix: "amsmath", bmatrix: "amsmath", Bmatrix: "amsmath", vmatrix: "amsmath", Vmatrix: "amsmath", smallmatrix: "amsmath", proof: "amsthm", tikzpicture: "tikz", axis: "pgfplots",
  subfigure: "subcaption", wrapfigure: "wrapfig", lstlisting: "listings", minted: "minted", algorithm: "algorithm", algorithmic: "algpseudocode", multicols: "multicol", tabularx: "tabularx", appendices: "appendix",
};
const THEOREM_LIKE = new Set(["theorem", "lemma", "definition", "corollary", "proposition", "remark", "example", "claim", "conjecture", "exercise", "problem", "solution", "note"]);

function unknownEnvironment(env: string): string {
  if (ENV_NEEDS[env]) return `\\begin{${env}} comes from the ${ENV_NEEDS[env]} package: add \\usepackage{${ENV_NEEDS[env]}} before \\begin{document}.`;
  if (THEOREM_LIKE.has(env)) {
    const title = env.charAt(0).toUpperCase() + env.slice(1);
    return `\\begin{${env}} has to be defined first: add \\newtheorem{${env}}{${title}} before \\begin{document}.`;
  }
  const guess = closest(env, ENVIRONMENTS);
  return guess && guess !== env
    ? `\\begin{${env}} isn't an environment LaTeX knows. Did you mean ${guess}?`
    : `\\begin{${env}} isn't an environment LaTeX knows. Check the spelling, or load its package.`;
}

// "File `x.sty' not found": a package, a class, a picture or another .tex file.
function missingFile(file: string): string {
  const dot = file.lastIndexOf(".");
  const base = dot > 0 ? file.slice(0, dot) : file;
  const ext = dot > 0 ? file.slice(dot + 1).toLowerCase() : "";
  if (ext === "sty") {
    const guess = closest(base, PACKAGES);
    return guess && guess !== base ? `There's no package called ${base}. Did you mean ${guess}?` : `There's no package called ${base}. Check the spelling in \\usepackage{…}.`;
  }
  if (ext === "cls") return `There's no document class called ${base}. Try article, report or book.`;
  if (["png", "jpg", "jpeg", "pdf", "eps", "svg", "gif"].includes(ext) || ext === "")
    return `${file} isn't in this project. Add it in the \\images tab, or check the file name.`;
  if (ext === "tex") return `${file} isn't in this project. Check the name in \\input{…}.`;
  return `${file} isn't available. Check the name, or remove the line that loads it.`;
}

// Characters pasted from Word, Docs or the web that pdfLaTeX can't print as typed.
const UNICODE: Record<string, string> = {
  "→": "$\\rightarrow$", "←": "$\\leftarrow$", "↔": "$\\leftrightarrow$", "⇒": "$\\Rightarrow$", "⇔": "$\\Leftrightarrow$", "≤": "$\\leq$", "≥": "$\\geq$", "≠": "$\\neq$", "≈": "$\\approx$", "≡": "$\\equiv$",
  "±": "$\\pm$", "×": "$\\times$", "÷": "$\\div$", "·": "$\\cdot$", "°": "$^\\circ$", "∞": "$\\infty$", "√": "$\\sqrt{…}$", "∑": "$\\sum$", "∏": "$\\prod$", "∫": "$\\int$", "∂": "$\\partial$", "∇": "$\\nabla$",
  "∈": "$\\in$", "∉": "$\\notin$", "⊂": "$\\subset$", "⊆": "$\\subseteq$", "∪": "$\\cup$", "∩": "$\\cap$", "∅": "$\\emptyset$", "∀": "$\\forall$", "∃": "$\\exists$", "…": "\\ldots", "•": "\\textbullet",
  "α": "$\\alpha$", "β": "$\\beta$", "γ": "$\\gamma$", "δ": "$\\delta$", "ε": "$\\epsilon$", "θ": "$\\theta$", "λ": "$\\lambda$", "μ": "$\\mu$", "µ": "$\\mu$", "π": "$\\pi$", "ρ": "$\\rho$", "σ": "$\\sigma$",
  "τ": "$\\tau$", "φ": "$\\phi$", "χ": "$\\chi$", "ψ": "$\\psi$", "ω": "$\\omega$", "Δ": "$\\Delta$", "Σ": "$\\Sigma$", "Ω": "$\\Omega$", "Φ": "$\\Phi$", "Π": "$\\Pi$", "Λ": "$\\Lambda$", "Γ": "$\\Gamma$", "Θ": "$\\Theta$",
  "²": "$^2$", "³": "$^3$", "½": "$\\frac{1}{2}$", "€": "\\texteuro{} (with the eurosym package)", "™": "\\texttrademark", "©": "\\copyright", "✓": "$\\checkmark$ (with amssymb)",
};

function unicodeChar(code: string): string {
  const ch = String.fromCodePoint(parseInt(code, 16)); // (the log itself writes it as bytes: ^^d7^^a9)
  if (isInvisible(ch)) return `There's an invisible character here (U+${code}), the kind that comes along when text is pasted. Delete it and retype what's around it.`;
  const fix = UNICODE[ch];
  return fix
    ? `The character ${ch} (often pasted in) can't be printed as typed. Write ${fix} instead.`
    : `The character ${ch} (U+${code}) can't be printed as typed. Retype it, or use its LaTeX command.`;
}

// A font LaTeX takes list bullets and text symbols from (the "TS1" encoding) isn't among the compiler's files.
// That's the compiler's shortfall, not a mistake in the paper, so the message names the font and says so.
// tc…: Computer Modern's own, which the compiler has no shapes for. lib/tex/textSymbols.ts routes every compile
// around them; this is for when something undoes that. Latin Modern, which a paper can load itself, has them.
function missingSymbolFont(font: string): string {
  const cause = `The compiler is missing the font ${font}, which LaTeX uses for list bullets and text symbols (•, †, §, °, €). Nothing in your text is wrong.`;
  return /^tc/.test(font) ? `${cause} Add \\usepackage{lmodern} before \\begin{document} to use a font it has.` : cause;
}

// TeX's message → plain words. First match wins.
const PLAIN: [RegExp, (m: RegExpMatchArray, near: string) => string][] = [
  [/Undefined control sequence/, (_, near) => unknownCommand(near)],
  [/Missing \$ inserted/, () => "Math is being used outside math mode. Wrap it in $…$ (things like ^, _ and \\alpha only work in math), and put all that’s raised in braces: $2^{n/3}$."],
  [/Display math should end with \$\$/, () => "A $$ … $$ block isn't closed properly."],
  [/LaTeX Error: File [`'‘](.+?)['’] not found/, (m) => missingFile(m[1])],
  [/LaTeX Error: Unicode character (\S+) \(U\+([0-9A-Fa-f]+)\)/, (m) => unicodeChar(m[2].toUpperCase())],
  [/LaTeX Error: Environment (\S+) undefined/, (m) => unknownEnvironment(m[1])],
  [/LaTeX Error: \\begin\{(\S+?)\} on input line (\d+) ended by \\end\{(\S+?)\}/, (m) => (m[3] === "document" ? `\\begin{${m[1]}} (line ${m[2]}) is never closed: add \\end{${m[1]}}.` : `\\begin{${m[1]}} (line ${m[2]}) is closed by \\end{${m[3]}}. They have to match.`)],
  [/LaTeX Error: \\begin\{(\S+?)\} on input line (\d+) ended by/, (m) => `\\begin{${m[1]}} (line ${m[2]}) is never closed: add \\end{${m[1]}}.`],
  [/LaTeX Error: \\begin\{document\} ended by \\end\{(\S+?)\}/, (m) => `There's an \\end{${m[1]}} with no \\begin{${m[1]}}.`],
  [/LaTeX Error: Missing \\begin\{document\}/, () => "There's text before \\begin{document}. Only setup commands can go there."],
  [/LaTeX Error: Can be used only in preamble/, () => "This command only works before \\begin{document}."],
  [/LaTeX Error: Option clash for package (\S+)/, (m) => `${m[1]} is loaded twice with different options.`],
  [/LaTeX Error: Unknown option [`'‘](.+?)['’] for package [`'‘](.+?)['’]/, (m) => `${m[2]} doesn't have an option called ${m[1]}.`],
  [/LaTeX Error: Command (\\\S+?) already defined/, (m) => `${m[1]} already exists. Pick another name, or use \\renewcommand to redefine it.`],
  [/LaTeX Error: Not in outer par mode/, () => "A figure or table is inside something that can't hold it (like another box or a list item)."],
  [/LaTeX Error: Something's wrong--perhaps a missing \\item/, () => "A list (itemize / enumerate) has text that isn't in an \\item."],
  [/LaTeX Error: There's no line here to end/, () => "A \\\\ line break is in a place with no line to end (like right after a blank line)."],
  [/LaTeX Error: Too deeply nested/, () => "Lists are nested too deep (LaTeX allows four levels)."],
  [/LaTeX Error: Unknown graphics extension/, () => "That image type can't be used. Use PNG, JPG or PDF."],
  [/LaTeX Error: Bad math environment delimiter/, () => "A \\[ … \\] or \\( … \\) is opened inside math, or closed without being opened."],
  [/LaTeX Error: \\mathrm allowed only in math mode|allowed only in math mode/, () => "This command only works inside math: wrap it in $…$."],
  [/Missing \} inserted/, () => "A { has no matching }."],
  [/Missing \{ inserted/, () => "A } has no matching {, or a command expected { … } here."],
  [/Too many \}'s/, () => "There's a } with no matching {."],
  [/Extra \}, or forgotten/, () => "The braces { } or \\begin / \\end pairs here don't match up."],
  [/Extra \\right/, () => "There's a \\right with no \\left before it."],
  [/Missing \\right\. inserted/, () => "A \\left has no matching \\right (use \\right. for an invisible one)."],
  [/Extra alignment tab/, () => "A table or align row has more & columns than it was set up for."],
  [/Misplaced alignment tab character &/, () => "A & is outside a table or align. To print the symbol, write \\&."],
  [/Paragraph ended before (\\\S+?) was complete/, (m) => `${m[1]}'s argument has a blank line in it, or its closing } is missing.`],
  [/Double superscript/, () => "Two ^ in a row. Group them with braces, like x^{2^3}."],
  [/Double subscript/, () => "Two _ in a row. Group them with braces, like x_{i_j}."],
  [/Missing number, treated as zero/, () => "A command expected a number here."],
  [/Illegal unit of measure/, () => "A length needs a unit, like 2cm or 10pt."],
  [/You can't use [`'‘]\\?(.+?)['’] in (?:vertical|horizontal|math) mode/, (m) => `\\${m[1].replace(/^\\/, "")} can't be used here (it belongs in a different place: math, a table, or a paragraph).`],
  [/Font (tc[a-z]+\d+|ts1-[a-z]+\d+) at \d+ not found/, (m) => missingSymbolFont(m[1])], // no shapes for it
  [/Font TS1\/[^=\s]*=([^=\s]+) at \S+ not loadable/, (m) => missingSymbolFont(m[1])], // no measurements either
  [/Font (ec[a-z]+\d*)\S* at \d+ not found/, () => "\\usepackage[T1]{fontenc} needs fonts this compiler doesn't have. Add \\usepackage{lmodern} right after it."],
  [/auto expansion is only possible/, () => "microtype needs fonts that can stretch, and the ones \\usepackage[T1]{fontenc} picks here can't. Add \\usepackage{lmodern} right after it."],
  [/File ended while scanning use of (\\[a-zA-Z@]+)/, (m) => `${m[1]}{…} is never closed: a } is missing.`],
  [/File ended while scanning|no legal \\end found|Emergency stop/, () => "The document ended too early. Is a } or \\end{document} missing?"],
  [/Argument of (\\\S+?) has an extra \}/, (m) => `${m[1]} has an extra }.`],
  [/Runaway argument/, () => "A command's argument never ends: a closing } is probably missing."],
];

// TeX's follow-ups after the real error: never the one to report if there's anything better.
const GENERIC = /^(?:Emergency stop|==> Fatal error occurred|\(job aborted|\*\*\*|Interruption|Here is how much)/;

// Where `\textbf{` (say) is opened and never closed: TeX only notices at the end of the file.
function findUnclosed(source: string, cmd: string): number | null {
  const opener = new RegExp(cmd.replace(/\\/g, "\\\\") + "\\*?\\s*(?:\\[[^\\]]*\\]\\s*)?\\{", "g");
  for (const m of source.matchAll(opener)) {
    let depth = 0;
    let closed = false;
    for (let i = (m.index ?? 0) + m[0].length - 1; i < source.length; i++) {
      const c = source[i];
      if (c === "\\") {
        i++; // an escaped character: \{ \} \%
        continue;
      }
      if (c === "%") {
        const nl = source.indexOf("\n", i);
        if (nl === -1) break;
        i = nl;
        continue;
      }
      if (c === "{") depth++;
      else if (c === "}" && --depth === 0) {
        closed = true;
        break;
      }
    }
    if (!closed) return m.index ?? null;
  }
  return null;
}

// The log breaks every line at 79 characters, even in the middle of a word: put back together, a message reads whole.
const unwrapped = (log: string) => log.replace(/^(.{79})\n(?=.)/gm, "$1");

// `typed`: what's in the title, author and abstract boxes, which reach LaTeX too.
export function readTexLog(error: string, log: string, source?: string, typed?: Record<string, string>): TexProblem | null {
  if (source !== undefined && !/\\begin\s*\{document\}/.test(source)) {
    const friendly = source.trim() ? "There's no \\begin{document}: what you write goes after it, and before \\end{document}." : "The paper is empty. Press ⌘Z to bring back what was here, or start one from \\templates.";
    return { file: "source.tex", line: null, message: error.trim(), friendly, near: "" };
  }
  const text = `${unwrapped(log)}\n${error}`;
  // Every error line in order: "file:line: message" (with --file-line-error) or "! message".
  const found: { file: string | null; line: number | null; message: string; at: number }[] = [];
  for (const m of text.matchAll(/^(?:(?:\.?\/)?([^\s:]+?\.(?:tex|sty|cls|aux|bbl|def|cfg|clo)):(?:(\d+):)?\s*|!\s*)(.+)$/gm)) {
    found.push({ file: m[1]?.replace(/^.*\//, "") ?? null, line: m[2] ? Number(m[2]) : null, message: m[3].trim(), at: m.index ?? 0 });
  }
  if (found.length === 0) return error.trim() ? { file: "source.tex", line: null, message: error.trim(), friendly: error.trim(), near: "" } : null;

  const pick = found.find((f) => !GENERIC.test(f.message)) ?? found[0];
  // Where: its own file:line; else the next file:line after it (TeX's stop is at the same spot); else "l.N".
  let file = pick.file;
  let line = pick.line;
  if (line === null) {
    const after = found.find((f) => f.at > pick.at && f.line !== null);
    if (after) {
      file = after.file;
      line = after.line;
    }
  }
  const context = text.slice(pick.at).match(/^l\.(\d+)\s?(.*)$/m);
  if (context && line === null) line = Number(context[1]);
  let near = (context?.[2] ?? "").trim();
  // The line right under the message ends at the culprit. Inside a macro that's the macro's own text, not the line it's
  // used on: "\foo #1->\textbf {\nosuch".
  // (The message is there twice: alone at the top, and in the log with its lines.)
  const under = found.filter((f) => f.message === pick.message).map((f) => text.slice(text.indexOf("\n", f.at) + 1).split("\n", 1)[0]);
  const deep = under.find((l) => /^(?:\\\S+ .*?->|<argument> |<recently read> |\.\.\.)/.test(l));
  const inside = deep && /Undefined control sequence/.test(pick.message) ? lastCommand(deep) : null;

  const message = pick.message.replace(/^LaTeX Error:\s*/, "LaTeX Error: ");
  let friendly = message.replace(/^LaTeX Error:\s*/, "").replace(/\.$/, "");
  for (const [re, say] of PLAIN) {
    const m = message.match(re);
    if (m) {
      friendly = say(m, inside ?? near);
      break;
    }
  }

  // With the paper's text in hand, point at the culprit where TeX's own position is no help.
  if (source) {
    const lineAt = (index: number) => source.slice(0, index).split("\n").length;
    const unclosed = message.match(/File ended while scanning use of (\\[a-zA-Z@]+)/);
    const at = unclosed ? findUnclosed(source, unclosed[1]) : null;
    const lines = source.split("\n");
    const go = (n: number) => {
      if (n < 1 || n > lines.length) return;
      file = "source.tex";
      line = n;
      near = lines[n - 1].trim();
    };
    const bare = lines.map((l) => l.replace(/(^|[^\\])%.*$/, "$1"));
    if (at !== null) go(lineAt(at));
    // an environment closed by something else: where it was opened
    const opened = message.match(/\\begin\{\S+?\} on input line (\d+) ended by/);
    if (opened && file === "source.tex") go(Number(opened[1]));
    // a package: LaTeX has read on to the next line by the time it says so
    const load = message.match(/File [`'‘](\S+?)\.(?:sty|cls)['’] not found|for package [`'‘]?([\w-]+)/);
    if (load) {
      const name = load[1] ?? load[2];
      const on = bare.findLastIndex((l, i) => /\\(?:usepackage|RequirePackage|documentclass|LoadClass)\b/.test(l) && new RegExp(`[{,\\s]${name.replace(/[^\w-]/g, "\\$&")}[},\\s]`).test(l) && (line === null || i < line || file !== "source.tex"));
      if (on >= 0) go(on + 1);
    }
    // a mistake inside a macro: where the macro says it
    if (inside && !(line && bare[line - 1]?.includes(inside))) {
      const on = bare.findIndex((l) => new RegExp(`${inside.replace(/[\\*]/g, "\\$&")}(?![a-zA-Z@])`).test(l));
      if (on >= 0) go(on + 1);
    }
    // it's in a box beside the paper, not in the LaTeX
    const code = message.match(/Unicode character .*?\(U\+([0-9A-Fa-f]+)\)/)?.[1];
    const culprit = code ? String.fromCodePoint(parseInt(code, 16)) : /Undefined control sequence/.test(message) ? lastCommand(inside ?? near) : null;
    const box = culprit && !source.includes(culprit) ? Object.entries(typed ?? {}).find(([, value]) => value.includes(culprit))?.[0] : undefined;
    if (box) return { file: box, line: null, message, friendly: code && !UNICODE[culprit!] ? `The \\${box} has ${culprit} in it, which LaTeX can't print here. Write it another way, or take it out.` : `In the \\${box}: ${friendly}`, near: culprit! };
  }
  const where = file ?? "source.tex";
  if (where === "theorem-design.sty") friendly = `The design settings couldn't be applied: ${friendly}`;
  else if ((where === "main.tex" || where === TEXT_SYMBOLS_FILE || where.endsWith(".aux")) && !/pdfTeX error|Font \S+ at \d+ not found/.test(message))
    friendly = `${friendly} (in locus's own setup, not your text: try compiling again)`;
  return { file: where, line, message, friendly, near };
}
