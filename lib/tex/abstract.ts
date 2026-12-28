import { texToPlain } from "./plain";
import { spellOut } from "./macros";
import { refNumbers } from "./proofmap";
import { readable, uncomment, withoutDisplays, withoutEnvironments } from "./source";

// An abstract or excerpt, made ready for a card: the one place previews of a paper's words are read (Discover,
// search, a field's page, profiles, the library: components/TexPreview.tsx), and where excerpts are cut
// (excerptFrom, at the end).
//
// It splits the text into words and math. Math ($…$, \(…\), $$…$$, \[…\]) is kept as it is, for KaTeX. The words
// lose their LaTeX:
//   \% \& \$ \# \_ \{ \}      → % & $ # _ { }
//   ``quoted''  `single'      → “quoted”  ‘single’
//   -- and ---                → – and —
//   ~                         → a space; \\ → a space
//   \emph{x} \textbf{x} …     → x (any command keeps its last argument)
//   \cite{…} \label{…} \footnote{…}  → nothing;  \ref{…} \eqref{…}  → ?
//   \LaTeX, \S and the like   → their characters (lib/tex/plain.ts); any other bare command → nothing

// damaged: math an old excerpt broke (it lost an operator, leaving "365 37.8"); shown as text, so it never misleads.
export type Part = { math: false; text: string } | { math: true; tex: string; display: boolean; damaged?: boolean };

const DROP = new Set(["cite", "citep", "citet", "citealp", "citeauthor", "citeyear", "nocite", "label", "footnote", "footnotemark", "footnotetext", "index", "vspace", "hspace", "thanks", "marginpar", "bibliography", "bibliographystyle", "includegraphics"]);
const UNKNOWN_REF = new Set(["ref", "eqref", "autoref", "cref", "Cref", "pageref", "nameref"]);
const ESCAPES: Record<string, string> = { "%": "%", "&": "&", $: "$", "#": "#", _: "_", "{": "{", "}": "}", " ": " ", ",": " ", ";": " ", "!": "", "/": "", "-": "" };

// One {…} group from s[i] === "{": [content, index after it]. Unclosed: the rest.
function group(s: string, i: number): [string, number] {
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    if (s[j] === "\\") {
      j++;
      continue;
    }
    if (s[j] === "{") depth++;
    else if (s[j] === "}" && --depth === 0) return [s.slice(i + 1, j), j + 1];
  }
  return [s.slice(i + 1), s.length];
}

const NAME = /[a-zA-Z]+\*?/y; // (sticky: read where it stands)

