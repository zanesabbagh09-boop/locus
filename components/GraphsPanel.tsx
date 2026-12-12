"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import GraphView from "@/components/GraphView";
import { evaluate, parse, MAX_EXPR_LENGTH } from "@/lib/graphs/expr";
import { graphToLatex } from "@/lib/graphs/pgf";
import { GRAPH_SWATCHES, seriesColor } from "@/lib/graphs/colors";
import { findGraphInSource } from "@/lib/graphs/paper";
import { DISTRIBUTIONS, distributionProblem, histogram, linearFit, probabilityBetween } from "@/lib/graphs/stats";
import { dataXRange, fitRange } from "@/lib/graphs/range";
import { DEFAULT_VIEW, is3D, viewOf } from "@/lib/graphs/three";
import { DEFAULT_MOTION, MOTION_LIMITS } from "@/lib/graphs/motion";
import { isPoints, spins } from "@/lib/graphs/points";
import {
  GRAPH_LIMITS,
  type BoxPlotSeries,
  type Curve3DSeries,
  type SurfaceSeries,
  type DataSeries,
  type DistributionName,
  type DistributionSeries,
  type DocumentGraphs,
  type GraphNote,
  type GraphSpec,
  type HistogramSeries,
  type ParametricSeries,
  type PiecewiseSeries,
  type PolarSeries,
  type Series,
  type VectorFieldSeries,
  axesOf,
} from "@/lib/graphs/types";

// The editor's look: typewriter labels, thin borders that light up gold, one filled button for the main action.
const LABEL = "mb-1.5 block font-mono text-[12px] lowercase text-muted";
const INPUT = "w-full border border-rule bg-transparent px-3 py-2 text-sm text-paper outline-none transition-colors placeholder:text-muted focus:border-accent";
const BUTTON =
  "border border-rule px-3 py-1.5 font-mono text-[12.5px] lowercase text-soft transition-colors hover:border-accent hover:text-accent disabled:opacity-40 disabled:hover:border-rule disabled:hover:text-soft";
const PRIMARY =
  "border border-accent bg-accent px-3 py-1.5 font-mono text-[12.5px] lowercase text-ink transition-colors hover:bg-transparent hover:text-accent disabled:opacity-40 disabled:hover:bg-accent disabled:hover:text-ink";
const SMALL = "font-mono text-[12px] lowercase text-muted underline-offset-4 transition-colors hover:text-paper hover:underline";
const ERROR = "mt-1 block font-mono text-[12px] text-error";
const MAX_POINT_CHIPS = 60; // per-point color chips shown (more points reuse the series color)

const newId = () => "g" + Math.random().toString(36).slice(2, 8);

// Every kind of thing a graph can hold, for the "add" menus and the start screen.
const KINDS: { kind: Series["kind"]; name: string; hint: string; group: "common" | "statistics" | "curves" | "3d" }[] = [
  { kind: "function", name: "y = f(x)", hint: "a formula", group: "common" },
  { kind: "data", name: "data points", hint: "measurements, or a table", group: "common" },
  { kind: "distribution", name: "distribution", hint: "normal, t, binomial, …", group: "statistics" },
  { kind: "histogram", name: "histogram", hint: "how raw values spread out", group: "statistics" },
  { kind: "boxplot", name: "box plot", hint: "compare groups", group: "statistics" },
  { kind: "parametric", name: "parametric", hint: "x(t) and y(t)", group: "curves" },
  { kind: "polar", name: "polar", hint: "r(θ)", group: "curves" },
  { kind: "piecewise", name: "piecewise", hint: "a formula per stretch of x", group: "curves" },
  { kind: "vectorfield", name: "vector field", hint: "arrows F(x, y)", group: "curves" },
  { kind: "surface", name: "surface", hint: "z = f(x, y): drag it around", group: "3d" },
  { kind: "curve3d", name: "space curve", hint: "x(t), y(t), z(t)", group: "3d" },
];
const KIND_COMMAND: Record<Series["kind"], string> = {
  function: "\\formula",
  data: "\\data",
  distribution: "\\distribution",
  histogram: "\\histogram",
  boxplot: "\\boxplot",
  parametric: "\\parametric",
  polar: "\\polar",
  piecewise: "\\piecewise",
  vectorfield: "\\vectorfield",
  surface: "\\surface",
  curve3d: "\\spacecurve",
};

// Nothing typed in yet (just added): not a mistake, just the next thing to do.
function isBlank(s: Series): boolean {
  if (s.kind === "function") return s.expr.trim() === "";
  if (s.kind === "data") return s.points.length === 0;
  if (s.kind === "histogram") return s.values.length === 0;
  if (s.kind === "boxplot") return s.groups.every((g) => g.values.length === 0);
  return false;
}
const lowerFirst = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

// A fresh one of each kind. starter = the first thing on a brand-new graph, so its preview isn't empty.
function blankSeries(kind: Series["kind"], starter = false): Series {
  switch (kind) {
    case "function":
      return { kind: "function", expr: starter ? "x^2" : "", label: "" };
    case "data":
      return { kind: "data", style: "scatter", points: starter ? [[1, 1.2], [2, 1.9], [3, 3.2], [4, 3.8], [5, 5.1]] : [], label: "" };
    case "distribution":
      return { kind: "distribution", dist: "normal", params: defaultParams("normal"), label: "" };
    case "histogram":
      return { kind: "histogram", values: starter ? [4.1, 5.3, 5.0, 6.2, 4.8, 5.5, 5.1, 4.6, 5.9, 5.2, 4.9, 5.4] : [], label: "" };
    case "boxplot":
      return { kind: "boxplot", groups: [{ name: "Group 1", values: [] }, { name: "Group 2", values: [] }], label: "" };
    case "parametric":
      return { kind: "parametric", xExpr: "cos(3t)", yExpr: "sin(2t)", tMin: 0, tMax: 2 * Math.PI, label: "" };
    case "polar":
      return { kind: "polar", expr: "1 + cos(theta)", thetaMin: 0, thetaMax: 2 * Math.PI, label: "" };
    case "piecewise":
      return { kind: "piecewise", pieces: [{ expr: "x^2", from: -5, to: 0 }, { expr: "sqrt(x)", from: 0, to: 5 }], label: "" };
    case "vectorfield":
      return { kind: "vectorfield", fx: "-y", fy: "x", density: 12, label: "" };
    case "surface":
      return { kind: "surface", expr: "sin(x) cos(y)", label: "" };
    case "curve3d":
      return { kind: "curve3d", xExpr: "cos(t)", yExpr: "sin(t)", zExpr: "t/8", tMin: 0, tMax: 6 * Math.PI, label: "" };
  }
}

// A good starting window for each kind (the rest use x from -5 to 5).
const WINDOWS: Partial<Record<Series["kind"], Partial<GraphSpec>>> = {
  data: { xMin: 0, xMax: 6 },
  distribution: { xMin: -4, xMax: 4 },
  histogram: { xMin: 3.5, xMax: 6.5 },
  parametric: { xMin: -1.5, xMax: 1.5, yMin: -1.5, yMax: 1.5 },
  polar: { xMin: -1, xMax: 2.5 },
  surface: { xMin: -3, xMax: 3, yMin: -3, yMax: 3, zLabel: "$z$" },
  curve3d: { xMin: -1.5, xMax: 1.5, yMin: -1.5, yMax: 1.5, zLabel: "$z$" },
};

