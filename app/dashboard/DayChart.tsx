"use client";

import { useEffect, useRef, useState } from "react";
import { shortDay, type Day } from "@/lib/stats";

// Opened and read, day by day, drawn the way locus draws graphs: a dot per value with a faint flat halo, joined by a
// quiet trail of small evenly spaced points (DESIGN.md, Graphs). Two grays of the page's own ink, never a hue (hue
// means a field on locus): "read" in full ink as filled dots, "opened" a step quieter as rings, so the two differ by
// shape as well as tone. One axis; numbers are sharp mono text. Pointing at a day shows its counts.

const H = 200;
const PAD = { top: 12, right: 14, bottom: 26, left: 46 };
type Key = "opened" | "read";
const SERIES: { key: Key; label: string; ink: string; ring: boolean }[] = [
  { key: "opened", label: "opened", ink: "var(--color-muted)", ring: true },
  { key: "read", label: "read", ink: "var(--color-paper)", ring: false },
];

// 0 and two round steps above, at least up to the top value, however large it is.
function ticks(max: number): number[] {
  if (max <= 2) return [0, 1, 2];
  const pow = Math.pow(10, Math.floor(Math.log10(max / 2)));
  const step = (pow < 10 ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10]).map((m) => m * pow).find((s) => s * 2 >= max) ?? Math.ceil(max / 2);
  return [0, step, step * 2];
}
// A number on the axis, short: 200, 2,500, 25k, 1.25m.
const axis = (t: number) => (t < 10_000 ? t.toLocaleString("en-US") : new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(t).toLowerCase());