// The words between the math: LaTeX out, characters in.
export function cleanWords(s: string, depth = 0): string {
  if (depth > 40) return s.replace(/[\\{}]/g, ""); // (braces inside braces inside braces: each level is a call inside a call)
  let out = "";
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === "\\") {
      NAME.lastIndex = i + 1;
      const name = NAME.exec(s)?.[0];
      if (!name) {
        const next = s[i + 1] ?? "";
        if (next === "\\") out += " ";
        else out += ESCAPES[next] ?? next;
        i += 2;
        continue;
      }
      i += 1 + name.length;
      const bare = name.replace(/\*$/, "");
      // its arguments: [optional] then {required}s, as many as follow
      const args: string[] = [];
      for (;;) {
        const j = i;
        if (s[j] === "[") {
          const close = s.indexOf("]", j);
          if (close < 0) break;
          i = close + 1;
          continue;
        }
        if (s[j] === "{") {
          const [arg, k] = group(s, j);
          args.push(arg);
          i = k;
          continue;
        }
        break;
      }
      if (DROP.has(bare)) continue;
      if (UNKNOWN_REF.has(bare)) {
        out += "?";
        continue;
      }
      if (args.some((a) => a.trim())) {
        out += cleanWords(args[args.length - 1], depth + 1); // \href{url}{words} → words; \emph{x} → x
        continue;
      }
      const sym = texToPlain(`\\${bare}`);
      if (sym && !sym.startsWith("\\")) out += sym; // (a space after it stays: in the words, it only ended the name)
      continue;
    }
    if (c === "{" || c === "}") {
      i++;
      continue;
    }
    if (c === "~") {
      out += " ";
      i++;
      continue;
    }
    if (s.startsWith("---", i)) {
      out += "—";
      i += 3;
      continue;
    }
    if (s.startsWith("--", i)) {
      out += "–";
      i += 2;
      continue;
    }
    if (s.startsWith("``", i)) {
      out += "“";
      i += 2;
      continue;
    }
    if (s.startsWith("''", i)) {
      out += "”";
      i += 2;
      continue;
    }
    if (c === "`") {
      out += "‘";
      i++;
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

// Words and math, in order. A "\$" is a dollar sign, never the start of math. Unclosed math stays words.
export function splitTex(s: string): ({ math: false; raw: string } | { math: true; tex: string; display: boolean; raw: string })[] {
  const parts: ({ math: false; raw: string } | { math: true; tex: string; display: boolean; raw: string })[] = [];
  let words = "";
  let i = 0;
  const close = (end: string, from: number) => {
    for (let j = from; j < s.length; j++) {
      if (s[j] === "\\" && !(end.startsWith("\\") && s.startsWith(end, j))) {
        j++;
        continue;
      }
      if (s.startsWith(end, j)) return j;
    }
    return -1;
  };
  const never = new Set<string>(); // closings that don't come any more: not looked for again
  while (i < s.length) {
    let open: string | null = null;
    let end = "";
    if (s.startsWith("$$", i)) [open, end] = ["$$", "$$"];
    else if (s[i] === "$") [open, end] = ["$", "$"];
    else if (s.startsWith("\\(", i)) [open, end] = ["\\(", "\\)"];
    else if (s.startsWith("\\[", i)) [open, end] = ["\\[", "\\]"];
    else if (s[i] === "\\") {
      words += s.slice(i, i + 2); // an escape (\$ among them) stays with the words
      i += 2;
      continue;
    }
    if (open && !never.has(end)) {
      const j = close(end, i + open.length);
      if (j < 0) never.add(end);
      if (j > i + open.length) {
        if (words) parts.push({ math: false, raw: words });
        words = "";
        parts.push({ math: true, tex: s.slice(i + open.length, j), display: open === "$$" || open === "\\[", raw: s.slice(i, j + end.length) });
        i = j + end.length;
        continue;
      }
    }
    words += s[i];
    i++;
  }
  if (words) parts.push({ math: false, raw: words });
  return parts;
}

// Excerpts saved before this fix lost the braces of their scripts ("1.01^ 365"); give a multi-character script back
// its braces so it doesn't read as 1.01³65.
const repair = (tex: string) => tex.replace(/([\^_])\s+([A-Za-z0-9.]{2,})/g, "$1{$2}");

// The preview, ready to draw: words cleaned, math left for KaTeX (inline: a card has no room for display math).
export function previewParts(text: string): Part[] {
  const out: Part[] = [];
  for (const p of splitTex(text)) {
    if (!p.math) {
      const words = cleanWords(p.raw).replace(/[ \t\n]+/g, " ");
      const last = out[out.length - 1];
      if (last && !last.math) last.text += words;
      else out.push({ math: false, text: words });
    } else {
      const tex = repair(p.tex.trim());
      // two numbers with only a space between them: in real math that's one number written oddly; in an old
      // excerpt it's a lost \approx, \times or =
      out.push({ math: true, tex, display: false, damaged: /[0-9.}][ \t]+[0-9]/.test(tex) });
    }
  }
  // spaces a dropped \cite{…} left before punctuation, and doubled spaces
  for (const p of out) if (!p.math) p.text = p.text.replace(/ {2,}/g, " ").replace(/ ([,.;:!?)])/g, "$1");
  return out;
}

// Math KaTeX can't draw, as readable text: the source with its commands made characters (≈, ³…), never half-drawn.
export const mathFallback = (tex: string) => texToPlain(`$${tex}$`).replace(/^\$|\$$/g, "").trim();

