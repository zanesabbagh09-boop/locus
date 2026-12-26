"use client";

import { useMemo, useRef } from "react";
import CleanGraph from "@/components/CleanGraph";
import { chip } from "@/components/panelUi";
import { Demo, usePlayer, type Beat } from "@/components/about/Player";
import { CLEAN_COLORS } from "@/lib/graphs/clean";
import type { FunctionSeries, GraphSpec } from "@/lib/graphs/types";

// The about page's third demo: the \graphs tab. One figure is made from nothing: a curve, a second one, a log axis, a
// caption. It's drawn by the drawing the editor's own preview uses, on the page it would be printed on.

const curve = (i: number, expr: string, label: string): FunctionSeries => ({ kind: "function", expr, label, color: CLEAN_COLORS[i] });
const ONE = curve(0, "1.5^x", "exponential");
const TWO = curve(1, "1 + x^2", "square");
const CAPTION = "An exponential passes every power in the end.";
const base: GraphSpec = { id: "passes", style: "clean", title: "", xLabel: "$x$", yLabel: "$y$", xMin: 0, xMax: 15, series: [] };

type Row = "one" | "two" | "log" | "caption";
type Scene = { row: Row; types: string; title: string; log: string; spec: GraphSpec };
const SCENES: Scene[] = [
  { row: "one", types: ONE.expr, title: "a formula", log: "the axes fit themselves to it", spec: { ...base, series: [ONE] } },
  { row: "two", types: TWO.expr, title: "a second one", log: "the names go under the plot", spec: { ...base, series: [ONE, TWO] } },
  { row: "log", types: "", title: "a log axis", log: "on a log axis the exponential is a straight line", spec: { ...base, series: [ONE, TWO], yLog: true } },
  { row: "caption", types: CAPTION, title: "a caption", log: "\\insert puts it in the paper, as pgfplots", spec: { ...base, series: [ONE, TWO], yLog: true, title: CAPTION } },
];

const START_TYPING = 450;
const PER_CHAR = 60;
const typedAt = (s: Scene) => START_TYPING + s.types.length * PER_CHAR + 200; // ms into the beat: it's all there
const BEATS: Beat[] = SCENES.map((s) => ({
  title: s.title,
  ms: typedAt(s) + 3400,
  log: [
    [START_TYPING, s.types ? `typing: ${s.types}` : "log, on the y axis"],
    [typedAt(s), s.log],
  ],
}));

export default function GraphDemo() {
  const root = useRef<HTMLElement>(null);
  const p = usePlayer(BEATS, root);
  const scene = SCENES[p.beat];
  const done = p.settled || p.local >= typedAt(scene);
  const typed = p.settled ? Infinity : Math.max(0, Math.floor((p.local - START_TYPING) / PER_CHAR));
  const spec = done ? scene.spec : p.beat ? SCENES[p.beat - 1].spec : base;
  // The clock re-renders this demo every frame; the graph is only drawn again when it changes.
  const graph = useMemo(() => <CleanGraph graph={spec} figure={1} line={400} />, [spec]);

  // What a box says now: nothing before its turn, what's typed so far in it, all of it after.
  const says = (row: Row, whole: string) => {
    const turn = SCENES.findIndex((s) => s.row === row);
    return p.beat > turn ? whole : p.beat === turn ? whole.slice(0, typed) : "";
  };
  const caret = (row: Row) => row === scene.row && !p.settled && typed < scene.types.length && <span className="ml-px inline-block h-[1.1em] w-[2px] bg-accent align-middle" />;
  const box = (row: Row) => `border px-3 py-2 ${row === scene.row && !done ? "border-accent" : "border-rule"}`;
  const logOn = p.beat > 2 || (p.beat === 2 && done);

  return (
    <Demo p={p} name="graphs" rootRef={root} summary="The graphs tab: the formula 1.5^x is typed and drawn, then 1 + x^2 beside it with both names under the plot, then the y axis is made logarithmic, and a caption is written.">
      <div className="grid md:grid-cols-[17rem_minmax(0,1fr)]">
        <div className="flex flex-col gap-5 border-b border-rule p-4 font-mono text-[13px] text-paper md:border-b-0 md:border-r" aria-hidden="true">
          <div className="flex flex-col gap-2">
            {([["one", ONE], ["two", TWO]] as const).map(([row, c]) => (
              <div key={row} className="flex items-center gap-3">
                <span className={`${box(row)} min-w-0 flex-1`}>
                  <span className="text-muted">y = </span>
                  {says(row, c.expr)}
                  {caret(row)}
                </span>
                <span className="h-4 w-4 shrink-0" style={{ background: c.color }} />
              </div>
            ))}
          </div>
          <div className="flex flex-col gap-2">
            {(["x", "y"] as const).map((a) => (
              <div key={a} className="flex items-center gap-2">
                <span className="w-4 text-soft">{a}</span>
                <span className={`w-14 border border-rule px-2 py-1.5 ${a === "y" ? "text-muted" : ""}`}>{a === "x" ? "0" : "auto"}</span>
                <span className="text-[12px] text-muted">to</span>
                <span className={`w-14 border border-rule px-2 py-1.5 ${a === "y" ? "text-muted" : ""}`}>{a === "x" ? "15" : "auto"}</span>
                <span className={`${chip(a === "y" && logOn)} py-1.5!`}>log</span>
              </div>
            ))}
          </div>
          <div>
            <span className="mb-1.5 block text-[12px] text-muted">caption</span>
            <div className={`${box("caption")} min-h-16 leading-5`}>
              {says("caption", CAPTION)}
              {caret("caption")}
            </div>
          </div>
        </div>
        <div className="locus-desk-dots flex min-h-[22rem] items-center justify-center p-3 sm:p-6">
          <div className="w-full max-w-[560px] bg-white px-[5%] py-6 text-black sm:min-h-[21rem]">{graph}</div>
        </div>
      </div>
    </Demo>
  );
}
