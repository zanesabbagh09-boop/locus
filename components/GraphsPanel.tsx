"use client";

import { useState, type ReactNode } from "react";
import GraphView from "@/components/GraphView";
import { parse, MAX_EXPR_LENGTH } from "@/lib/graphs/expr";
import { graphToLatex } from "@/lib/graphs/pgf";
import { GRAPH_SWATCHES, seriesColor } from "@/lib/graphs/colors";
import { findGraphInSource } from "@/lib/graphs/paper";
import { DISTRIBUTIONS, distributionProblem, linearFit, probabilityBetween } from "@/lib/graphs/stats";
import {
  GRAPH_LIMITS,
  type BoxPlotSeries,
  type DataSeries,
  type DistributionName,
  type DistributionSeries,
  type DocumentGraphs,
  type GraphSpec,
  type HistogramSeries,
  type Series,
} from "@/lib/graphs/types";

const LABEL = "mb-1.5 block text-xs uppercase text-paper/50";
const INPUT = "w-full border border-paper/20 bg-transparent px-3 py-2 text-sm text-paper outline-none focus:border-paper/60";
const BUTTON =
  "border border-accent/50 px-3 py-2 text-xs uppercase text-accent transition-colors hover:bg-accent hover:text-ink disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-accent";
const PRIMARY =
  "border border-accent bg-accent px-3 py-2 text-xs uppercase text-ink transition-colors hover:bg-transparent hover:text-accent disabled:opacity-40 disabled:hover:bg-accent disabled:hover:text-ink";
const SMALL = "text-xs uppercase text-paper/50 underline underline-offset-4 hover:text-paper";
const ERROR = "mt-1 block text-xs text-[#F687B3]";
const MAX_POINT_CHIPS = 60; // per-point color chips shown (more points reuse the series color)

const newId = () => "g" + Math.random().toString(36).slice(2, 8);

function newGraph(): GraphSpec {
  return {
    id: newId(),
    title: "",
    xLabel: "$x$",
    yLabel: "$y$",
    xMin: -5,
    xMax: 5,
    series: [{ kind: "function", expr: "x^2", label: "" }],
  };
}

// null = the formula is fine; otherwise the reason it isn't.
function formulaError(expr: string): string | null {
  try {
    parse(expr);
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : "Invalid formula";
  }
}

// ---------- small controls ----------

// A number box that lets you type "-" or "1." on the way to a number; only real numbers are saved.
function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  const [text, setText] = useState(String(value));
  return (
    <label className="block">
      <span className={LABEL}>{label}</span>
      <input
        inputMode="decimal"
        className={`${INPUT} font-mono`}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          const n = Number(e.target.value);
          if (e.target.value.trim() !== "" && Number.isFinite(n)) onChange(n);
        }}
        onBlur={() => setText(String(value))}
      />
    </label>
  );
}

// Like NumberField, but may be left blank (= automatic).
function OptionalNumberField({ label, value, onChange }: { label: string; value: number | undefined; onChange: (n: number | undefined) => void }) {
  const [text, setText] = useState(value === undefined ? "" : String(value));
  return (
    <label className="block">
      <span className={LABEL}>{label}</span>
      <input
        inputMode="decimal"
        placeholder="Auto"
        className={`${INPUT} font-mono`}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          const v = e.target.value.trim();
          if (v === "") onChange(undefined);
          else if (Number.isFinite(Number(v))) onChange(Number(v));
        }}
        onBlur={() => setText(value === undefined ? "" : String(value))}
      />
    </label>
  );
}

