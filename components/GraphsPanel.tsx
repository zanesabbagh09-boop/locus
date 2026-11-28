"use client";

import { useState } from "react";
import GraphView from "@/components/GraphView";
import { parse, MAX_EXPR_LENGTH } from "@/lib/graphs/expr";
import { graphToLatex } from "@/lib/graphs/pgf";
import { GRAPH_LIMITS, type DocumentGraphs, type GraphSpec, type Series } from "@/lib/graphs/types";

const LABEL = "mb-1.5 block text-xs uppercase text-paper/50";
const INPUT = "w-full border border-paper/20 bg-transparent px-3 py-2 text-sm text-paper outline-none focus:border-paper/60";
const BUTTON =
  "border border-accent/50 px-3 py-2 text-xs uppercase text-accent transition-colors hover:bg-accent hover:text-ink disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-accent";
const PRIMARY =
  "border border-accent bg-accent px-3 py-2 text-xs uppercase text-ink transition-colors hover:bg-transparent hover:text-accent disabled:opacity-40 disabled:hover:bg-accent disabled:hover:text-ink";
const SMALL = "text-xs uppercase text-paper/50 underline underline-offset-4 hover:text-paper";
const ERROR = "mt-1 block text-xs text-[#F687B3]";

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

// "x, y" one pair per line → points. Lines that aren't exactly two numbers are skipped (and counted).
function parsePoints(text: string) {
  const points: [number, number][] = [];
  let skipped = 0;
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    const parts = line.split(/[\s,;]+/).filter(Boolean);
    const x = Number(parts[0]);
    const y = Number(parts[1]);
    if (parts.length === 2 && Number.isFinite(x) && Number.isFinite(y)) points.push([x, y]);
    else skipped++;
  }
  return { points: points.slice(0, GRAPH_LIMITS.points), skipped };
}

function DataField({ points, onChange }: { points: [number, number][]; onChange: (p: [number, number][]) => void }) {
  const [text, setText] = useState(points.map(([x, y]) => `${x}, ${y}`).join("\n"));
  const { skipped } = parsePoints(text);
  return (
    <label className="block">
      <span className={LABEL}>Data: one &quot;x, y&quot; per line (up to {GRAPH_LIMITS.points})</span>
      <textarea
        rows={5}
        className={`${INPUT} font-mono`}
        placeholder={"1, 2\n2, 3.5\n3, 5"}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          onChange(parsePoints(e.target.value).points);
        }}
      />
      {skipped > 0 && <span className={ERROR}>{skipped} line(s) skipped: write two numbers, like 2, 3.5</span>}
    </label>
  );
}

function GraphEditor({
  graph,
  featured,
  color,
  onChange,
  onInsert,
  onFeature,
  onDelete,
}: {
  graph: GraphSpec;
  featured: boolean;
  color: string;
  onChange: (g: GraphSpec) => void;
  onInsert: (latex: string) => void;
  onFeature: () => void;
  onDelete: () => void;
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [version, setVersion] = useState(0); // bumped on Remove, so each series box starts fresh
  const errors = graph.series.map((s) => (s.kind === "function" ? formulaError(s.expr) : null));
  const canInsert = graph.series.length > 0 && errors.every((e) => e === null) && graph.xMax > graph.xMin;
  const full = graph.series.length >= GRAPH_LIMITS.series;

  const set = (patch: Partial<GraphSpec>) => onChange({ ...graph, ...patch });
  const setSeries = (i: number, s: Series) => set({ series: graph.series.map((old, j) => (j === i ? s : old)) });
  const removeSeries = (i: number) => {
    set({ series: graph.series.filter((_, j) => j !== i) });
    setVersion((v) => v + 1);
  };

  return (
    <div className="flex flex-col gap-6">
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
        {!(graph.xMax > graph.xMin) && <span className={`${ERROR} sm:col-span-2`}>&quot;x to&quot; must be bigger than &quot;x from&quot;</span>}
      </div>

      {graph.series.map((s, i) => (
        <div key={`${version}-${i}`} className="border border-paper/15 p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs uppercase text-paper/50">{s.kind === "function" ? `Formula ${i + 1}` : `Data ${i + 1}`}</span>
            <button className={SMALL} onClick={() => removeSeries(i)}>
              Remove
            </button>
          </div>

          {s.kind === "function" ? (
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
              <div className="mb-3 flex gap-2">
                {(["line", "scatter", "bar"] as const).map((style) => (
                  <button
                    key={style}
                    aria-pressed={s.style === style}
                    onClick={() => setSeries(i, { ...s, style })}
                    className={`border px-3 py-1.5 text-xs uppercase transition-colors ${
                      s.style === style ? "border-accent bg-accent text-ink" : "border-accent/50 text-accent hover:bg-accent hover:text-ink"
                    }`}
                  >
                    {style}
                  </button>
                ))}
              </div>
              <DataField points={s.points} onChange={(points) => setSeries(i, { ...s, points })} />
            </>
          )}

          <label className="mt-3 block">
            <span className={LABEL}>Legend label (optional)</span>
            <input
              maxLength={GRAPH_LIMITS.labelLength}
              className={INPUT}
              value={s.label}
              onChange={(e) => setSeries(i, { ...s, label: e.target.value })}
            />
          </label>
        </div>
      ))}

      <div className="flex flex-wrap gap-2">
        <button className={BUTTON} disabled={full} onClick={() => set({ series: [...graph.series, { kind: "function", expr: "", label: "" }] })}>
          + Formula
        </button>
        <button
          className={BUTTON}
          disabled={full}
          onClick={() => set({ series: [...graph.series, { kind: "data", style: "scatter", points: [], label: "" }] })}
        >
          + Data
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-paper/10 pt-5">
        <button className={PRIMARY} disabled={!canInsert} onClick={() => onInsert(graphToLatex(graph))}>
          Insert into LaTeX →
        </button>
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
    </div>
  );
}

// The GRAPHS tab: a list of this document's graphs, and the builder for the selected one.
export default function GraphsPanel({
  graphs,
  color,
  onChange,
  onInsert,
}: {
  graphs: DocumentGraphs;
  color: string; // the document's field color
  onChange: (g: DocumentGraphs) => void;
  onInsert: (latex: string) => void;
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
        />
      ) : (
        <p className="max-w-md text-sm leading-7 text-paper/60">
          No graphs yet. Make one, insert it into your paper, and ★ feature it. The featured graph appears next to your paper on Discover.
        </p>
      )}
    </div>
  );
}
