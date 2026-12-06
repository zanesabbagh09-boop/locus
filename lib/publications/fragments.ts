// Fragments: small pieces taken from inside a paper, shown on Discover as tiles of their own.
// A theorem-like statement (Theorem, Lemma, Definition, …) or a short display equation.
// They're taken from the LaTeX when the paper is published (extractFragments.ts, loaded only then)
// and saved with the publication, so Discover never has to download the source.

export type Fragment =
  | { kind: "theorem"; env: string; title: string; tex: string } // env: "Theorem", "Lemma"…; tex: text with $math$
  | { kind: "equation"; tex: string }; // display math, for KaTeX's display mode

export const FRAGMENT_LIMITS = { count: 3, statement: 420, equation: 220, title: 60 };

// From the database: keep only well-formed fragments (anyone can write a row through the API).
export function sanitizeFragments(value: unknown): Fragment[] {
  if (!Array.isArray(value)) return [];
  const out: Fragment[] = [];
  for (const f of value.slice(0, 12)) {
    if (out.length >= FRAGMENT_LIMITS.count) break;
    if (!f || typeof f !== "object") continue;
    const r = f as Record<string, unknown>;
    if (r.kind === "theorem" && typeof r.tex === "string" && typeof r.env === "string") {
      out.push({ kind: "theorem", env: r.env.slice(0, 30), title: typeof r.title === "string" ? r.title.slice(0, FRAGMENT_LIMITS.title) : "", tex: r.tex.slice(0, FRAGMENT_LIMITS.statement + 40) });
    } else if (r.kind === "equation" && typeof r.tex === "string") {
      out.push({ kind: "equation", tex: r.tex.slice(0, FRAGMENT_LIMITS.equation + 40) });
    }
  }
  return out;
}
