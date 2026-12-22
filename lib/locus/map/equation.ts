// A display equation from someone's own writing, as something that can stand as a sculpture: LaTeX turned into a formula
// the graphs tab's reader takes (lib/graphs/expr.ts: it reads into a tree and never runs the text), then y = f(x) or
// z = f(x, y). Anything it can't read (subscripts, sums, unknown letters) isn't plottable, and the subject keeps the
// sculpture its words give it.
import { evaluate, parse, type Node } from "../../graphs/expr.ts";

export type Plot = { tex: string; node: Node; surface: boolean; range: [number, number] };

// The text inside the braces that open at s[i].
function brace(s: string, i: number): [string, number] | null {
  if (s[i] !== "{") return null;
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    if (s[j] === "{") depth++;
    else if (s[j] === "}" && --depth === 0) return [s.slice(i + 1, j), j + 1];
  }
  return null;
}

const FNS: Record<string, string> = { sin: "sin", cos: "cos", tan: "tan", arcsin: "asin", arccos: "acos", arctan: "atan", exp: "exp", ln: "ln", log: "log" };

// LaTeX to the reader's formula, or null if it has anything the reader wouldn't mean the same by.
function latexToFormula(tex: string): string | null {
  let s = tex.replace(/\\(left|right|big|Big|bigg|Bigg)\b/g, "").replace(/\\[,;:!]|\\quad|\\qquad|&|\\\\/g, " ").replace(/\\(mathrm|text|operatorname)\s*\{([^}]*)\}/g, "$2");
  s = s.replace(/\\(cdot|times)/g, "*").replace(/\\pi\b/g, " pi ");
  let out = "";
  for (let i = 0; i < s.length; ) {
    const c = s[i];
    if (c === "\\") {
      const name = /^\\([a-zA-Z]+)/.exec(s.slice(i));
      if (!name) return null;
      const cmd = name[1];
      i += name[0].length;
      while (s[i] === " ") i++;
      if (cmd === "frac" || cmd === "dfrac" || cmd === "tfrac") {
        const a = brace(s, i);
        if (!a) return null;
        const b = brace(s, a[1]);
        if (!b) return null;
        const [na, nb] = [latexToFormula(a[0]), latexToFormula(b[0])];
        if (na === null || nb === null) return null;
        out += `((${na})/(${nb}))`;
        i = b[1];
      } else if (cmd === "sqrt") {
        const a = brace(s, i);
        if (!a) return null;
        const na = latexToFormula(a[0]);
        if (na === null) return null;
        out += `sqrt(${na})`;
        i = a[1];
      } else if (FNS[cmd]) {
        out += ` ${FNS[cmd]}`;
      } else return null;
      continue;
    }
    if (c === "^") {
      i++;
      const a = brace(s, i);
      if (a) {
        const na = latexToFormula(a[0]);
        if (na === null) return null;
        out += `^(${na})`;
        i = a[1];
      } else out += "^";
      continue;
    }
    if (c === "_" || c === "\\" || c === "=" || c === "<" || c === ">" || c === "|" || c === ",") return null;
    if (c === "{" || c === "[") out += "(";
    else if (c === "}" || c === "]") out += ")";
    else out += c;
    i++;
  }
  // e^(…) is exp(…)
  out = out.replace(/\be\s*\^/g, "exp_HAT").replace(/exp_HAT\(/g, "exp(").replace(/exp_HAT/g, "e^");
  return out.replace(/\s+/g, " ").trim();
}

// y = f(x), f(x) = …, z = f(x, y), or a bare formula in x: its right side, and whether it's a surface.
function rightSide(tex: string): { rhs: string; surface: boolean | null } | null {
  const parts = tex.split("=");
  if (parts.length > 2) return null;
  if (parts.length === 1) return { rhs: tex, surface: null };
  const lhs = parts[0].replace(/\s+/g, "");
  if (/^(y|f\(x\)|g\(x\)|h\(x\)|p\(x\))$/.test(lhs)) return { rhs: parts[1], surface: false };
  if (/^(z|f\(x,y\)|g\(x,y\))$/.test(lhs)) return { rhs: parts[1], surface: true };
  return null;
}

// The parameters in a real equation (β, E_0, r, K) are held at a value each, so it's the shape of their curve that's
// drawn: which value doesn't matter to a picture of it, only that the same equation always draws the same.
const GREEK = "alpha beta gamma delta epsilon varepsilon zeta eta theta vartheta kappa lambda mu nu xi rho varrho sigma tau phi varphi chi psi omega Gamma Delta Theta Lambda Xi Sigma Phi Psi Omega";
const VALUES = [1.3, 0.7, 2, 0.5, 1.6, 0.9, 1.1, 0.6];

