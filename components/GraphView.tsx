import { useId } from "react";
import type { GraphSpec } from "@/lib/graphs/types";
import { parse, sampleFunction } from "@/lib/graphs/expr";

// Series after the first get these colors, in order.
const EXTRA_COLORS = ["#EEEBDD", "#F9F21F", "#F687B3", "#68D391", "#F6AD55"];
const FRAME = "rgba(238, 235, 221, 0.35)";
const AXIS = "rgba(238, 235, 221, 0.18)";
const LABEL = "rgba(238, 235, 221, 0.6)";
const MONO = { fontFamily: "var(--font-geist-mono), monospace" };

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
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9; v += step) values.push(Math.round(v / step) * step);
  return values;
}
const fmt = (v: number) => String(Math.round(v * 1e6) / 1e6);
const plain = (s: string) => s.replace(/[$\\]/g, ""); // "$x$" → "x" for on-screen labels

type Drawn =
  | { kind: "curve"; segments: [number, number][][]; color: string }
  | { kind: "data"; style: "line" | "scatter" | "bar"; points: [number, number][]; color: string };

type Props = {
  graph: GraphSpec;
  color?: string; // first series' color (the field color on Discover)
  width?: number;
  height?: number;
  compact?: boolean; // no numbers or labels: for small previews
};

export default function GraphView({ graph, color = "#7AA2FF", width = 480, height = 300, compact = false }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const clipId = `clip${uid}`;
  const glowId = `glow${uid}`;
  const { xMin, xMax } = graph;
  if (!(xMax > xMin)) {
    return <p className="font-mono text-xs uppercase text-paper/60">Set x-max above x-min</p>;
  }

  // 1) Turn every series into drawable points, collecting all y-values to size the y-axis.
  const drawn: Drawn[] = [];
  const ys: number[] = [];
  let hasFunction = false;
  let hasBar = false;
  graph.series.forEach((s, i) => {
    const c = i === 0 ? color : EXTRA_COLORS[(i - 1) % EXTRA_COLORS.length];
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
      drawn.push({ kind: "curve", segments: segments.filter((seg) => seg.length > 1), color: c });
    } else {
      const points = s.points.filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
      if (s.style === "bar") hasBar = true;
      for (const [, y] of points) ys.push(y);
      drawn.push({ kind: "data", style: s.style, points, color: c });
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

  // 3) Math coordinates → pixels.
  const padL = compact ? 6 : 52;
  const padR = compact ? 6 : 14;
  const padT = compact ? 6 : 14;
  const padB = compact ? 6 : 38;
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
  const xTicks = ticks(xMin, xMax);
  const yTicks = ticks(yMin, yMax);
  const stroke = compact ? 1.4 : 1.8;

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
      {!compact &&
        xTicks.map((v) => <line key={`kx${v}`} x1={sx(v)} x2={sx(v)} y1={padT + plotH} y2={padT + plotH + 4} stroke={FRAME} />)}
      {!compact && yTicks.map((v) => <line key={`ky${v}`} x1={padL - 4} x2={padL} y1={sy(v)} y2={sy(v)} stroke={FRAME} />)}

      <g clipPath={`url(#${clipId})`}>
        {/* soft color under each formula's curve */}
        {drawn.map((d, i) =>
          d.kind === "curve" ? (
            <g key={`a${i}`}>
              {d.segments.map((seg, j) => (
                <polygon key={j} points={area(seg)} fill={d.color} fillOpacity={0.12} />
              ))}
            </g>
          ) : null,
        )}

        {/* the glowing lines, bars and dots */}
        <g filter={`url(#${glowId})`}>
          {drawn.map((d, i) =>
            d.kind === "curve" ? (
              <g key={i}>
                {d.segments.map((seg, j) => (
                  <polyline key={j} points={toPoints(seg)} fill="none" stroke={d.color} strokeWidth={stroke} />
                ))}
              </g>
            ) : d.style === "bar" ? (
              <g key={i}>
                {d.points.map(([x, y], j) => {
                  const w = barWidth(d.points);
                  return (
                    <rect
                      key={j}
                      x={sx(x) - w / 2}
                      y={Math.min(sy(y), sy(0))}
                      width={w}
                      height={Math.abs(sy(0) - sy(y))}
                      fill={d.color}
                      fillOpacity={0.22}
                      stroke={d.color}
                      strokeWidth={1.2}
                    />
                  );
                })}
              </g>
            ) : (
              <g key={i}>
                {d.style === "line" && <polyline points={toPoints(d.points)} fill="none" stroke={d.color} strokeWidth={stroke} />}
                {d.points.map(([x, y], j) => (
                  <circle key={j} cx={sx(x)} cy={sy(y)} r={compact ? 2 : 3} fill={d.color} />
                ))}
              </g>
            ),
          )}
        </g>

        {/* halo rings around data points */}
        {drawn.map((d, i) =>
          d.kind === "data" && d.style !== "bar" ? (
            <g key={`h${i}`}>
              {d.points.map(([x, y], j) => (
                <circle key={j} cx={sx(x)} cy={sy(y)} r={compact ? 4 : 6.5} fill="none" stroke={d.color} strokeOpacity={0.5} />
              ))}
            </g>
          ) : null,
        )}
      </g>

      {!compact && (
        <g fill={LABEL} fontSize="10.5" style={MONO}>
          {xTicks.map((v) => (
            <text key={`tx${v}`} x={sx(v)} y={padT + plotH + 17} textAnchor="middle">
              {fmt(v)}
            </text>
          ))}
          {yTicks.map((v) => (
            <text key={`ty${v}`} x={padL - 8} y={sy(v) + 3.5} textAnchor="end">
              {fmt(v)}
            </text>
          ))}
          <text x={padL + plotW / 2} y={height - 3} textAnchor="middle">
            {plain(graph.xLabel)}
          </text>
          <text x={10} y={padT + plotH / 2} textAnchor="middle" transform={`rotate(-90 10 ${padT + plotH / 2})`}>
            {plain(graph.yLabel)}
          </text>
        </g>
      )}
    </svg>
  );
}
