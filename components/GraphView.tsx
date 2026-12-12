"use client";

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { axesOf, originIn, type GraphSpec } from "@/lib/graphs/types";
import { prepareGraph, type PreparedSeries } from "@/lib/graphs/range";
import { isHexColor, seriesColor } from "@/lib/graphs/colors";
import { dayInk } from "@/lib/locus/dayColor";
import { useTheme } from "@/lib/useTheme";
import { BLUEPRINT, BLUEPRINT_VARS } from "@/lib/graphs/blueprint";
import { withParam } from "@/lib/graphs/expr";
import { paramAt, restParam, settled, type Motion } from "@/lib/graphs/motion";
import { yLabelUpright } from "@/lib/graphs/pgf";
import { is3D, type View } from "@/lib/graphs/three";
import Graph3D from "@/components/Graph3D";
import { isPoints, points2D, TRAIL, type Cloud2D } from "@/lib/graphs/points";
import { paint2D, paintErrorDots } from "@/lib/graphs/paintPoints";

// The on-screen look (the PDF is drawn separately, by pgfplots):
// two thin axis lines, a faint dot at every tick crossing instead of grid lines, crisp lines (glow is an option),
// each series named at the end of its line (a dot legend underneath when that won't fit), small typewriter labels
// (written as the author typed them: units like Hz keep their case), and notes as bright labels with a dashed
// line down to a ring on what they point at. Colors come from the site's theme, so graphs follow night and day.
// A points graph (style "points", lib/graphs/points.ts) draws its curves, areas and dots as thousands of small
// points on a canvas under the drawing; the axes, numbers and notes stay sharp text on top.
const C = {
  faint: "var(--color-faint)",
  muted: "var(--color-muted)",
  soft: "var(--color-soft)",
  bright: "var(--color-bright)",
};
const MONO = { fontFamily: "var(--font-cm-mono), ui-monospace, monospace" };
const DASH = { solid: undefined, dashed: "7 5", dotted: "1 4" } as const;
const CHAR = 6.4; // about how wide one typewriter character is at 12px

// A "nice" gap between ticks (1, 2 or 5 × a power of 10), aiming for about 5 ticks.
function niceStep(range: number) {
  const raw = range / 5;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const n = raw / magnitude;
  return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * magnitude;
}
function ticks(min: number, max: number) {
  const step = niceStep(max - min);
  const values: number[] = [];
  for (let v = Math.ceil(min / step) * step, n = 0; v <= max + step * 1e-9 && n < 50; v += step, n++) values.push(Math.round(v / step) * step);
  return values;
}
const fmt = (v: number) => String(Math.round(v * 1e6) / 1e6);
// Tick text: very big or very small numbers as 1e+5 / 1e-4, so log axes stay readable.
const tickText = (v: number) => (Math.abs(v) >= 1e5 || (v !== 0 && Math.abs(v) < 1e-3) ? v.toExponential(0) : fmt(v));
// Log axis ticks: every power of 10 between the ends.
function logTicks(min: number, max: number) {
  const out: number[] = [];
  for (let k = Math.ceil(Math.log10(min)), n = 0; k <= Math.floor(Math.log10(max)) && n < 50; k++, n++) out.push(10 ** k);
  return out;
}
const plain = (s: string) => s.replace(/[$\\]/g, ""); // "$x$" "x" for on-screen labels
const clamp = (n: unknown, lo: number, hi: number, fallback: number) =>
  typeof n === "number" && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;

// "Spectrum" lines run through the Solarized accents, left to right.
const SPECTRUM = ["#cb4b16", "#b58900", "#859900", "#2aa198", "#268bd2", "#6c71c4", "#d33682"];
function spectrumAt(f: number) {
  const t = Math.min(1, Math.max(0, f)) * (SPECTRUM.length - 1);
  const i = Math.min(SPECTRUM.length - 2, Math.floor(t));
  const mix = (a: string, b: string, k: number) => Math.round(parseInt(a, 16) * (1 - k) + parseInt(b, 16) * k);
  const [a, b] = [SPECTRUM[i], SPECTRUM[i + 1]];
  const ch = (o: number) => mix(a.slice(o, o + 2), b.slice(o, o + 2), t - i).toString(16).padStart(2, "0");
  return `#${ch(1)}${ch(3)}${ch(5)}`;
}

