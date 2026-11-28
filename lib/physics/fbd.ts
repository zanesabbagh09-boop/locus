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

// ---------- geometry: the same shapes for the site preview and the PDF ----------

type P = [number, number];
export type Shape =
  | { t: "poly"; pts: P[]; fill: boolean }
  | { t: "arrow"; from: P; to: P; label: string; angle: number }
  | { t: "dot"; at: P }
  | { t: "text"; at: P; text: string; angle?: number } // angle: which way it sits from its point (none = centered)
  | { t: "arc"; center: P; r: number; from: number; to: number; label: string; labelAt: P };

const rad = (d: number) => (d * Math.PI) / 180;
const rot = ([x, y]: P, deg: number): P => [x * Math.cos(rad(deg)) - y * Math.sin(rad(deg)), x * Math.sin(rad(deg)) + y * Math.cos(rad(deg))];
const H = 0.5; // half the box's height (box height = 1)
// Roughly how many letters a name shows: $ and braces don't count, each \command counts as one.
const visibleLength = (t: string) => t.replace(/\$/g, "").replace(/\\[a-zA-Z]+/g, "x").replace(/[{}_^\\]/g, "").length;

export function fbdShapes(b: FreeBody): Shape[] {
  const out: Shape[] = [];
  const th = Math.min(60, Math.max(0, b.incline));
  const W = b.shape === "box" ? Math.max(H, 0.11 * visibleLength(b.name) + 0.25) : H; // half-width: the box grows to fit its name
  if (th > 0) {
    // the slope: its top surface runs under the box, tilted by θ
    const A = rot([-(W + 1.9), -H], th);
    const B = rot([W + 1.9, -H], th);
    const C: P = [B[0], A[1]];
    out.push({ t: "poly", pts: [A, B, C], fill: true });
    const r = 0.7;
    out.push({ t: "arc", center: A, r, from: 0, to: th, label: "$\\theta$", labelAt: [A[0] + (r + 0.3) * Math.cos(rad(th / 2)), A[1] + (r + 0.3) * Math.sin(rad(th / 2))] });
  }
  if (b.shape === "box") out.push({ t: "poly", pts: ([[-W, -H], [W, -H], [W, H], [-W, H]] as P[]).map((p) => rot(p, th)), fill: false });
  else out.push({ t: "dot", at: [0, 0] });
  for (const f of b.forces) {
    const d: P = [Math.cos(rad(f.angle)), Math.sin(rad(f.angle))];
    let s = 0.12; // a dot: start just outside it
    if (b.shape === "box") {
      const [dx, dy] = rot(d, -th); // the direction, in the box's own (tilted) frame
      s = 1 / Math.max(Math.abs(dx) / W, Math.abs(dy) / H); // where the ray leaves the box (half-sizes W × H)
    }
    const from: P = [d[0] * s, d[1] * s];
    out.push({ t: "arrow", from, to: [from[0] + d[0] * f.length, from[1] + d[1] * f.length], label: f.label, angle: f.angle });
  }
  if (b.name.trim()) {
    if (b.shape === "box") out.push({ t: "text", at: [0, 0], text: b.name.trim() });
    else {
      // a point: put the name in the middle of the widest gap between the arrows
      const angles = b.forces.map((f) => mod360(f.angle)).sort((x, y) => x - y);
      let best = 90;
      let widest = -1;
      angles.forEach((a, k) => {
        const next = k + 1 < angles.length ? angles[k + 1] : angles[0] + 360;
        if (next - a > widest) {
          widest = next - a;
          best = a + (next - a) / 2;
        }
      });
      best = mod360(best);
      out.push({ t: "text", at: [0.3 * Math.cos(rad(best)), 0.3 * Math.sin(rad(best))], text: b.name.trim(), angle: best });
    }
  }
  return out;
}

// ---------- the PDF ----------

const n = (v: number) => String(Math.round(v * 1000) / 1000);
const pt = ([x, y]: P) => `(${n(x)},${n(y)})`;
const mod360 = (a: number) => ((Math.round(a) % 360) + 360) % 360;
const MARK = "% locus-fbd: "; // the diagram's settings, hidden in a comment so Edit can load them back

export function fbdToLatex(b: FreeBody): string {
  const body = fbdShapes(b).map((s) => {
    switch (s.t) {
      case "poly":
        return `    \\draw[thick${s.fill ? ", fill=black!8" : ""}] ${s.pts.map(pt).join(" -- ")} -- cycle;`;
      case "arrow": // the label sits past the tip: its anchor faces back along the arrow
        return `    \\draw[-stealth, very thick] ${pt(s.from)} -- ${pt(s.to)} node[anchor=${mod360(s.angle + 180)}, inner sep=2pt] {${s.label}};`;
      case "dot":
        return `    \\fill ${pt(s.at)} circle (0.08);`;
      case "text":
        return `    \\node${s.angle === undefined ? "" : `[anchor=${mod360(s.angle + 180)}]`} at ${pt(s.at)} {${s.text}};`;
      case "arc":
        return `    \\draw ${pt([s.center[0] + s.r * Math.cos(rad(s.from)), s.center[1] + s.r * Math.sin(rad(s.from))])} arc[start angle=${n(s.from)}, end angle=${n(s.to)}, radius=${n(s.r)}];\n    \\node at ${pt(s.labelAt)} {${s.label}};`;
    }
  });
  const lines = ["\\begin{figure}[!htbp]", "  \\centering", `  ${MARK}${JSON.stringify(b)}`, "  \\begin{tikzpicture}", ...body, "  \\end{tikzpicture}"];
  if (b.caption.trim()) lines.push(`  \\caption{${b.caption.trim()}}`);
  lines.push("\\end{figure}");
  return lines.join("\n");
}

// ---------- diagrams already in the paper ----------

export type FoundFbd = { body: FreeBody; blockStart: number; blockEnd: number };

export function findFbdsInSource(source: string): FoundFbd[] {
  const out: FoundFbd[] = [];
  let i = source.indexOf(MARK);
  while (i !== -1 && out.length < 50) {
    const lineEnd = source.indexOf("\n", i);
    const json = source.slice(i + MARK.length, lineEnd === -1 ? undefined : lineEnd);
    const b = source.lastIndexOf("\\begin{figure}", i);
    const e = source.indexOf("\\end{figure}", i);
    let body: FreeBody | null = null;
    try {
      body = sanitizeFreeBody(JSON.parse(json)); // hand-edited comments are untrusted
    } catch {
      body = null;
    }
    // only when the comment sits inside one figure
    if (body && b !== -1 && e !== -1 && source.indexOf("\\end{figure}", b) === e) out.push({ body, blockStart: b, blockEnd: e + "\\end{figure}".length });
    i = source.indexOf(MARK, i + MARK.length);
  }
  return out;
}
