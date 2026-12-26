"use client";

import { useId, useMemo, type CSSProperties, type ReactNode } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import { cleanLayout, legendOf, plotShare, type Axis, type Tick } from "@/lib/graphs/clean";
import type { GraphSpec } from "@/lib/graphs/types";

// A clean graph on the screen (lib/graphs/clean.ts): the picture pgfplots draws in the PDF, measured from it. Same
// ticks, same words, same places. Every length here is in the page's points: `line` is how long a line of text is,
// `type` the size of the letters, and the whole drawing is scaled to the width it's given.
const HEIGHT = 7 * 28.4528; // height=7cm
const LABEL_ROOM = 45; // what pgfplots keeps of a plot's width and height for its labels
const TICK = 0.15 * 28.4528; // across the axis, half on each side
const MINOR = 0.1 * 28.4528;

type Props = {
  graph: GraphSpec;
  line?: number;
  type?: number;
  height?: number; // of the plot and its x labels, in points
  figure?: number; // with it, the caption is shown: "Figure 3: …"
  font?: string;
};

// Words as LaTeX prints them: math by KaTeX, and a command's backslash gone from the few that only escape a character.
function Tex({ text }: { text: string }) {
  return text.split(/(\$[^$]+\$)/).map((part, i): ReactNode => {
    if (/^\$[^$]+\$$/.test(part)) {
      const html = katex.renderToString(part.slice(1, -1), { throwOnError: false, errorColor: "currentColor", trust: false, maxExpand: 1000 });
      return <span key={i} className="[&_.katex]:text-[1em]!" dangerouslySetInnerHTML={{ __html: html }} />;
    }
    return part
      .replace(/\\(?:eq|page|c|C|auto)?ref\{[^}]*\}|\\cite[a-z]*\{[^}]*\}/g, "??")
      .replace(/\\([%&#$_{}])/g, "$1")
      .replace(/~/g, "\u00a0")
      .replace(/'/g, "\u2019")
      .replace(/---/g, "\u2014")
      .replace(/--/g, "\u2013");
  });
}

// About how wide a tick's words are, in ems (Computer Modern's own widths).
const wide = (t: Tick) => [...t.text].reduce((w, c) => w + (c === "." ? 0.28 : c === "-" ? 0.78 : c === "%" ? 0.83 : c === "×" ? 0.72 : 0.5), 0) + (t.sup ? t.sup.length * 0.36 : 0);
const Words = ({ t }: { t: Tick }) => (
  <>
    {t.text.replace(/^-/, "\u2212").replace("×", "\u2009·\u2009")}
    {t.sup !== undefined && <sup className="relative -top-[0.4em] align-baseline text-[0.7em] leading-none">{t.sup.replace("-", "\u2212")}</sup>}
  </>
);

export default function CleanGraph({ graph, line = 468, type = 12, height = HEIGHT, figure, font = "var(--font-serif)" }: Props) {
  const clip = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const { x, y, curves } = useMemo(() => cleanLayout(graph), [graph]);
  const legend = legendOf(graph);

  const [w, h] = [plotShare(y) * line - LABEL_ROOM, height - LABEL_ROOM];
  const numbers = Math.max(0, ...y.ticks.map(wide)) * type;
  const toLabel = TICK / 2 + numbers + 1.43 * type; // from the y axis to the middle of its label
  const tall = /[A-Zbdfhklt%()0-9]/.test(graph.yLabel) ? 0.88 : 0.5; // (a label with tall letters reaches further out)
  const left = Math.max(toLabel + tall * type, (wide(x.ticks[0] ?? { at: 0, text: "" }) * type) / 2);
  const ox = Math.max((line - left - w) / 2, 0) + left; // \centering
  const place = (a: Axis, v: number) => (a.log ? Math.log10(v / a.min) / Math.log10(a.max / a.min) : (v - a.min) / (a.max - a.min));
  const px = (v: number) => ox + place(x, v) * w;
  const py = (v: number) => h - place(y, v) * h;
  const H = h + (graph.xLabel.trim() ? 2.65 : 1.45) * type;

  const at = (l: number, t: number, extra = ""): CSSProperties => ({ left: `${(l / line) * 100}%`, top: `${(t / H) * 100}%`, transform: `translate(-50%, -50%) ${extra}` });
  const words = "absolute whitespace-nowrap leading-none";
  const d = (points: [number, number][]) => points.map(([a, b], i) => `${i ? "L" : "M"}${px(a).toFixed(2)} ${py(b).toFixed(2)}`).join("");

  return (
    <div className="w-full" style={{ containerType: "inline-size" }}>
      <div style={{ fontSize: `calc(100cqw * ${type / line})`, fontFamily: font, lineHeight: 1.2 }}>
        <div className="relative" role="img" aria-label={graph.title.replace(/[$\\]/g, "") || "Graph"} style={{ aspectRatio: `${line} / ${H}` }}>
          <svg viewBox={`0 0 ${line} ${H}`} className="absolute inset-0 h-full w-full overflow-visible" fill="none" stroke="currentColor" strokeWidth={0.4}>
            <clipPath id={clip}>
              <rect x={ox} y={0} width={w} height={h} />
            </clipPath>
            <path d={`M${ox} ${h}H${ox + w - 1}M${ox} ${h}V1`} />
            <path stroke="none" fill="currentColor" d={`M${ox + w} ${h}l-3.6 -1.5l1 1.5l-1 1.5zM${ox} 0l-1.5 3.6l1.5 -1l1.5 1z`} />
            <path
              d={[
                ...x.ticks.map((t) => `M${px(t.at)} ${h - TICK / 2}v${TICK}`),
                ...x.minor.map((v) => `M${px(v)} ${h - MINOR / 2}v${MINOR}`),
                ...y.ticks.map((t) => `M${ox - TICK / 2} ${py(t.at)}h${TICK}`),
                ...y.minor.map((v) => `M${ox - MINOR / 2} ${py(v)}h${MINOR}`),
              ].join("")}
            />
            <g clipPath={`url(#${clip})`} strokeWidth={1.2} strokeLinejoin="round">
              {curves.map((c, i) => (
                <path key={i} d={c.segments.map(d).join("")} style={{ stroke: c.curve.color }} />
              ))}
            </g>
          </svg>
          {x.ticks.map((t) => (
            <span key={`x${t.at}`} className={words} style={at(px(t.at), h + TICK / 2 + 0.67 * type)}>
              <Words t={t} />
            </span>
          ))}
          {y.ticks.map((t) => (
            <span key={`y${t.at}`} className={words} style={{ ...at(ox - TICK / 2 - 0.333 * type, py(t.at)), transform: "translate(-100%, -50%)" }}>
              <Words t={t} />
            </span>
          ))}
          {graph.xLabel.trim() && (
            <span className={words} style={at(ox + w / 2, h + TICK / 2 + 2.03 * type)}>
              <Tex text={graph.xLabel.trim()} />
            </span>
          )}
          {graph.yLabel.trim() && (
            <span className={words} style={at(ox - toLabel, h / 2, "rotate(-90deg)")}>
              <Tex text={graph.yLabel.trim()} />
            </span>
          )}
        </div>
        {legend.length > 0 && (
          <div className="flex" style={{ paddingLeft: `${((2 * ox + w - line) / line) * 100}%`, justifyContent: "center", marginTop: "0.33em" }}>
            <div className="grid items-center whitespace-nowrap" style={{ gridTemplateColumns: `repeat(${Math.min(2, legend.length) * 2}, auto)` }}>
              {legend.map((l, i) => (
                <div key={i} className="contents">
                  <svg viewBox="0 0 17.07 4" stroke={l.color} strokeWidth={1.2} style={{ width: `calc(100cqw * ${17.07 / line})`, marginLeft: i % 2 ? "1.2em" : 0 }}>
                    <path d="M0 2h17.07" />
                  </svg>
                  <span className="text-center" style={{ paddingLeft: "0.22em", height: "1.2em" }}>
                    <Tex text={l.name} />
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
        {figure !== undefined && graph.title.trim() && (
          <p className="mx-auto w-fit text-justify hyphens-auto" style={{ marginTop: legend.length ? "1.27em" : "1em" }}>
            Figure {figure}: <Tex text={graph.title.trim()} />
          </p>
        )}
      </div>
    </div>
  );
}
