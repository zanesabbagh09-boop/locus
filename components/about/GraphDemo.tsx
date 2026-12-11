"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import GraphView from "@/components/GraphView";
import { chip } from "@/components/panelUi";
import { linearFit, probabilityBetween } from "@/lib/graphs/stats";
import type { GraphSpec } from "@/lib/graphs/types";
import { Demo, usePlayer, type Beat } from "@/components/about/Player";

// The about page's third demo: the \graphs tab. A formula is typed in and the graph draws itself,
// using the same GraphView that draws graphs in the editor and on Discover (in the pdf, it's pgfplots).

// Sixteen made-up measurements around a line, the same on every visit.
const POINTS: [number, number][] = Array.from({ length: 16 }, (_, i) => {
  const x = 0.5 + i * 0.6;
  const wobble = Math.sin(i * 2.71 + 1.3) * 0.75 + Math.sin(i * 7.3) * 0.35;
  return [Math.round(x * 100) / 100, Math.round((0.8 * x + 1.2 + wobble) * 100) / 100];
});
const FIT = linearFit(POINTS)!;
const P68 = probabilityBetween("normal", { mu: 0, sigma: 1 }, -1, 1);
const fixed = (n: number) => n.toFixed(2).replace(/\.?0+$/, "");

type Scene = {
  kind: string; // the "add" menu's name for it
  fields: [string, string][]; // the boxes in the panel: [label, value]
  typed: number; // which box gets typed in
  spec: GraphSpec;
  log: string;
};
const base = { title: "", xLabel: "x", yLabel: "y", style: "points" as const }; // drawn as points, like every new graph
const SCENES: Scene[] = [
  {
    kind: "y = f(x)",
    fields: [["y =", "e^(-x/4) cos(2x)"]],
    typed: 0,
    log: "a formula: the curve draws itself in",
    spec: {
      ...base,
      id: "wave",
      xMin: 0,
      xMax: 12,
      series: [
        { kind: "function", expr: "e^(-x/4)cos(2x)", label: "", color: "#2aa198", fill: false, width: 2 },
        { kind: "function", expr: "e^(-x/4)", label: "", color: "#586e75", dash: "dashed", fill: false },
        { kind: "function", expr: "-e^(-x/4)", label: "", color: "#586e75", dash: "dashed", fill: false },
      ],
    },
  },
  {
    kind: "distribution",
    fields: [
      ["distribution", "normal (μ = 0, σ = 1)"],
      ["shade", "-1 to 1"],
    ],
    typed: 1,
    log: `shade an area, read off the probability: ${(P68 * 100).toFixed(1)}%`,
    spec: {
      ...base,
      id: "bell",
      xMin: -4,
      xMax: 4,
      series: [{ kind: "distribution", dist: "normal", params: { mu: 0, sigma: 1 }, shade: { from: -1, to: 1 }, label: "", color: "#6c71c4" }],
      notes: [{ x: 2.3, y: 0.33, text: `${(P68 * 100).toFixed(1)}%`, to: [0.45, 0.17] }],
    },
  },
  {
    kind: "data points",
    fields: [
      ["points", `${POINTS.length} measurements`],
      ["trend", "linear"],
    ],
    typed: 1,
    log: `measurements, and the line through them: y = ${fixed(FIT.slope)}x + ${fixed(FIT.intercept)}`,
    spec: {
      ...base,
      id: "fit",
      xMin: 0,
      xMax: 10.5,
      series: [{ kind: "data", style: "scatter", points: POINTS, label: "", trend: "linear", color: "#cb4b16", marker: "circle", markerSize: 6 }],
      notes: [{ x: 6.4, y: 2.4, text: `y = ${fixed(FIT.slope)}x + ${fixed(FIT.intercept)}`, to: [7.4, FIT.slope * 7.4 + FIT.intercept] }],
    },
  },
  {
    kind: "polar",
    fields: [
      ["r(θ) =", "cos(4θ)"],
      ["θ from", "0 to 2π"],
    ],
    typed: 0,
    log: "r = cos 4θ, a rose with eight petals",
    spec: {
      ...base,
      id: "rose",
      xMin: -1.25,
      xMax: 1.25,
      yMin: -1.15,
      yMax: 1.15,
      scale: "equal",
      glow: true,
      series: [{ kind: "polar", expr: "cos(4θ)", thetaMin: 0, thetaMax: 2 * Math.PI, label: "", spectrum: true, width: 2 }],
    },
  },
  {
    kind: "vector field",
    fields: [["F(x, y) =", "(-y, x)"]],
    typed: 0,
    log: "a vector field: arrows that circle the origin",
    spec: {
      ...base,
      id: "swirl",
      xMin: -3,
      xMax: 3,
      yMin: -3,
      yMax: 3,
      scale: "equal",
      series: [{ kind: "vectorfield", fx: "-y", fy: "x", density: 11, normalize: true, label: "", color: "#859900" }],
    },
  },
  {
    kind: "surface",
    fields: [["z(x, y) =", "sin(x) cos(y)"]],
    typed: 0,
    log: "a surface, in 3D. drag it to look around",
    spec: {
      ...base,
      id: "hills",
      xMin: -3,
      xMax: 3,
      yMin: -3,
      yMax: 3,
      zLabel: "z",
      series: [{ kind: "surface", expr: "sin(x) cos(y)", label: "" }],
    },
  },
];
const KINDS = ["y = f(x)", "data points", "distribution", "polar", "vector field", "surface"];

