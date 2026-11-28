import { useId } from "react";
import type { GraphSpec } from "@/lib/graphs/types";
import { expandGraph, type ExpandedSeries } from "@/lib/graphs/expand";
import { parse, sampleFunction } from "@/lib/graphs/expr";
import { isHexColor, seriesColor } from "@/lib/graphs/colors";
import { yLabelUpright } from "@/lib/graphs/pgf";

const FRAME = "rgba(238, 235, 221, 0.35)";
const AXIS = "rgba(238, 235, 221, 0.18)";
const LABEL = "rgba(238, 235, 221, 0.7)";
const SANS = { fontFamily: "var(--font-geist-sans), sans-serif" }; // same font as the site's buttons
const DASH = { solid: undefined, dashed: "7 5", dotted: "1 4" } as const;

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
const plain = (s: string) => s.replace(/[$\\]/g, ""); // "$x$" → "x" for on-screen labels
const clamp = (n: unknown, lo: number, hi: number, fallback: number) =>
  typeof n === "number" && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;

function Marker({ shape, x, y, r, color }: { shape: string; x: number; y: number; r: number; color: string }) {
  if (shape === "none") return null;
  if (shape === "square") return <rect x={x - r} y={y - r} width={r * 2} height={r * 2} fill={color} />;
  if (shape === "triangle") return <polygon points={`${x},${y - r * 1.2} ${x - r * 1.1},${y + r * 0.8} ${x + r * 1.1},${y + r * 0.8}`} fill={color} />;
  return <circle cx={x} cy={y} r={r} fill={color} />;
}

type Prepared = { s: ExpandedSeries; color: string; segments: [number, number][][]; points: [number, number][] };

type Props = {
  graph: GraphSpec;
  color?: string; // default color of the first series (the field color on Discover)
  width?: number;
  height?: number;
  compact?: boolean; // no numbers or labels: for small previews
};

