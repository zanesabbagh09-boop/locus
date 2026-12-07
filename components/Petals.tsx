"use client";

import { useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { FIELDS, fieldColor } from "@/lib/fields";

// Two small flowers, drawn flat (seen from straight above), unlike Discover's cloud of points:
//   DocFlower (the library): one petal per document. A published paper is an open petal in its field's
//     color; a draft is a bud, shorter and only outlined. Point at a petal to see which it is; click to open it.
//   FieldRose (a profile): eight petals, one per field, as long as that person's work in the field is large.
// The petals open one after another when the page loads (globals.css: .locus-petal).

// A petal pointing up from the center, `length` long and `width` wide at its belly.
const petal = (length: number, width: number) =>
  `M0 0C${width} ${-length * 0.3} ${width} ${-length * 0.78} 0 ${-length}C${-width} ${-length * 0.78} ${-width} ${-length * 0.3} 0 0Z`;

// The locus mark at the heart: twelve dots around one.
function Heart({ r }: { r: number }) {
  return (
    <g fill="var(--color-accent)">
      <circle r={r * 0.24} />
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i * Math.PI) / 6;
        return <circle key={i} cx={Math.cos(a) * r} cy={Math.sin(a) * r} r={r * 0.2} />;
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

export function FieldRose({ counts, active, onPick, size = 300 }: { counts: Record<string, number>; active: string | null; onPick: (field: string | null) => void; size?: number }) {
  const most = Math.max(1, ...FIELDS.map((f) => counts[f] ?? 0));
  return (
    <svg width={size} height={size} viewBox="-64 -64 128 128" className="max-w-full overflow-visible" role="group" aria-label="Their work by field, as a flower">
      <circle r={41} fill="none" stroke="var(--color-rule)" strokeDasharray="0.6 2.4" />
      {FIELDS.map((f, i) => {
        const n = counts[f] ?? 0;
        const color = fieldColor(f);
        const angle = (i * 360) / FIELDS.length;
        const rad = ((angle - 90) * Math.PI) / 180;
        const dim = active !== null && active !== f;
        const side = Math.cos(rad);
        return (
          <g key={f} opacity={dim ? 0.35 : 1} className="transition-opacity">
            <g transform={`rotate(${angle})`}>
              <path
                d={petal(n ? 12 + 26 * (n / most) : 8, n ? 9 : 4)}
                className={`locus-petal outline-none ${n ? "cursor-pointer" : ""}`}
                style={{ "--i": i } as CSSProperties}
                fill={color}
                fillOpacity={n ? (active === f ? 0.95 : 0.7) : 0}
                stroke={color}
                strokeWidth={0.8}
                strokeDasharray={n ? undefined : "1.6 1.8"}
                role={n ? "button" : undefined}
                tabIndex={n ? 0 : undefined}
                aria-pressed={n ? active === f : undefined}
                aria-label={`${f}: ${n} ${n === 1 ? "post" : "posts"}`}
                onClick={() => n && onPick(active === f ? null : f)}
                onKeyDown={(e) => n && e.key === "Enter" && onPick(active === f ? null : f)}
              />
            </g>
            <text
              x={Math.cos(rad) * 47}
              y={Math.sin(rad) * 47 + 1.5}
              textAnchor={side > 0.3 ? "start" : side < -0.3 ? "end" : "middle"}
              fontSize="5.2"
              fontFamily="var(--font-cm-mono), ui-monospace, monospace"
              fill={n ? color : "var(--color-faint)"}
            >
              {f.toLowerCase()}
              {n > 0 && <tspan fill="var(--color-muted)"> {n}</tspan>}
            </text>
          </g>
        );
      })}
      <Heart r={4} />
    </svg>
  );
}
