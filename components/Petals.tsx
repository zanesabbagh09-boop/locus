"use client";

import { useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { FIELDS, fieldColor } from "@/lib/fields";

// Two small flowers, drawn flat (seen from straight above), unlike Discover's cloud of points:
//   DocFlower (the library): one petal per document. A published paper is an open petal in its field's
//     color; a draft is a bud, shorter and only outlined. Point at a petal to see which it is; click to open it.
//   Rose: a petal per kind of thing, as long as there are many of it. FieldRose (a profile) is one with the
//     eight fields; notifications has one with what happened to your work.
//   StepFlower: a petal per thing to do. A bud until it's done, then it opens (sign-in: one per digit of
//     your code; settings: one per part of your profile; publish: your idea's field).
// The petals open one after another when the page loads (globals.css: .locus-petal).

// A petal pointing up from the center, `length` long and `width` wide at its belly.
const petal = (length: number, width: number) =>
  `M0 0C${width} ${-length * 0.3} ${width} ${-length * 0.78} 0 ${-length}C${-width} ${-length * 0.78} ${-width} ${-length * 0.3} 0 0Z`;

// Rounded to 2 decimals, so the server and the browser print the very same numbers (their sines differ in the last digit).
const r2 = (n: number) => Math.round(n * 100) / 100;

// The locus mark at the heart: twelve dots around one.
function Heart({ r }: { r: number }) {
  return (
    <g fill="var(--color-accent)">
      <circle r={r * 0.24} />
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i * Math.PI) / 6;
        return <circle key={i} cx={r2(Math.cos(a) * r)} cy={r2(Math.sin(a) * r)} r={r * 0.2} />;
      })}
    </g>
  );
}

export type DocPetal = { id: string; title: string; field: string; published: boolean; note: string }; // note: "draft · edited dec 5"

export function DocFlower({ docs, size = 300 }: { docs: DocPetal[]; size?: number }) {
  const router = useRouter();
  const [on, setOn] = useState<string | null>(null);
  const shown = docs.slice(0, 36); // the newest 36: more than that and the petals are slivers
  const inner = shown.length > 14 ? shown.slice(14) : []; // a second, smaller ring once the first is full
  const outer = shown.slice(0, 14);
  const R = 44;
  const lit = shown.find((d) => d.id === on);
  const ring = (list: DocPetal[], reach: number, turn: number, from: number) =>
    list.map((d, i) => {
      const color = d.field ? fieldColor(d.field) : "var(--color-muted)";
      const length = reach * (d.published ? 1 : 0.7);
      const width = Math.min(11, (Math.PI * reach * 0.62) / Math.max(5, list.length)) * (d.published ? 1 : 0.8);
      const dim = on !== null && on !== d.id;
      return (
        <g key={d.id} transform={`rotate(${(i * 360) / list.length + turn})`}>
          <path
            d={petal(length, width)}
            className="locus-petal cursor-pointer outline-none"
            style={{ "--i": from + i, opacity: dim ? 0.3 : 1 } as CSSProperties}
            fill={color}
            fillOpacity={d.published ? (on === d.id ? 0.95 : 0.7) : on === d.id ? 0.25 : 0}
            stroke={color}
            strokeWidth={d.published ? 0.8 : 1}
            strokeDasharray={d.published ? undefined : "2.2 2"}
            role="link"
            tabIndex={0}
            aria-label={`${d.title}: ${d.note}`}
            onPointerEnter={() => setOn(d.id)}
            onPointerLeave={() => setOn(null)}
            onFocus={() => setOn(d.id)}
            onBlur={() => setOn(null)}
            onClick={() => router.push(`/documents/${d.id}`)}
            onKeyDown={(e) => e.key === "Enter" && router.push(`/documents/${d.id}`)}
          />
        </g>
      );
    });
  return (
    <figure className="flex flex-col items-center">
      <svg width={size} height={size} viewBox="-50 -50 100 100" className="max-w-full overflow-visible" role="group" aria-label="Your documents, as a flower: one petal each">
        <circle r={R + 3} fill="none" stroke="var(--color-rule)" strokeDasharray="0.6 2.4" />
        {ring(outer, R, 0, 0)}
        {ring(inner, R * 0.56, 180 / Math.max(1, inner.length), outer.length)}
        <Heart r={5} />
      </svg>
      <figcaption className="mt-3 h-10 max-w-[19rem] text-center font-mono text-[12px] leading-5 text-faint">
        {lit ? (
          <>
            <span className="block truncate text-[13px] text-paper">{lit.title}</span>
            {lit.note}
          </>
        ) : shown.length ? (
          <>
            % one petal per document.
            <br />
            open = published · bud = draft
          </>
        ) : (
          <>% it grows a petal for every document you write.</>
        )}
      </figcaption>
    </figure>
  );
}

export type RosePetal = { key: string; label: string; color: string; count: number };