// Data dots pop in one after another (capped, so long series don't take forever).
const pop = (j: number) => ({ animationDelay: `${Math.min(j * 18, 700)}ms` });

function Marker({ shape, x, y, r, color, j }: { shape: string; x: number; y: number; r: number; color: string; j: number }) {
  if (shape === "none") return null;
  const common = { fill: color, className: "locus-pop", style: pop(j) };
  if (shape === "square") return <rect x={x - r} y={y - r} width={r * 2} height={r * 2} {...common} />;
  if (shape === "triangle") return <polygon points={`${x},${y - r * 1.2} ${x - r * 1.1},${y + r * 0.8} ${x + r * 1.1},${y + r * 0.8}`} {...common} />;
  return <circle cx={x} cy={y} r={r} {...common} />;
}

type Prepared = PreparedSeries & { color: string };

type Props = {
  graph: GraphSpec;
  color?: string; // default color of the first series (the field color on Discover)
  width?: number;
  height?: number;
  compact?: boolean; // no numbers or labels: for small previews
  onView?: (view: View) => void; // 3D only: you turned it (the editor keeps the view for the PDF)
};

// 3D graphs (a surface, a curve through space) have their own drawing, which you can drag around.
export default function GraphView(props: Props) {
  const graph = useMemo(() => settled(props.graph), [props.graph]); // a moving graph keeps one window while it moves
  const at = useParam(graph.motion) ?? restParam(graph); // what the letter a is worth in this frame
  const drawn = is3D(graph) ? <Graph3D {...props} graph={graph} at={at} /> : <Graph2D {...props} graph={graph} at={at} />;
  return graph.look === "blueprint" ? <Sheet {...props}>{drawn}</Sheet> : drawn;
}

// A moving graph's a, about thirty times a second while the page is showing. Someone who has asked their
// device for less motion gets it standing still, at the end of its sweep.
function useParam(motion: Motion | undefined): number | undefined {
  const [a, setA] = useState<number | undefined>(undefined);
  const [from, to, seconds] = [motion?.from, motion?.to, motion?.seconds];
  useEffect(() => {
    if (from === undefined || to === undefined || seconds === undefined) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    let last = 0;
    const start = performance.now();
    const step = (now: number) => {
      frame = requestAnimationFrame(step);
      if (now - last < 32) return;
      last = now;
      setA(paramAt({ from, to, seconds }, (now - start) / 1000));
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [from, to, seconds]);
  return motion ? a : undefined;
}

// The blueprint look: the graph on a sheet of cobalt blue, faintly ruled like a screen, with its title set
// large in outline behind the drawing. (The drawing itself turns white because the sheet sets the theme's
// colors: see lib/graphs/blueprint.ts.)
function Sheet({ graph, width = 480, compact = false, children }: Props & { children: ReactNode }) {
  const title = graph.title.trim();
  return (
    <div
      className={`relative mx-auto w-full overflow-hidden [container-type:inline-size] ${compact ? "p-2" : "px-4 pb-3 pt-4"}`}
      style={{ ...BLUEPRINT_VARS, maxWidth: width + (compact ? 16 : 32), background: `radial-gradient(120% 120% at 50% 40%, ${BLUEPRINT.blue} 35%, ${BLUEPRINT.deep} 100%)` }}
    >
      {!compact && title && (
        <p
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 select-none whitespace-nowrap text-center font-serif leading-none"
          style={{
            fontSize: `min(5.4rem, ${Math.min(26, 150 / Math.max(5, title.length))}cqw)`,
            color: "transparent",
            WebkitTextStroke: "1.2px rgba(242,246,255,0.5)",
            backgroundImage: "repeating-linear-gradient(0deg, rgba(242,246,255,0.34) 0 1px, transparent 1px 3px), linear-gradient(180deg, rgba(242,246,255,0.02) 20%, rgba(242,246,255,0.3) 100%)",
            WebkitBackgroundClip: "text",
            backgroundClip: "text",
          }}
        >
          {title}
        </p>
      )}
      <div className="relative">{children}</div>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ backgroundImage: "repeating-linear-gradient(0deg, rgba(255,255,255,0.045) 0 1px, transparent 1px 3px)" }} />
    </div>
  );
}

