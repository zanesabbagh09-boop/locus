import { axesOf, originIn, type GraphSpec } from "./types";
import { parse, toPgf, withParam } from "./expr";
import { restParam, settled } from "./motion";
import { prepareGraph } from "./range";
import { HEIGHT_COLORS, is3D, prepare3D, viewOf } from "./three";
import { BLUEPRINT } from "./blueprint";
import { SPECTRUM, spectrumAt } from "./colors";
import { boxOf, CLOUD, isPoints, nearness, PDF_CAP_2D, PDF_CAP_3D, points2D, points3D, thin, TRAIL, type Cloud2D } from "./points";

// Lines the paper needs once, before \begin{document}, to draw graphs.
export const PGFPLOTS_PREAMBLE = "\\usepackage{pgfplots}\n\\pgfplotsset{compat=1.18}";

const escapeText = (s: string) => s.replace(/([&%#])/g, "\\$1"); // characters that break LaTeX in plain text
const num = (n: number) => String(Math.round(n * 1e6) / 1e6); // no 0.30000000000000004 in the PDF
const hex = (c: unknown) => (typeof c === "string" && /^#[0-9a-fA-F]{6}$/.test(c) ? c.slice(1).toUpperCase() : null);
const MARKS = { circle: "*", square: "square*", triangle: "triangle*", none: "none" } as const;

// GraphSpec → a LaTeX figure (pgfplots). Formulas must already be valid (parse() throws otherwise).
// Colors the author picked are used; series left on "default" are drawn in black (points graphs: in "locusink",
// black unless the design panel says the field's color; see lib/design/buildCompileInput.ts).
// draft: a points graph with a quarter of its points, for the editor's preview while the full figure is compiled
// (lib/compiler/figures.ts). The paper's LaTeX, publishing and downloads always use the full one.
export const DRAFT = 4;
let share = 1; // (the share of the point caps the figure being written uses)
export function graphToLatex(asked: GraphSpec, opts: { draft?: boolean } = {}): string {
  share = opts.draft ? 1 / DRAFT : 1;
  try {
    return toLatex(asked);
  } finally {
    share = 1;
  }
}
function toLatex(asked: GraphSpec): string {
  const g = settled(asked); // (a moving graph: the window it keeps on screen)
  if (g.image && isPoints(g)) return imageFigure(g);
  return withParam(restParam(g), () => (is3D(g) ? graph3DToLatex(g) : graph2DToLatex(g))); // …drawn where its sweep ends
}

// ---------- points graphs ----------
// The same seeded points as on screen (lib/graphs/points.ts), as tiny round marks: "only marks", ~0.3pt. A graph
// puts at most PDF_CAP_2D (2D) or PDF_CAP_3D (3D) points in the PDF, every n-th one, so a paper with several
// graphs still compiles quickly.
const INK = "locusink";
const PROVIDE_INK = "  \\providecolor{locusink}{HTML}{000000}"; // (the design file defines it first when it's set to the field's color)
// The axes, ticks, labels, legend and grid are drawn in the paper's text color (locustext, from the design file),
// so they read on any background; black where the figure is compiled without it (the .tex download).
const TEXT = "locustext";
const PROVIDE_TEXT = `  \\providecolor{${TEXT}}{HTML}{000000}`;
const TEXT_STYLE = `      axis line style={draw=${TEXT}}, tick style={draw=${TEXT}}, label style={text=${TEXT}}, tick label style={text=${TEXT}},`;
const LEGEND_STYLE = `      legend style={draw=${TEXT}, fill=none, text=${TEXT}},`;
const MARK = "mark size=0.3pt";
const marksOf = (color: string, opacity?: number) => ["only marks", "mark=*", MARK, `color=${color}`, `mark options={draw=none${opacity !== undefined && opacity < 1 ? `, fill opacity=${opacity}` : ""}}`];

// Spectrum: a line, its fill, its dots and its points run through SPECTRUM left to right across the plot, as on
// screen. The figure defines the colormap itself (rgb255 stops, the screen's own), each mark or piece of line takes
// its color from its x (point meta=x, stretched over the plot's width), and only core pgfplots is used: a line is a
// "mesh", dots and points are "scatter", and the fill is a two-row "surf" (the curve over its baseline) shaded
// across. No optional library.
const SPEC = "locusspectrum";
const rgb255 = (h: string) => `rgb255=(${parseInt(h.slice(1, 3), 16)},${parseInt(h.slice(3, 5), 16)},${parseInt(h.slice(5, 7), 16)})`;
const SPECTRUM_MAP = [
  `  \\pgfplotsset{colormap={${SPEC}}{${SPECTRUM.map(rgb255).join(" ")}}}`,
  `  \\definecolor{${SPEC}mid}{HTML}{${spectrumAt(0.6).slice(1).toUpperCase()}}`, // a spectrum item's swatch in the legend (as on screen)
];
const BY_X = ["point meta=x", `colormap name=${SPEC}`];
// A points graph's thousands of points don't each get their own color (pgfplots works that out point by point,
// and it doubled the graph's compile time): they're sorted into 16 bands across the plot, each band one plain
// "only marks" plot in the band's middle color. At 0.3pt the steps don't show.
const BANDS = "abcdefghijklmnop";
const BAND_COLORS = [...BANDS].map((b, k) => `  \\definecolor{${SPEC}${b}}{HTML}{${spectrumAt((k + 0.5) / BANDS.length).slice(1).toUpperCase()}}`);
const spectrumMarks = (mark: string, size: string, opacity?: number) => [
  "scatter",
  "only marks",
  `mark=${mark}`,
  size,
  ...BY_X,
  // each mark filled with its own color and no outline (pgfplots' default rims it in a darker shade, which
  // swamps a 0.3pt point; "draw=none" in here isn't taken, so the rim is kept and made invisible)
  "scatter/use mapped color={draw=mapped color, fill=mapped color}",
  `mark options={draw opacity=0${opacity !== undefined && opacity < 1 ? `, fill opacity=${opacity}` : ""}}`,
];

// Numbers for thousands of points: as short as they can be without moving a point (1/5000 of the window).
function coordText(lo: number, hi: number, log = false) {
  if (log) return (v: number) => String(Number(v.toPrecision(5)));
  const step = 10 ** Math.floor(Math.log10((hi - lo) / 5000));
  return (v: number) => String(Number((Math.round(v / step) * step).toPrecision(12)));
}
// A long list of points, ten to a line.
function coordLines(items: string[]): string {
  const rows: string[] = [];
  for (let i = 0; i < items.length; i += 10) rows.push("        " + items.slice(i, i + 10).join(" "));
  return `coordinates {\n${rows.join("\n")}\n      }`;
}

// "Export as image": the graph as a 300 dpi picture made in the browser (lib/graphs/image.ts), for graphs too heavy
// to typeset quickly. It compiles at once, but blurs when the PDF is zoomed.
export const graphImageName = (g: Pick<GraphSpec, "id">) => `graph-${g.id}.png`;
function imageFigure(g: GraphSpec): string {
  const lines = ["\\begin{figure}[!htbp]", "  \\centering", `  \\includegraphics[width=0.8\\linewidth]{${graphImageName(g)}}`];
  if (g.title.trim()) lines.push(`  \\caption{${escapeText(g.title)}}`);
  lines.push(`  \\label{fig:${g.id}}`, "\\end{figure}");
  return lines.join("\n");
}

// Minimal and off axes. pgfplots sizes a figure around its numbers and labels: "axis lines=none" or "hide axis"
// drop them, and the plot grows and changes shape. So here the axis lines and ticks are drawn at zero opacity and
// every number and label is a \phantom: nothing shows, each keeps its room, and the figure keeps its exact size
// and its plot the exact same place (checked: the same box to the hundredth of a point, 2D and 3D).
const PHANTOM = (text: string) => `\\phantom{${text}}`;
function quietAxes(dims: { name: "x" | "y" | "z"; log?: boolean; listed?: boolean }[]): string[] {
  return [
    "      axis line style={draw opacity=0}, tick style={draw opacity=0},",
    `      ${dims
      .filter((d) => !d.listed) // (box plots' group names are written as phantoms in their own list)
      .map((d) => `${d.name}ticklabel={${PHANTOM(d.log ? "\\axisdefaultticklabellog" : "\\axisdefaultticklabel")}}`)
      .join(", ")},`,
  ];
}

// Minimal axes: each line's ends are marked inside the axis (in its own coordinates) and the line drawn just after
// it, outside the plot's clip, so a line that falls on the edge (0 outside the window) is drawn whole, not halved.
function axisEnds(ends: [string, string][]) {
  return {
    marks: ends.flatMap(([a, b], i) => [`      \\coordinate (locusaxis${i}a) at (axis cs:${a});`, `      \\coordinate (locusaxis${i}b) at (axis cs:${b});`]),
    lines: (ink: string) => ends.map((_, i) => `    \\draw[${ink}, line width=0.4pt] (locusaxis${i}a) -- (locusaxis${i}b);`),
  };
}

function graph2DToLatex(g: GraphSpec): string {
  const P = prepareGraph(g); // the same y window, asymptote breaks and scale as on screen
  const eg = P.eg; // statistics series → plain lines and bars (box plots also set the x window)
  const prepOf = new Map(P.series.map((p) => [p.s, p])); // each series' pieces of line, exactly as drawn on screen
  const lim = (n: number) => String(Number(n.toPrecision(6))); // axis ends, keeping tiny log values like 1e-7

  // Each picked color gets a name like lcg3k9x0, defined once with \definecolor.
  const colorNames = new Map<string, string>();
  const colorName = (c: unknown) => {
    const h = hex(c);
    if (!h) return null;
    if (!colorNames.has(h)) colorNames.set(h, `lc${g.id}${colorNames.size}`);
    return colorNames.get(h)!;
  };

  const hasLegend = eg.series.some((s) => !s.quiet && s.label.trim() !== "");
  const plots: string[] = [];
  // Points: the screen's points, every n-th one if there are more than the cap (data dots are never dropped).
  const dots = isPoints(g);
  const clouds = dots ? points2D(P, g.id, TRAIL) : [];
  const every = thin(clouds, Math.round(PDF_CAP_2D * share), (c) => c.kind !== "dots");
  const partOf = new Map(P.series.map((p, k) => [p.s, k]));
  const tx = coordText(P.xMin, P.xMax, P.xLog);
  const ty = coordText(P.yMin, P.yMax, P.yLog);
  const pick = (c: Cloud2D, lo = 0, hi = Infinity) => {
    const out: string[] = [];
    for (let i = 0; i < c.x.length; i++) if (every(i) && c.a[i] >= lo && c.a[i] < hi) out.push(`(${tx(c.x[i])},${ty(c.y[i])})`);
    return out;
  };
  // The blueprint look: the plot area is a sheet of blue, ruled in white, and unpicked colors are chalk.
  const bp = g.look === "blueprint";
  const [sheet, edge] = bp ? [colorName(BLUEPRINT.blue), colorName(BLUEPRINT.deep)] : [null, null]; // (named now, so they're defined before the axis uses them)
  const chalk = (k: number) => colorName(k === 0 ? BLUEPRINT.chalk : BLUEPRINT.extras[(k - 1) % BLUEPRINT.extras.length])!;
  for (const s of eg.series) {
    const c = colorName(s.color) ?? (bp ? chalk(s.slot ?? 0) : null); // (on a blueprint, a line with no color picked is chalk)
    const line = [
      c ? `color=${c}` : "",
      typeof s.width === "number" ? `line width=${num(Math.min(6, Math.max(1, s.width)) * 0.6)}pt` : "thick",
      s.dash === "dashed" ? "dashed" : s.dash === "dotted" ? "dotted" : "",
    ].filter(Boolean);
    const markSize = `mark size=${num((Math.min(12, Math.max(2, s.markerSize ?? 6)) / 2) * 0.75)}pt`;
    const opacity = `fill opacity=${num(s.fillOpacity ?? 0.12)}`;
    if (dots) {
      // A points graph: each of this series' clouds as tiny marks; then its data dots, as real marks with their error bars.
      const ink = c ?? INK;
      // One cloud (or the part of it between lo and hi along its streaks) as tiny marks; spectrum: one plot per band.
      const across = (x: number) => (P.xLog ? (Math.log10(x) - Math.log10(eg.xMin)) / (Math.log10(eg.xMax) - Math.log10(eg.xMin)) : (x - eg.xMin) / (eg.xMax - eg.xMin));
      const cloud = (cl: Cloud2D, opacity?: number, lo = 0, hi = Infinity) => {
        if (!s.spectrum) return add(marksOf(ink, opacity), pick(cl, lo, hi));
        const bands = [...BANDS].map(() => [] as string[]);
        for (let i = 0; i < cl.x.length; i++) {
          if (!every(i) || cl.a[i] < lo || cl.a[i] >= hi) continue;
          bands[Math.min(BANDS.length - 1, Math.max(0, Math.floor(across(cl.x[i]) * BANDS.length)))].push(`(${tx(cl.x[i])},${ty(cl.y[i])})`);
        }
        bands.forEach((items, k) => add(marksOf(`${SPEC}${BANDS[k]}`, opacity), items));
      };
      let first = !s.quiet;
      if (s.spectrum && first && hasLegend) {
        plots.push(`      \\addlegendimage{only marks, mark=*, color=${SPEC}mid}`); // (not a scatter's own legend mark)
        first = false;
      }
      const add = (opts: string[], items: string[]) => {
        if (!items.length) return;
        plots.push(`      \\addplot[${[...opts, first ? "" : "forget plot"].filter(Boolean).join(", ")}] ${coordLines(items)};`);
        first = false;
      };
      const mine = clouds.filter((cl) => cl.part === partOf.get(s));
      for (const cl of mine) {
        if (cl.kind === "trail") cloud(cl);
        else if (cl.kind === "fine") add(marksOf("black!50"), pick(cl));
        else if (cl.kind === "stipple") cloud(cl, 0.45);
        else if (cl.kind === "streak") {
          cloud(cl, 0.3, 0, 0.4); // faint at the tail…
          cloud(cl, 0.6, 0.4, 0.75);
          cloud(cl, undefined, 0.75); // …strong at the head
        }
      }
      if (s.kind === "data" && s.vectors && s.points.length) {
        plots.push(`      \\addplot[draw=none, mark=none, forget plot] coordinates {${s.points.map(([x, y]) => `(${num(x)},${num(y)})`).join(" ")}};`); // so the axes fit the field
      }
      if (s.kind === "data" && mine.some((cl) => cl.kind === "dots")) {
        const mark = MARKS[s.marker ?? "circle"];
        const errs = Array.isArray(s.errors) && s.errors.some(([d, u]) => d > 0 || u > 0) ? s.errors : null;
        const eb = errs ? ["error bars/y dir=both", "error bars/y explicit"] : [];
        const pt = (x: number, y: number, j: number) => {
          const e = errs?.[j];
          return e && (e[0] > 0 || e[1] > 0) ? `(${num(x)},${num(y)}) += (0,${num(e[1])}) -= (0,${num(e[0])})` : `(${num(x)},${num(y)})`;
        };
        if (s.spectrum) {
          add([...spectrumMarks(mark, markSize), ...eb], s.points.map(([x, y], j) => pt(x, y, j)));
        } else if (Array.isArray(s.pointColors) && s.pointColors.some((pc) => hex(pc))) {
          s.points.forEach(([x, y], j) => add(["only marks", `mark=${mark}`, markSize, `color=${colorName(s.pointColors?.[j]) ?? ink}`, ...eb], [pt(x, y, j)]));
        } else {
          add(["only marks", `mark=${mark}`, markSize, `color=${ink}`, ...eb], s.points.map(([x, y], j) => pt(x, y, j)));
        }
      }
      if (hasLegend && !s.quiet && !first) plots.push(`      \\addlegendentry{${escapeText(s.label)}}`);
      continue;
    }
    if (s.kind === "data" && s.vectors) {
      // vector field: one arrow per grid point, plus invisible dots so the axes stretch to fit them
      for (const [x, y, dx, dy] of s.vectors) {
        plots.push(`      \\draw[-stealth, ${line.join(", ")}] (axis cs:${num(x)},${num(y)}) -- (axis cs:${num(x + dx)},${num(y + dy)});`);
      }
      if (s.points.length) plots.push(`      \\addplot[draw=none, mark=none, forget plot] coordinates {${s.points.map(([x, y]) => `(${num(x)},${num(y)})`).join(" ")}};`);
      continue;
    }
    const perPoint = s.kind === "data" && Array.isArray(s.pointColors) && s.pointColors.some((pc) => hex(pc));

    // Error bars: (x,y) += (0,up) -= (0,down). Full key paths, so options after them still work.
    const errs = s.kind === "data" && Array.isArray(s.errors) && s.errors.some(([d, u]) => d > 0 || u > 0) ? s.errors : null;
    const eb = errs ? ["error bars/y dir=both", "error bars/y explicit"] : [];
    const pt = (x: number, y: number, j: number) => {
      const e = errs?.[j];
      return e && (e[0] > 0 || e[1] > 0) ? `(${num(x)},${num(y)}) += (0,${num(e[1])}) -= (0,${num(e[0])})` : `(${num(x)},${num(y)})`;
    };
    const plain = (pts: [number, number][]) => `coordinates {${pts.map(([x, y]) => `(${num(x)},${num(y)})`).join(" ")}}`;
    const withErrors = (pts: [number, number][]) => `coordinates {${pts.map(([x, y], j) => pt(x, y, j)).join(" ")}}`;

    let first = !s.quiet; // helper pieces (shading, box parts) never get a legend slot
    const add = (opts: string[], body: string) => {
      plots.push(`      \\addplot[${[...opts, first ? "" : "forget plot"].filter(Boolean).join(", ")}] ${body};`);
      first = false;
    };

    // Spectrum lines (formulas, and data drawn as lines or dots): the line as a mesh colored by x, the fill under it
    // shaded across, the dots as scatter marks. (Picked colors per point give way to it, as on screen.)
    const bare = line.filter((o) => !o.startsWith("color="));
    const byX = (pts: [number, number][]) => `coordinates {${pts.map(([x, y]) => `(${num(x)},${num(y)})`).join(" ")}}`;
    const shade = (pts: [number, number][]) => {
      // the curve over its baseline (y = 0, or the window's nearer edge), as a two-row surface shaded by x
      const base = Math.min(P.yMax, Math.max(P.yMin, 0));
      if (pts.length < 2) return;
      plots.push(`      \\addplot[surf, shader=interp, ${BY_X.join(", ")}, mesh/rows=2, draw=none, ${opacity}, forget plot] coordinates {${pts.map(([x, y]) => `(${num(x)},${num(y)})`).join(" ")} ${pts.map(([x]) => `(${num(x)},${num(base)})`).join(" ")}};`);
    };
    if (s.spectrum && first && hasLegend && (s.kind === "function" || (s.kind === "data" && s.style !== "bar" && !s.noLine))) {
      const legendMark = s.kind === "data" && (s.marker ?? "circle") !== "none" ? [`mark=${MARKS[s.marker ?? "circle"]}`, markSize] : ["mark=none"];
      plots.push(`      \\addlegendimage{${[...(s.kind === "data" && s.style === "scatter" ? ["only marks"] : bare), ...legendMark, `color=${SPEC}mid`].join(", ")}}`);
      first = false;
    }
    if (s.spectrum && s.kind === "function") {
      const prep = prepOf.get(s);
      const segs = prep?.segments ?? [];
      if (!prep?.breaks && s.fill !== false && !g.yLog) segs.forEach(shade);
      const body = segs
        .map((seg, k) => {
          const pts = seg.map(([x, y]) => `(${num(x)},${num(y)})`).join(" ");
          return k === 0 ? pts : `(${num((segs[k - 1][segs[k - 1].length - 1][0] + seg[0][0]) / 2)},nan) ${pts}`;
        })
        .join(" ");
      if (body) add([...bare, "mesh", ...BY_X, "mark=none", "unbounded coords=jump"], `coordinates {${body}}`);
    } else if (s.spectrum && s.kind === "data" && s.style !== "bar" && !s.noLine) {
      const mark = MARKS[s.marker ?? "circle"];
      if (s.style === "line") {
        if (s.fill === true && !s.closed && !g.yLog) shade(s.points);
        add([...bare, "mesh", ...BY_X, "mark=none"], byX(s.points));
      }
      if (mark !== "none") add([...spectrumMarks(mark, markSize), ...eb], withErrors(s.points));
    } else if (s.kind === "function") {
      const prep = prepOf.get(s);
      if (prep?.breaks) {
        // In pieces (tan x, 1/x): the very points drawn on screen, with a break (nan) between pieces,
        // so the PDF has the same gaps and no wall across an asymptote. No fill under a broken line.
        const segs = prep.segments;
        const body = segs
          .map((seg, k) => {
            const pts = seg.map(([x, y]) => `(${num(x)},${num(y)})`).join(" ");
            return k === 0 ? pts : `(${num((segs[k - 1][segs[k - 1].length - 1][0] + seg[0][0]) / 2)},nan) ${pts}`;
          })
          .join(" ");
        add([...line, "mark=none", "unbounded coords=jump"], `coordinates {${body}}`);
      } else {
        const fill = s.fill !== false && !g.yLog; // log y has no 0 to fill down to
        const [d0, d1] = s.domain ?? [eg.xMin, eg.xMax]; // piecewise: only this piece's stretch
        // Values far off-screen are dropped: pgfplots can't draw 10^15.
        const span = P.yMax - P.yMin;
        const keep = P.yLog ? [] : [`restrict y to domain=${lim(P.yMin - 5 * span)}:${lim(P.yMax + 5 * span)}`];
        add([...line, `domain=${num(d0)}:${num(d1)}`, "samples=200", ...keep, ...(fill ? ["fill", opacity] : [])], `{${toPgf(parse(s.expr))}}${fill ? " \\closedcycle" : ""}`);
      }
    } else if (s.style === "bar") {
      // Like on screen: a light body and a full-strength outline, so touching bars (a histogram) stay apart.
      const barLook = (col: string | null) => [`fill=${col ?? "black"}!25`, `draw=${col ?? "black"}`];
      const bw = s.barWidth ? [`bar width=${num(s.barWidth)}`] : []; // histograms: bars exactly one bin wide (x units)
      if (perPoint) {
        s.points.forEach(([x, y], j) => {
          const pc = colorName(s.pointColors?.[j]) ?? c;
          add(["ybar", "bar shift=0pt", ...bw, ...barLook(pc), ...eb], `coordinates {${pt(x, y, j)}}`);
        });
      } else {
        add(["ybar", "bar shift=0pt", ...bw, ...barLook(c), ...eb], withErrors(s.points));
      }
    } else if (s.noLine) {
      // shading: color only, no outline, down to the axis
      if (!g.yLog) add([c ? `fill=${c}` : "fill", opacity, "draw=none", "mark=none"], `${plain(s.points)} \\closedcycle`);
    } else {
      const mark = MARKS[s.marker ?? "circle"];
      const filled = s.fill === true && !(g.yLog && !s.closed); // log y: no 0 to fill down to (boxes still fill)
      const fill = filled ? ["fill", opacity] : [];
      const tail = filled && !s.closed ? " \\closedcycle" : ""; // a closed box is filled as drawn
      if (perPoint) {
        if (s.style === "line") add([...line, "mark=none", ...fill], plain(s.points) + tail);
        s.points.forEach(([x, y], j) => {
          const pc = colorName(s.pointColors?.[j]) ?? c;
          add(["only marks", `mark=${mark}`, markSize, ...(pc ? [`color=${pc}`] : []), ...eb], `coordinates {${pt(x, y, j)}}`);
        });
      } else if (s.style === "line") {
        add([...line, `mark=${mark}`, markSize, ...fill, ...eb], (tail ? plain(s.points) : withErrors(s.points)) + tail);
      } else {
        add(["only marks", `mark=${mark}`, markSize, ...(c ? [`color=${c}`] : []), ...eb], withErrors(s.points));
      }
    }
    if (hasLegend && !s.quiet) plots.push(`      \\addlegendentry{${escapeText(s.label)}}`);
  }

  // notes: text at (x, y); the arrow starts at the text's edge (the node's name) and points at "to"
  const notes = (g.notes ?? []).flatMap((n, j) => {
    const name = `n${g.id}${j}`;
    const out = [`      \\node[font=\\small, inner sep=2pt${bp ? ", text=white" : ""}] (${name}) at (axis cs:${num(n.x)},${num(n.y)}) {${escapeText(n.text)}};`];
    if (n.to) out.push(`      \\draw[->, thick${bp ? ", white" : ""}] (${name}) -- (axis cs:${num(n.to[0])},${num(n.to[1])});`);
    return out;
  });

  const cats = eg.categories;
  // the axis lines through the origin (or the nearer edge), and nothing else of the axes
  const axes = axesOf(g);
  const full = axes === "full";
  const [ox, oy] = [originIn(eg.xMin, eg.xMax, g.xLog), originIn(P.yMin, P.yMax, g.yLog)];
  const axisInk = bp ? "white" : TEXT;
  const minimal2D = axisEnds([
    [`${lim(eg.xMin)},${lim(oy)}`, `${lim(eg.xMax)},${lim(oy)}`],
    [`${lim(ox)},${lim(P.yMin)}`, `${lim(ox)},${lim(P.yMax)}`],
  ]);
  const spectral = eg.series.some((s) => s.spectrum === true);
  // (point meta=x on a log axis is the x's base-10 logarithm, so the colors run evenly across the plot, as on screen)
  const metaEnd = (x: number) => lim(g.xLog ? Math.log10(x) : x);
  const lines = [
    "\\begin{figure}[!htbp]",
    "  \\centering",
    PROVIDE_TEXT,
    ...(dots ? [PROVIDE_INK] : []),
    ...[...colorNames].map(([h, name]) => `  \\definecolor{${name}}{HTML}{${h}}`),
    ...(spectral ? SPECTRUM_MAP : []),
    ...(spectral && dots ? BAND_COLORS : []),
    "  \\begin{tikzpicture}",
    "    \\begin{axis}[",
    "      width=0.8\\linewidth, height=6cm,",
    ...(spectral ? [`      point meta min=${metaEnd(eg.xMin)}, point meta max=${metaEnd(eg.xMax)},`] : []),
    "      label style={font=\\large}, tick label style={font=\\normalsize},", // bigger axis text, in the paper's own font
    ...(bp ? [] : [TEXT_STYLE]),
    ...(yLabelUpright(g) ? ["      ylabel style={rotate=-90},"] : []), // short y labels stand upright, halfway up, left of the numbers
    full ? `      xlabel={${escapeText(g.xLabel)}}, ylabel={${escapeText(g.yLabel)}},` : `      xlabel={${PHANTOM(escapeText(g.xLabel))}}, ylabel={${PHANTOM(escapeText(g.yLabel))}},`,
    ...(full ? [] : quietAxes([{ name: "x", log: g.xLog, listed: !!cats }, { name: "y", log: g.yLog }])),
    `      xmin=${lim(eg.xMin)}, xmax=${lim(eg.xMax)},`,
    ...(g.xLog ? ["      xmode=log, log basis x=10,"] : []),
    ...(g.yLog ? ["      ymode=log, log basis y=10, log origin=infty,"] : []), // bars grow from the bottom edge
    ...(cats ? [`      xtick={${cats.map((_, j) => j + 1).join(",")}}, xticklabels={${cats.map((n) => `{${full ? escapeText(n) : PHANTOM(escapeText(n))}}`).join(",")}},`] : []), // box plots: group names
    `      ymin=${lim(P.yMin)}, ymax=${lim(P.yMax)},`, // the same window as on screen (blank ends were fitted there)
    ...(P.equal ? ["      axis equal image,"] : []), // one unit as long across as up: circles stay round
    ...(hasLegend ? ["      legend pos=outer north east,"] : []),
    ...(hasLegend && dots ? ["      legend image post style={mark size=1.5pt, mark options={fill opacity=1}},"] : []), // (a 0.3pt point is too small to see in a legend)
    ...(bp ? [full ? `      axis background/.style={fill=${sheet}}, grid=major, grid style={white, opacity=0.22}, axis line style={draw=${edge}},` : `      axis background/.style={fill=${sheet}},`] : []),
    ...(hasLegend ? [bp ? `      legend style={fill=${sheet}, text=white, draw=white},` : LEGEND_STYLE] : []),
    "    ]",
    ...plots,
    ...notes,
    ...(axes === "minimal" ? minimal2D.marks : []),
    "    \\end{axis}",
    ...(axes === "minimal" ? minimal2D.lines(axisInk) : []),
    "  \\end{tikzpicture}",
  ];
  if (g.title.trim()) lines.push(`  \\caption{${escapeText(g.title)}}`);
  lines.push(`  \\label{fig:${g.id}}`, "\\end{figure}");
  return lines.join("\n");
}

// A 3D graph → a pgfplots figure seen from the view it was left at on screen. Every mesh point is written out
// as a number (worked out by prepare3D, the same ones the screen draws), so TeX has no formulas to evaluate:
// it compiles quickly, and the PDF can't differ from the preview.
function graph3DToLatex(g: GraphSpec): string {
  const P = prepare3D(g);
  const view = viewOf(g);
  const lim = (n: number) => String(Number(n.toPrecision(6)));
  const colorNames = new Map<string, string>();
  const colorName = (c: unknown) => {
    const h = hex(c);
    if (!h) return null;
    if (!colorNames.has(h)) colorNames.set(h, `lc${g.id}${colorNames.size}`);
    return colorNames.get(h)!;
  };
  const named = [...P.surfaces, ...P.curves].some((x) => x.s.label.trim() !== "");
  const bp = g.look === "blueprint"; // a sheet of blue, ruled in white; surfaces are see-through chalk
  const sheet = bp ? colorName(BLUEPRINT.blue) : null;
  const chalk = (k: number) => colorName(k === 0 ? BLUEPRINT.chalk : BLUEPRINT.extras[(k - 1) % BLUEPRINT.extras.length])!;
  const plots: string[] = [];
  const entry = (label: string) => {
    if (named) plots.push(label.trim() ? `      \\addlegendentry{${escapeText(label)}}` : "      \\addlegendentry{}");
  };
  const dots = isPoints(g);
  if (dots) {
    // A points graph: the screen's cloud, seen from the angle it was left at. Each cloud is split by how near
    // the viewer its points are, drawn back to front and fainter behind, so it reads as solid as it turns away.
    const clouds = points3D(P, g.id, CLOUD);
    const every = thin(clouds, Math.round(PDF_CAP_3D * share));
    const B = boxOf(P);
    const near = nearness(view);
    const parts = [...P.surfaces, ...P.curves];
    const [tx, ty, tz] = [coordText(P.x[0], P.x[1]), coordText(P.y[0], P.y[1]), coordText(P.z[0], P.z[1])];
    const inkOf = (part: number) => {
      const { s, slot } = parts[part];
      return colorName(s.color) ?? (bp ? chalk(slot) : INK);
    };
    const bands: [number, number, number][] = [[-Infinity, -0.45, 0.35], [-0.45, 0.45, 0.65], [0.45, Infinity, 1]];
    for (const [lo, hi, opacity] of bands) {
      for (const c of clouds) {
        const items: string[] = [];
        for (let i = 0; i < c.x.length; i++) {
          if (!every(i)) continue;
          const d = near(B.X(c.x[i]), B.Y(c.y[i]), B.Z(c.z[i]));
          if (d >= lo && d < hi) items.push(`(${tx(c.x[i])},${ty(c.y[i])},${tz(c.z[i])})`);
        }
        if (items.length) plots.push(`      \\addplot3[${[...marksOf(inkOf(c.part), opacity), "forget plot"].join(", ")}] ${coordLines(items)};`);
      }
    }
    if (named) {
      parts.forEach((x, part) => {
        plots.push(`      \\addlegendimage{only marks, mark=*, mark size=1.5pt, color=${inkOf(part)}}`);
        entry(x.s.label);
      });
    }
  }
  P.surfaces.forEach(({ s, n, z }, k) => {
    if (dots) return;
    const rows: string[] = [];
    for (let j = 0; j <= n; j++) {
      const y = P.y[0] + ((P.y[1] - P.y[0]) * j) / n;
      const row: string[] = [];
      for (let i = 0; i <= n; i++) {
        const zv = z[j * (n + 1) + i];
        row.push(`(${num(P.x[0] + ((P.x[1] - P.x[0]) * i) / n)},${num(y)},${Number.isNaN(zv) ? "nan" : num(zv)})`);
      }
      rows.push("        " + row.join(" "));
    }
    const c = colorName(s.color) ?? (bp ? chalk(k) : "black");
    const look = s.look ?? "height";
    const style =
      look === "wire"
        ? ["mesh", `draw=${c}`]
        : bp
          ? ["surf", "shader=faceted", `faceted color=${c}`, `colormap={sheet${k}}{color=(${c}) color=(${c})}`, "fill opacity=0.28"] // a see-through sheet with its mesh showing
          : ["surf", "shader=faceted", "faceted color=black!50", look === "solid" ? `colormap={solid${k}}{color=(${c}!20) color=(${c}!90)}` : "colormap name=locusheight"];
    plots.push(`      \\addplot3[${[...style, `mesh/rows=${n + 1}`, "z buffer=sort", "unbounded coords=jump", "line width=0.15pt"].join(", ")}] coordinates {\n${rows.join("\n")}\n      };`);
    entry(s.label);
  });
  for (const { s, slot, pts } of dots ? [] : P.curves) {
    const c = colorName(s.color) ?? (bp ? chalk(slot) : null);
    const opts = [
      c ? `color=${c}` : "",
      typeof s.width === "number" ? `line width=${num(Math.min(6, Math.max(1, s.width)) * 0.6)}pt` : "very thick",
      s.dash === "dashed" ? "dashed" : s.dash === "dotted" ? "dotted" : "",
      "mark=none",
    ].filter(Boolean);
    plots.push(`      \\addplot3[${opts.join(", ")}] coordinates {${pts.map(([x, y, z]) => `(${num(x)},${num(y)},${num(z)})`).join(" ")}};`);
    entry(s.label);
  }
  // minimal: the three axis lines through the origin (or the nearest side), over the plot
  const axes = axesOf(g);
  const full = axes === "full";
  const [ox, oy, oz] = [originIn(P.x[0], P.x[1]), originIn(P.y[0], P.y[1]), originIn(P.z[0], P.z[1])].map(lim);
  const [x0, x1, y0, y1, z0, z1] = [P.x[0], P.x[1], P.y[0], P.y[1], P.z[0], P.z[1]].map(lim);
  const axisInk = bp ? "white" : TEXT;
  const minimal3D = axisEnds([
    [`${x0},${oy},${oz}`, `${x1},${oy},${oz}`],
    [`${ox},${y0},${oz}`, `${ox},${y1},${oz}`],
    [`${ox},${oy},${z0}`, `${ox},${oy},${z1}`],
  ]);
  const rgb = (h: string) => `rgb255=(${parseInt(h.slice(1, 3), 16)},${parseInt(h.slice(3, 5), 16)},${parseInt(h.slice(5, 7), 16)})`;
  const lines = [
    "\\begin{figure}[!htbp]",
    "  \\centering",
    PROVIDE_TEXT,
    ...(dots ? [PROVIDE_INK] : []),
    ...[...colorNames].map(([h, name]) => `  \\definecolor{${name}}{HTML}{${h}}`),
    "  \\begin{tikzpicture}",
    "    \\begin{axis}[",
    "      width=0.8\\linewidth, height=7.5cm,",
    `      view={${num(view.az)}}{${num(view.el)}},`, // the angle you left it at on screen
    `      colormap={locusheight}{${HEIGHT_COLORS.map(rgb).join(" ")}},`,
    "      label style={font=\\large}, tick label style={font=\\normalsize},",
    ...(bp ? [] : [TEXT_STYLE]),
    full
      ? `      xlabel={${escapeText(g.xLabel)}}, ylabel={${escapeText(g.yLabel)}}, zlabel={${escapeText(g.zLabel ?? "$z$")}},`
      : `      xlabel={${PHANTOM(escapeText(g.xLabel))}}, ylabel={${PHANTOM(escapeText(g.yLabel))}}, zlabel={${PHANTOM(escapeText(g.zLabel ?? "$z$"))}},`,
    ...(full ? [] : quietAxes([{ name: "x" }, { name: "y" }, { name: "z" }])), // (minimal and off: no box, no grid)
    `      xmin=${lim(P.x[0])}, xmax=${lim(P.x[1])}, ymin=${lim(P.y[0])}, ymax=${lim(P.y[1])}, zmin=${lim(P.z[0])}, zmax=${lim(P.z[1])},`,
    `      restrict z to domain*=${lim(P.z[0])}:${lim(P.z[1])},`, // taller than the window: cut off flat, as on screen
    ...(full ? [bp ? `      grid=major, grid style={white, opacity=0.25}, axis background/.style={fill=${sheet}},` : `      grid=major, grid style={${TEXT}, opacity=0.15},`] : bp ? [`      axis background/.style={fill=${sheet}},`] : []),
    ...(named ? ["      legend pos=outer north east,"] : []),
    ...(named ? [bp ? `      legend style={fill=${sheet}, text=white, draw=white},` : LEGEND_STYLE] : []),
    "    ]",
    ...plots,
    ...(axes === "minimal" ? minimal3D.marks : []),
    "    \\end{axis}",
    ...(axes === "minimal" ? minimal3D.lines(axisInk) : []),
    "  \\end{tikzpicture}",
  ];
  if (g.title.trim()) lines.push(`  \\caption{${escapeText(g.title)}}`);
  lines.push(`  \\label{fig:${g.id}}`, "\\end{figure}");
  return lines.join("\n");
}

// Short y labels ($y$, $f(x)$, N) stand upright beside the axis; longer ones are rotated, the usual way.
// "Auto" counts what you'd see: $ signs dropped, each \command (like \theta) as one character.
export function yLabelUpright(g: GraphSpec): boolean {
  const dir = g.yLabelDir ?? "auto";
  if (dir !== "auto") return dir === "upright";
  return g.yLabel.replace(/\$/g, "").replace(/\\[a-zA-Z]+/g, "x").trim().length <= 4;
}