// `wide`: extra room on each side for long labels (in the drawing's own units; the flower is 128 across).
export function Rose({
  petals,
  active,
  onPick,
  size = 300,
  wide = 0,
  noun,
  title,
}: {
  petals: RosePetal[];
  active: string | null;
  onPick: (key: string | null) => void;
  size?: number;
  wide?: number;
  noun?: [string, string]; // what a petal counts ("post", "posts"), for screen readers
  title: string;
}) {
  const most = Math.max(1, ...petals.map((p) => p.count));
  return (
    <svg width={size} height={(size * 128) / (128 + 2 * wide)} viewBox={`${-64 - wide} -64 ${128 + 2 * wide} 128`} className="max-w-full overflow-visible" role="group" aria-label={title}>
      <circle r={41} fill="none" stroke="var(--color-rule)" strokeDasharray="0.6 2.4" />
      {petals.map((p, i) => {
        const n = p.count;
        const angle = (i * 360) / petals.length;
        const rad = ((angle - 90) * Math.PI) / 180;
        const dim = active !== null && active !== p.key;
        const side = Math.cos(rad);
        return (
          <g key={p.key} opacity={dim ? 0.35 : 1} className="transition-opacity">
            <g transform={`rotate(${angle})`}>
              <path
                d={petal(n ? 12 + 26 * (n / most) : 8, n ? Math.min(9, 72 / petals.length) : 4)}
                className={`locus-petal outline-none ${n ? "cursor-pointer" : ""}`}
                style={{ "--i": i } as CSSProperties}
                fill={p.color}
                fillOpacity={n ? (active === p.key ? 0.95 : 0.7) : 0}
                stroke={p.color}
                strokeWidth={0.8}
                strokeDasharray={n ? undefined : "1.6 1.8"}
                role={n ? "button" : undefined}
                tabIndex={n ? 0 : undefined}
                aria-pressed={n ? active === p.key : undefined}
                aria-label={noun ? `${p.label}: ${n} ${n === 1 ? noun[0] : noun[1]}` : `${p.label}: ${n}`}
                onClick={() => n && onPick(active === p.key ? null : p.key)}
                onKeyDown={(e) => n && e.key === "Enter" && onPick(active === p.key ? null : p.key)}
              />
            </g>
            <text
              x={r2(Math.cos(rad) * 47)}
              y={r2(Math.sin(rad) * 47 + 1.5)}
              textAnchor={side > 0.3 ? "start" : side < -0.3 ? "end" : "middle"}
              fontSize="5.2"
              fontFamily="var(--font-cm-mono), ui-monospace, monospace"
              fill={n ? p.color : "var(--color-faint)"}
            >
              {p.label.toLowerCase()}
              {n > 0 && <tspan fill="var(--color-muted)"> {n}</tspan>}
            </text>
          </g>
        );
      })}
      <Heart r={4} />
    </svg>
  );
}

export function FieldRose({ counts, active, onPick, size = 300 }: { counts: Record<string, number>; active: string | null; onPick: (field: string | null) => void; size?: number }) {
  return <Rose petals={FIELDS.map((f) => ({ key: f, label: f, color: fieldColor(f), count: counts[f] ?? 0 }))} active={active} onPick={onPick} size={size} noun={["post", "posts"]} title="Their work by field, as a flower" />;
}

export type Step = { key: string; label?: string; done: boolean; color?: string };

// A petal per step: a dashed bud until the step is done, then it opens and fills.
// `turning`: the whole flower turns slowly (something is on its way). With labels it needs `wide` like Rose.
export function StepFlower({ steps, size = 220, wide = 0, turning, title }: { steps: Step[]; size?: number; wide?: number; turning?: boolean; title: string }) {
  const labelled = steps.some((s) => s.label);
  const reach = labelled ? 36 : 44;
  const width = Math.min(12, (Math.PI * reach * 0.7) / Math.max(5, steps.length));
  const box = labelled ? 64 : 50;
  return (
    <svg width={size} height={(size * box) / (box + wide)} viewBox={`${-box - wide} ${-box} ${2 * (box + wide)} ${2 * box}`} className="max-w-full overflow-visible" role="img" aria-label={title}>
      <circle r={reach + 3} fill="none" stroke="var(--color-rule)" strokeDasharray="0.6 2.4" />
      <g className={turning ? "locus-turn" : undefined}>
        {steps.map((s, i) => {
          const color = s.color ?? "var(--color-accent)";
          const angle = (i * 360) / steps.length;
          const rad = ((angle - 90) * Math.PI) / 180;
          const side = Math.cos(rad);
          return (
            <g key={s.key}>
              <g transform={`rotate(${angle})`}>
                <path
                  d={petal(reach, width)}
                  className="locus-petal locus-step"
                  data-done={s.done}
                  style={{ "--i": i } as CSSProperties}
                  fill={color}
                  stroke={color}
                  strokeWidth={0.9}
                />
              </g>
              {s.label && (
                <text
                  x={r2(Math.cos(rad) * (reach + 7))}
                  y={r2(Math.sin(rad) * (reach + 7) + 1.5)}
                  textAnchor={side > 0.3 ? "start" : side < -0.3 ? "end" : "middle"}
                  fontSize="5.2"
                  fontFamily="var(--font-cm-mono), ui-monospace, monospace"
                  fill={s.done ? color : "var(--color-faint)"}
                  className="transition-[fill] duration-300"
                >
                  {s.label}
                </text>
              )}
            </g>
          );
        })}
      </g>
      <Heart r={labelled ? 4 : 5} />
    </svg>
  );
}