// Yellow boxed toggle buttons: pick one.
function Choice<T extends string>({ options, value, onPick }: { options: { value: T; label: ReactNode }[]; value: T; onPick: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onPick(o.value)}
          className={`min-w-9 border px-2.5 py-1.5 text-xs uppercase transition-colors ${
            o.value === value ? "border-accent bg-accent text-ink" : "border-accent/50 text-accent hover:bg-accent hover:text-ink"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Slider({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (n: number) => void }) {
  return (
    <label className="block">
      <span className={`${LABEL} flex justify-between`}>
        {label}
        <span className="font-mono text-paper/70">{value}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-[#F9F21F]" />
    </label>
  );
}

// Ready-made color squares + a custom picker (the chip on the right shows the current color).
function Swatches({ value, onPick }: { value: string; onPick: (c: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {GRAPH_SWATCHES.map((c) => (
        <button
          key={c}
          type="button"
          aria-label={`Color ${c}`}
          onClick={() => onPick(c)}
          className={`h-7 w-7 border ${c.toLowerCase() === value.toLowerCase() ? "border-2 border-accent" : "border-paper/30"}`}
          style={{ background: c }}
        />
      ))}
      <span className="relative ml-2 h-7 w-12 border border-paper/50" style={{ background: value }} title="Custom color">
        <input type="color" value={value} onChange={(e) => onPick(e.target.value)} aria-label="Custom color" className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
      </span>
      <span className="text-xs uppercase text-paper/40">Custom</span>
    </div>
  );
}

// Points from the data box, one per line: "2, 3.5", "2 3.5", "(2, 3.5)"; several "(x, y)" on one line also work.
// A 3rd number adds an error bar of ± that much; a 3rd and 4th give separate down and up amounts.
function parsePoints(text: string) {
  const points: [number, number][] = [];
  const errors: [number, number][] = [];
  let hasErrors = false;
  let skipped = 0;
  const row = (s: string) => {
    const nums = s.split(/[\s,;]+/).filter(Boolean).map(Number);
    if (nums.length < 2 || nums.length > 4 || !nums.every((n) => Number.isFinite(n))) return false;
    points.push([nums[0], nums[1]]);
    errors.push([Math.abs(nums[2] ?? 0), Math.abs(nums[3] ?? nums[2] ?? 0)]); // [down, up]; one number = same both ways
    if (nums.length > 2) hasErrors = true;
    return true;
  };
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    // With brackets: every (…) on the line is one point. Without: the whole line is one point.
    const groups = line.includes("(") ? [...line.matchAll(/\(([^)]*)\)/g)].map((m) => m[1]) : [line];
    if (groups.length === 0) skipped++; // e.g. "(2, 3" with no closing bracket
    for (const g of groups) if (!row(g)) skipped++;
  }
  const n = Math.min(points.length, GRAPH_LIMITS.points);
  return { points: points.slice(0, n), errors: hasErrors ? errors.slice(0, n) : undefined, skipped };
}

function DataField({
  points,
  errors,
  onChange,
}: {
  points: [number, number][];
  errors?: [number, number][];
  onChange: (p: [number, number][], e: [number, number][] | undefined) => void;
}) {
  const row = ([x, y]: [number, number], j: number) => {
    const e = errors?.[j];
    if (!e || (e[0] === 0 && e[1] === 0)) return `${x}, ${y}`;
    return e[0] === e[1] ? `${x}, ${y}, ${e[0]}` : `${x}, ${y}, ${e[0]}, ${e[1]}`;
  };
  const [text, setText] = useState(points.map(row).join("\n"));
  const { skipped } = parsePoints(text);
  return (
    <label className="block">
      <span className={LABEL}>Data: one point per line, like 2, 3.5 or (2, 3.5), up to {GRAPH_LIMITS.points}</span>
      <textarea
        rows={5}
        className={`${INPUT} font-mono`}
        placeholder={"1, 2\n2, 3.5, 0.4\n3, 5, 0.3, 0.6"}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          const parsed = parsePoints(e.target.value);
          onChange(parsed.points, parsed.errors);
        }}
      />
      {skipped > 0 ? (
        <span className={ERROR}>{skipped} line(s) skipped: write 2 to 4 numbers, like 2, 3.5 or (2, 3.5, 0.4)</span>
      ) : (
        <span className="mt-1 block text-xs text-paper/40">Error bars: add a 3rd number for ± (2, 3.5, 0.4), or a 3rd and 4th for down and up (2, 3.5, 0.3, 0.6).</span>
      )}
    </label>
  );
}

// ---------- statistics series ----------

const short = (n: number) => String(Number(n.toPrecision(4))); // 2.000137 → "2"
const defaultParams = (dist: DistributionName) => Object.fromEntries(DISTRIBUTIONS[dist].params.map((q) => [q.key, q.default]));

// Pick a curve, then one number box per setting it has (μ, σ, …).
function DistributionFields({ s, onChange }: { s: DistributionSeries; onChange: (s: DistributionSeries) => void }) {
  const info = DISTRIBUTIONS[s.dist];
  const problem = distributionProblem(s.dist, s.params);
  return (
    <div className="flex flex-col gap-3">
      <label className="block">
        <span className={LABEL}>Curve</span>
        <select
          className={INPUT}
          value={s.dist}
          onChange={(e) => {
            const dist = e.target.value as DistributionName;
            onChange({ ...s, dist, params: defaultParams(dist) }); // new curve: start from its usual settings
          }}
        >
          {(Object.keys(DISTRIBUTIONS) as DistributionName[]).map((d) => (
            <option key={d} value={d} className="bg-ink">
              {DISTRIBUTIONS[d].label}
            </option>
          ))}
        </select>
      </label>
      {/* key: new number boxes when the curve changes, so they show the new defaults */}
      <div key={s.dist} className="grid gap-3 sm:grid-cols-3">
        {info.params.map((q) => (
          <NumberField key={q.key} label={q.label} value={s.params[q.key] ?? q.default} onChange={(n) => onChange({ ...s, params: { ...s.params, [q.key]: n } })} />
        ))}
      </div>
      {problem ? (
        <span className={ERROR}>{problem}</span>
      ) : (
        <span className="block text-xs text-paper/40">
          {info.discrete ? "Bars at 0, 1, 2, … inside your x window: the chance of each count." : "Drawn across your x window. The total area under it is 1."}
        </span>
      )}
      {!problem && <ShadeFields s={s} onChange={onChange} />}
    </div>
  );
}

// Where shading starts: one spread either side of the center for bell shapes, else 0 to 1.
function defaultShade(s: DistributionSeries) {
  const v = (k: string, d: number) => s.params[k] ?? d;
  if (s.dist === "normal") return { from: v("mu", 0) - v("sigma", 1), to: v("mu", 0) + v("sigma", 1) };
  if (s.dist === "skew-normal") return { from: v("xi", 0) - v("omega", 1.5), to: v("xi", 0) + v("omega", 1.5) };
  if (s.dist === "t") return { from: -1, to: 1 };
  return { from: 0, to: 1 };
}

// Shade an area under the curve and show its probability, e.g. P(−1.96 < X < 1.96) ≈ 0.95.
function ShadeFields({ s, onChange }: { s: DistributionSeries; onChange: (s: DistributionSeries) => void }) {
  const discrete = DISTRIBUTIONS[s.dist].discrete;
  const shade = s.shade;
  const prob = shade ? probabilityBetween(s.dist, s.params, Math.min(shade.from, shade.to), Math.max(shade.from, shade.to)) : null;
  return (
    <div>
      <span className={LABEL}>{discrete ? "Probability of a range" : "Shade an area"}</span>
      <Choice
        options={[
          { value: "off", label: "Off" },
          { value: "on", label: "On" },
        ]}
        value={shade ? "on" : "off"}
        onPick={(v) => onChange({ ...s, shade: v === "on" ? defaultShade(s) : undefined })}
      />
      {shade && (
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <NumberField label="from a" value={shade.from} onChange={(from) => onChange({ ...s, shade: { ...shade, from } })} />
          <NumberField label="to b" value={shade.to} onChange={(to) => onChange({ ...s, shade: { ...shade, to } })} />
          <div className="self-end pb-2 font-mono text-sm text-accent">
            P({discrete ? "a ≤ X ≤ b" : "a < X < b"}) = {prob === null ? "–" : prob.toFixed(4)}
          </div>
        </div>
      )}
      {shade && discrete && <span className="mt-1 block text-xs text-paper/40">Shown as a number; the bars aren&apos;t shaded.</span>}
    </div>
  );
}

// Raw measurements: any mix of commas, spaces, semicolons and new lines.
function parseValues(text: string) {
  const parts = text.split(/[\s,;]+/).filter(Boolean);
  const values = parts.map(Number).filter((n) => Number.isFinite(n));
  return { values: values.slice(0, GRAPH_LIMITS.values), skipped: parts.length - values.length };
}

function HistogramFields({ s, onChange }: { s: HistogramSeries; onChange: (s: HistogramSeries) => void }) {
  const [text, setText] = useState(s.values.join(", "));
  const { skipped } = parseValues(text);
  const lo = s.values.length ? Math.min(...s.values) : null;
  const hi = s.values.length ? Math.max(...s.values) : null;
  return (
    <div className="flex flex-col gap-4">
      <label className="block">
        <span className={LABEL}>Values: your raw measurements, up to {GRAPH_LIMITS.values}</span>
        <textarea
          rows={4}
          className={`${INPUT} font-mono`}
          placeholder="4.1, 5.3, 5.0, 6.2, 4.8, 5.5"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            onChange({ ...s, values: parseValues(e.target.value).values });
          }}
        />
        {skipped > 0 && <span className={ERROR}>{skipped} skipped: not a number</span>}
        {lo !== null && hi !== null && (
          <span className="mt-1 block text-xs text-paper/40">
            {s.values.length} values, from {short(lo)} to {short(hi)}. Set &quot;x from&quot; and &quot;x to&quot; to cover them.
          </span>
        )}
      </label>
      <Slider label="Bars (bins)" value={s.bins} min={1} max={50} step={1} onChange={(bins) => onChange({ ...s, bins })} />
      <div>
        <span className={LABEL}>Bar height</span>
        <Choice
          options={[
            { value: "count", label: "Count" },
            { value: "density", label: "Density" },
          ]}
          value={s.density ? "density" : "count"}
          onPick={(v) => onChange({ ...s, density: v === "density" ? true : undefined })}
        />
        <span className="mt-1 block text-xs text-paper/40">
          {s.density ? "Total bar area = 1, so a distribution curve can sit right on top." : "How many values land in each bar."}
        </span>
      </div>
    </div>
  );
}

// ---------- box plots ----------

type Group = BoxPlotSeries["groups"][number];

// One group: its name and its raw measurements.
function GroupField({ group, onChange, onRemove }: { group: Group; onChange: (g: Group) => void; onRemove: () => void }) {
  const [text, setText] = useState(group.values.join(", "));
  const { skipped } = parseValues(text);
  return (
    <div className="grid gap-2 border border-paper/10 p-3 sm:grid-cols-[10rem_1fr_auto]">
      <input maxLength={40} className={INPUT} placeholder="Group name" value={group.name} onChange={(e) => onChange({ ...group, name: e.target.value })} />
      <div>
        <textarea
          rows={2}
          className={`${INPUT} font-mono`}
          placeholder="12.1, 13.4, 11.8, 14.0"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            onChange({ ...group, values: parseValues(e.target.value).values.slice(0, GRAPH_LIMITS.points) });
          }}
        />
        <span className="mt-1 block text-xs text-paper/40">
          {group.values.length} values{skipped > 0 ? ` · ${skipped} skipped (not numbers)` : ""}
        </span>
      </div>
      <button type="button" className={`${SMALL} self-start`} onClick={onRemove}>
        Remove
      </button>
    </div>
  );
}

function BoxPlotFields({ s, onChange }: { s: BoxPlotSeries; onChange: (s: BoxPlotSeries) => void }) {
  const [version, setVersion] = useState(0); // bumped on Remove, so each group box starts fresh
  const setGroup = (j: number, g: Group) => onChange({ ...s, groups: s.groups.map((old, k) => (k === j ? g : old)) });
  return (
    <div className="flex flex-col gap-3">
      <span className={LABEL}>Groups: one box each, left to right. The x axis is set for you.</span>
      {s.groups.map((g, j) => (
        <GroupField
          key={`${version}-${j}`}
          group={g}
          onChange={(next) => setGroup(j, next)}
          onRemove={() => {
            onChange({ ...s, groups: s.groups.filter((_, k) => k !== j) });
            setVersion((v) => v + 1);
          }}
        />
      ))}
      <button
        type="button"
        className={`${BUTTON} self-start`}
        disabled={s.groups.length >= GRAPH_LIMITS.groups}
        onClick={() => onChange({ ...s, groups: [...s.groups, { name: `Group ${s.groups.length + 1}`, values: [] }] })}
      >
        + Group
      </button>
      <span className="text-xs text-paper/40">
        Box = the middle half of the data (Q1 to Q3) · line = median · whiskers = furthest values within 1.5 × IQR · dots = outliers
      </span>
    </div>
  );
}

// Least-squares line through the data, with its equation and R² (1 = a perfect line).
function TrendChoice({ s, onChange }: { s: DataSeries; onChange: (s: DataSeries) => void }) {
  const fit = s.trend === "linear" ? linearFit(s.points) : null;
  return (
    <div className="mt-3">
      <span className={LABEL}>Trend line</span>
      <Choice
        options={[
          { value: "none", label: "None" },
          { value: "linear", label: "Linear fit" },
        ]}
        value={s.trend ?? "none"}
        onPick={(v) => onChange({ ...s, trend: v === "linear" ? "linear" : undefined })}
      />
      {s.trend === "linear" &&
        (fit ? (
          <span className="mt-2 block font-mono text-xs text-paper/70">
            y = {short(fit.slope)}x {fit.intercept < 0 ? "−" : "+"} {short(Math.abs(fit.intercept))} · R² = {fit.r2.toFixed(3)}
          </span>
        ) : (
          <span className={ERROR}>Needs at least 2 points with different x values</span>
        ))}
    </div>
  );
}

// ---------- the STYLE section of one series ----------

function StyleControls({ s, color, onChange }: { s: Series; color: string; onChange: (s: Series) => void }) {
  const isData = s.kind === "data";
  const curve = s.kind === "distribution" && !DISTRIBUTIONS[s.dist].discrete; // continuous distributions are lines
  const hasLine = s.kind === "function" || curve || s.kind === "boxplot" || (s.kind === "data" && s.style === "line");
  const hasMarkers = (s.kind === "data" && s.style !== "bar") || s.kind === "boxplot"; // box plots: outlier dots
  const eachColor = isData && Array.isArray(s.pointColors);
  const pointWord = s.kind === "data" && s.style === "bar" ? "bar" : "point";

  return (
    <details className="mt-3 border-t border-paper/10 pt-3">
      <summary className="cursor-pointer text-xs uppercase text-accent">Style</summary>
      <div className="mt-4 flex flex-col gap-5">
        <div>
          <span className={LABEL}>Color</span>
          <Swatches value={color} onPick={(c) => onChange({ ...s, color: c })} />
        </div>

        {isData && (
          <div>
            <span className={LABEL}>Colors</span>
            <Choice
              options={[
                { value: "one", label: "One color" },
                { value: "each", label: `Each ${pointWord}` },
              ]}
              value={eachColor ? "each" : "one"}
              onPick={(v) =>
                onChange({
                  ...s,
                  // "each": start every point on a different swatch, then let the author change any of them.
                  pointColors: v === "each" ? s.points.map((_, j) => GRAPH_SWATCHES[j % GRAPH_SWATCHES.length]) : undefined,
                })
              }
            />
            {eachColor && s.kind === "data" && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {s.points.slice(0, MAX_POINT_CHIPS).map(([x, y], j) => {
                  const c = s.pointColors?.[j] ?? color;
                  return (
                    <span key={j} className="relative h-7 w-7 border border-paper/40" style={{ background: c }} title={`(${x}, ${y})`}>
                      <input
                        type="color"
                        value={c}
                        aria-label={`Color of ${pointWord} ${j + 1}`}
                        onChange={(e) => {
                          const next = [...(s.pointColors ?? [])];
                          next[j] = e.target.value;
                          onChange({ ...s, pointColors: next });
                        }}
                        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                      />
                    </span>
                  );
                })}
                {s.points.length > MAX_POINT_CHIPS && <span className="self-center text-xs text-paper/40">+{s.points.length - MAX_POINT_CHIPS} more use the main color</span>}
              </div>
            )}
          </div>
        )}

        {hasLine && (
          <>
            <Slider label="Thickness" value={s.width ?? 2} min={1} max={6} step={0.5} onChange={(n) => onChange({ ...s, width: n })} />
            <div>
              <span className={LABEL}>Line</span>
              <Choice
                options={[
                  { value: "solid", label: "Solid" },
                  { value: "dashed", label: "Dashed" },
                  { value: "dotted", label: "Dotted" },
                ]}
                value={s.dash ?? "solid"}
                onPick={(v) => onChange({ ...s, dash: v })}
              />
            </div>
          </>
        )}

        {(s.kind === "function" || curve) && (
          <div>
            <span className={LABEL}>Fill under the curve</span>
            <Choice
              options={[
                { value: "on", label: "On" },
                { value: "off", label: "Off" },
              ]}
              value={s.fill === false ? "off" : "on"}
              onPick={(v) => onChange({ ...s, fill: v === "on" })}
            />
          </div>
        )}

        {hasMarkers && (
          <>
            <div>
              <span className={LABEL}>Dot shape</span>
              <Choice
                options={[
                  { value: "circle", label: "●" },
                  { value: "square", label: "■" },
                  { value: "triangle", label: "▲" },
                  { value: "none", label: "None" },
                ]}
                value={s.marker ?? "circle"}
                onPick={(v) => onChange({ ...s, marker: v })}
              />
            </div>
            <Slider label="Dot size" value={s.markerSize ?? 6} min={2} max={12} step={1} onChange={(n) => onChange({ ...s, markerSize: n })} />
          </>
        )}
      </div>
    </details>
  );
}

// ---------- one graph ----------

function GraphEditor({
  graph,
  featured,
  color,
  onChange,
  onInsert,
  onFeature,
  onDelete,
  source,
  onUpdateInPaper,
  onRemoveFromPaper,
}: {
  graph: GraphSpec;
  featured: boolean;
  color: string;
  onChange: (g: GraphSpec) => void;
  onInsert: (latex: string) => void;
  onFeature: () => void;
  onDelete: () => void;
  source: string;
  onUpdateInPaper: (latex: string) => void;
  onRemoveFromPaper: () => void;
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [version, setVersion] = useState(0); // bumped on Remove, so each series box starts fresh
  const errors = graph.series.map((s) =>
    s.kind === "function" ? formulaError(s.expr) : s.kind === "distribution" ? distributionProblem(s.dist, s.params) : null,
  );
  const badY = graph.yMin !== undefined && graph.yMax !== undefined && !(graph.yMax > graph.yMin);
  const canInsert = graph.series.length > 0 && errors.every((e) => e === null) && graph.xMax > graph.xMin && !badY;
  // Is this graph in the paper, and does the paper have the current version?
  const placed = findGraphInSource(source, graph.id);
  const latexNow = canInsert ? graphToLatex(graph) : null;
  const upToDate = placed !== null && latexNow !== null && source.slice(placed.start, placed.end) === latexNow;
  const full = graph.series.length >= GRAPH_LIMITS.series;

  const set = (patch: Partial<GraphSpec>) => onChange({ ...graph, ...patch });
  const setSeries = (i: number, s: Series) => set({ series: graph.series.map((old, j) => (j === i ? s : old)) });
  const removeSeries = (i: number) => {
    set({ series: graph.series.filter((_, j) => j !== i) });
    setVersion((v) => v + 1);
  };

  // Return in any box updates the paper (when this graph is in it and has changes).
  // In the data box Return makes a new line, so there it is Cmd+Return (Ctrl+Return on Windows).
  return (
    <div
      className="flex flex-col gap-6"
      onKeyDown={(e) => {
        if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
        const inTextarea = e.target instanceof HTMLTextAreaElement;
        if (!inTextarea && !(e.target instanceof HTMLInputElement)) return;
        if (inTextarea && !(e.metaKey || e.ctrlKey)) return;
        if (placed !== null && latexNow !== null && !upToDate) {
          e.preventDefault();
          onUpdateInPaper(latexNow);
        }
      }}
    >
      <div className="border border-dashed border-paper/25 p-4">
        <GraphView graph={graph} color={color} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block sm:col-span-2">
          <span className={LABEL}>Title (the figure caption)</span>
          <input maxLength={GRAPH_LIMITS.labelLength} className={INPUT} value={graph.title} onChange={(e) => set({ title: e.target.value })} />
        </label>
        <label className="block">
          <span className={LABEL}>x-axis label</span>
          <input maxLength={GRAPH_LIMITS.labelLength} className={INPUT} value={graph.xLabel} onChange={(e) => set({ xLabel: e.target.value })} />
        </label>
        <label className="block">
          <span className={LABEL}>y-axis label</span>
          <input maxLength={GRAPH_LIMITS.labelLength} className={INPUT} value={graph.yLabel} onChange={(e) => set({ yLabel: e.target.value })} />
        </label>
        <NumberField label="x from" value={graph.xMin} onChange={(n) => set({ xMin: n })} />
        <NumberField label="x to" value={graph.xMax} onChange={(n) => set({ xMax: n })} />
        <OptionalNumberField label="y from" value={graph.yMin} onChange={(n) => set({ yMin: n })} />
        <OptionalNumberField label="y to" value={graph.yMax} onChange={(n) => set({ yMax: n })} />
        {badY && <span className={`${ERROR} sm:col-span-2`}>&quot;y to&quot; must be bigger than &quot;y from&quot;</span>}
        <div className="sm:col-span-2">
          <span className={LABEL}>y label direction</span>
          <Choice
            options={[
              { value: "auto", label: "Auto" },
              { value: "upright", label: "Upright" },
              { value: "rotated", label: "Rotated" },
            ]}
            value={graph.yLabelDir ?? "auto"}
            onPick={(v) => set({ yLabelDir: v })}
          />
        </div>
        {!(graph.xMax > graph.xMin) && <span className={`${ERROR} sm:col-span-2`}>&quot;x to&quot; must be bigger than &quot;x from&quot;</span>}
      </div>

      {graph.series.map((s, i) => (
        <div key={`${version}-${i}`} className="border border-paper/15 p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs uppercase text-paper/50">
              <span className="h-2.5 w-2.5" style={{ background: seriesColor(s, i, color) }} aria-hidden="true" />
              {{ function: "Formula", data: "Data", distribution: "Distribution", histogram: "Histogram", boxplot: "Box plot" }[s.kind]} {i + 1}
            </span>
            <button className={SMALL} onClick={() => removeSeries(i)}>
              Remove
            </button>
          </div>

          {s.kind === "boxplot" ? (
            <BoxPlotFields s={s} onChange={(next) => setSeries(i, next)} />
          ) : s.kind === "distribution" ? (
            <DistributionFields s={s} onChange={(next) => setSeries(i, next)} />
          ) : s.kind === "histogram" ? (
            <HistogramFields s={s} onChange={(next) => setSeries(i, next)} />
          ) : s.kind === "function" ? (
            <label className="block">
              <span className={LABEL}>y =</span>
              <input
                className={`${INPUT} font-mono`}
                maxLength={MAX_EXPR_LENGTH}
                placeholder="x^2 - 2sin(x)"
                value={s.expr}
                onChange={(e) => setSeries(i, { ...s, expr: e.target.value })}
              />
              {errors[i] ? (
                <span className={ERROR}>{errors[i]}</span>
              ) : (
                <span className="mt-1 block text-xs text-paper/40">x, + − * / ^, pi, e, sin cos tan sqrt exp ln log abs</span>
              )}
            </label>
          ) : (
            <>
              <div className="mb-3">
                <Choice
                  options={[
                    { value: "line", label: "Line" },
                    { value: "scatter", label: "Scatter" },
                    { value: "bar", label: "Bar" },
                  ]}
                  value={s.style}
                  onPick={(style) => setSeries(i, { ...s, style })}
                />
              </div>
              <DataField points={s.points} errors={s.errors} onChange={(points, errors) => setSeries(i, { ...s, points, errors })} />
              <TrendChoice s={s} onChange={(next) => setSeries(i, next)} />
            </>
          )}

          <label className="mt-3 block">
            <span className={LABEL}>Legend label (optional)</span>
            <input maxLength={GRAPH_LIMITS.labelLength} className={INPUT} value={s.label} onChange={(e) => setSeries(i, { ...s, label: e.target.value })} />
          </label>

          <StyleControls s={s} color={seriesColor(s, i, color)} onChange={(next) => setSeries(i, next)} />
        </div>
      ))}

      <div className="flex flex-wrap gap-2">
        <button className={BUTTON} disabled={full} onClick={() => set({ series: [...graph.series, { kind: "function", expr: "", label: "" }] })}>
          + Formula
        </button>
        <button className={BUTTON} disabled={full} onClick={() => set({ series: [...graph.series, { kind: "data", style: "scatter", points: [], label: "" }] })}>
          + Data
        </button>
        <button
          className={BUTTON}
          disabled={full}
          onClick={() => set({ series: [...graph.series, { kind: "distribution", dist: "normal", params: defaultParams("normal"), label: "" }] })}
        >
          + Distribution
        </button>
        <button className={BUTTON} disabled={full} onClick={() => set({ series: [...graph.series, { kind: "histogram", values: [], bins: 10, label: "" }] })}>
          + Histogram
        </button>
        <button
          className={BUTTON}
          disabled={full}
          onClick={() =>
            set({ series: [...graph.series, { kind: "boxplot", groups: [{ name: "Group 1", values: [] }, { name: "Group 2", values: [] }], label: "" }] })
          }
        >
          + Box plot
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-paper/10 pt-5">
        {placed === null ? (
          <button className={PRIMARY} disabled={!canInsert} onClick={() => onInsert(graphToLatex(graph))}>
            Insert into LaTeX →
          </button>
        ) : upToDate ? (
          <span className="border border-paper/30 px-3 py-2 text-xs uppercase text-paper/70">✓ In paper, up to date</span>
        ) : (
          <button className={PRIMARY} disabled={!canInsert} onClick={() => latexNow && onUpdateInPaper(latexNow)}>
            Update in paper ↻
          </button>
        )}
        {placed !== null && (
          <button className={BUTTON} onClick={onRemoveFromPaper}>
            Remove from paper
          </button>
        )}
        <button className={BUTTON} aria-pressed={featured} onClick={onFeature}>
          {featured ? "★ Featured on Discover" : "☆ Feature on Discover"}
        </button>
        <span className="ml-auto flex gap-4">
          {confirmDelete ? (
            <>
              <button className={SMALL} onClick={onDelete}>
                Delete graph
              </button>
              <button className={SMALL} onClick={() => setConfirmDelete(false)}>
                Keep
              </button>
            </>
          ) : (
            <button className={SMALL} onClick={() => setConfirmDelete(true)}>
              Delete
            </button>
          )}
        </span>
      </div>
      {!canInsert && <p className="text-xs text-paper/40">Fix the errors above to insert this graph.</p>}
      {placed !== null && canInsert && !upToDate && (
        <p className="text-xs text-paper/50">Your paper has an older version: press Return (or Update in paper) to update it. Updating replaces this figure’s code in the paper, including anything you edited there by hand.</p>
      )}
    </div>
  );
}

// ---------- the GRAPHS tab ----------

export default function GraphsPanel({
  graphs,
  color,
  onChange,
  onInsert,
  source,
  onUpdateInPaper,
  onRemoveFromPaper,
}: {
  graphs: DocumentGraphs;
  color: string; // the document's field color
  onChange: (g: DocumentGraphs) => void;
  onInsert: (latex: string) => void;
  source: string; // the paper’s LaTeX, to know which graphs are in it
  onUpdateInPaper: (id: string, latex: string) => void;
  onRemoveFromPaper: (id: string) => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(graphs.list[0]?.id ?? null);
  const selected = graphs.list.find((g) => g.id === selectedId) ?? null;

  const update = (g: GraphSpec) => onChange({ ...graphs, list: graphs.list.map((old) => (old.id === g.id ? g : old)) });
  const add = () => {
    const g = newGraph();
    onChange({ list: [...graphs.list, g], featuredId: graphs.featuredId ?? g.id }); // the first graph is featured automatically
    setSelectedId(g.id);
  };
  const remove = (id: string) => {
    onRemoveFromPaper(id); // deleting a graph also takes it out of the paper
    const list = graphs.list.filter((g) => g.id !== id);
    onChange({ list, featuredId: graphs.featuredId === id ? (list[0]?.id ?? null) : graphs.featuredId });
    setSelectedId(list[0]?.id ?? null);
  };
  const toggleFeatured = (id: string) => onChange({ ...graphs, featuredId: graphs.featuredId === id ? null : id });

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mb-6 flex flex-wrap items-center gap-2">
        {graphs.list.map((g, i) => (
          <button
            key={g.id}
            onClick={() => setSelectedId(g.id)}
            className={`border px-3 py-2 text-xs uppercase transition-colors ${
              g.id === selectedId ? "border-paper text-paper" : "border-paper/20 text-paper/60 hover:text-paper"
            }`}
          >
            {graphs.featuredId === g.id ? "★ " : ""}
            {g.title.trim() || `Graph ${i + 1}`}
          </button>
        ))}
        <button className={BUTTON} disabled={graphs.list.length >= GRAPH_LIMITS.graphs} onClick={add}>
          + New graph
        </button>
      </div>

      {selected ? (
        <GraphEditor
          key={selected.id}
          graph={selected}
          featured={graphs.featuredId === selected.id}
          color={color}
          onChange={update}
          onInsert={onInsert}
          onFeature={() => toggleFeatured(selected.id)}
          onDelete={() => remove(selected.id)}
          source={source}
          onUpdateInPaper={(latex) => onUpdateInPaper(selected.id, latex)}
          onRemoveFromPaper={() => onRemoveFromPaper(selected.id)}
        />
      ) : (
        <p className="max-w-md text-sm leading-7 text-paper/60">
          No graphs yet. Make one, insert it into your paper, and ★ feature it. The featured graph appears next to your paper on Discover.
        </p>
      )}
    </div>
  );
}