// The first ~240 characters (`most`) of the paper's own words: LaTeX structure stripped, inline math kept whole (it's drawn
// by KaTeX on the card), text escapes like \% kept for the card to read. Never cut inside math. This is what a
// paper's excerpt is cut with when it's published, and what a preview is cut with when the stored one can't be
// trusted (needsSource, below).
export function excerptFrom(source: string, most = 240): string {
  const body = (source.split("\\begin{document}")[1] ?? source).split("\\end{document}")[0];
  const prose = withoutDisplays(withoutEnvironments(uncomment(readable(body)), "figure|table|tikzpicture|axis|equation|align|gather|multline|circuitikz")); // pictures, display math
  const text = prose
    .slice(0, 30_000) // (240 characters come out of it)
    .replace(/\\(?:sub){0,2}section\*?\{[^}]{0,2000}\}/g, " ") // headings
    .replace(/\\(?:title|author|date|maketitle|tableofcontents)\b(\{[^}]{0,2000}\})?/g, " ");
  // A sentence that leans on a number ("by [3]", "see Section 2") says nothing without it: it's left out, unless they all do.
  const leans = /\\(?:eq|page|c|C|auto|name)?ref\*?\{|\b(?:after|by|in|of|see|and|or|from|to|with|following|extends?|on)[~\s]*\\[cC]ite[a-zA-Z]*\*?[[{]|^\s*\\[cC]ite/;
  const sentences = text.split(/(?<=[.!?])\s+(?=[A-Z\\$])/);
  const standing = sentences.filter((s) => !leans.test(s));
  const words = standing.some((s) => /[a-z]{3}/i.test(s.replace(/\\[a-zA-Z]+/g, ""))) ? standing.join(" ") : text;
  // words: their commands go (styled words keep their words); math: untouched
  const parts = splitTex(spellOut(words, source)).map((p) =>
    p.math
      ? p.raw
      : p.raw
          .replace(/\\(?:textbf|textit|emph|underline|text|textsc|texttt)\{([^}]{0,2000})\}/g, "$1")
          .replace(/\\[a-zA-Z]+\*?(\[[^\]]{0,1000}\])?(\{[^}]{0,2000}\})?/g, " ")
          .replace(/(^|[^\\])[{}]/g, "$1 ")
          .replace(/(^|[^\\])~/g, "$1 ")
          .replace(/\s+/g, " ")
          .replace(/ +([,.;:!?)])/g, "$1"),
  );
  let out = "";
  for (const part of parts) {
    if (out.length + part.length > most) {
      if (part.startsWith("$") || part.startsWith("\\(")) break; // math doesn't get cut
      out += part.slice(0, most - out.length);
      return out.trim().replace(/\\$/, "") + "…";
    }
    out += part;
  }
  const whole = parts.join("");
  return out.length < whole.length ? out.trim() + "…" : out.trim();
}

// A paper's own abstract, read from its source: what's between \begin{abstract} and \end{abstract}, without its
// comments, its references given the numbers the paper gives them ("Section~\ref{s:limit}" → "Section 3"; one that
// can't be numbered here just goes). "" when it has none. (The paper's page shows it when the stored abstract is
// empty: read, never rewritten.)
export function abstractFrom(source: string): string {
  const text = uncomment(readable(source));
  const from = text.indexOf("\\begin{abstract}");
  const to = text.indexOf("\\end{abstract}", from);
  if (from < 0 || to < 0) return "";
  const numbers = refNumbers(source);
  return spellOut(text.slice(from + 16, to).slice(0, 20_000), source)
    .replace(/(?:~|\s){0,20}\\(?:ref|eqref|cref|Cref|autoref)\*?\s{0,20}\{([^}]{0,1000})\}/g, (_, keys: string) => {
      const known = keys.split(",").flatMap((key) => numbers.get(key.trim()) ?? []);
      return known.length ? ` ${known.join(", ")}` : "";
    })
    .replace(/\s+/g, " ")
    .trim();
}

// Whether a paper's preview has to be cut from its source again. A paper with an abstract never needs it: the
// abstract is the author's own LaTeX, whole. Without one, the preview is the stored excerpt, and excerpts saved
// by an older cutter lost the braces and commands inside their math ("$1.01^{365} \\approx 37.8$" was stored as
// "$1.01^ 365 37.8$"). Nothing in a stored excerpt says which cutter made it, so any excerpt with math in it is
// cut again from the paper's source (on the server: lib/publications/excerpts.ts). The stored rows are left alone.
export const needsSource = (abstract: string, excerpt: string) => !abstract.trim() && /\$|\\\(|\\\[/.test(excerpt);