function Graph2D({ graph, color: given = "#268bd2", width = 480, height = 300, compact = false, at = 1 }: Props & { at?: number }) {
  const day = useTheme() === "white";
  const color = day ? dayInk(given) : given; // day: the field's day color, or the color deepened for white
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const clipId = `clip${uid}`;
  const glowId = `glow${uid}`;
  const specId = `spec${uid}`;
  const glow = graph.glow === true;
  if (!(graph.xMax > graph.xMin)) {
    return <p className="font-mono text-xs lowercase text-muted">set x-max above x-min</p>;
  }
  // The y window, breaks at asymptotes and one shared scale are worked out in prepareGraph, which the PDF uses too.
  const P = withParam(at, () => prepareGraph(graph, compact ? 80 : 200));
  const dots = isPoints(graph); // drawn as points (the same seeded points as in the PDF), not lines
  const clouds = dots ? withParam(at, () => points2D(P, graph.id, compact ? 500 : TRAIL)) : [];
  const { xMin, xMax, xLog, yLog, yMin, yMax } = P;
  const categories = P.eg.categories; // box plots: one tick per group
  const ok = (x: number, y: number) => (!xLog || x > 0) && (!yLog || y > 0);
  const blue = graph.look === "blueprint"; // chalk on blue: white first, then pale tints
  const axes = axesOf(graph); // what's drawn of the axes (the layout below is the same for all three)
  const full = axes === "full";
  const prepared: Prepared[] = P.series.map((p) => ({ ...p, color: blue ? seriesColor(p.s, p.s.slot, BLUEPRINT.chalk, BLUEPRINT.extras) : seriesColor(p.s, p.s.slot, color) })); // pieces of one series (trend, shading, box parts) share its color

  // Series names: one per series the author named (helper pieces like shading stay out).
  // Written at the end of each line when every named series has an end to write at and there's room;
  // otherwise as a dot legend underneath.
  const legend: { label: string; color: string; spectrum: boolean; end: [number, number] | null }[] = [];
  const seen = new Set<number>();
  prepared.forEach((p) => {
    const label = plain(p.s.label ?? "").trim();
    if (!label || p.s.quiet || seen.has(p.s.slot)) return;
    seen.add(p.s.slot);
    let end: [number, number] | null = null;
    if (p.s.kind === "function") {
      const seg = p.segments[p.segments.length - 1];
      end = seg ? seg[seg.length - 1] : null;
    } else if (p.s.style !== "bar" && p.points.length > 0 && !p.s.vectors) {
      end = p.points.reduce((best, q) => (q[0] > best[0] ? q : best), p.points[0]);
    }
    legend.push({ label: label.length > 24 ? label.slice(0, 23) + "…" : label, color: p.color, spectrum: p.s.spectrum === true, end });
  });
  const wanted = legend.length ? 22 + Math.max(...legend.map((l) => l.label.length)) * CHAR : 0; // room the names need
  const endLabels = !compact && legend.length > 0 && legend.every((l) => l.end !== null) && wanted <= width * 0.3;
  const showLegend = !compact && legend.length > 0 && !endLabels;
  const endRoom = endLabels ? wanted : 0;

  // 3) Math coordinates → pixels.
  // An upright y label sits left of the tick numbers, halfway up, so leave room for both.
  const upright = yLabelUpright(graph);
  const yTicks = yLog ? logTicks(yMin, yMax) : ticks(yMin, yMax);
  const tickTextW = Math.max(1, ...yTicks.map((v) => tickText(v).length)) * CHAR;
  const labelTextW = plain(graph.yLabel).length * 7.2;
  let padL = compact ? 6 : upright ? Math.ceil(26 + labelTextW + tickTextW) : Math.ceil(36 + tickTextW);
  const padR = compact ? 6 : 18 + endRoom;
  const padT = compact ? 8 : 20;
  const padB = compact ? 8 : 52 + (showLegend ? 26 : 0);
  let plotW = width - padL - padR;
  let plotH = height - padT - padB;
  let H = height; // the drawing's height: one shared scale can make it shorter
  if (P.equal) {
    // One unit as long across as up: narrow the plot (kept centered) or make the whole drawing shorter.
    const ux = plotW / (xMax - xMin);
    const uy = plotH / (yMax - yMin);
    if (ux > uy) {
      const w = (xMax - xMin) * uy;
      padL += (plotW - w) / 2;
      plotW = w;
    } else {
      const h = (yMax - yMin) * ux;
      H -= plotH - h;
      plotH = h;
    }
  }
  const rotX = Math.max(12, padL - tickTextW - 24); // where a rotated y label sits: just left of the numbers
  // Log axes: position by log10 of the value, so 1, 10, 100 are evenly spaced.
  const fx = (x: number) => (xLog ? Math.log10(x) : x);
  const fy = (y: number) => (yLog ? Math.log10(y) : y);
  const sx = (x: number) => padL + ((fx(x) - fx(xMin)) / (fx(xMax) - fx(xMin))) * plotW;
  const sy = (y: number) => padT + (1 - (fy(y) - fy(yMin)) / (fy(yMax) - fy(yMin))) * plotH; // y grows upward
  const toPoints = (pts: [number, number][]) => pts.map(([x, y]) => `${sx(x).toFixed(1)},${sy(y).toFixed(1)}`).join(" ");
  // The soft fill under a curve reaches down to y = 0 (or the nearest edge if 0 is off-screen).
  const baseY = sy(Math.min(Math.max(0, yMin), yMax));
  const area = (seg: [number, number][]) =>
    `${sx(seg[0][0]).toFixed(1)},${baseY.toFixed(1)} ${toPoints(seg)} ${sx(seg[seg.length - 1][0]).toFixed(1)},${baseY.toFixed(1)}`;
  const barWidth = (pts: [number, number][]) => {
    const xs = [...new Set(pts.map((p) => p[0]))].sort((a, b) => a - b);
    const gap = xs.length > 1 ? Math.min(...xs.slice(1).map((x, i) => x - xs[i])) : (xMax - xMin) / 4;
    return Math.max(2, Math.min(40, (gap / (xMax - xMin)) * plotW * 0.6));
  };
  const xTicks = categories ? categories.map((_, j) => j + 1) : xLog ? logTicks(xMin, xMax) : ticks(xMin, xMax); // box plots: one tick per group
  const scale = compact ? 0.7 : 1;
  const pointColor = (p: Prepared, j: number) => (isHexColor(p.s.pointColors?.[j]) ? p.s.pointColors![j] : p.color);
  const bottom = padT + plotH;
  const inX = (v: number) => v >= xMin - 1e-9 && v <= xMax + 1e-9;
  const inY = (v: number) => v >= yMin - 1e-9 && v <= yMax + 1e-9;

  // Legend layout: left to right (long names are already cut).
  let legendX = padL;
  const legendItems = legend.map((l) => {
    const item = { ...l, text: l.label, x: legendX };
    legendX += 22 + l.label.length * CHAR + 18;
    return item;
  });
  // End labels: right of the plot, at their line's last height, nudged apart so none overlap.
  const ends = endLabels
    ? legend
        .map((l) => {
          const [ex, ey] = l.end!;
          const y = Math.min(bottom, Math.max(padT, sy(Math.min(yMax, Math.max(yMin, ey)))));
          return { ...l, ex: sx(ex), ey: y, y };
        })
        .sort((a, b) => a.y - b.y)
    : [];
  for (let k = 1; k < ends.length; k++) ends[k].y = Math.max(ends[k].y, ends[k - 1].y + 15);
  const overflow = ends.length ? ends[ends.length - 1].y - (bottom + 4) : 0;
  if (overflow > 0) for (const e of ends) e.y -= overflow;
  const strokeOf = (p: Prepared) => (p.s.spectrum ? `url(#${specId})` : p.color);
  const dotColor = (p: Prepared, x: number, j: number) => (p.s.spectrum ? spectrumAt((sx(x) - padL) / plotW) : pointColor(p, j));

  // Points: the canvas's drawing, in the same units as the svg's viewBox.
  const drawPoints = (ctx: CanvasRenderingContext2D, px: number, drift: number, css: CSSStyleDeclaration) => {
    const colorOf = (c: Cloud2D) => {
      const p = prepared[c.part];
      if (p.s.spectrum) return { base: p.color, at: (x: number) => spectrumAt((sx(x) - padL) / plotW) };
      if (p.s.pointColors?.some(isHexColor)) return { base: p.color, at: (_: number, j: number) => (j >= 0 ? pointColor(p, j) : p.color) };
      return { base: p.color };
    };
    const night = !day || blue;
    paint2D(ctx, {
      clouds,
      sx,
      sy,
      clip: [padL, padT - 4, plotW, plotH + 8],
      colorOf,
      fine: css.getPropertyValue("--color-muted").trim() || "#9e9e9e",
      night,
      px,
      drift,
      dotR: (c) => (clamp(prepared[c.part].s.markerSize, 2, 12, 6) / 2) * scale * 0.8,
    });
    const bars = prepared.flatMap((p) => {
      const errs = p.s.kind === "data" ? p.s.errors : undefined;
      if (!errs) return [];
      return p.points.flatMap(([x, y], j) => {
        const e = errs[j];
        if (!e || (e[0] <= 0 && e[1] <= 0)) return [];
        return [{ x: sx(x), lo: sy(yLog ? Math.max(y - e[0], yMin) : y - e[0]), hi: sy(y + e[1]), color: pointColor(p, j) }];
      });
    });
    if (bars.length) paintErrorDots(ctx, bars, px, 4 * scale, drift, night);
  };

  const svg = (
    <svg viewBox={`0 0 ${width} ${H}`} width="100%" style={{ maxWidth: width }} role="img" aria-label={graph.title || "Graph"} className={`block overflow-visible ${dots ? "relative" : ""}`}>
      <defs>
        <linearGradient id={specId} gradientUnits="userSpaceOnUse" x1={padL} y1={0} x2={padL + plotW} y2={0}>
          {SPECTRUM.map((c, k) => (
            <stop key={c} offset={k / (SPECTRUM.length - 1)} stopColor={c} />
          ))}
        </linearGradient>
        <clipPath id={clipId}>
          <rect x={padL} y={padT - 4} width={plotW} height={plotH + 8} />
        </clipPath>
        {/* Glow: a blurred copy of the lines/dots, with the sharp original on top. */}
        <filter id={glowId} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation={compact ? 1.8 : 3.2} result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* blueprint: the sheet is ruled, a thin line at every tick */}
      {blue && full && (
        <g style={{ stroke: C.faint }} strokeWidth={0.6} opacity={0.42}>
          {xTicks.filter(inX).map((v) => <line key={`rx${v}`} x1={sx(v)} x2={sx(v)} y1={padT} y2={bottom} />)}
          {yTicks.filter(inY).map((v) => <line key={`ry${v}`} x1={padL} x2={padL + plotW} y1={sy(v)} y2={sy(v)} />)}
        </g>
      )}
      {/* Full axes. No frame, no grid lines: a faint dot where each pair of ticks cross, faint zero lines, one baseline. */}
      {full && (
        <>
          <g style={{ fill: C.faint }} opacity={0.6}>
            {xTicks.filter(inX).flatMap((xv) =>
              yTicks.filter(inY).map((yv) => <circle key={`g${xv}:${yv}`} cx={sx(xv)} cy={sy(yv)} r={compact ? 0.8 : 1.1} />),
            )}
          </g>
          {!yLog && yMin < 0 && yMax > 0 && <line x1={padL} x2={padL + plotW} y1={sy(0)} y2={sy(0)} style={{ stroke: C.faint }} opacity={0.55} />}
          {!xLog && xMin < 0 && xMax > 0 && <line x1={sx(0)} x2={sx(0)} y1={padT} y2={bottom} style={{ stroke: C.faint }} opacity={0.55} />}
          <line x1={padL} x2={padL + plotW} y1={bottom + 0.5} y2={bottom + 0.5} style={{ stroke: C.faint }} />
          {!compact && <line x1={padL - 0.5} x2={padL - 0.5} y1={padT} y2={bottom} style={{ stroke: C.faint }} />}
          {!compact && xTicks.filter(inX).map((v) => <line key={`kx${v}`} x1={sx(v)} x2={sx(v)} y1={bottom} y2={bottom + 5} style={{ stroke: C.faint }} />)}
        </>
      )}
      {/* Minimal axes: the two axis lines through the origin (or the nearer edge), nothing else. */}
      {axes === "minimal" && (
        <g style={{ stroke: C.faint }}>
          <line x1={padL} x2={padL + plotW} y1={sy(originIn(yMin, yMax, yLog))} y2={sy(originIn(yMin, yMax, yLog))} />
          <line x1={sx(originIn(xMin, xMax, xLog))} x2={sx(originIn(xMin, xMax, xLog))} y1={padT} y2={bottom} />
        </g>
      )}

      {!dots && <g clipPath={`url(#${clipId})`}>
        {/* soft color under formula curves (unless turned off) */}
        {prepared.map((p, i) =>
          (!yLog || p.s.closed) && (p.s.kind === "function" ? p.s.fill !== false && !p.breaks : p.s.fill === true && p.segments.length > 0) ? (
            <g key={`a${i}`} className="locus-fade">
              {p.segments.map((seg, j) => (
                <polygon key={j} points={p.s.closed ? toPoints(seg) : area(seg)} fill={strokeOf(p)} fillOpacity={p.s.fillOpacity ?? 0.1} />
              ))}
            </g>
          ) : null,
        )}

        {/* the lines, bars and dots (glowing only if the author turned glow on) */}
        <g filter={glow ? `url(#${glowId})` : undefined}>
          {prepared.map((p, i) => {
            const strokeWidth = clamp(p.s.width, 1, 6, compact ? 1.6 : 2.2) * (compact ? 0.8 : 1);
            const dash = DASH[p.s.dash ?? "solid"];
            // Solid lines draw themselves in, left to right (dashed ones can't: the dash pattern is taken).
            const drawIn = dash ? {} : { pathLength: 1, className: "locus-draw" };
            const lineProps = { fill: "none", stroke: strokeOf(p), strokeWidth, strokeDasharray: dash, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
            if (p.s.kind === "function") {
              return (
                <g key={i}>
                  {p.segments.map((seg, j) => (
                    <polyline key={j} points={toPoints(seg)} {...lineProps} {...drawIn} />
                  ))}
                </g>
              );
            }
            if (p.s.style === "bar") {
              const w = p.s.barWidth ? Math.max(1, (p.s.barWidth / (xMax - xMin)) * plotW) : barWidth(p.points); // histograms: one bin wide
              // A bar: a faint body with a bright edge on its value. Touching bars (a histogram) keep a hairline
              // gap, so two bars of the same height still read as two.
              const inset = w > 8 ? 1 : 0;
              return (
                <g key={i}>
                  {p.points.map(([x, y], j) => (
                    <g key={j} className="locus-pop" style={pop(j)}>
                      <rect x={sx(x) - w / 2 + inset} y={Math.min(sy(y), baseY)} width={w - 2 * inset} height={Math.abs(baseY - sy(y))} fill={pointColor(p, j)} fillOpacity={0.2} />
                      {y !== 0 && <line x1={sx(x) - w / 2 + inset} x2={sx(x) + w / 2 - inset} y1={sy(y)} y2={sy(y)} stroke={pointColor(p, j)} strokeWidth={2} />}
                    </g>
                  ))}
                </g>
              );
            }
            if (p.s.vectors) {
              // vector field: a line plus a filled triangle head per arrow
              return (
                <g key={i} stroke={p.color} strokeWidth={strokeWidth} strokeLinecap="round" fill={p.color} className="locus-fade">
                  {p.s.vectors.map(([x, y, dx, dy], j) => {
                    const x1 = sx(x);
                    const y1 = sy(y);
                    const x2 = sx(x + dx);
                    const y2 = sy(y + dy);
                    const len = Math.hypot(x2 - x1, y2 - y1);
                    if (!(len > 0.5)) return null;
                    const ux = (x2 - x1) / len;
                    const uy = (y2 - y1) / len;
                    const h = Math.min(7 * scale, len * 0.45); // head length
                    const bx = x2 - ux * h;
                    const by = y2 - uy * h;
                    const hw = h * 0.45; // head half-width
                    return (
                      <g key={j}>
                        <line x1={x1} y1={y1} x2={bx} y2={by} strokeDasharray={dash} />
                        <polygon points={`${x2},${y2} ${bx - uy * hw},${by + ux * hw} ${bx + uy * hw},${by - ux * hw}`} stroke="none" />
                      </g>
                    );
                  })}
                </g>
              );
            }
            const r = (clamp(p.s.markerSize, 2, 12, 6) / 2) * scale;
            const shape = p.s.marker ?? "circle";
            return (
              <g key={i}>
                {p.s.style === "line" && !p.s.noLine && <polyline points={toPoints(p.points)} {...lineProps} {...drawIn} />}
                {p.points.map(([x, y], j) => (
                  <Marker key={j} j={j} shape={shape} x={sx(x)} y={sy(y)} r={r} color={dotColor(p, x, j)} />
                ))}
              </g>
            );
          })}
        </g>

        {/* error bars: a line from y − down to y + up, with small caps */}
        <g filter={glow ? `url(#${glowId})` : undefined} className="locus-fade">
          {prepared.map((p, i) => {
            const errs = p.s.kind === "data" ? p.s.errors : undefined;
            if (!errs) return null;
            const cap = 4 * scale;
            return (
              <g key={`e${i}`}>
                {p.points.map(([x, y], j) => {
                  const e = errs[j];
                  if (!e || (e[0] <= 0 && e[1] <= 0)) return null;
                  const cx = sx(x);
                  const lo = sy(yLog ? Math.max(y - e[0], yMin) : y - e[0]);
                  const hi = sy(y + e[1]);
                  return (
                    <g key={j} stroke={pointColor(p, j)} strokeWidth={1.2}>
                      <line x1={cx} x2={cx} y1={lo} y2={hi} />
                      <line x1={cx - cap} x2={cx + cap} y1={hi} y2={hi} />
                      <line x1={cx - cap} x2={cx + cap} y1={lo} y2={lo} />
                    </g>
                  );
                })}
              </g>
            );
          })}
        </g>
      </g>}

      {/* notes: bright text; a dashed line from it down to a ring on what it points at */}
      {!compact &&
        (graph.notes ?? []).map((n, j) => {
          if (!ok(n.x, n.y)) return null;
          const tx = sx(n.x);
          const ty = sy(n.y);
          const text = plain(n.text);
          let line = null;
          if (n.to && ok(n.to[0], n.to[1])) {
            const dx = sx(n.to[0]) - tx;
            const dy = sy(n.to[1]) - ty;
            const t = Math.min(dx ? (text.length * CHAR * 0.5 + 6) / Math.abs(dx) : Infinity, dy ? 11 / Math.abs(dy) : Infinity);
            if (t < 1) {
              const len = Math.hypot(dx, dy);
              const ring = 5;
              line = (
                <>
                  <line x1={tx + dx * t} y1={ty + dy * t} x2={tx + dx - (dx / len) * ring} y2={ty + dy - (dy / len) * ring} style={{ stroke: C.bright }} strokeWidth={1} strokeDasharray="3 4" />
                  <circle cx={tx + dx} cy={ty + dy} r={ring} fill="none" style={{ stroke: C.bright }} strokeWidth={1.5} />
                </>
              );
            }
          }
          return (
            <g key={`n${j}`} className="locus-fade">
              {line}
              <text x={tx} y={ty + 4} textAnchor="middle" fontSize="12" letterSpacing="0.04em" style={{ ...MONO, fill: C.bright }}>
                {text}
              </text>
            </g>
          );
        })}

      {!compact && (
        <g style={MONO}>
          {full && xTicks.filter(inX).map((v) => (
            <text key={`tx${v}`} x={sx(v)} y={bottom + 20} textAnchor="middle" fontSize="12" style={{ fill: C.muted }}>
              {categories ? plain(categories[v - 1] ?? "") : tickText(v)}
            </text>
          ))}
          {full && yTicks.filter(inY).map((v) => (
            <text key={`ty${v}`} x={padL - 12} y={sy(v) + 4} textAnchor="end" fontSize="12" style={{ fill: C.muted }}>
              {tickText(v)}
            </text>
          ))}
          {full && (
          <text x={padL + plotW / 2} y={bottom + 42} textAnchor="middle" fontSize="12.5" letterSpacing="0.08em" style={{ fill: C.soft }}>
            {plain(graph.xLabel)}
          </text>
          )}
          {full && (
          <text
            {...(upright
              ? { x: padL - 22 - tickTextW, y: padT + plotH / 2 + 4, textAnchor: "end" }
              : { x: rotX, y: padT + plotH / 2, textAnchor: "middle", transform: `rotate(-90 ${rotX} ${padT + plotH / 2})` })}
            fontSize="12.5"
            letterSpacing="0.08em"
            style={{ fill: C.soft }}
          >
            {plain(graph.yLabel)}
          </text>
          )}
          {showLegend &&
            legendItems.map((l) => (
              <g key={l.label}>
                <circle cx={l.x + 4} cy={H - 9} r={3.5} fill={l.spectrum ? spectrumAt(0.6) : l.color} filter={glow ? `url(#${glowId})` : undefined} />
                <text x={l.x + 16} y={H - 5} fontSize="12" style={{ fill: C.soft }}>
                  {l.text}
                </text>
              </g>
            ))}
          {ends.map((e) => (
            <g key={`end${e.label}`} className="locus-fade">
              {/* a small dot where the line ends; a faint connector if the name had to move */}
              <circle cx={e.ex} cy={e.ey} r={2.5} fill={e.spectrum ? spectrumAt((e.ex - padL) / plotW) : e.color} />
              {(Math.abs(e.y - e.ey) > 2 || e.ex < padL + plotW - 2) && (
                <polyline points={`${e.ex + 4},${e.ey} ${padL + plotW + 4},${e.y} ${padL + plotW + 8},${e.y}`} fill="none" style={{ stroke: C.faint }} strokeDasharray="2 3" />
              )}
              <text x={padL + plotW + 12} y={e.y + 4} fontSize="12" letterSpacing="0.04em" style={{ fill: C.soft }}>
                {e.label}
              </text>
            </g>
          ))}
        </g>
      )}
    </svg>
  );
  if (!dots) return svg;
  return (
    <div className="relative" style={{ maxWidth: width }}>
      <PointsCanvas width={width} replay={graph.id} draw={drawPoints} />
      {svg}
    </div>
  );
}

