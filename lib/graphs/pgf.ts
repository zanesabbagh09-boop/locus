import type { GraphSpec } from "./types";
import { parse, toPgf, withParam } from "./expr";
import { restParam, settled } from "./motion";
import { prepareGraph } from "./range";
import { HEIGHT_COLORS, is3D, prepare3D, viewOf } from "./three";
import { BLUEPRINT } from "./blueprint";

// Lines the paper needs once, before \begin{document}, to draw graphs.
export const PGFPLOTS_PREAMBLE = "\\usepackage{pgfplots}\n\\pgfplotsset{compat=1.18}";

const escapeText = (s: string) => s.replace(/([&%#])/g, "\\$1"); // characters that break LaTeX in plain text
const num = (n: number) => String(Math.round(n * 1e6) / 1e6); // no 0.30000000000000004 in the PDF
const hex = (c: unknown) => (typeof c === "string" && /^#[0-9a-fA-F]{6}$/.test(c) ? c.slice(1).toUpperCase() : null);
const MARKS = { circle: "*", square: "square*", triangle: "triangle*", none: "none" } as const;

// GraphSpec → a LaTeX figure (pgfplots). Formulas must already be valid (parse() throws otherwise).
// Colors the author picked are used; series left on "default" are drawn in black.
export function graphToLatex(asked: GraphSpec): string {
  const g = settled(asked); // (a moving graph: the window it keeps on screen)
  return withParam(restParam(g), () => (is3D(g) ? graph3DToLatex(g) : graph2DToLatex(g))); // …drawn where its sweep ends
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

    if (s.kind === "function") {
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
  const lines = [
    "\\begin{figure}[!htbp]",
    "  \\centering",
    ...[...colorNames].map(([h, name]) => `  \\definecolor{${name}}{HTML}{${h}}`),
    "  \\begin{tikzpicture}",
    "    \\begin{axis}[",
    "      width=0.8\\linewidth, height=6cm,",
    "      label style={font=\\large}, tick label style={font=\\normalsize},", // bigger axis text, in the paper's own font
    ...(yLabelUpright(g) ? ["      ylabel style={rotate=-90},"] : []), // short y labels stand upright, halfway up, left of the numbers
    `      xlabel={${escapeText(g.xLabel)}}, ylabel={${escapeText(g.yLabel)}},`,
    `      xmin=${lim(eg.xMin)}, xmax=${lim(eg.xMax)},`,
    ...(g.xLog ? ["      xmode=log, log basis x=10,"] : []),
    ...(g.yLog ? ["      ymode=log, log basis y=10, log origin=infty,"] : []), // bars grow from the bottom edge
    ...(cats ? [`      xtick={${cats.map((_, j) => j + 1).join(",")}}, xticklabels={${cats.map((n) => `{${escapeText(n)}}`).join(",")}},`] : []), // box plots: group names
    `      ymin=${lim(P.yMin)}, ymax=${lim(P.yMax)},`, // the same window as on screen (blank ends were fitted there)
    ...(P.equal ? ["      axis equal image,"] : []), // one unit as long across as up: circles stay round
    ...(hasLegend ? ["      legend pos=outer north east,"] : []),
    ...(bp ? [`      axis background/.style={fill=${sheet}}, grid=major, grid style={white, opacity=0.22}, axis line style={draw=${edge}},`] : []),
    ...(bp && hasLegend ? [`      legend style={fill=${sheet}, text=white, draw=white},`] : []),
    "    ]",
    ...plots,
    ...notes,
    "    \\end{axis}",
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
  P.surfaces.forEach(({ s, n, z }, k) => {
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
  for (const { s, slot, pts } of P.curves) {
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
  const rgb = (h: string) => `rgb255=(${parseInt(h.slice(1, 3), 16)},${parseInt(h.slice(3, 5), 16)},${parseInt(h.slice(5, 7), 16)})`;
  const lines = [
    "\\begin{figure}[!htbp]",
    "  \\centering",
    ...[...colorNames].map(([h, name]) => `  \\definecolor{${name}}{HTML}{${h}}`),
    "  \\begin{tikzpicture}",
    "    \\begin{axis}[",
    "      width=0.8\\linewidth, height=7.5cm,",
    `      view={${num(view.az)}}{${num(view.el)}},`, // the angle you left it at on screen
    `      colormap={locusheight}{${HEIGHT_COLORS.map(rgb).join(" ")}},`,
    "      label style={font=\\large}, tick label style={font=\\normalsize},",
    `      xlabel={${escapeText(g.xLabel)}}, ylabel={${escapeText(g.yLabel)}}, zlabel={${escapeText(g.zLabel ?? "$z$")}},`,
    `      xmin=${lim(P.x[0])}, xmax=${lim(P.x[1])}, ymin=${lim(P.y[0])}, ymax=${lim(P.y[1])}, zmin=${lim(P.z[0])}, zmax=${lim(P.z[1])},`,
    `      restrict z to domain*=${lim(P.z[0])}:${lim(P.z[1])},`, // taller than the window: cut off flat, as on screen
    bp ? `      grid=major, grid style={white, opacity=0.25}, axis background/.style={fill=${sheet}},` : "      grid=major, grid style={black!15},",
    ...(named ? ["      legend pos=outer north east,"] : []),
    ...(bp && named ? [`      legend style={fill=${sheet}, text=white, draw=white},`] : []),
    "    ]",
    ...plots,
    "    \\end{axis}",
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