function newGraph(kind: Series["kind"] = "function"): GraphSpec {
  // New graphs are drawn as points (graphs made before points have no style, and keep their lines).
  return { id: newId(), title: "", xLabel: "$x$", yLabel: "$y$", xMin: -5, xMax: 5, ...WINDOWS[kind], style: "points", series: [blankSeries(kind, true)] };
}

// One button that opens a short menu of every kind, grouped. Closes on a pick, a click outside, or Escape.
// The menu floats above the page, so a narrow or scrolled panel can't cut it off. It opens upward when there's
// no room below, and follows its button if the panel scrolls (closing once the button is out of sight).
type MenuPlace = { dir: "up" | "down"; left: number; width: number; maxHeight: number; top?: number; bottom?: number };

function placeMenu(button: HTMLElement, dir?: MenuPlace["dir"]): MenuPlace {
  const r = button.getBoundingClientRect();
  const width = Math.min(320, window.innerWidth - 16);
  const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
  const below = window.innerHeight - r.bottom - 12;
  const above = r.top - 12;
  const d = dir ?? (below >= 360 || below >= above ? "down" : "up");
  return d === "down"
    ? { dir: d, left, width, top: r.bottom + 4, maxHeight: below }
    : { dir: d, left, width, bottom: window.innerHeight - r.top + 4, maxHeight: above };
}

// Is the button still showing inside the panel it scrolls in?
function inSight(button: HTMLElement) {
  const r = button.getBoundingClientRect();
  const box = button.closest(".overflow-y-auto")?.getBoundingClientRect() ?? { top: 0, bottom: window.innerHeight };
  return r.bottom > box.top && r.top < box.bottom;
}

