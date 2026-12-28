"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import GraphView from "@/components/GraphView";
import { useTheme } from "@/lib/useTheme";
import { glyphOfSummary, type Glyph } from "@/lib/dots/glyph";
import { useGlyph } from "@/lib/dots/useGlyph";
import { documentPaint, fieldHex, fieldsOf } from "@/lib/fields";
import { useFieldColors } from "@/lib/fieldColors";
import type { PublicationSummary } from "@/lib/publications";

// A paper on Discover, as a block of its fields' color with one thing out of the paper in it, in white: its own figure, or
// its own equation, or its shape (a line for each section, a dot on it for each statement, equation, figure and citation).
// A paper with none of those gets the first letter of its title.
const LIGHT = "var(--color-ink)";
// (whatever is drawn in it takes the light color for every line and word)
const ALL_LIGHT = Object.fromEntries(["paper", "head", "soft", "muted", "rule", "rule-strong", "faint", "bright"].map((name) => [`--color-${name}`, LIGHT]));

function equationOf(p: PublicationSummary): string | null {
  for (const f of p.fragments ?? []) {
    if (f.kind !== "equation" || f.tex.length > 90 || /\\\\|\\begin/.test(f.tex)) continue; // (one short line: anything longer would be too small to read)
    try {
      return katex.renderToString(f.tex, { displayMode: true, throwOnError: true, trust: false, maxExpand: 100 });
    } catch {
      // the next one
    }
  }
  return null;
}

function Shape({ glyph, width, height, color = LIGHT, ground = "var(--tone)" }: { glyph: Glyph; width: number; height: number; color?: string; ground?: string }) {
  const rows = glyph.rows.slice(0, 8);
  const gap = height / (rows.length + 1);
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-full w-full">
      {rows.map((row, r) => (
        <g key={r} stroke={color} strokeWidth={1.5}>
          <line x1={0} x2={width} y1={gap * (r + 1)} y2={gap * (r + 1)} strokeOpacity={0.45} />
          {[...row.marks].slice(0, 14).map((m, i, all) => (
            <circle key={i} cx={((i + 1) * width) / (all.length + 1)} cy={gap * (r + 1)} r={m === "t" ? 7 : 4.5} fill={m === "f" ? ground : color} />
          ))}
        </g>
      ))}
    </svg>
  );
}

// Its equation, as large as fits.
function Equation({ html, most }: { html: string; most: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(1);
  useEffect(() => {
    const el = box.current;
    const math = el?.querySelector<HTMLElement>(".katex-html");
    if (!el || !math) return;
    const fit = () => {
      const now = parseFloat(getComputedStyle(math).fontSize);
      const { width, height } = math.getBoundingClientRect();
      if (width > 0 && height > 0) setSize(Math.max(13, Math.min(most, now * Math.min(el.clientWidth / width, el.clientHeight / height))));
    };
    fit();
    const watcher = new ResizeObserver(fit);
    watcher.observe(el);
    void document.fonts.ready.then(fit);
    return () => watcher.disconnect();
  }, [html, most]);
  return <div ref={box} className="calm-tile-math" style={{ fontSize: size }} dangerouslySetInnerHTML={{ __html: html }} />;
}

export default function Tile({ p, glyph: given, big = false, bare = false }: { p: PublicationSummary; glyph?: Glyph; big?: boolean; bare?: boolean }) {
  useFieldColors();
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [room, setRoom] = useState<[number, number] | null>(null); // inside its edges: a figure is drawn to fit
  const day = useTheme() === "white";
  const light = bare ? fieldHex(p.field) : day ? "#ffffff" : "#000000"; // (bare: no block, drawn in the field's color on the page. Else LIGHT, spelled out: a figure's points are painted, not styled)
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watcher = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && (setNear(true), watcher.disconnect()), { rootMargin: "600px 0px" });
    watcher.observe(el);
    const sized = new ResizeObserver(([e]) => setRoom([Math.floor(e.contentRect.width), Math.floor(e.contentRect.height)]));
    sized.observe(el);
    return () => {
      watcher.disconnect();
      sized.disconnect();
    };
  }, []);
  const figure = useMemo(() => (p.featuredGraph ? { ...p.featuredGraph, title: "", style: "points" as const, look: undefined, series: p.featuredGraph.series.map((s) => ({ ...s, color: light })) } : null), [p.featuredGraph, light]);
  const equation = useMemo(() => (figure ? null : equationOf(p)), [figure, p]);
  const read = useGlyph(p.id, p.updatedAt, !given && near && !figure && !equation);
  const glyph = given ?? read ?? glyphOfSummary(p.sections ?? [], p.fragments ?? []);
  const marked = glyph.rows.some((row) => row.marks.length > 0);
  const letter = /[\p{L}\p{N}]/u.exec(p.title)?.[0].toUpperCase();
  return (
    <div ref={box} data-big={big || undefined} data-bare={bare || undefined} data-empty={(!figure && !equation && !marked) || undefined} className="calm-tile" style={{ ...documentPaint(p.id, fieldsOf(p)), ...(bare ? {} : ALL_LIGHT) } as CSSProperties}>
      {figure ? (
        near && room && <GraphView graph={figure} color={light} width={room[0]} height={room[1]} compact />
      ) : equation ? (
        <Equation html={equation} most={bare ? 72 : 46} />
      ) : marked ? (
        <Shape glyph={glyph} width={big ? 400 : 240} height={big ? 240 : 132} {...(bare ? { color: "var(--tone)", ground: "var(--color-ink)" } : {})} />
      ) : bare ? null : (
        <span className="calm-tile-letter">{letter}</span>
      )}
    </div>
  );
}
