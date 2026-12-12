// Formatting a selection of the source: bold, italic, underline, size, color, highlight, font, for just that part.
//
// A format is a wrapper around the selected text, written as LaTeX (\textbf{…}, {\large …}, \textcolor[HTML]{…}{…}).
// Wrappers are recognised again when the same text is selected later (with or without the wrapper itself in the
// selection), so applying a format that's already there takes it off, and a new size or color replaces the
// wrapper's value instead of nesting a second one inside it.
// - In math the math forms are used (\boldsymbol, \mathit, \color); size, font and highlight are text-only.
// - Across paragraphs a group that ends with \par is used ({\bfseries …\par}), so the paragraphs stay paragraphs.
// - The LaTeX is never broken: a selection that cuts through a command or a pair of braces grows to the nearest
//   whole piece; when that isn't possible (or would take in much more), nothing is changed and the caller says why.
import { fontByFamily, fontByName, fontSwitch, syncFragmentFonts, ensurePackage } from "@/lib/latex/fragmentFonts";

export type FormatKind = "bold" | "italic" | "underline" | "size" | "color" | "highlight" | "font";
export type Format = { kind: FormatKind; value?: string | null }; // size: a SIZES value or "12pt"; color/highlight: "#RRGGBB"; font: a font name

export const SIZES = ["tiny", "scriptsize", "footnotesize", "small", "normalsize", "large", "Large", "LARGE", "huge", "Huge"] as const;
export const SIZE_LABELS: Record<string, string> = { tiny: "tiny", scriptsize: "script", footnotesize: "footnote", small: "small", normalsize: "normal", large: "large", Large: "Large", LARGE: "LARGE", huge: "huge", Huge: "Huge" };

type Layer = {
  kind: FormatKind;
  value: string | null;
  outerStart: number; // the wrapper, from its first character
  innerStart: number; // to the text it wraps
  innerEnd: number;
  outerEnd: number; // past its last character
  par: boolean; // the paragraph form ({\bfseries …\par})
};

export type Selection = {
  start: number;
  end: number; // the text to format (grown to whole pieces, wrappers peeled off)
  math: boolean;
  paragraphs: boolean; // more than one paragraph
  layers: Layer[]; // the formats already on it, innermost first
};

export type Analysis = { ok: true; sel: Selection } | { ok: false; reason: string };

// ---------- reading the source ----------

const isLetter = (c: string | undefined) => !!c && /[A-Za-z@]/.test(c);

// Where comments are: [start, end) of each % … to the line's end.
function commentSpans(src: string): [number, number][] {
  const spans: [number, number][] = [];
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === "\\") {
      i++;
      continue;
    }
    if (c === "%") {
      const end = src.indexOf("\n", i);
      spans.push([i, end === -1 ? src.length : end]);
      i = end === -1 ? src.length : end;
    }
  }
  return spans;
}
const inSpan = (spans: [number, number][], at: number) => spans.some(([a, b]) => at > a && at <= b);

const MATH_ENVS = "equation|align|gather|multline|eqnarray|math|displaymath|flalign|alignat";
// Whether each offset is in math: a state per position, by reading the source from the top.
function mathAt(src: string, at: number): boolean {
  let math: string | null = null; // what closes the math we're in
  const env = new RegExp(`^\\\\(begin|end)\\{(${MATH_ENVS})\\*?\\}`);
  for (let i = 0; i < at && i < src.length; i++) {
    const c = src[i];
    if (c === "%") {
      const nl = src.indexOf("\n", i);
      if (nl === -1 || nl >= at) break;
      i = nl;
      continue;
    }
    if (c === "\\") {
      const n = src[i + 1];
      if (n === "(" || n === "[") {
        if (!math) math = n === "(" ? "\\)" : "\\]";
        i++;
        continue;
      }
      if ((n === ")" || n === "]") && math === `\\${n}`) {
        math = null;
        i++;
        continue;
      }
      const m = env.exec(src.slice(i, i + 40));
      if (m) {
        if (m[1] === "begin" && !math) math = `env:${m[2]}`;
        else if (m[1] === "end" && math === `env:${m[2]}`) math = null;
        i += m[0].length - 1;
        continue;
      }
      i++; // an escaped character (\$, \%, \{) or the first letter of a command
      continue;
    }
    if (c === "$") {
      const dbl = src[i + 1] === "$";
      const token = dbl ? "$$" : "$";
      if (!math) math = token;
      else if (math === token) math = null;
      if (dbl) i++;
    }
  }
  return math !== null;
}