// only: a graph is flat or 3D, never both, so "add to the plot" offers just the kinds that fit the graph.
function KindMenu({ label, onPick, disabled, only }: { label: string; onPick: (kind: Series["kind"]) => void; disabled?: boolean; only?: "flat" | "3d" }) {
  const [place, setPlace] = useState<MenuPlace | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const open = place !== null;
  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector("button")?.focus({ preventScroll: true }); // the keyboard lands in the menu
    const close = () => setPlace(null);
    const down = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!menuRef.current?.contains(t) && !buttonRef.current?.contains(t)) close();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      close();
      buttonRef.current?.focus();
    };
    const follow = (e: Event) => {
      if (menuRef.current?.contains(e.target as Node)) return; // scrolling the menu itself
      const b = buttonRef.current;
      if (!b || !inSight(b)) return close();
      setPlace((p) => (p ? placeMenu(b, p.dir) : p));
    };
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    window.addEventListener("scroll", follow, true);
    window.addEventListener("resize", follow);
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("keydown", key);
      window.removeEventListener("scroll", follow, true);
      window.removeEventListener("resize", follow);
    };
  }, [open]);
  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setPlace(open || !buttonRef.current ? null : placeMenu(buttonRef.current))}
        className={open ? PRIMARY : BUTTON}
      >
        {label}
      </button>
      {place &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{ left: place.left, width: place.width, top: place.top, bottom: place.bottom, maxHeight: place.maxHeight }}
            className="locus-fade fixed z-50 overflow-y-auto border border-rule bg-ink p-1.5 shadow-[0_12px_40px_rgba(0,0,0,0.4)]"
          >
            {(["common", "statistics", "curves", "3d"] as const).filter((group) => !only || (only === "3d") === (group === "3d")).map((group) => (
              <div key={group} className="py-0.5">
                <p className="px-3 pb-1 pt-1.5 font-mono text-[11.5px] text-muted">% {group}</p>
                {KINDS.filter((k) => k.group === group).map((k) => (
                  <button
                    key={k.kind}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onPick(k.kind);
                      setPlace(null);
                    }}
                    className="flex w-full items-baseline justify-between gap-4 px-3 py-1.5 text-left font-mono text-[12.5px] outline-none transition-colors hover:bg-panel focus-visible:bg-panel"
                  >
                    <span className="shrink-0 text-paper">{k.name}</span>
                    <span className="truncate text-[11.5px] text-muted">{k.hint}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}

// null = the formula is fine; otherwise the reason it isn't.
function formulaError(expr: string, vars: readonly string[] = ["x"], yVars: readonly string[] = []): string | null {
  try {
    parse(expr, vars, yVars);
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : "Invalid formula";
  }
}

// ---------- small controls ----------

// A number box that lets you type "-" or "1." on the way to a number; only real numbers are saved.
function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  const [text, setText] = useState(String(value));
  const [shown, setShown] = useState(value); // the number this box last knew
  if (value !== shown) {
    // changed from outside (say, "fit x"): show it, unless it's the number being typed
    setShown(value);
    if (Number(text) !== value) setText(String(value));
  }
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
function OptionalNumberField({
  label,
  value,
  onChange,
  placeholder = "auto",
}: {
  label: string;
  value: number | undefined;
  onChange: (n: number | undefined) => void;
  placeholder?: string;
}) {
  const [text, setText] = useState(value === undefined ? "" : String(value));
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    setShown(value);
    const typed = text.trim() === "" ? undefined : Number(text);
    if (typed !== value) setText(value === undefined ? "" : String(value));
  }
  return (
    <label className="block">
      <span className={LABEL}>{label}</span>
      <input
        inputMode="decimal"
        placeholder={placeholder}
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

// Pick one: a single segmented strip (calmer than a row of separate boxes). The chosen part fills gold.
function Choice<T extends string>({ options, value, onPick }: { options: { value: T; label: ReactNode }[]; value: T; onPick: (v: T) => void }) {
  return (
    <div className="inline-flex flex-wrap border border-rule">
      {options.map((o, k) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onPick(o.value)}
          className={`min-w-9 px-2.5 py-1 font-mono text-[12px] lowercase transition-colors ${k > 0 ? "border-l border-rule" : ""} ${
            o.value === value ? "bg-accent text-ink" : "text-muted hover:text-paper"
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
        <span className="font-mono text-muted">{value}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-[var(--color-accent)]" />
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
          className={`h-7 w-7 border ${c.toLowerCase() === value.toLowerCase() ? "border-2 border-accent" : "border-rule-strong"}`}
          style={{ background: c }}
        />
      ))}
      <span className="relative ml-2 h-7 w-12 border border-rule-strong" style={{ background: value }} title="Custom color">
        <input type="color" value={value} onChange={(e) => onPick(e.target.value)} aria-label="Custom color" className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
      </span>
      <span className="font-mono text-[11.5px] lowercase text-muted">custom</span>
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
        <span className="mt-1.5 block font-mono text-[11.5px] leading-5 text-muted">error bars: add a 3rd number for ± (2, 3.5, 0.4), or a 3rd and 4th for down and up (2, 3.5, 0.3, 0.6).</span>
      )}
    </label>
  );
}

// ---------- statistics series ----------

const short = (n: number) => String(Number(n.toPrecision(4))); // 2.000137 "2"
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
        <span className="block font-mono text-[11.5px] leading-5 text-muted">
          {info.discrete ? "bars at 0, 1, 2, … inside your x window: the chance of each count." : "drawn across your x window. the total area under it is 1."}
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
      {shade && discrete && <span className="mt-1.5 block font-mono text-[11.5px] leading-5 text-muted">shown as a number; the bars aren&apos;t shaded.</span>}
    </div>
  );
}

// Raw measurements: any mix of commas, spaces, semicolons and new lines.
function parseValues(text: string) {
  const parts = text.split(/[\s,;]+/).filter(Boolean);
  const values = parts.map(Number).filter((n) => Number.isFinite(n));
  return { values: values.slice(0, GRAPH_LIMITS.values), skipped: parts.length - values.length };
}

function HistogramFields({
  s,
  onChange,
  window: [x0, x1],
  onFitX,
}: {
  s: HistogramSeries;
  onChange: (s: HistogramSeries) => void;
  window: [number, number]; // the graph's x window
  onFitX: (lo: number, hi: number) => void;
}) {
  const [text, setText] = useState(s.values.join(", "));
  const { skipped } = parseValues(text);
  const bars = histogram(s.values, s.binWidth, false);
  const badWidth = s.binWidth !== undefined && !(s.binWidth > 0);
  // Offer "fit x" when bars are cut off, or when they'd fill under half of the window.
  const outside = bars !== null && (bars.start < x0 - 1e-9 || bars.end > x1 + 1e-9);
  const roomy = bars !== null && bars.end - bars.start < 0.5 * (x1 - x0);
  const fit = bars && (outside || roomy) ? fitRange(bars.start, bars.end) : null;
  return (
    <div className="flex flex-col gap-4">
      <div>
        <label className="block">
          <span className={LABEL}>values: your raw measurements, up to {GRAPH_LIMITS.values}</span>
          <textarea
            rows={3}
            className={`${INPUT} font-mono`}
            placeholder="2, 3, 3, 4, 4, 4, 5"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              onChange({ ...s, values: parseValues(e.target.value).values });
            }}
          />
        </label>
        {skipped > 0 && <span className={ERROR}>{skipped} skipped: not a number</span>}
        {bars && (
          <p className="mt-1.5 font-mono text-[11.5px] leading-5 text-muted">
            {s.values.length} values in {bars.heights.length} {bars.heights.length === 1 ? "bar" : "bars"}
            {bars.perValue ? ", one per value" : `, each ${short(bars.width)} wide`}.
            {fit && (
              <>
                {" "}
                {outside && <span className="text-accent">some are outside the x window. </span>}
                <button type="button" onClick={() => onFitX(fit[0], fit[1])} className="text-muted underline underline-offset-4 transition-colors hover:text-accent">
                  fit x to them ({short(fit[0])} to {short(fit[1])})
                </button>
              </>
            )}
          </p>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-[9rem_1fr]">
        <OptionalNumberField
          label="bar width"
          value={s.binWidth}
          placeholder={bars && !badWidth && s.binWidth === undefined ? `auto (${short(bars.width)})` : "auto"}
          onChange={(binWidth) => onChange({ ...s, binWidth })}
        />
        <div>
          <span className={LABEL}>bar height</span>
          <Choice
            options={[
              { value: "count", label: "count" },
              { value: "density", label: "density" },
            ]}
            value={s.density ? "density" : "count"}
            onPick={(v) => onChange({ ...s, density: v === "density" ? true : undefined })}
          />
        </div>
      </div>
      {badWidth ? (
        <span className={ERROR}>bar width must be above 0 (leave it blank for auto)</span>
      ) : (
        <span className="-mt-2 block font-mono text-[11.5px] leading-5 text-muted">
          {s.density ? "density: total bar area = 1, so a distribution curve can sit right on top." : "count: how many values land in each bar."} blank width = auto.
        </span>
      )}
    </div>
  );
}

// ---------- curves that aren't y = f(x) ----------

// Multiples of π/4 show as "pi/2", "2pi", …; anything else as a plain number.
function piText(v: number) {
  const k = Math.round(v / (Math.PI / 4));
  if (Math.abs(v - (k * Math.PI) / 4) > 1e-9) return String(Number(v.toFixed(6)));
  if (k === 0) return "0";
  const g = Math.abs(k) % 4 === 0 ? 4 : Math.abs(k) % 2 === 0 ? 2 : 1; // reduce k/4
  const top = k / g;
  const bottom = 4 / g;
  return `${top === 1 ? "" : top === -1 ? "-" : top}pi${bottom === 1 ? "" : `/${bottom}`}`;
}

// A number box that also takes pi: "2pi", "pi/2", "-3pi/4". Read by the same safe parser, no variable allowed.
function ConstField({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  const [text, setText] = useState(piText(value));
  const [bad, setBad] = useState(false);
  return (
    <label className="block">
      <span className={LABEL}>{label}</span>
      <input
        className={`${INPUT} font-mono`}
        maxLength={40}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          try {
            const v = evaluate(parse(e.target.value, []), 0);
            setBad(!Number.isFinite(v));
            if (Number.isFinite(v)) onChange(v);
          } catch {
            setBad(true);
          }
        }}
      />
      {bad && <span className={ERROR}>A number, or use pi: 2pi, pi/2</span>}
    </label>
  );
}

function FormulaInput({ label, value, placeholder, error, onChange }: { label: string; value: string; placeholder: string; error: string | null; onChange: (v: string) => void }) {
  return (
    <label className="block">
      <span className={LABEL}>{label}</span>
      <input className={`${INPUT} font-mono`} maxLength={MAX_EXPR_LENGTH} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
      {error && <span className={ERROR}>{error}</span>}
    </label>
  );
}

function ParametricFields({ s, onChange }: { s: ParametricSeries; onChange: (s: ParametricSeries) => void }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <FormulaInput label="x(t) =" value={s.xExpr} placeholder="cos(3t)" error={formulaError(s.xExpr, ["t"])} onChange={(xExpr) => onChange({ ...s, xExpr })} />
        <FormulaInput label="y(t) =" value={s.yExpr} placeholder="sin(2t)" error={formulaError(s.yExpr, ["t"])} onChange={(yExpr) => onChange({ ...s, yExpr })} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <ConstField label="t from" value={s.tMin} onChange={(tMin) => onChange({ ...s, tMin })} />
        <ConstField label="t to" value={s.tMax} onChange={(tMax) => onChange({ ...s, tMax })} />
      </div>
      {!(s.tMax > s.tMin) && <span className={ERROR}>&quot;t to&quot; must be bigger than &quot;t from&quot;</span>}
      <span className="block font-mono text-[11.5px] leading-5 text-muted">use t as the variable. the x window widens to show the whole curve; y fits on its own.</span>
    </div>
  );
}

function PolarFields({ s, onChange }: { s: PolarSeries; onChange: (s: PolarSeries) => void }) {
  return (
    <div className="flex flex-col gap-3">
      <FormulaInput label="r(θ) =" value={s.expr} placeholder="1 + cos(theta)" error={formulaError(s.expr, ["theta", "t"])} onChange={(expr) => onChange({ ...s, expr })} />
      <div className="grid gap-3 sm:grid-cols-2">
        <ConstField label="θ from" value={s.thetaMin} onChange={(thetaMin) => onChange({ ...s, thetaMin })} />
        <ConstField label="θ to" value={s.thetaMax} onChange={(thetaMax) => onChange({ ...s, thetaMax })} />
      </div>
      {!(s.thetaMax > s.thetaMin) && <span className={ERROR}>&quot;θ to&quot; must be bigger than &quot;θ from&quot;</span>}
      <span className="block font-mono text-[11.5px] leading-5 text-muted">type theta, θ or t. try 1 + cos(theta) (a cardioid) or sin(3theta) (a 3-petal rose).</span>
    </div>
  );
}

function PiecewiseFields({ s, onChange }: { s: PiecewiseSeries; onChange: (s: PiecewiseSeries) => void }) {
  const [version, setVersion] = useState(0); // bumped on Remove, so each row starts fresh
  const setPiece = (j: number, pc: PiecewiseSeries["pieces"][number]) => onChange({ ...s, pieces: s.pieces.map((old, k) => (k === j ? pc : old)) });
  return (
    <div className="flex flex-col gap-3">
      <span className={LABEL}>Pieces: each formula is drawn only from its own &quot;from x&quot; to &quot;to x&quot;</span>
      {s.pieces.map((pc, j) => (
        <div key={`${version}-${j}`} className="grid gap-2 border border-rule p-3 sm:grid-cols-[1fr_6rem_6rem_auto]">
          <FormulaInput label="y =" value={pc.expr} placeholder="x^2" error={formulaError(pc.expr)} onChange={(expr) => setPiece(j, { ...pc, expr })} />
          <ConstField label="from x" value={pc.from} onChange={(from) => setPiece(j, { ...pc, from })} />
          <ConstField label="to x" value={pc.to} onChange={(to) => setPiece(j, { ...pc, to })} />
          <button
            type="button"
            className={`${SMALL} self-center`}
            onClick={() => {
              onChange({ ...s, pieces: s.pieces.filter((_, k) => k !== j) });
              setVersion((v) => v + 1);
            }}
          >
            Remove
          </button>
        </div>
      ))}
      <button
        type="button"
        className={`${BUTTON} self-start`}
        disabled={s.pieces.length >= GRAPH_LIMITS.pieces}
        onClick={() => {
          const start = s.pieces.length ? s.pieces[s.pieces.length - 1].to : 0; // continue where the last piece ended
          onChange({ ...s, pieces: [...s.pieces, { expr: "", from: start, to: start + 1 }] });
        }}
      >
        + Piece
      </button>
    </div>
  );
}

// Arrows on a grid, F = (Fx, Fy).
// (A points graph draws a surface in one color, its field's or the one picked: a cloud, or rows along its mesh.)
function SurfaceFields({ s, points, onChange }: { s: SurfaceSeries; points: boolean; onChange: (s: SurfaceSeries) => void }) {
  return (
    <div className="flex flex-col gap-3">
      <FormulaInput label="z(x, y) =" value={s.expr} placeholder="sin(x) cos(y)" error={formulaError(s.expr, ["x"], ["y"])} onChange={(expr) => onChange({ ...s, expr })} />
      <div>
        <span className={LABEL}>Look</span>
        {points ? (
          <Choice
            options={[
              { value: "cloud", label: "a cloud of points" },
              { value: "wire", label: "points along the mesh" },
            ]}
            value={s.look === "wire" ? "wire" : "cloud"}
            onPick={(look) => onChange({ ...s, look: look === "wire" ? "wire" : undefined })}
          />
        ) : (
          <Choice
            options={[
              { value: "height", label: "colored by height" },
              { value: "solid", label: "one color" },
              { value: "wire", label: "mesh only" },
            ]}
            value={s.look ?? "height"}
            onPick={(look) => onChange({ ...s, look: look === "height" ? undefined : look })}
          />
        )}
      </div>
      <span className="block font-mono text-[11.5px] leading-5 text-muted">x and y are the variables. drag the picture to turn it: the pdf is drawn from the view you leave it at.</span>
    </div>
  );
}

function Curve3DFields({ s, onChange }: { s: Curve3DSeries; onChange: (s: Curve3DSeries) => void }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <FormulaInput label="x(t) =" value={s.xExpr} placeholder="cos(t)" error={formulaError(s.xExpr, ["t"])} onChange={(xExpr) => onChange({ ...s, xExpr })} />
        <FormulaInput label="y(t) =" value={s.yExpr} placeholder="sin(t)" error={formulaError(s.yExpr, ["t"])} onChange={(yExpr) => onChange({ ...s, yExpr })} />
        <FormulaInput label="z(t) =" value={s.zExpr} placeholder="t/8" error={formulaError(s.zExpr, ["t"])} onChange={(zExpr) => onChange({ ...s, zExpr })} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <ConstField label="t from" value={s.tMin} onChange={(tMin) => onChange({ ...s, tMin })} />
        <ConstField label="t to" value={s.tMax} onChange={(tMax) => onChange({ ...s, tMax })} />
      </div>
      {!(s.tMax > s.tMin) && <span className={ERROR}>&quot;t to&quot; must be bigger than &quot;t from&quot;</span>}
      <span className="block font-mono text-[11.5px] leading-5 text-muted">use t as the variable. the curve is drawn inside the x and y window (see \axes); z fits on its own.</span>
    </div>
  );
}

function VectorFieldFields({ s, onChange }: { s: VectorFieldSeries; onChange: (s: VectorFieldSeries) => void }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <FormulaInput label="Fx(x, y) =" value={s.fx} placeholder="-y" error={formulaError(s.fx, ["x"], ["y"])} onChange={(fx) => onChange({ ...s, fx })} />
        <FormulaInput label="Fy(x, y) =" value={s.fy} placeholder="x" error={formulaError(s.fy, ["x"], ["y"])} onChange={(fy) => onChange({ ...s, fy })} />
      </div>
      <Slider label="Arrows per side" value={s.density} min={4} max={25} step={1} onChange={(density) => onChange({ ...s, density })} />
      <div>
        <span className={LABEL}>Arrow length</span>
        <Choice
          options={[
            { value: "scaled", label: "Shows strength" },
            { value: "same", label: "Same length" },
          ]}
          value={s.normalize ? "same" : "scaled"}
          onPick={(v) => onChange({ ...s, normalize: v === "same" ? true : undefined })}
        />
      </div>
      <span className="block font-mono text-[11.5px] leading-5 text-muted">
        use x and y. try -y and x (rotation), x and y (outward), or -x/(x^2+y^2)^1.5 and -y/(x^2+y^2)^1.5 (gravity). blank y window = square, same width as x.
      </span>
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
    <div className="grid gap-2 border border-rule p-3 sm:grid-cols-[10rem_1fr_auto]">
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
        <span className="mt-1.5 block font-mono text-[11.5px] leading-5 text-muted">
          {group.values.length} values{skipped > 0 ? `, ${skipped} skipped (not numbers)` : ""}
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
      <span className="font-mono text-[11.5px] leading-5 text-muted">
        box = the middle half of the data (Q1 to Q3), line = median, whiskers = furthest values within 1.5 × IQR, dots = outliers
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
          <span className="mt-2 block font-mono text-[12px] text-muted">
            y = {short(fit.slope)}x {fit.intercept < 0 ? "−" : "+"} {short(Math.abs(fit.intercept))}, R² = {fit.r2.toFixed(3)}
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
  const hasLine = s.kind === "function" || curve || s.kind === "boxplot" || s.kind === "parametric" || s.kind === "polar" || s.kind === "piecewise" || s.kind === "vectorfield" || s.kind === "curve3d" || (s.kind === "data" && s.style === "line");
  const hasMarkers = (s.kind === "data" && s.style !== "bar") || s.kind === "boxplot"; // box plots: outlier dots
  const eachColor = isData && Array.isArray(s.pointColors);
  const pointWord = s.kind === "data" && s.style === "bar" ? "bar" : "point";

  return (
    <details className="group/style mt-2.5">
      <summary className="flex cursor-pointer list-none items-center gap-2 font-mono text-[12px] text-muted transition-colors hover:text-soft [&::-webkit-details-marker]:hidden">
        <span className="transition-transform group-open/style:rotate-90">▸</span>
        style
      </summary>
      <div className="mt-4 flex flex-col gap-5">
        <div>
          <span className={LABEL}>Color</span>
          <Swatches value={color} onPick={(c) => onChange({ ...s, color: c })} />
        </div>

        {(hasLine || (s.kind === "data" && s.style === "scatter")) && s.kind !== "vectorfield" && s.kind !== "boxplot" && s.kind !== "curve3d" && (
          <div>
            <span className={LABEL}>Spectrum (on screen: runs through the field colors, left to right; the PDF uses the color above)</span>
            <Choice options={[{ value: "off", label: "Off" }, { value: "on", label: "On" }]} value={s.spectrum ? "on" : "off"} onPick={(v) => onChange({ ...s, spectrum: v === "on" ? true : undefined })} />
          </div>
        )}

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
                    <span key={j} className="relative h-7 w-7 border border-rule-strong" style={{ background: c }} title={`(${x}, ${y})`}>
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
                {s.points.length > MAX_POINT_CHIPS && <span className="self-center font-mono text-[11.5px] text-muted">+{s.points.length - MAX_POINT_CHIPS} more use the main color</span>}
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

        {(s.kind === "function" || curve || s.kind === "piecewise") && (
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

// null = this series can be drawn; otherwise what to fix first.
export function seriesError(s: Series): string | null {
  switch (s.kind) {
    case "function": return formulaError(s.expr);
    case "distribution": return distributionProblem(s.dist, s.params);
    case "parametric": return formulaError(s.xExpr, ["t"]) ?? formulaError(s.yExpr, ["t"]) ?? (s.tMax > s.tMin ? null : "The t range is empty");
    case "polar": return formulaError(s.expr, ["theta", "t"]) ?? (s.thetaMax > s.thetaMin ? null : "The θ range is empty");
    case "piecewise": return s.pieces.length === 0 ? "Add a piece" : (s.pieces.map((pc) => formulaError(pc.expr)).find((e) => e !== null) ?? null);
    case "vectorfield": return formulaError(s.fx, ["x"], ["y"]) ?? formulaError(s.fy, ["x"], ["y"]);
    case "surface": return formulaError(s.expr, ["x"], ["y"]);
    case "curve3d": return formulaError(s.xExpr, ["t"]) ?? formulaError(s.yExpr, ["t"]) ?? formulaError(s.zExpr, ["t"]) ?? (s.tMax > s.tMin ? null : "The t range is empty");
    default: return null;
  }
}

// Text on the graph; a note can point at something (a dashed line down to a ring on that point).
function NotesField({ notes, onChange }: { notes: GraphNote[]; onChange: (n: GraphNote[]) => void }) {
  const [version, setVersion] = useState(0); // bumped on Remove, so each row starts fresh
  const setNote = (j: number, n: GraphNote) => onChange(notes.map((old, k) => (k === j ? n : old)));
  return (
    <div className="flex flex-col gap-4">
      {notes.map((n, j) => {
        const to = n.to;
        return (
          <div key={`${version}-${j}`} className="flex flex-col gap-2 border-l-2 border-rule-strong pl-3">
            <div className="grid items-end gap-2 sm:grid-cols-[1fr_5.5rem_5.5rem_auto]">
              <label className="block">
                <span className={LABEL}>text</span>
                <input maxLength={GRAPH_LIMITS.labelLength} className={INPUT} placeholder="the turn" value={n.text} onChange={(e) => setNote(j, { ...n, text: e.target.value })} />
              </label>
              <NumberField label="at x" value={n.x} onChange={(x) => setNote(j, { ...n, x })} />
              <NumberField label="at y" value={n.y} onChange={(y) => setNote(j, { ...n, y })} />
              <button
                type="button"
                aria-label="Remove note"
                title="Remove"
                className="px-1 pb-2 text-muted transition-colors hover:text-error"
                onClick={() => {
                  onChange(notes.filter((_, k) => k !== j));
                  setVersion((v) => v + 1);
                }}
              >
                ✕
              </button>
            </div>
            <div className="grid items-end gap-2 sm:grid-cols-[auto_5.5rem_5.5rem]">
              <Choice
                options={[{ value: "no", label: "just text" }, { value: "yes", label: "point at something" }]}
                value={to ? "yes" : "no"}
                onPick={(v) => setNote(j, { ...n, to: v === "yes" ? [n.x, n.y - 1] : undefined })}
              />
              {to && (
                <>
                  <NumberField label="point x" value={to[0]} onChange={(x) => setNote(j, { ...n, to: [x, to[1]] })} />
                  <NumberField label="point y" value={to[1]} onChange={(y) => setNote(j, { ...n, to: [to[0], y] })} />
                </>
              )}
            </div>
          </div>
        );
      })}
      <button type="button" className={`${BUTTON} self-start`} disabled={notes.length >= GRAPH_LIMITS.notes} onClick={() => onChange([...notes, { x: 0, y: 1, text: "" }])}>
        + note
      </button>
      <span className="font-mono text-[11.5px] text-muted">positions use the graph&apos;s own numbers. $math$ works in the pdf.</span>
    </div>
  );
}

// ---------- one graph ----------

// A folded section: its name and a one-line summary (or what needs fixing, in red); click to open.
function Section({ name, summary, alert, children }: { name: string; summary: ReactNode; alert?: string | null; children: ReactNode }) {
  return (
    <details className="group/section border-t border-rule">
      <summary className="flex cursor-pointer list-none items-baseline gap-3 py-3 font-mono text-[13px] transition-colors hover:text-paper [&::-webkit-details-marker]:hidden">
        <span className="w-3 shrink-0 text-muted transition-transform group-open/section:rotate-90">▸</span>
        <span className="shrink-0 text-paper">{name}</span>
        <span className={`min-w-0 truncate text-[12px] ${alert ? "text-error" : "text-muted"}`}>{alert ?? summary}</span>
      </summary>
      <div className="flex flex-col gap-4 pb-5 pl-6">{children}</div>
    </details>
  );
}

const num = (n: number) => String(Number(n.toPrecision(6)));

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
  const errors = graph.series.map(seriesError);
  const badX = !(graph.xMax > graph.xMin);
  const badY = graph.yMin !== undefined && graph.yMax !== undefined && !(graph.yMax > graph.yMin);
  const badLogX = graph.xLog === true && !(graph.xMin > 0);
  const badLogY = graph.yLog === true && typeof graph.yMin === "number" && graph.yMin <= 0;
  const axisAlert = badX
    ? "\"x to\" must be bigger than \"x from\""
    : badY
      ? "\"y to\" must be bigger than \"y from\""
      : badLogX
        ? "log x needs \"x from\" above 0 (try 0.1 or 1)"
        : badLogY
          ? "log y needs \"y from\" above 0, or blank"
          : null;
  const canInsert = graph.series.length > 0 && errors.every((e) => e === null) && axisAlert === null;
  // What stops "insert" right now: a real mistake first (in red), else the next blank to fill in (quietly).
  const describe = (i: number) => `${KIND_COMMAND[graph.series[i].kind]} ${i + 1}: ${lowerFirst(errors[i] ?? "")}`;
  const realIndex = errors.findIndex((e, i) => e !== null && !isBlank(graph.series[i]));
  const blankIndex = errors.findIndex((e) => e !== null);
  const problem: { text: string; blank: boolean } | null =
    graph.series.length === 0
      ? { text: "add something to plot", blank: true }
      : realIndex >= 0
        ? { text: describe(realIndex), blank: false }
        : axisAlert
          ? { text: axisAlert, blank: false }
          : blankIndex >= 0
            ? { text: describe(blankIndex), blank: true }
            : null;
  // Is this graph in the paper, and does the paper have the current version?
  const placed = findGraphInSource(source, graph.id);
  const latexNow = canInsert ? graphToLatex(graph) : null;
  const upToDate = placed !== null && latexNow !== null && source.slice(placed.start, placed.end) === latexNow;
  const full = graph.series.length >= GRAPH_LIMITS.series;
  const notes = graph.notes ?? [];
  // A tidy x window around the author's own numbers (data, histograms, parametric and polar curves).
  const dataX = dataXRange(graph);
  const fitX = dataX ? fitRange(dataX[0], dataX[1], graph.xLog === true) : null;
  const canFitX = fitX !== null && (fitX[0] !== graph.xMin || fitX[1] !== graph.xMax);

  const set = (patch: Partial<GraphSpec>) => onChange({ ...graph, ...patch });
  const threeD = is3D(graph);
  // After an edit to the author's own numbers (data, histogram values, a parametric or polar curve): if some now fall
  // outside the x window, widen it to show them, so typed values never vanish off the edge. A graph of only such
  // things fits them exactly; one that also has formulas keeps its window and grows to take the data in.
  const withDataInView = (next: GraphSpec): GraphSpec => {
    const r = dataXRange(next);
    if (!r || next.xLog || (r[0] >= next.xMin - 1e-9 && r[1] <= next.xMax + 1e-9)) return next;
    const onlyData = next.series.every((x) => x.kind === "data" || x.kind === "histogram" || x.kind === "parametric" || x.kind === "polar");
    const [xMin, xMax] = fitRange(onlyData ? r[0] : Math.min(r[0], next.xMin), onlyData ? r[1] : Math.max(r[1], next.xMax));
    return { ...next, xMin, xMax };
  };
  const setSeries = (i: number, s: Series) => onChange(withDataInView({ ...graph, series: graph.series.map((old, j) => (j === i ? s : old)) }));
  const removeSeries = (i: number) => {
    set({ series: graph.series.filter((_, j) => j !== i) });
    setVersion((v) => v + 1);
  };
  const axisSummary = `${axesOf(graph) === "minimal" ? "minimal, " : axesOf(graph) === "off" ? "hidden, " : ""}x ${num(graph.xMin)} to ${num(graph.xMax)}, y ${graph.yMin === undefined ? "auto" : num(graph.yMin)} to ${graph.yMax === undefined ? "auto" : num(graph.yMax)}${
    graph.xLog || graph.yLog ? `, log ${[graph.xLog && "x", graph.yLog && "y"].filter(Boolean).join(" + ")}` : ""
  }, labels ${graph.xLabel || "–"}, ${graph.yLabel || "–"}`;

  // Return in any box updates the paper (when this graph is in it and has changes).
  // In the data box Return makes a new line, so there it is Cmd+Return (Ctrl+Return on Windows).
  return (
    <div
      className="flex flex-col"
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
      {/* The graph as it will look, with its caption typed right under it, like a figure. */}
      <figure className="border border-rule bg-ink px-4 pb-3 pt-4">
        <GraphView graph={graph} color={color} onView={(view) => set({ view })} />
        <figcaption className="mt-3 flex items-baseline gap-3 border-t border-rule pt-3">
          <span className="shrink-0 font-mono text-[12px] text-muted">\caption</span>
          <input
            maxLength={GRAPH_LIMITS.labelLength}
            value={graph.title}
            onChange={(e) => set({ title: e.target.value })}
            placeholder="what this graph shows (its caption in your paper)"
            className="min-w-0 flex-1 bg-transparent text-[15px] text-paper outline-none placeholder:text-muted"
          />
        </figcaption>
      </figure>

      {/* What's on it: each thing with a bar in its color. */}
      <div className="mt-6 flex flex-col gap-5">
        {graph.series.map((s, i) => {
          const c = seriesColor(s, i, color);
          return (
            <div key={`${version}-${i}`} className="border-l-2 pl-4" style={{ borderColor: c }}>
              <div className="mb-2.5 flex items-center gap-3 font-mono text-[12.5px]">
                <span className="shrink-0 text-soft">{KIND_COMMAND[s.kind]}</span>
                <input
                  aria-label="Name"
                  maxLength={GRAPH_LIMITS.labelLength}
                  value={s.label}
                  onChange={(e) => setSeries(i, { ...s, label: e.target.value })}
                  placeholder="name it (shows at the end of its line)"
                  className="min-w-0 flex-1 border-b border-transparent bg-transparent py-0.5 text-paper outline-none transition-colors placeholder:text-muted focus:border-rule"
                />
                <button type="button" aria-label="Remove" title="Remove" className="shrink-0 px-1 text-muted transition-colors hover:text-error" onClick={() => removeSeries(i)}>
                  ✕
                </button>
              </div>

              {s.kind === "surface" ? (
                <SurfaceFields s={s} points={isPoints(graph)} onChange={(next) => setSeries(i, next)} />
              ) : s.kind === "curve3d" ? (
                <Curve3DFields s={s} onChange={(next) => setSeries(i, next)} />
              ) : s.kind === "vectorfield" ? (
                <VectorFieldFields s={s} onChange={(next) => setSeries(i, next)} />
              ) : s.kind === "parametric" ? (
                <ParametricFields s={s} onChange={(next) => setSeries(i, next)} />
              ) : s.kind === "polar" ? (
                <PolarFields s={s} onChange={(next) => setSeries(i, next)} />
              ) : s.kind === "piecewise" ? (
                <PiecewiseFields s={s} onChange={(next) => setSeries(i, next)} />
              ) : s.kind === "boxplot" ? (
                <BoxPlotFields s={s} onChange={(next) => setSeries(i, next)} />
              ) : s.kind === "distribution" ? (
                <DistributionFields s={s} onChange={(next) => setSeries(i, next)} />
              ) : s.kind === "histogram" ? (
                <HistogramFields s={s} onChange={(next) => setSeries(i, next)} window={[graph.xMin, graph.xMax]} onFitX={(xMin, xMax) => set({ xMin, xMax })} />
              ) : s.kind === "function" ? (
                <div>
                  <label className="flex items-center gap-2 border border-rule px-3 transition-colors focus-within:border-accent">
                    <span className="shrink-0 font-mono text-[13px] text-hue-blue">y =</span>
                    <input
                      className="w-full bg-transparent py-2 font-mono text-[14px] text-paper outline-none placeholder:text-muted"
                      maxLength={MAX_EXPR_LENGTH}
                      placeholder="x^2 - 2sin(x)"
                      value={s.expr}
                      onChange={(e) => setSeries(i, { ...s, expr: e.target.value })}
                    />
                  </label>
                  {errors[i] && !isBlank(s) ? (
                    <span className={ERROR}>{errors[i]}</span>
                  ) : (
                    <span className="mt-1.5 block font-mono text-[11.5px] text-muted">x, + − * / ^, pi e, sin cos tan sqrt exp ln log abs</span>
                  )}
                </div>
              ) : (
                <>
                  <div className="mb-3">
                    <Choice
                      options={[
                        { value: "line", label: "line" },
                        { value: "scatter", label: "dots" },
                        { value: "bar", label: "bars" },
                      ]}
                      value={s.style}
                      onPick={(style) => setSeries(i, { ...s, style })}
                    />
                  </div>
                  <DataField points={s.points} errors={s.errors} onChange={(points, errors) => setSeries(i, { ...s, points, errors })} />
                  <TrendChoice s={s} onChange={(next) => setSeries(i, next)} />
                </>
              )}

              <StyleControls s={s} color={c} onChange={(next) => setSeries(i, next)} />
            </div>
          );
        })}
        <div>
          <KindMenu label="+ add to the plot" disabled={full} only={graph.series.length === 0 ? undefined : is3D(graph) ? "3d" : "flat"} onPick={(kind) => set({ series: [...graph.series, blankSeries(kind)] })} />
          {full && <span className="ml-3 font-mono text-[12px] text-muted">{GRAPH_LIMITS.series} is the most one graph can hold</span>}
        </div>
      </div>

      {/* Everything else, folded away until you need it. */}
      <div className="mt-8">
        <Section name="\axes" summary={axisSummary} alert={axisAlert}>
          <div>
            <span className={LABEL}>show (minimal: just the lines through the origin; off: only what&apos;s plotted, at the same size)</span>
            <Choice
              options={[{ value: "full", label: "full" }, { value: "minimal", label: "minimal" }, { value: "off", label: "off" }]}
              value={axesOf(graph)}
              onPick={(v) => set({ axes: v === "minimal" || v === "off" ? v : "full" })}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className={LABEL}>x label</span>
              <input maxLength={GRAPH_LIMITS.labelLength} className={INPUT} value={graph.xLabel} onChange={(e) => set({ xLabel: e.target.value })} />
            </label>
            <label className="block">
              <span className={LABEL}>y label</span>
              <input maxLength={GRAPH_LIMITS.labelLength} className={INPUT} value={graph.yLabel} onChange={(e) => set({ yLabel: e.target.value })} />
            </label>
            <NumberField label="x from" value={graph.xMin} onChange={(n) => set({ xMin: n })} />
            <NumberField label="x to" value={graph.xMax} onChange={(n) => set({ xMax: n })} />
            <OptionalNumberField label="y from" value={graph.yMin} onChange={(n) => set({ yMin: n })} />
            <OptionalNumberField label="y to" value={graph.yMax} onChange={(n) => set({ yMax: n })} />
            {threeD && (
              <>
                <label className="block">
                  <span className={LABEL}>z label</span>
                  <input maxLength={GRAPH_LIMITS.labelLength} className={INPUT} value={graph.zLabel ?? ""} onChange={(e) => set({ zLabel: e.target.value })} />
                </label>
                <div className="flex items-end gap-3 font-mono text-[12px] text-muted">
                  <span className="pb-2">
                    view {viewOf(graph).az}°, {viewOf(graph).el}°
                  </span>
                  <button type="button" className={`${SMALL} pb-2`} onClick={() => set({ view: DEFAULT_VIEW })}>
                    reset the view
                  </button>
                </div>
                <OptionalNumberField label="z from" value={graph.zMin} onChange={(n) => set({ zMin: n })} />
                <OptionalNumberField label="z to" value={graph.zMax} onChange={(n) => set({ zMax: n })} />
              </>
            )}
          </div>
          {threeD && <span className="block font-mono text-[11.5px] leading-5 text-muted">3d: leave y blank to use the same range as x, and z blank to fit. log scales, notes and the settings below are for flat graphs.</span>}
          <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
            <div>
              <span className={LABEL}>log scale (growth, decay, power laws)</span>
              <div className="flex gap-2">
                <Choice options={[{ value: "lin", label: "x linear" }, { value: "log", label: "x log" }]} value={graph.xLog ? "log" : "lin"} onPick={(v) => set({ xLog: v === "log" ? true : undefined })} />
                <Choice options={[{ value: "lin", label: "y linear" }, { value: "log", label: "y log" }]} value={graph.yLog ? "log" : "lin"} onPick={(v) => set({ yLog: v === "log" ? true : undefined })} />
              </div>
            </div>
            <div>
              <span className={LABEL}>y label direction</span>
              <Choice
                options={[
                  { value: "auto", label: "auto" },
                  { value: "upright", label: "upright" },
                  { value: "rotated", label: "rotated" },
                ]}
                value={graph.yLabelDir ?? "auto"}
                onPick={(v) => set({ yLabelDir: v })}
              />
            </div>
          </div>
          <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
            <div>
              <span className={LABEL}>x : y units</span>
              <Choice
                options={[
                  { value: "auto", label: "auto" },
                  { value: "equal", label: "1 : 1" },
                  { value: "free", label: "stretch" },
                ]}
                value={graph.scale ?? "auto"}
                onPick={(v) => set({ scale: v === "auto" ? undefined : v })}
              />
            </div>
            {canFitX && fitX && (
              <button type="button" className={BUTTON} onClick={() => set({ xMin: fitX[0], xMax: fitX[1] })}>
                fit x to the data ({fitX[0]} to {fitX[1]})
              </button>
            )}
          </div>
          {axisAlert && <span className={ERROR}>{axisAlert}</span>}
          <span className="font-mono text-[11.5px] leading-5 text-muted">
            labels take $math$, like $t$ (s). blank &quot;y&quot; ends fit the data. 1 : 1 keeps circles round; auto uses it for polar, parametric and vector fields.
          </span>
        </Section>
        <Section name="\notes" summary={notes.length ? `${notes.length} on the graph` : "text and arrows on the graph"}>
          <NotesField notes={notes} onChange={(next) => set({ notes: next.length ? next : undefined })} />
        </Section>
        <Section name="\motion" summary={[graph.motion ? `a goes from ${graph.motion.from} to ${graph.motion.to} in ${graph.motion.seconds}s` : "", threeD && spins(graph) ? "spinning" : ""].filter(Boolean).join(", ") || "still"}>
          <div>
            <span className={LABEL}>make it move (write the letter a in any formula: sin(x - a), a*x^2, sin(x + a)*cos(y))</span>
            <Choice options={[{ value: "off", label: "still" }, { value: "on", label: "moving" }]} value={graph.motion ? "on" : "off"} onPick={(v) => set({ motion: v === "on" ? (graph.motion ?? DEFAULT_MOTION) : undefined })} />
          </div>
          {graph.motion && (
            <div className="grid grid-cols-3 gap-3">
              <NumberField label="a from" value={graph.motion.from} onChange={(n) => graph.motion && set({ motion: { ...graph.motion, from: n } })} />
              <NumberField label="a to" value={graph.motion.to} onChange={(n) => graph.motion && set({ motion: { ...graph.motion, to: n } })} />
              <NumberField label="seconds" value={graph.motion.seconds} onChange={(n) => graph.motion && set({ motion: { ...graph.motion, seconds: Math.min(MOTION_LIMITS.seconds[1], Math.max(MOTION_LIMITS.seconds[0], n)) } })} />
            </div>
          )}
          {threeD && (
            <div>
              <span className={LABEL}>turn by itself (until someone takes hold of it)</span>
              <Choice
                options={[{ value: "off", label: "off" }, { value: "on", label: "spinning" }]}
                value={spins(graph) ? "on" : "off"}
                onPick={(v) => set({ spin: isPoints(graph) ? (v === "on" ? undefined : false) : v === "on" ? true : undefined })} // (points graphs spin unless told not to)
              />
            </div>
          )}
          <span className="font-mono text-[11.5px] text-muted">a sweeps there and back, for as long as you watch. the pdf can&apos;t move: it&apos;s drawn where the sweep ends.</span>
        </Section>
        <Section
          name="\look"
          summary={[
            isPoints(graph) ? "points" : "lines",
            isPoints(graph) && graph.image ? "a picture in the pdf" : "",
            graph.look === "blueprint" ? "blueprint" : "",
            !isPoints(graph) && graph.glow ? "glowing (on screen only)" : "",
          ]
            .filter(Boolean)
            .join(", ")}
        >
          <div>
            <span className={LABEL}>drawn as (points: thousands of small points, like the locus map; lines: solid lines)</span>
            <Choice
              options={[{ value: "points", label: "points" }, { value: "lines", label: "lines" }]}
              value={isPoints(graph) ? "points" : "lines"}
              onPick={(v) => set({ style: v === "points" ? "points" : "lines", ...(v === "lines" ? { image: undefined } : {}) })}
            />
          </div>
          {isPoints(graph) && (
            <div>
              <span className={LABEL}>in the pdf (a picture compiles at once, but blurs when zoomed in: for very heavy graphs)</span>
              <Choice options={[{ value: "pgf", label: "pgfplots figure" }, { value: "image", label: "picture, 300 dpi" }]} value={graph.image ? "image" : "pgf"} onPick={(v) => set({ image: v === "image" ? true : undefined })} />
            </div>
          )}
          <div>
            <span className={LABEL}>style (blueprint: chalk on blue, on screen and in the pdf)</span>
            <Choice options={[{ value: "plain", label: "plain" }, { value: "blueprint", label: "blueprint" }]} value={graph.look === "blueprint" ? "blueprint" : "plain"} onPick={(v) => set({ look: v === "blueprint" ? "blueprint" : undefined })} />
          </div>
          {!isPoints(graph) && (
            <div>
              <span className={LABEL}>glow (on screen only: the pdf stays crisp)</span>
              <Choice options={[{ value: "off", label: "off" }, { value: "on", label: "on" }]} value={graph.glow ? "on" : "off"} onPick={(v) => set({ glow: v === "on" ? true : undefined })} />
            </div>
          )}
          <span className="font-mono text-[11.5px] text-muted">
            {isPoints(graph) ? "each series' color is under its own \"style\". in the pdf, points left on the default color take the ink set in \\design." : "each line's color, thickness and dots are under its own \"style\"."}
          </span>
        </Section>
      </div>

      {/* One clear next step, always in reach at the bottom. */}
      <div className="sticky bottom-0 z-10 -mx-6 mt-6 flex flex-wrap items-center gap-2 border-t border-rule bg-panel px-6 py-3">
        {placed === null ? (
          <button className={PRIMARY} disabled={!canInsert} onClick={() => onInsert(graphToLatex(graph))}>
            insert into paper
          </button>
        ) : upToDate ? (
          <span className="flex items-center gap-2 px-1 font-mono text-[12.5px] text-soft">
            <span className="h-1.5 w-1.5 rounded-full bg-hue-green" />
            in your paper
          </span>
        ) : (
          <button
            className={PRIMARY}
            disabled={!canInsert}
            onClick={() => latexNow && onUpdateInPaper(latexNow)}
            title="Replaces this figure's code in your paper, including any edits made there by hand"
          >
            update in paper ↻
          </button>
        )}
        <button
          className={BUTTON}
          aria-pressed={featured}
          onClick={onFeature}
          title={featured ? "Shows on your paper's card on Discover. Click to take it off." : "Show this graph on your paper's card on Discover"}
        >
          {featured ? "★ on discover" : "☆ show on discover"}
        </button>
        <span className="ml-auto flex items-center gap-4">
          {placed !== null && (
            <button className={SMALL} onClick={onRemoveFromPaper}>
              take out of paper
            </button>
          )}
          {confirmDelete ? (
            <>
              <button className={`${SMALL} !text-error`} onClick={onDelete}>
                delete for good
              </button>
              <button className={SMALL} onClick={() => setConfirmDelete(false)}>
                keep
              </button>
            </>
          ) : (
            <button className={SMALL} onClick={() => setConfirmDelete(true)}>
              delete
            </button>
          )}
        </span>
        {!canInsert && problem && (
          <p className={`basis-full font-mono text-[12px] ${problem.blank ? "text-muted" : "text-error"}`}>
            {problem.blank ? "next: " : "fix first: "}
            {problem.text}
          </p>
        )}
        {placed !== null && canInsert && !upToDate && (
          <p className="basis-full font-mono text-[12px] text-muted">your paper has an older version, ↵ in any box updates it</p>
        )}
      </div>
    </div>
  );
}

// Little pictures for the start screen: what each kind of graph looks like.
const PICTURES: Partial<Record<Series["kind"], ReactNode>> = {
  function: <path d="M2 22C10 22 14 2 22 2S34 22 46 4" fill="none" stroke="currentColor" strokeWidth="1.6" />,
  data: (
    <g fill="currentColor">
      {[[5, 19], [11, 16], [16, 17], [22, 11], [28, 12], [34, 7], [41, 4]].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="1.8" />
      ))}
    </g>
  ),
  distribution: <path d="M2 22C14 22 16 2 24 2S34 22 46 22" fill="none" stroke="currentColor" strokeWidth="1.6" />,
  histogram: (
    <g fill="currentColor" fillOpacity="0.35" stroke="currentColor">
      {[[4, 16], [11, 10], [18, 4], [25, 7], [32, 13], [39, 18]].map(([x, y]) => (
        <rect key={x} x={x} y={y} width="6" height={22 - y} />
      ))}
    </g>
  ),
};

// Nothing yet: pick what you're plotting, and the graph starts with it.
function StartScreen({ onPick }: { onPick: (kind: Series["kind"]) => void }) {
  const main: Series["kind"][] = ["function", "data", "distribution", "histogram"];
  return (
    <div className="max-w-[620px] py-4">
      <h3 className="text-[26px] leading-tight text-paper">what are you plotting?</h3>
      <p className="mt-2 text-[14px] leading-6 text-soft">Pick one to start. You can put more on the same graph after, insert it into your paper, and ★ feature it on Discover.</p>
      <div className="mt-6 grid gap-2 sm:grid-cols-2">
        {main.map((kind) => {
          const k = KINDS.find((x) => x.kind === kind)!;
          return (
            <button key={kind} type="button" onClick={() => onPick(kind)} className="group flex items-center gap-4 border border-rule p-4 text-left transition-colors hover:border-accent">
              <svg width="48" height="24" viewBox="0 0 48 24" aria-hidden="true" className="shrink-0 text-muted transition-colors group-hover:text-accent">
                {PICTURES[kind]}
              </svg>
              <span>
                <span className="block font-mono text-[14px] text-paper">{k.name}</span>
                <span className="mt-0.5 block text-[12.5px] text-muted">{k.hint}</span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[12px] text-muted">
        <span>more:</span>
        {KINDS.filter((k) => !main.includes(k.kind)).map((k) => (
          <button key={k.kind} type="button" onClick={() => onPick(k.kind)} className="text-muted underline-offset-4 transition-colors hover:text-accent hover:underline">
            {k.name}
          </button>
        ))}
      </p>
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
  const add = (kind: Series["kind"]) => {
    const g = newGraph(kind);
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
    <div className="h-full overflow-y-auto px-6 pt-5">
      {graphs.list.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-1.5">
          {graphs.list.map((g, i) => {
            const on = g.id === selectedId;
            const inPaper = findGraphInSource(source, g.id) !== null;
            return (
              <button
                key={g.id}
                onClick={() => setSelectedId(g.id)}
                className={`flex items-center gap-2 border px-2.5 py-1 font-mono text-[12.5px] lowercase transition-colors ${on ? "border-accent text-paper" : "border-rule text-muted hover:text-paper"}`}
              >
                {inPaper && <span className="h-1.5 w-1.5 rounded-full bg-hue-green" title="In your paper" />}
                {graphs.featuredId === g.id && <span className="text-accent">★</span>}
                {g.title.trim() || `graph ${i + 1}`}
              </button>
            );
          })}
          <KindMenu label="+ new graph" disabled={graphs.list.length >= GRAPH_LIMITS.graphs} onPick={add} />
        </div>
      )}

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
        <StartScreen onPick={add} />
      )}
      {!selected && <div className="h-6" />}
    </div>
  );
}
