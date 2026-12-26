// A chemical reaction, as built in the editor's Reaction menu, written with mhchem's \ce{…}:
// "2H2 + O2 -> 2H2O" becomes 2H₂ + O₂ → 2H₂O, with numbers, charges and states set automatically.

export const MHCHEM_PREAMBLE = "\\usepackage[version=4]{mhchem}";
export const HAS_MHCHEM = /\\usepackage(\[[^\]]*\])?\{[^}]*mhchem/;

export const ARROWS = [
  { value: "->", label: "→  goes to" },
  { value: "<=>", label: "⇌  equilibrium" },
  { value: "<=>>", label: "⇌  favors products" },
  { value: "<<=>", label: "⇌  favors reactants" },
  { value: "<->", label: "↔  resonance" },
  { value: "<-", label: "←  reverse" },
] as const;
export type ArrowKind = (typeof ARROWS)[number]["value"];
export type ReactionLayout = "numbered" | "unnumbered" | "inline";

export type Reaction = {
  reactants: string; // "2H2 + O2"
  arrow: ArrowKind;
  products: string; // "2H2O"
  above: string; // written over the arrow, e.g. \Delta or "heat"
  below: string; // written under it, e.g. a catalyst
  layout: ReactionLayout; // numbered equation (1), unnumbered display, or inside a sentence
};
export const EXAMPLE_REACTION: Reaction = { reactants: "2H2 + O2", arrow: "->", products: "2H2O", above: "", below: "", layout: "numbered" };

// Backslash commands allowed in the boxes: Greek letters and a few symbols. Nothing that could run other LaTeX.
const ALLOWED = new Set([
  "alpha", "beta", "gamma", "delta", "epsilon", "theta", "lambda", "mu", "nu", "pi", "rho", "sigma", "tau", "phi", "chi", "psi", "omega",
  "Gamma", "Delta", "Theta", "Lambda", "Pi", "Sigma", "Phi", "Psi", "Omega", "cdot", "pm", "times", "circ",
]);