// The brace matching the one at `open` (a `{`), or -1. Escaped braces and comments don't count.
function closeOf(src: string, open: number): number {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (c === "\\") {
      i++;
      continue;
    }
    if (c === "%") {
      const nl = src.indexOf("\n", i);
      if (nl === -1) return -1;
      i = nl;
      continue;
    }
    if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return i;
  }
  return -1;
}
// The brace opening the one at `close` (a `}`), or -1.
function openOf(src: string, close: number, floor = 0): number {
  let depth = 0;
  for (let i = close; i >= floor; i--) {
    const c = src[i];
    if ((c === "{" || c === "}") && src[i - 1] === "\\" && src[i - 2] !== "\\") continue;
    if (c === "}") depth++;
    else if (c === "{" && --depth === 0) return i;
  }
  return -1;
}

// Is [s, e) whole: braces paired, no command cut in two, no math or environment opened and not closed, not
// starting or ending inside a comment?
function whole(src: string, s: number, e: number, comments: [number, number][]): boolean {
  if (s >= e) return false;
  if (inSpan(comments, s) || inSpan(comments, e)) return false;
  // a command name cut at either end (\tex|tbf), or a lone backslash at the end
  if (isLetter(src[s]) && isLetter(src[s - 1]) && /\\[A-Za-z@]*$/.test(src.slice(Math.max(0, s - 40), s))) return false;
  if (src[s - 1] === "\\" && src[s - 2] !== "\\") return false;
  if (/(^|[^\\])(\\\\)*\\[A-Za-z@]*$/.test(src.slice(s, e)) && isLetter(src[e])) return false;
  if (/(^|[^\\])(\\\\)*\\$/.test(src.slice(s, e))) return false;
  let depth = 0;
  let dollars = 0;
  const envs: string[] = [];
  for (let i = s; i < e; i++) {
    const c = src[i];
    if (c === "\\") {
      const m = /^\\(begin|end)\{([^}]*)\}/.exec(src.slice(i, i + 60));
      if (m) {
        if (m[1] === "begin") envs.push(m[2]);
        else if (envs.pop() !== m[2]) return false;
        i += m[0].length - 1;
        continue;
      }
      if (src[i + 1] === "(" || src[i + 1] === "[") dollars++;
      if (src[i + 1] === ")" || src[i + 1] === "]") dollars--;
      i++;
      continue;
    }
    if (c === "%") {
      const nl = src.indexOf("\n", i);
      if (nl === -1 || nl >= e) return false; // a comment would swallow the closing brace
      i = nl;
      continue;
    }
    if (c === "{") depth++;
    else if (c === "}" && --depth < 0) return false;
    else if (c === "$") dollars++;
  }
  return depth === 0 && dollars % 2 === 0 && envs.length === 0;
}

