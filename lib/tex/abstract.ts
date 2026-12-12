import { texToPlain } from "./plain";

// An abstract or excerpt, made ready for a card: the one place previews of a paper's words are read (Discover,
// search, profiles, the library: components/TexPreview.tsx), and what excerpts are cut from when a paper is
// published (excerptFrom in lib/publications).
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

// The words between the math: LaTeX out, characters in.
export function cleanWords(s: string): string {
  let out = "";
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === "\\") {
      const name = /^[a-zA-Z]+\*?/.exec(s.slice(i + 1))?.[0];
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
        out += cleanWords(args[args.length - 1]); // \href{url}{words} → words; \emph{x} → x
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
    if (open) {
      const j = close(end, i + open.length);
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
      const words = cleanWords(p.raw).replace(/[ \t]*\n[ \t]*/g, " ");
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
  for (const p of out) if (!p.math) p.text = p.text.replace(/ {2,}/g, " ").replace(/ +([,.;:!?)])/g, "$1");
  return out;
}

// Math KaTeX can't draw, as readable text: the source with its commands made characters (≈, ³…), never half-drawn.
export const mathFallback = (tex: string) => texToPlain(`$${tex}$`).replace(/^\$|\$$/g, "").trim();