// One plottable piece of an equation in someone's own letters: "E(L) = E_0 e^{-β L}" is y = 1.3·exp(−0.7x).
// The variable is the one the left side is a function of, else x, else n, t or the only letter left.
function asFunction(tex: string): { rhs: string; surface: boolean | null } | null {
  const side = rightSide(tex);
  if (side) return side;
  const parts = tex.split("=");
  if (parts.length !== 2) return null;
  const lhs = parts[0].replace(/\\[,;!: ]|\s+|[{}]/g, "");
  let rhs = parts[1];
  const fn = /^(?:\\?[a-zA-Z]+)(?:_\{?[\w\\]+\}?)?(?:\^\{?[\w*\\]+\}?)?\((\\?[a-zA-Z]+)\)$/.exec(lhs);
  let v = fn?.[1] ?? null;
  if (!v) {
    if (!/^(\\?[a-zA-Z]+)(_\{?[\w\\]+\}?)?$/.test(lhs)) return null; // (only "name = …" or "name(v) = …")
    const letters = [...rhs.matchAll(/(?<![\\a-zA-Z])([a-zA-Z])(?![a-zA-Z])/g)].map((m) => m[1]).filter((c) => c !== "e");
    v = ["x", "n", "t"].find((c) => letters.includes(c)) ?? (new Set(letters).size === 1 ? letters[0] : null);
  }
  if (!v) return null;
  // letters side by side are a product ("kn" is k·n), unless they're a function's name
  rhs = rhs.replace(/(?<![\\a-zA-Z])([a-zA-Z]{2,})(?![a-zA-Z])/g, (run) => (/^(sin|cos|tan|exp|ln|log|sqrt|pi)$/.test(run) ? run : run.split("").join(" ")));
  // the variable is x; every other letter, subscripted symbol and greek letter is a parameter, held at a value
  const vs = v.replace(/\\/g, "\\\\");
  rhs = rhs.replace(new RegExp(`(?<![\\\\a-zA-Z])${vs}(?![a-zA-Z_])`, "g"), " XVAR ");
  const held = new Map<string, number>();
  const hold = (name: string) => {
    if (!held.has(name)) held.set(name, VALUES[held.size % VALUES.length]);
    return ` ${held.get(name)} `;
  };
  rhs = rhs.replace(/(\\[a-zA-Z]+|(?<![\\a-zA-Z])[a-zA-Z](?![a-zA-Z]))\s*_\s*(\{[^{}]*\}|\\?[a-zA-Z0-9]+)/g, (all) => hold(all.replace(/\s+/g, "")));
  rhs = rhs.replace(new RegExp(`\\\\(${GREEK.replace(/ /g, "|")})(?![a-zA-Z])`, "g"), (all) => hold(all));
  rhs = rhs.replace(/(?<![\\a-zA-Z])([a-df-zA-Z])(?![a-zA-Z(])/g, (all) => hold(all));
  rhs = rhs.replace(/XVAR/g, "x").replace(/\\boxed/g, "").replace(/\\(?:mathrm|text)\{[^}]*\}/g, "");
  return { rhs, surface: false };
}

// The pieces of a display equation worth trying, in order: each line, each side of an arrow or a \quad.
function piecesOf(tex: string): string[] {
  return tex
    .replace(/\\label\{[^}]*\}/g, "")
    .replace(/\\boxed\{/g, "{")
    .split(/\\\\|\\(?:q?quad|Longrightarrow|implies|iff|Rightarrow|approx|le|ge|leq|geq|sim)(?![a-zA-Z])|&=|&/)
    .map((p) => {
      let q = p.replace(/\\[,;!]/g, " ").trim().replace(/[.,;\s]+$/, "").trim();
      // a brace left open or shut at an end by the split (\boxed{ … }) goes; a pair round it all goes too
      const count = (c: string) => q.split(c).length - 1;
      while (q.startsWith("{") && count("{") > count("}")) q = q.slice(1).trim();
      while (q.endsWith("}") && count("}") > count("{")) q = q.slice(0, -1).trim();
      while (/^\{[^]*\}$/.test(q) && brace(q, 0)?.[1] === q.length) q = q.slice(1, -1).trim();
      return q;
    })
    .filter((p) => p.includes("=") || /x/.test(p));
}

export function plotOf(tex: string): Plot | null {
  if (!tex || tex.length > 600) return null;
  for (const piece of piecesOf(tex).slice(0, 8)) {
    if (/\\(sum|int|prod|lim|begin|partial|nabla|mathbf|vec|underbrace|overbrace)/.test(piece)) continue;
    const got = tryPlot(piece, tex);
    if (got) return got;
  }
  return null;
}

function tryPlot(piece: string, tex: string): Plot | null {
  const side = asFunction(piece);
  if (!side) return null;
  const formula = latexToFormula(side.rhs);
  if (!formula || !/x/.test(formula)) return null;
  const tries: boolean[] = side.surface === null ? [false, true] : [side.surface];
  for (const surface of tries) {
    let node: Node;
    try {
      node = surface ? parse(formula, ["x"], ["y"]) : parse(formula, ["x"]);
    } catch {
      continue;
    }
    const range = rangeOf(node, surface);
    if (range) return { tex: piece.length < tex.length ? piece : tex, node, surface, range };
  }
  return null;
}

// Where to draw it: either side of 0, or, when it has no value on part of that or shoots off somewhere in it (a root, a
// logarithm, one over something), from 0 up, or from 1. The first of them it's whole and steady on; else the one it has
// the most of; none of it anywhere, or all of it level: not a picture.
const RANGES: [number, number][] = [[-4, 4], [0, 6], [0.05, 6], [1, 7]];
function rangeOf(node: Node, surface: boolean): [number, number] | null {
  const N = 41;
  let best: [number, number] | null = null;
  let most = 0.6;
  for (const range of RANGES) {
    const at = (i: number) => range[0] + ((range[1] - range[0]) * i) / (N - 1);
    const got: number[] = [];
    for (let i = 0; i < N; i++) for (let j = 0; j < (surface ? N : 1); j++) got.push(evaluate(node, at(i), surface ? at(j) : 0));
    const seen = got.filter(Number.isFinite).sort((a, b) => a - b);
    if (!seen.length || seen[seen.length - 1] - seen[0] <= 1e-6) continue;
    const q = (t: number) => seen[Math.round((seen.length - 1) * t)];
    const whole = seen.length / got.length;
    const steady = q(1) - q(0) <= 9 * Math.max(1e-9, q(0.9) - q(0.1));
    if (whole === 1 && steady) return range;
    const much = whole * (steady ? 1 : 0.8);
    if (much >= most) [best, most] = [range, much + 1e-6];
  }
  return best;
}