export default function GraphView({ graph, color = "#7AA2FF", width = 480, height = 300, compact = false }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const clipId = `clip${uid}`;
  const glowId = `glow${uid}`;
  if (!(graph.xMax > graph.xMin)) {
    return <p className="text-xs uppercase text-paper/60">Set x-max above x-min</p>;
  }
  const eg = expandGraph(graph); // statistics series → plain lines and bars (box plots also set the x window)
  const { xMin, xMax, categories } = eg;

  // 1) Turn every series into drawable points, collecting all y-values to size the y-axis.
  const prepared: Prepared[] = [];
  const ys: number[] = [];
  let hasFunction = false;
  let hasBar = false;
  eg.series.forEach((s) => {
    const c = seriesColor(s, s.slot, color); // pieces of one series (trend, shading, box parts) share its color
    if (s.kind === "function") {
      let node;
      try {
        node = parse(s.expr);
      } catch {
        return; // an invalid formula is simply not drawn
      }
      hasFunction = true;
      const segments: [number, number][][] = [[]];
      for (const p of sampleFunction(node, xMin, xMax, compact ? 80 : 200)) {
        if (p) {
          segments[segments.length - 1].push(p);
          ys.push(p[1]);
        } else if (segments[segments.length - 1].length > 0) {
          segments.push([]); // gap (e.g. 1/x at 0): start a new piece of line
        }
      }
      prepared.push({ s, color: c, segments: segments.filter((seg) => seg.length > 1), points: [] });
    } else {
      const points = s.points.filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
      if (s.style === "bar") hasBar = true;
      points.forEach(([, y], j) => {
        ys.push(y);
        const e = s.errors?.[j];
        if (e) ys.push(y - e[0], y + e[1]); // make room for error bars
      });
      const filled = s.style === "line" && s.fill === true && points.length > 1; // distribution curves
      prepared.push({ s, color: c, segments: filled ? [points] : [], points });
    }
  });

  // 2) y-range. With formulas, ignore the top and bottom 2% so a spike (1/x near 0) doesn't flatten everything.
  let yMin = 0;
  let yMax = 1;
  if (ys.length > 0) {
    const sorted = [...ys].sort((a, b) => a - b);
    yMin = hasFunction ? sorted[Math.floor(sorted.length * 0.02)] : sorted[0];
    yMax = hasFunction ? sorted[Math.ceil(sorted.length * 0.98) - 1] : sorted[sorted.length - 1];
  }
  if (hasBar) {
    yMin = Math.min(yMin, 0); // bars start at 0
    yMax = Math.max(yMax, 0);
  }
  if (yMax - yMin < 1e-9) {
    yMin -= 1;
    yMax += 1;
  }
  const margin = (yMax - yMin) * 0.1; // breathing room above and below
  yMin -= margin;
  yMax += margin;

  // A y-window the author typed wins over the automatic one (each end separately).
  if (typeof graph.yMin === "number") yMin = graph.yMin;
  if (typeof graph.yMax === "number") yMax = graph.yMax;
  if (!(yMax > yMin)) yMax = yMin + 1;

  // 3) Math coordinates → pixels.
  // An upright y label sits left of the tick numbers, halfway up, so leave room for both.
  const upright = yLabelUpright(graph);
  const tickTextW = Math.max(...ticks(yMin, yMax).map((v) => fmt(v).length)) * 7.2; // about 7.2px per character
  const labelTextW = plain(graph.yLabel).length * 8.6;
  const padL = compact ? 6 : upright ? Math.ceil(20 + labelTextW + tickTextW) : 64;
  const padR = compact ? 6 : 16;
  const padT = compact ? 6 : 16;
  const padB = compact ? 6 : 50;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const sx = (x: number) => padL + ((x - xMin) / (xMax - xMin)) * plotW;
  const sy = (y: number) => padT + (1 - (y - yMin) / (yMax - yMin)) * plotH; // y grows upward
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
  const xTicks = categories ? categories.map((_, j) => j + 1) : ticks(xMin, xMax); // box plots: one tick per group
  const yTicks = ticks(yMin, yMax);
  const scale = compact ? 0.7 : 1;
  const pointColor = (p: Prepared, j: number) => (isHexColor(p.s.pointColors?.[j]) ? p.s.pointColors![j] : p.color);

  return (
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" style={{ maxWidth: width }} role="img" aria-label={graph.title || "Graph"} className="block">
      <defs>
        <clipPath id={clipId}>
          <rect x={padL} y={padT} width={plotW} height={plotH} />
        </clipPath>
        {/* Glow: a blurred copy of the lines/dots, with the sharp original on top. */}
        <filter id={glowId} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation={compact ? 1.5 : 2.5} result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Dashed frame, faint zero lines, small tick marks: no grid. */}
      <rect x={padL} y={padT} width={plotW} height={plotH} fill="none" stroke={FRAME} strokeDasharray="4 4" />
      {yMin < 0 && yMax > 0 && <line x1={padL} x2={padL + plotW} y1={sy(0)} y2={sy(0)} stroke={AXIS} />}
      {xMin < 0 && xMax > 0 && <line x1={sx(0)} x2={sx(0)} y1={padT} y2={padT + plotH} stroke={AXIS} />}
      {!compact && xTicks.map((v) => <line key={`kx${v}`} x1={sx(v)} x2={sx(v)} y1={padT + plotH} y2={padT + plotH + 5} stroke={FRAME} />)}
      {!compact && yTicks.map((v) => <line key={`ky${v}`} x1={padL - 5} x2={padL} y1={sy(v)} y2={sy(v)} stroke={FRAME} />)}

      <g clipPath={`url(#${clipId})`}>
        {/* soft color under formula curves (unless turned off) */}
        {prepared.map((p, i) =>
          (p.s.kind === "function" ? p.s.fill !== false : p.s.fill === true && p.segments.length > 0) ? (
            <g key={`a${i}`}>
              {p.segments.map((seg, j) => (
                <polygon key={j} points={p.s.closed ? toPoints(seg) : area(seg)} fill={p.color} fillOpacity={p.s.fillOpacity ?? 0.12} />
              ))}
            </g>
          ) : null,
        )}

        {/* the glowing lines, bars and dots */}
        <g filter={`url(#${glowId})`}>
          {prepared.map((p, i) => {
            const strokeWidth = clamp(p.s.width, 1, 6, compact ? 1.5 : 2) * (compact ? 0.75 : 1);
            const dash = DASH[p.s.dash ?? "solid"];
            const lineProps = { fill: "none", stroke: p.color, strokeWidth, strokeDasharray: dash, strokeLinecap: "round" as const };
            if (p.s.kind === "function") {
              return (
                <g key={i}>
                  {p.segments.map((seg, j) => (
                    <polyline key={j} points={toPoints(seg)} {...lineProps} />
                  ))}
                </g>
              );
            }
            if (p.s.style === "bar") {
              const w = p.s.barWidth ? Math.max(1, (p.s.barWidth / (xMax - xMin)) * plotW) : barWidth(p.points); // histograms: one bin wide
              return (
                <g key={i}>
                  {p.points.map(([x, y], j) => (
                    <rect
                      key={j}
                      x={sx(x) - w / 2}
                      y={Math.min(sy(y), sy(0))}
                      width={w}
                      height={Math.abs(sy(0) - sy(y))}
                      fill={pointColor(p, j)}
                      fillOpacity={0.22}
                      stroke={pointColor(p, j)}
                      strokeWidth={1.2}
                    />
                  ))}
                </g>
              );
            }
            const r = (clamp(p.s.markerSize, 2, 12, 6) / 2) * scale;
            const shape = p.s.marker ?? "circle";
            return (
              <g key={i}>
                {p.s.style === "line" && !p.s.noLine && <polyline points={toPoints(p.points)} {...lineProps} />}
                {p.points.map(([x, y], j) => (
                  <Marker key={j} shape={shape} x={sx(x)} y={sy(y)} r={r} color={pointColor(p, j)} />
                ))}
              </g>
            );
          })}
        </g>

        {/* error bars: a line from y − down to y + up, with small caps */}
        <g filter={`url(#${glowId})`}>
          {prepared.map((p, i) => {
            const errs = p.s.kind === "data" ? p.s.errors : undefined;
            if (!errs) return null;
            const cap = 5 * scale;
            return (
              <g key={`e${i}`}>
                {p.points.map(([x, y], j) => {
                  const e = errs[j];
                  if (!e || (e[0] <= 0 && e[1] <= 0)) return null;
                  const cx = sx(x);
                  return (
                    <g key={j} stroke={pointColor(p, j)} strokeWidth={1.4}>
                      <line x1={cx} x2={cx} y1={sy(y - e[0])} y2={sy(y + e[1])} />
                      <line x1={cx - cap} x2={cx + cap} y1={sy(y + e[1])} y2={sy(y + e[1])} />
                      <line x1={cx - cap} x2={cx + cap} y1={sy(y - e[0])} y2={sy(y - e[0])} />
                    </g>
                  );
                })}
              </g>
            );
          })}
        </g>

        {/* halo rings around data dots */}
        {prepared.map((p, i) =>
          p.s.kind === "data" && p.s.style !== "bar" && (p.s.marker ?? "circle") !== "none" ? (
            <g key={`h${i}`}>
              {p.points.map(([x, y], j) => (
                <circle
                  key={j}
                  cx={sx(x)}
                  cy={sy(y)}
                  r={(clamp(p.s.markerSize, 2, 12, 6) / 2) * scale * 2.1}
                  fill="none"
                  stroke={pointColor(p, j)}
                  strokeOpacity={0.45}
                />
              ))}
            </g>
          ) : null,
        )}
      </g>

      {!compact && (
        <g fill={LABEL} style={SANS}>
          {xTicks.map((v) => (
            <text key={`tx${v}`} x={sx(v)} y={padT + plotH + 21} textAnchor="middle" fontSize="12.5">
              {categories ? plain(categories[v - 1] ?? "").toUpperCase() : fmt(v)}
            </text>
          ))}
          {yTicks.map((v) => (
            <text key={`ty${v}`} x={padL - 10} y={sy(v) + 4.5} textAnchor="end" fontSize="12.5">
              {fmt(v)}
            </text>
          ))}
          <text x={padL + plotW / 2} y={height - 6} textAnchor="middle" fontSize="13.5">
            {plain(graph.xLabel).toUpperCase()}
          </text>
          <text
            {...(upright
              ? { x: padL - 18 - tickTextW, y: padT + plotH / 2 + 4.5, textAnchor: "end" }
              : { x: 14, y: padT + plotH / 2, textAnchor: "middle", transform: `rotate(-90 14 ${padT + plotH / 2})` })}
            fontSize="13.5"
          >
            {plain(graph.yLabel).toUpperCase()}
          </text>
        </g>
      )}
    </svg>
  );
}