// The canvas a points graph's points are drawn on, under its svg. The points drift into place over 0.6s the
// first time a graph appears (not for someone who has asked for less motion), and are redrawn whenever the
// drawing changes: a new number, a turn of the theme, a moving graph's next frame.
function PointsCanvas({ width, replay, draw }: { width: number; replay: string; draw: (ctx: CanvasRenderingContext2D, px: number, drift: number, css: CSSStyleDeclaration) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const api = useRef({ draw, paint: () => {} });
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    const me = api.current;
    if (!canvas || !ctx) return;
    let cw = 0;
    let frame = 0;
    let start = 0;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches || canvas.closest(".locus-still") !== null;
    const paint = () => {
      frame = 0;
      if (!cw) return;
      const now = performance.now();
      if (!start) start = now;
      const t = calm ? 1 : Math.min(1, (now - start) / 600);
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      const k = cw / width; // css pixels per viewBox unit
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(k * ratio, 0, 0, k * ratio, 0, 0);
      me.draw(ctx, 1 / k, 1 - (1 - t) ** 3, getComputedStyle(canvas));
      if (t < 1) frame = requestAnimationFrame(paint);
    };
    me.paint = () => {
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const size = new ResizeObserver(([entry]) => {
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      cw = entry.contentRect.width;
      canvas.width = Math.round(cw * ratio);
      canvas.height = Math.round(entry.contentRect.height * ratio);
      cancelAnimationFrame(frame);
      paint(); // at once: a resized canvas is blank until drawn
    });
    size.observe(canvas);
    const theme = new MutationObserver(() => me.paint());
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      theme.disconnect();
      me.paint = () => {};
    };
  }, [width, replay]);
  useEffect(() => {
    api.current.draw = draw;
    api.current.paint();
  });
  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />;
}
