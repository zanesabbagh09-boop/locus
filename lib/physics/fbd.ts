// Free-body diagrams: an object (box or dot), optionally on an incline, with force arrows.
// One geometry (a list of simple shapes) feeds both the site's SVG preview and the PDF's TikZ, so they match.

export const TIKZ_PREAMBLE = "\\usepackage{tikz}";
export const HAS_TIKZ = /\\usepackage(\[[^\]]*\])?\{[^}]*\b(tikz|pgfplots|circuitikz)\b/; // pgfplots and circuitikz load tikz too

export type Force = { label: string; angle: number; length: number }; // angle: degrees, 0 = right, 90 = up. length: box side = 1
export type FreeBody = { shape: "box" | "dot"; name: string; incline: number; forces: Force[]; caption: string };
export const FBD_LIMITS = { forces: 8, label: 40 };

const preset = (shape: FreeBody["shape"], incline: number, forces: [string, number, number][]): FreeBody => ({
  shape,
  name: shape === "box" ? "$m$" : "",
  incline,
  caption: "",
  forces: forces.map(([label, angle, length]) => ({ label, angle, length })),
});
export const PRESETS: { name: string; body: FreeBody }[] = [
  { name: "Block on a table", body: preset("box", 0, [["$\\vec{N}$", 90, 1.3], ["$m\\vec{g}$", 270, 1.3]]) },
  { name: "Pulled at an angle", body: preset("box", 0, [["$\\vec{F}$", 30, 1.7], ["$\\vec{N}$", 90, 1.1], ["$m\\vec{g}$", 270, 1.3], ["$\\vec{f}$", 180, 1.0]]) },
  { name: "Block on an incline", body: preset("box", 30, [["$\\vec{N}$", 120, 1.2], ["$m\\vec{g}$", 270, 1.4], ["$\\vec{f}$", 30, 0.9]]) },
  { name: "Hanging mass", body: preset("box", 0, [["$\\vec{T}$", 90, 1.4], ["$m\\vec{g}$", 270, 1.4]]) },
  { name: "Projectile", body: preset("dot", 0, [["$m\\vec{g}$", 270, 1.3]]) },
];
export const EXAMPLE_FBD: FreeBody = PRESETS[0].body;

// Labels go into the PDF: braces must pair up, $ must close, and only a few safe commands are allowed.
const ALLOWED = new Set([
  "vec", "mathrm", "mathbf", "text", "sin", "cos", "tan", "cdot", "parallel", "perp",
  "alpha", "beta", "gamma", "delta", "epsilon", "theta", "lambda", "mu", "nu", "pi", "rho", "sigma", "tau", "phi", "omega",
  "Delta", "Theta", "Sigma", "Phi", "Omega",
]);
export function labelProblem(text: string): string | null {
  let depth = 0;
  for (const c of text) {
    if (c === "{") depth++;
    else if (c === "}" && --depth < 0) return "a } has no matching {";
  }
  if (depth !== 0) return "a { is never closed";
  if ((text.match(/\$/g) ?? []).length % 2 !== 0) return "a $ is never closed";
  if (/[%#&]/.test(text)) return "% # & can't be used";
  for (const m of text.matchAll(/\\([a-zA-Z]+|.)/g)) {
    if (!ALLOWED.has(m[1]) && m[1] !== ",") return `\\${m[1]} isn't allowed`;
  }
  return null;
}
export function fbdProblem(b: FreeBody): string | null {
  if (b.forces.length === 0) return "Add at least one force";
  const name = labelProblem(b.name);
  if (name) return `Object name: ${name}`;
  for (const [i, f] of b.forces.entries()) {
    const p = labelProblem(f.label);
    if (p) return `Force ${i + 1}: ${p}`;
  }
  const cap = labelProblem(b.caption);
  return cap ? `Caption: ${cap}` : null;
}

// A diagram read back from a paper's comment is untrusted: rebuild it field by field, with limits.
const num = (v: unknown, lo: number, hi: number, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback);
const str = (v: unknown) => (typeof v === "string" ? v.slice(0, FBD_LIMITS.label) : "");
export function sanitizeFreeBody(raw: unknown): FreeBody | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.forces)) return null;
  const forces = r.forces
    .filter((f): f is Record<string, unknown> => !!f && typeof f === "object")
    .slice(0, FBD_LIMITS.forces)
    .map((f) => ({ label: str(f.label), angle: num(f.angle, -360, 360, 0), length: num(f.length, 0.3, 3, 1) }));
  const body: FreeBody = { shape: r.shape === "dot" ? "dot" : "box", name: str(r.name), incline: num(r.incline, 0, 60, 0), forces, caption: typeof r.caption === "string" ? r.caption.slice(0, 200) : "" };
  return fbdProblem(body) ? null : body;
}