// The wrappers this module writes, and the plain forms people type, as [kind, prefix pattern, how it ends].
// A prefix pattern matches the text just before the wrapped part (anchored at its end).
const HEX = "([0-9A-Fa-f]{6})";
const INK = "(?:\\\\color\\[HTML\\]\\{[0-9A-Fa-f]{6}\\})?"; // the text color a highlight sets
const SIZE = `(${SIZES.join("|")})`;
const FONT = "\\\\fontencoding\\{(?:T1|OT1)\\}\\\\fontfamily\\{([^}]+)\\}\\\\selectfont";
type Pattern = { kind: FormatKind; re: RegExp; group: "arg" | "decl"; value?: (m: RegExpExecArray) => string | null; close?: string };
const PATTERNS: Pattern[] = [
  { kind: "bold", re: /\\(?:textbf|boldsymbol|mathbf|bm)\{$/, group: "arg" },
  { kind: "bold", re: /\{\\bfseries\s?$/, group: "decl" },
  { kind: "italic", re: /\\(?:textit|mathit|emph)\{$/, group: "arg" },
  { kind: "italic", re: /\{\\itshape\s?$/, group: "decl" },
  { kind: "underline", re: /\\underline\{$/, group: "arg" },
  { kind: "size", re: new RegExp(`\\{\\\\${SIZE}\\s?$`), group: "decl", value: (m) => m[1] },
  { kind: "size", re: /\{\\fontsize\{([\d.]+)(?:pt)?\}\{[\d.]+(?:pt)?\}\\selectfont\s?$/, group: "decl", value: (m) => `${m[1]}pt` },
  // (highlights before colors: the text color inside a highlight would read as a color wrapper)
  { kind: "highlight", re: new RegExp(`\\\\colorbox\\[HTML\\]\\{${HEX}\\}\\{${INK}$`), group: "arg", value: (m) => `#${m[1].toUpperCase()}` },
  { kind: "highlight", re: new RegExp(`\\{\\\\definecolor\\{locushl\\}\\{HTML\\}\\{${HEX}\\}\\\\sethlcolor\\{locushl\\}${INK}\\\\hl\\{$`), group: "arg", value: (m) => `#${m[1].toUpperCase()}`, close: "}}" },
  { kind: "color", re: new RegExp(`\\\\textcolor\\[HTML\\]\\{${HEX}\\}\\{$`), group: "arg", value: (m) => `#${m[1].toUpperCase()}` },
  { kind: "color", re: new RegExp(`\\{\\\\color\\[HTML\\]\\{${HEX}\\}\\s?$`), group: "decl", value: (m) => `#${m[1].toUpperCase()}` },
  { kind: "font", re: new RegExp(`\\{${FONT}\\s?$`), group: "decl", value: (m) => fontByFamily(m[1])?.name ?? null },
];

// Where the wrapped argument's `{` is in a prefix: its last `{`, or before the text color a highlight sets.
const argBrace = (prefix: string) => prefix.search(/\{(?:\\color\[HTML\]\{[0-9A-Fa-f]{6}\})?$/);

// The wrapper whose text is exactly [s, e), if there is one: its kind, value and where it starts and ends.
function wrapperAround(src: string, s: number, e: number): Layer | null {
  const before = src.slice(Math.max(0, s - 160), s);
  for (const p of PATTERNS) {
    const m = p.re.exec(before);
    if (!m) continue;
    const outerStart = s - m[0].length;
    // the brace that opens the group: the last `{` of an argument wrapper, the first of a declaration group
    const open = p.group === "arg" ? outerStart + argBrace(m[0]) : outerStart;
    const close = closeOf(src, open);
    if (close === -1) continue;
    const tail = src.slice(e, close);
    const par = /^\s*\\par\s*$/.test(tail);
    if (!(tail.trim() === "" || par)) continue;
    let outerEnd = close + 1;
    if (p.close === "}}") {
      if (src[outerEnd] !== "}") continue;
      outerEnd++;
    }
    return { kind: p.kind, value: p.value ? p.value(m) : null, outerStart, innerStart: s, innerEnd: e, outerEnd, par };
  }
  return null;
}

// The wrapper that IS [s, e) (the selection took in the wrapper itself): its text, or null.
function insideWrapper(src: string, s: number, e: number): [number, number] | null {
  const text = src.slice(s, e);
  for (const p of PATTERNS) {
    const prefix = new RegExp(`^${p.re.source.replace(/\$$/, "")}`).exec(text);
    if (!prefix) continue;
    const open = p.group === "arg" ? s + argBrace(prefix[0]) : s;
    const close = closeOf(src, open);
    const end = close + (p.close === "}}" ? 2 : 1);
    if (close === -1 || end !== e) continue;
    let innerEnd = close;
    const par = /\\par\s*$/.exec(src.slice(s + prefix[0].length, close));
    if (par && p.group === "decl") innerEnd = close - par[0].length;
    return [s + prefix[0].length, innerEnd];
  }
  return null;
}

// Grow [s, e) to whole pieces: a cut command to all of it with its arguments, a cut group to the whole group.
function grow(src: string, s: number, e: number, comments: [number, number][]): [number, number] | null {
  // a selection inside a word or command name: to the word's or command's ends
  while (s > 0 && isLetter(src[s - 1]) && isLetter(src[s])) s--;
  if (src[s - 1] === "\\") s--;
  while (e < src.length && isLetter(src[e - 1]) && isLetter(src[e])) e++;
  // ending on a command's name: its arguments come too (\section → \section{Introduction})
  if (/(^|[^\\])(\\\\)*\\[A-Za-z@]+\*?$/.test(src.slice(s, e))) {
    if (src[e] === "*") e++;
    while (src[e] === "{" || src[e] === "[") {
      const c = src[e] === "{" ? closeOf(src, e) : src.indexOf("]", e);
      if (c === -1) return null;
      e = c + 1;
    }
  }
  for (let round = 0; round < 8; round++) {
    if (whole(src, s, e, comments)) return [s, e];
    // a `}` in the selection without its `{`: start at its `{`, and at the command the group belongs to
    let depth = 0;
    let firstUnopened = -1;
    let lastUnclosed = -1;
    const opens: number[] = [];
    for (let i = s; i < e; i++) {
      const c = src[i];
      if (c === "\\") {
        i++;
        continue;
      }
      if (c === "{") opens.push(i);
      else if (c === "}") {
        if (opens.length) opens.pop();
        else if (firstUnopened === -1) firstUnopened = i;
        depth--;
      }
    }
    if (opens.length) lastUnclosed = opens[0];
    if (firstUnopened !== -1) {
      const o = openOf(src, firstUnopened);
      if (o === -1) return null;
      s = o;
    }
    if (lastUnclosed !== -1) {
      const c = closeOf(src, lastUnclosed);
      if (c === -1) return null;
      e = c + 1;
    }
    // the command a group belongs to (\textbf{…}, \textcolor[HTML]{…}{…}) and the rest of its arguments
    const head = /\\[A-Za-z@]+\*?(?:\[[^\]]*\])?(?:\{[^{}]*\})*$/.exec(src.slice(Math.max(0, s - 80), s));
    if (src[s] === "{" && head) s -= head[0].length;
    while (src[e] === "{" || (src[e] === "[" && /\\[A-Za-z@]+\*?$/.test(src.slice(s, e)))) {
      const c = src[e] === "{" ? closeOf(src, e) : src.indexOf("]", e);
      if (c === -1) return null;
      e = c + 1;
    }
    // a $ … $ cut in two: take in the whole math
    if (firstUnopened === -1 && lastUnclosed === -1) {
      const dollarsBefore = (src.slice(0, s).match(/(^|[^\\])\$/g) || []).length;
      const inside = (src.slice(s, e).match(/(^|[^\\])\$/g) || []).length;
      if (inside % 2) {
        if (dollarsBefore % 2) s = src.lastIndexOf("$", s - 1);
        else {
          const next = src.indexOf("$", e);
          if (next === -1) return null;
          e = next + 1;
        }
      } else if (depth === 0) return whole(src, s, e, comments) ? [s, e] : null;
    }
  }
  return whole(src, s, e, comments) ? [s, e] : null;
}

// Arguments that are names, not text: wrapping them would break the paper (\begin{\textbf{equation}}).
const NAMES = /\\(?:begin|end|label|ref|eqref|pageref|autoref|cref|Cref|cite[a-z]*|includegraphics|input|include|url|href|documentclass|usepackage|RequirePackage|newcommand|renewcommand|newenvironment|fontfamily|fontencoding|definecolor|bibliography|bibliographystyle|setlength|vspace|hspace)\*?(?:\[[^\]]*\])?(?:\{[^{}]*\})*$/;
// (and the color of \textcolor, \colorbox and \color: their first argument; the text after it is text)
const FIRST_NAME = /\\(?:textcolor|colorbox|color|fcolorbox)(?:\[[^\]]*\])?$/;
function inName(src: string, at: number): boolean {
  // the group `at` is in: back to its unmatched `{`
  let depth = 0;
  for (let i = at - 1; i >= 0 && at - i < 400; i--) {
    const c = src[i];
    if ((c === "{" || c === "}") && src[i - 1] === "\\") continue;
    if (c === "}") depth++;
    else if (c === "{") {
      if (depth === 0) return NAMES.test(src.slice(Math.max(0, i - 80), i)) || FIRST_NAME.test(src.slice(Math.max(0, i - 40), i));
      depth--;
    } else if (c === "\n" && src[i - 1] === "\n") return false; // a paragraph break: not inside an argument
  }
  return false;
}

// More than one paragraph, or something that makes its own (a heading, a list, an environment): these take the
// paragraph form, which can wrap them, and not the forms that take an argument (\textbf{\section{…}} breaks).
const BLOCKS = /\n[ \t]*\n|\\(?:par|part|chapter|(?:sub)*section|(?:sub)?paragraph|item|begin|end|maketitle|tableofcontents|caption|centering|newpage|clearpage)\b/;

// What the selection [start, end) is, ready to format, or why it can't be.
export function analyze(src: string, start: number, end: number): Analysis {
  if (start > end) [start, end] = [end, start];
  // trim spaces at the ends (a double-click often takes the space after a word)
  while (start < end && /\s/.test(src[start])) start++;
  while (end > start && /\s/.test(src[end - 1])) end--;
  if (start >= end) return { ok: false, reason: "select some text" };
  const body = src.indexOf("\\begin{document}");
  if (body === -1 || start < body + "\\begin{document}".length) return { ok: false, reason: "select text in the paper's body" };
  const docEnd = src.indexOf("\\end{document}");
  if (docEnd !== -1 && end > docEnd) return { ok: false, reason: "select text in the paper's body" };
  const cover = /%[ \t]*cover: generated[^\n]*\n[\s\S]*?%[ \t]*cover: end/.exec(src);
  if (cover && start < cover.index + cover[0].length && end > cover.index) return { ok: false, reason: "edit the cover in the \\cover panel" };
  const comments = commentSpans(src);
  const grown = grow(src, start, end, comments);
  if (!grown) return { ok: false, reason: "select whole words" };
  let [s, e] = grown;
  if (inName(src, s)) return { ok: false, reason: "select text, not a name or label" };
  if (e - s > (end - start) * 3 + 120) return { ok: false, reason: "select whole words" };
  // the selection took in wrappers themselves: look at what they wrap
  for (let inner = insideWrapper(src, s, e); inner; inner = insideWrapper(src, s, e)) [s, e] = inner;
  // the formats already on it, from the inside out
  const layers: Layer[] = [];
  for (let at: [number, number] = [s, e], l = wrapperAround(src, ...at); l; l = wrapperAround(src, l.outerStart, l.outerEnd)) {
    layers.push(l);
    at = [l.outerStart, l.outerEnd];
  }
  const text = src.slice(s, e);
  return { ok: true, sel: { start: s, end: e, math: mathAt(src, s), paragraphs: BLOCKS.test(text), layers } };
}

// Which formats a selection has (for the toolbar's lit buttons and its current size, color, font).
export function activeFormats(sel: Selection): Partial<Record<FormatKind, string | true>> {
  const out: Partial<Record<FormatKind, string | true>> = {};
  for (const l of sel.layers) if (!(l.kind in out)) out[l.kind] = l.value ?? true;
  return out;
}

// Whether a format can be put on this selection, and if not, why.
export function unavailable(sel: Selection, kind: FormatKind): string | null {
  if (sel.math && (kind === "size" || kind === "font" || kind === "highlight")) return "not in math";
  if (sel.paragraphs && (kind === "underline" || kind === "highlight")) return "one paragraph at a time";
  return null;
}

const hex = (c: string) => c.replace("#", "").toUpperCase();
function luminance(c: string): number {
  const n = parseInt(hex(c).padEnd(6, "0").slice(0, 6), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((x) => {
    const v = x / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// The wrapper for a format: what goes before the text and after it.
function wrapper(f: Format, math: boolean, paragraphs: boolean, text: string): [string, string] {
  const end = paragraphs ? "\\par}" : "}";
  const v = f.value ?? "";
  switch (f.kind) {
    case "bold":
      return math ? ["\\boldsymbol{", "}"] : paragraphs ? ["{\\bfseries ", end] : ["\\textbf{", "}"];
    case "italic":
      return math ? ["\\mathit{", "}"] : paragraphs ? ["{\\itshape ", end] : ["\\textit{", "}"];
    case "underline":
      return ["\\underline{", "}"];
    case "size": {
      const pt = /^([\d.]+)\s*pt$/.exec(v);
      if (pt) {
        const n = Math.max(4, Math.min(120, Number(pt[1])));
        return [`{\\fontsize{${n}}{${Math.round(n * 12) / 10}}\\selectfont `, end];
      }
      return [`{\\${v} `, end];
    }
    case "color":
      return math || paragraphs ? [`{\\color[HTML]{${hex(v)}}`, end] : [`\\textcolor[HTML]{${hex(v)}}{`, "}"];
    case "highlight": {
      // one word: a colored box; more: soul's \hl, which breaks across lines. The words in it are dark on a light
      // highlight and white on a dark one, whatever the paper's text color, so they can always be read.
      const ink = `\\color[HTML]{${luminance(v) > 0.45 ? "111111" : "FFFFFF"}}`;
      return /\s/.test(text.trim()) ? [`{\\definecolor{locushl}{HTML}{${hex(v)}}\\sethlcolor{locushl}${ink}\\hl{`, "}}"] : [`\\colorbox[HTML]{${hex(v)}}{${ink}`, "}"];
    }
    case "font": {
      const font = fontByName(v);
      return [`{${font ? fontSwitch(font) : ""} `, end];
    }
  }
}

export type Applied = { source: string; start: number; end: number }; // the new source, and the formatted text in it

// Put a format on the selection, take it off (the same again), or change its value (a new size or color).
// `value: null` takes a valued format off.
export function applyFormat(src: string, sel: Selection, f: Format): Applied {
  const existing = sel.layers.find((l) => l.kind === f.kind);
  let source: string;
  let start: number;
  let end: number;
  if (existing && (f.value === undefined || f.value === null || f.value === existing.value)) {
    // off: the wrapper goes, its text stays (a \par the paragraph form added goes with it)
    const inner = src.slice(existing.innerStart, existing.innerEnd);
    source = src.slice(0, existing.outerStart) + inner + src.slice(existing.outerEnd);
    start = existing.outerStart + (sel.start - existing.innerStart);
    end = start + (sel.end - sel.start);
  } else if (existing) {
    // a new value: the same wrapper, rewritten around the same text
    const inner = src.slice(existing.innerStart, existing.innerEnd);
    const [pre, post] = wrapper(f, sel.math, existing.par || sel.paragraphs, inner);
    source = src.slice(0, existing.outerStart) + pre + inner + post + src.slice(existing.outerEnd);
    start = existing.outerStart + pre.length + (sel.start - existing.innerStart);
    end = start + (sel.end - sel.start);
  } else {
    if (f.value === null) return { source: src, start: sel.start, end: sel.end };
    const text = src.slice(sel.start, sel.end);
    const [pre, post] = wrapper(f, sel.math, sel.paragraphs, text);
    source = src.slice(0, sel.start) + pre + text + post + src.slice(sel.end);
    start = sel.start + pre.length;
    end = start + text.length;
  }
  return withPackages(source, start, end);
}

// The packages the paper's formats need, each once; the fonts block worked out again.
function withPackages(source: string, start: number, end: number): Applied {
  const before = source.length;
  const at = (s: string) => s.indexOf("\\begin{document}");
  let out = source;
  const body = out.slice(at(out));
  if (/\\(?:textcolor|colorbox|color)\[HTML\]|\\definecolor\{locushl\}/.test(body)) out = ensurePackage(out, "\\usepackage{xcolor}", /\\usepackage(\[[^\]]*\])?\{[^}]*\bxcolor\b/);
  if (/\\sethlcolor\{locushl\}/.test(body)) out = ensurePackage(out, "\\usepackage{soul}", /\\usepackage(\[[^\]]*\])?\{[^}]*\bsoul\b/);
  if (/\\boldsymbol\{/.test(body)) out = ensurePackage(out, "\\usepackage{amsmath}", /\\usepackage(\[[^\]]*\])?\{[^}]*\b(amsmath|mathtools|amsbsy)\b/);
  out = syncFragmentFonts(out);
  // everything changed above the body, so the selection moves down by however much the preamble grew
  const shift = out.length - before;
  return { source: out, start: start + shift, end: end + shift };
}