const START_TYPING = 450;
const PER_CHAR = 70;
const SCENE_MS = 6200;
const drawsAt = (s: Scene) => START_TYPING + s.fields[s.typed][1].length * PER_CHAR + 280; // ms into the beat: the graph appears
const BEATS: Beat[] = SCENES.map((s) => ({
  title: s.kind === "y = f(x)" ? "a formula" : s.kind,
  ms: SCENE_MS,
  log: [
    [START_TYPING, `typing: ${s.fields[s.typed][0]} ${s.fields[s.typed][1]}`],
    [drawsAt(s), s.log],
    [drawsAt(s) + 1500, s.kind === "surface" ? "the pdf is drawn from the view you leave it at" : `in the pdf: a pgfplots figure, \\ref{fig:${s.spec.id}}`],
  ],
}));

export default function GraphDemo() {
  const root = useRef<HTMLElement>(null);
  const p = usePlayer(BEATS, root);
  const stage = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const size = new ResizeObserver(([entry]) => setW(Math.floor(entry.contentRect.width)));
    size.observe(el);
    return () => size.disconnect();
  }, []);

  const scene = SCENES[p.beat];
  const before = SCENES[(p.beat + SCENES.length - 1) % SCENES.length];
  const typed = p.settled ? Infinity : Math.max(0, Math.floor((p.local - START_TYPING) / PER_CHAR));
  const drawn = p.settled || p.local >= drawsAt(scene);
  const h = w < 480 ? 250 : 320;
  // The clock re-renders this demo every frame; the graphs only need drawing when the scene or size changes.
  const graph = useMemo(() => (w > 0 ? <GraphView graph={scene.spec} width={w - 16} height={h} /> : null), [scene, w, h]);
  const faded = useMemo(() => (w > 0 ? <GraphView graph={before.spec} width={w - 16} height={h} /> : null), [before, w, h]);

  return (
    <Demo
      p={p}
      name="graphs"
      rootRef={root}
      interactive
      summary="The graphs tab: a formula, a normal distribution with the area from -1 to 1 shaded (68.3%), sixteen data points with a linear trend line, the polar rose r = cos 4θ, the vector field (-y, x), and the surface z = sin(x) cos(y) in 3D, which can be dragged around. Each is typed in, then draws itself."
    >
      <div className="grid md:grid-cols-[17rem_minmax(0,1fr)]">
        <div className="flex flex-col gap-4 border-b border-rule p-4 md:border-b-0 md:border-r">
          <h3 className="flex items-baseline gap-2 font-mono text-[12.5px]">
            <span className="text-paper">\graphs</span>
            <span className="text-[11.5px] text-muted">% six of its eleven kinds</span>
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {KINDS.map((k) => (
              <span key={k} className={chip(k === scene.kind)}>
                {k}
              </span>
            ))}
          </div>
          <div className="flex min-h-[8.5rem] flex-col gap-3">
            {scene.fields.map(([label, value], i) => {
              const shown = i === scene.typed ? value.slice(0, typed) : value;
              const typing = i === scene.typed && !p.settled && typed < value.length;
              return (
                <div key={`${p.beat}-${i}`}>
                  <span className="mb-1.5 block font-mono text-[12px] lowercase text-muted">{label}</span>
                  <div className={`flex min-h-9 items-center border px-3 py-2 font-mono text-[13px] text-paper ${typing ? "border-accent" : "border-rule"}`}>
                    {shown}
                    {typing && <span className="ml-px inline-block h-[1.1em] w-[2px] bg-accent" />}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-auto font-mono text-[11.5px] leading-5 text-muted">
            % in the pdf it&apos;s a pgfplots figure: <span className="text-muted">\ref{`{fig:${scene.spec.id}}`}</span>
          </p>
        </div>
        <div ref={stage} className="locus-desk-dots relative flex items-center justify-center px-2 sm:px-4" style={{ height: h + 40 }}>
          {w > 0 && (
            <div className="relative overflow-hidden" style={{ width: w - 16, height: h }}>
              {!drawn && (
                <div className="locus-still absolute inset-0 opacity-15">{faded}</div>
              )}
              {drawn && (
                <div key={`${p.gen}-${p.beat}`} className="absolute inset-0">
                  {graph}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </Demo>
  );
}