// null if this box is safe inside \ce{…}; otherwise what's wrong.
function fieldProblem(name: string, text: string): string | null {
  let depth = 0;
  for (const c of text) {
    if (c === "{") depth++;
    else if (c === "}" && --depth < 0) return `${name}: a "}" has no matching "{"`;
  }
  if (depth !== 0) return `${name}: a "{" is never closed`;
  if (/[$%#&]/.test(text)) return `${name}: $ % # & can't be used here`;
  for (const m of text.matchAll(/\\([a-zA-Z]+|.)/g)) {
    if (!ALLOWED.has(m[1])) return `${name}: \\${m[1]} isn't allowed (Greek letters like \\Delta are)`;
  }
  return null;
}

export function reactionProblem(r: Reaction): string | null {
  if (!r.reactants.trim()) return "Type the reactants, like 2H2 + O2";
  if (!r.products.trim()) return "Type the products, like 2H2O";
  return fieldProblem("Reactants", r.reactants) ?? fieldProblem("Products", r.products) ?? fieldProblem("Above the arrow", r.above) ?? fieldProblem("Below the arrow", r.below);
}

// The \ce{…} itself. Conditions are wrapped in {…} so a "]" typed in them can't end them early.
export function reactionToCe(r: Reaction): string {
  const above = r.above.trim();
  const below = r.below.trim();
  const conditions = below ? `[{${above}}][{${below}}]` : above ? `[{${above}}]` : "";
  return `\\ce{${r.reactants.trim()} ${r.arrow}${conditions} ${r.products.trim()}}`;
}

// What goes into the paper.
export function reactionToLatex(r: Reaction): string {
  const ce = reactionToCe(r);
  if (r.layout === "inline") return ce;
  if (r.layout === "unnumbered") return `\\[\n  ${ce}\n\\]`;
  return `\\begin{equation}\n  ${ce}\n\\end{equation}`;
}

// ---------- reactions already in the paper ----------

export type FoundReaction = {
  ce: string; // the "\ce{…}" text
  blockStart: number; // the whole thing to replace or delete:
  blockEnd: number; //   its equation / \[ \] wrapper if it sits alone in one, else just the \ce{…}
  layout: ReactionLayout;
};

const WRAPPERS: [string, string, ReactionLayout][] = [
  ["\\begin{equation}", "\\end{equation}", "numbered"],
  ["\\begin{equation*}", "\\end{equation*}", "unnumbered"],
  ["\\[", "\\]", "unnumbered"],
];
const isSpace = (c: string | undefined) => c === " " || c === "\n" || c === "\t" || c === "\r";

// Every \ce{…} in the paper, in order (braces matched, so \ce{A_{2}} works). At most 50.
export function findReactionsInSource(source: string): FoundReaction[] {
  const out: FoundReaction[] = [];
  let i = source.indexOf("\\ce{");
  while (i !== -1 && out.length < 50) {
    let depth = 0;
    let j = i + 3; // the "{"
    for (; j < source.length; j++) {
      if (source[j] === "{") depth++;
      else if (source[j] === "}" && --depth === 0) break;
    }
    if (j >= source.length) break; // unclosed: stop
    const end = j + 1;
    let b = i; // step back over spaces/newlines before it
    while (b > 0 && isSpace(source[b - 1])) b--;
    let a = end; // and forward over the ones after it
    while (a < source.length && isSpace(source[a])) a++;
    let found: FoundReaction = { ce: source.slice(i, end), blockStart: i, blockEnd: end, layout: "inline" };
    for (const [open, close, layout] of WRAPPERS) {
      if (source.slice(b - open.length, b) === open && source.startsWith(close, a)) {
        found = { ...found, blockStart: b - open.length, blockEnd: a + close.length, layout };
        break;
      }
    }
    out.push(found);
    i = source.indexOf("\\ce{", end);
  }
  return out;
}

const ARROW_ORDER = ["<=>>", "<<=>", "<=>", "<->", "->", "<-"] as const; // longest first

// "\ce{2H2 + O2 ->[{\Delta}] 2H2O}" → the boxes. null if it isn't in the "reactants arrow products" shape.
export function parseCe(ce: string): Omit<Reaction, "layout"> | null {
  if (!ce.startsWith("\\ce{") || !ce.endsWith("}")) return null;
  const body = ce.slice(4, -1);
  for (let k = 1; k < body.length; k++) {
    if (body[k - 1] !== " ") continue; // an arrow has a space before it (so the "-" in SO4^2- isn't one)
    const arrow = ARROW_ORDER.find((x) => body.startsWith(x, k));
    if (!arrow) continue;
    let p = k + arrow.length;
    const groups: string[] = [];
    while (body[p] === "[" && groups.length < 2) {
      let depth = 0;
      let q = p + 1;
      for (; q < body.length; q++) {
        if (body[q] === "{") depth++;
        else if (body[q] === "}") depth--;
        else if (body[q] === "]" && depth === 0) break;
      }
      if (q >= body.length) return null;
      let g = body.slice(p + 1, q);
      if (g.startsWith("{") && g.endsWith("}")) g = g.slice(1, -1);
      groups.push(g);
      p = q + 1;
    }
    if (body[p] !== " ") continue;
    const reactants = body.slice(0, k).trim();
    const products = body.slice(p).trim();
    if (!reactants || !products) return null;
    return { reactants, arrow, products, above: groups[0] ?? "", below: groups[1] ?? "" };
  }
  return null;
}

// ---------- one line, as anyone would type it ----------

// The panel's box: "H2O", "2H2 + O2 -> 2H2O", "N2+3H2=2NH3". What goes over and under the arrow has boxes of its own.
// was: the thing in the paper this was opened from, given back untouched until something here changes.
export type ChemLine = { text: string; above: string; below: string; layout: ReactionLayout; was?: { key: string; latex: string } };
export const EXAMPLE_FORMULA: ChemLine = { text: "H2O", above: "", below: "", layout: "inline" };
export const EXAMPLE_LINE: ChemLine = { text: "2H2 + O2 -> 2H2O", above: "", below: "", layout: "numbered" };
const lineKey = (l: ChemLine) => JSON.stringify([l.text, l.above, l.below, l.layout]);

// Signs from a phone or a paste, a plus with no room around it (mhchem would read a charge), "=" between two sides.
function tidy(text: string): string {
  return text
    .replace(/[→⟶]/g, "->")
    .replace(/[⇌⇋]/g, "<=>")
    .replace(/↔/g, "<->")
    .replace(/←/g, "<-")
    .replace(/[₀-₉]/g, (c) => String(c.charCodeAt(0) - 0x2080))
    .replace(/(\^\d*)?\+(?=[A-Za-z0-9(])/g, (m, charge?: string) => (charge ? m : " + "))
    .replace(/\s=\s/g, " -> ")
    .replace(/ {2,}/g, " ")
    .trim();
}

export function readLine(text: string): { reactants: string; arrow: ArrowKind; products: string } | null {
  const t = tidy(text);
  let depth = 0;
  for (let k = 0; k < t.length; k++) {
    if ("{[(".includes(t[k])) depth++;
    else if ("}])".includes(t[k])) depth--;
    if (depth !== 0) continue;
    const arrow = ARROW_ORDER.find((a) => t.startsWith(a, k));
    if (!arrow || (arrow === "->" && /\^\d*$/.test(t.slice(0, k)))) continue; // (the minus of SO4^2- isn't an arrow's)
    return { reactants: t.slice(0, k).trim(), arrow, products: t.slice(k + arrow.length).trim() };
  }
  // "N2+3H2=2NH3": an = with a + somewhere is two sides, one alone (H2C=CH2) is a bond
  const eq = t.indexOf("=");
  if (eq > 0 && t.includes(" + ") && eq === t.lastIndexOf("=")) return { reactants: t.slice(0, eq).trim(), arrow: "->", products: t.slice(eq + 1).trim() };
  return null;
}

const asReaction = (l: ChemLine): Reaction | null => {
  const r = readLine(l.text);
  return r && { ...r, above: l.above, below: l.below, layout: l.layout };
};

export type LineProblem = { box: "text" | "above" | "below"; text: string };
export function lineProblem(l: ChemLine): LineProblem | null {
  const t = tidy(l.text);
  if (!t) return { box: "text", text: "type a formula, like H2O" };
  const r = asReaction(l);
  if (r && !r.reactants) return { box: "text", text: "something has to come before the arrow" };
  if (r && !r.products) return { box: "text", text: "what does it make? type it after the arrow" };
  const bad = (box: LineProblem["box"], text: string) => {
    const p = fieldProblem("", text);
    return p ? { box, text: p.replace(/^: /, "") } : null;
  };
  return bad("text", t) ?? (r ? (bad("above", l.above) ?? bad("below", l.below)) : null);
}
export function lineToCe(l: ChemLine): string {
  const r = asReaction(l);
  return r ? reactionToCe(r) : `\\ce{${tidy(l.text)}}`;
}
export function lineToLatex(l: ChemLine): string {
  if (l.was && l.was.key === lineKey(l)) return l.was.latex;
  const ce = lineToCe(l);
  return l.layout === "inline" ? ce : l.layout === "unnumbered" ? `\\[\n  ${ce}\n\\]` : `\\begin{equation}\n  ${ce}\n\\end{equation}`;
}
// One in the paper, back in the boxes.
export function lineFrom(f: FoundReaction, latex: string): ChemLine {
  const r = parseCe(f.ce);
  const line: ChemLine = r ? { text: `${r.reactants} ${r.arrow} ${r.products}`, above: r.above, below: r.below, layout: f.layout } : { text: f.ce.slice(4, -1), above: "", below: "", layout: f.layout };
  return { ...line, was: { key: lineKey(line), latex } };
}
export const isReactionCe = (ce: string) => parseCe(ce) !== null;