export default function DayChart({ days, per = 1 }: { days: Day[]; per?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const top = ticks(Math.max(1, ...days.map((d) => Math.max(d.opened, d.read))));
  const yMax = top[top.length - 1];
  const iw = w - PAD.left - PAD.right;
  const ih = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (days.length === 1 ? iw / 2 : (i / (days.length - 1)) * iw);
  const y = (v: number) => PAD.top + ih - (v / yMax) * ih;
  // 8px markers, smaller only when the days are too close to fit them (a phone, a long range)
  const gap = days.length > 1 ? iw / (days.length - 1) : iw;
  const r = Math.max(1.6, Math.min(4, gap / 3.2));
  // the trail between two neighbors: a point every 4px
  const trail = (key: Key) => {
    const out: [number, number][] = [];
    for (let i = 1; i < days.length; i++) {
      const [x0, y0, x1, y1] = [x(i - 1), y(days[i - 1][key]), x(i), y(days[i][key])];
      const steps = Math.max(1, Math.floor(Math.hypot(x1 - x0, y1 - y0) / 4));
      for (let s = 1; s < steps; s++) out.push([x0 + ((x1 - x0) * s) / steps, y0 + ((y1 - y0) * s) / steps]);
    }
    return out;
  };
  // which dates get a label along the bottom: about one every 90px, always the first and last
  const every = Math.max(1, Math.ceil(days.length / Math.max(2, Math.floor(iw / 90))));
  const labels = days.map((d, i) => i).filter((i) => i === 0 || i === days.length - 1 || (i % every === 0 && i >= every / 2 && days.length - 1 - i >= every));
  const hit = gap;
  const shown = at === null ? null : days[at];

  return (
    <figure className="m-0">
      {/* legend: identity never by tone alone */}
      <figcaption className="mb-3 flex flex-wrap gap-x-5 gap-y-1 font-mono text-[13px] text-muted">
        {SERIES.map((s) => (
          <span key={s.key} className="inline-flex items-center gap-2">
            <svg width="10" height="10" aria-hidden="true">
              <circle cx="5" cy="5" r="3.6" fill={s.ring ? "none" : s.ink} stroke={s.ink} strokeWidth={s.ring ? 1.6 : 0} />
            </svg>
            {s.label}
          </span>
        ))}
        <span className="ml-auto">% {per === 1 ? "a day" : `${per} days a point`}, utc</span>
      </figcaption>
      <div ref={box} className="relative" onPointerLeave={() => setAt(null)}>
        <svg width={w} height={H} role="img" aria-label={`Opened and read per day, ${shortDay(days[0].day)} to ${shortDay(days[days.length - 1].day)}`} className="block overflow-visible">
          {/* recessive grid and axis */}
          {top.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={w - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--color-rule)" strokeWidth={1} strokeDasharray={t === 0 ? undefined : "2 4"} />
              <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-muted font-mono text-[13px] tabular-nums">
                {axis(t)}
              </text>
            </g>
          ))}
          {labels.map((i) => (
            <text key={i} x={x(i)} y={H - 6} textAnchor={i === 0 && days.length > 1 ? "start" : i === days.length - 1 && days.length > 1 ? "end" : "middle"} className="fill-muted font-mono text-[13px]">
              {shortDay(days[i].day)}
            </text>
          ))}
          {at !== null && <line x1={x(at)} x2={x(at)} y1={PAD.top} y2={PAD.top + ih} stroke="var(--color-rule-strong)" strokeWidth={1} />}
          {SERIES.map((s) => (
            <g key={s.key}>
              {trail(s.key).map(([px, py], i) => (
                <circle key={i} cx={px} cy={py} r={0.9} fill={s.ink} opacity={0.55} />
              ))}
              {days.map((d, i) => (
                <g key={d.day}>
                  <circle cx={x(i)} cy={y(d[s.key])} r={r * 1.8} fill={s.ink} opacity={at === i ? 0.22 : 0.1} />
                  <circle cx={x(i)} cy={y(d[s.key])} r={s.ring ? r - 0.8 : r} fill={s.ring ? "var(--color-ink)" : s.ink} stroke={s.ink} strokeWidth={s.ring ? 1.6 : 0} />
                </g>
              ))}
            </g>
          ))}
          {/* hit areas: a column per day, wider than the dots */}
          {days.map((d, i) => (
            <rect key={d.day} x={x(i) - hit / 2} y={0} width={hit} height={H} fill="transparent" onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)} />
          ))}
        </svg>
        {shown && at !== null && (
          <div
            role="status"
            className="pointer-events-none absolute top-0 z-10 border border-rule-strong bg-ink px-3 py-2 font-mono text-[13px] leading-5"
            style={x(at) > w / 2 ? { right: w - x(at) + 10 } : { left: x(at) + 10 }}
          >
            <p className="text-muted">
              {per === 1 ? "" : `${per} days from `}
              {shortDay(shown.day)}
            </p>
            {[...SERIES].reverse().map((s) => (
              <p key={s.key} className="flex justify-between gap-6 text-paper">
                <span className="text-soft">{s.label}</span>
                <span className="tabular-nums">{shown[s.key].toLocaleString("en-US")}</span>
              </p>
            ))}
          </div>
        )}
      </div>
      {/* the same numbers as a table */}
      <details className="mt-3">
        <summary className="cursor-pointer font-mono text-[13px] text-muted hover:text-paper">% as a table</summary>
        <div className="mt-2 max-h-64 overflow-y-auto">
          <table className="w-full max-w-sm font-mono text-[13px] tabular-nums">
            <thead>
              <tr className="text-left text-muted">
                <th className="py-1 font-normal">{per === 1 ? "day" : "from"}</th>
                <th className="py-1 text-right font-normal">opened</th>
                <th className="py-1 text-right font-normal">read</th>
              </tr>
            </thead>
            <tbody>
              {[...days].reverse().map((d) => (
                <tr key={d.day} className="border-t border-rule text-soft">
                  <td className="py-1">{shortDay(d.day)}</td>
                  <td className="py-1 text-right">{d.opened.toLocaleString("en-US")}</td>
                  <td className="py-1 text-right text-paper">{d.read.toLocaleString("en-US")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
