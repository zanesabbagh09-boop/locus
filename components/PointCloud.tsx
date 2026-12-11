"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FIELDS, fieldHex, fieldMark } from "@/lib/fields";
import { dayInk } from "@/lib/locus/dayColor";
import { useFieldColors } from "@/lib/fieldColors";
import { isDay, useTheme } from "@/lib/useTheme";

// The discover map: every paper, section and idea on a timeline.
// Each field is a stream of glowing dots running left → right through time. The streams start close together
// and fan out, ideas are tied to the papers they build on, and older work fades into the dark.
// One paper is lit (the newest, or whatever you point at): a bright line climbs from it, through one node per
// section, up to the line across the top, where its title is written.

export type CloudItem = { id: string; kind?: "paper" | "idea"; field: string; title: string; sections: string[]; date: number; href?: string; links?: string[] };

type Dot = { item: number; x: number; y: number; r: number; hex: string; t: number; section?: string };
type Tick = { x: number; label: string };
type Layout = {
  streams: { hex: string; field: string; pts: [number, number][] }[]; // each field's faint flowing line
  sparse: boolean; // only a few posts: no fading, bigger dots, every post labelled
  density: number; // 0 (a handful of posts) … 1 (40 or more): how much old posts fade
  dots: Dot[]; // drawn in this order: sections, then ideas, then papers (big dots on top)
  at: Record<number, Dot>; // item → its main dot
  links: [number, number][]; // [paper item, idea item]
  ticks: Tick[];
  newest: number; // the paper lit when you're not pointing at anything
};

const TOP = 66; // the title line's height from the top
const BOTTOM = 40; // room for the time axis
const DAY = 86_400_000;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

// Repeatable "random" numbers from a string, so a post sits in the same spot on every visit.
export function seededRandom(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296; // 0 ≤ n < 1
  };
}

const kindOf = (item: CloudItem) => item.kind ?? (item.href?.startsWith("/p/") ? "paper" : "idea");
const smooth = (u: number) => u * u * (3 - 2 * u);

// Dates under the axis: days, weeks, months or years, whichever gives a handful of ticks.
export function timeTicks(t0: number, t1: number, maxTicks: number): { t: number; label: string }[] {
  const span = t1 - t0;
  const days = [1, 2, 7, 14].find((d) => span / (d * DAY) <= maxTicks);
  const out: { t: number; label: string }[] = [];
  const d = new Date(t0);
  d.setHours(0, 0, 0, 0);
  if (days) {
    while (d.getTime() < t0) d.setDate(d.getDate() + 1);
    for (; d.getTime() <= t1; d.setDate(d.getDate() + days)) out.push({ t: d.getTime(), label: `${MONTHS[d.getMonth()]} ${d.getDate()}` });
    return out;
  }
  const months = [1, 3, 6].find((m) => span / (m * 30.4 * DAY) <= maxTicks);
  if (months) {
    d.setDate(1);
    while (d.getTime() < t0 || d.getMonth() % months) d.setMonth(d.getMonth() + 1);
    for (; d.getTime() <= t1; d.setMonth(d.getMonth() + months))
      out.push({ t: d.getTime(), label: d.getMonth() === 0 || out.length === 0 ? `${MONTHS[d.getMonth()]} ${d.getFullYear()}` : MONTHS[d.getMonth()] });
    return out;
  }
  const years = [1, 2, 5, 10].find((y) => span / (y * 365.25 * DAY) <= maxTicks) ?? 25;
  d.setMonth(0, 1);
  while (d.getTime() < t0 || d.getFullYear() % years) d.setFullYear(d.getFullYear() + 1);
  for (; d.getTime() <= t1; d.setFullYear(d.getFullYear() + years)) out.push({ t: d.getTime(), label: String(d.getFullYear()) });
  return out;
}

// Where every dot goes. Pure: same posts + same size → same picture.
function layout(items: CloudItem[], width: number, height: number): Layout {
  const padX = 10;
  const plotW = width - padX * 2;
  const dates = items.map((i) => i.date);
  const first = Math.min(...dates);
  const last = Math.max(...dates);
  const pad = Math.max((last - first) * 0.04, DAY * 0.75);
  const t0 = first - pad;
  const t1 = last + pad;
  const sx = (t: number) => padX + ((t - t0) / (t1 - t0)) * plotW;

  // One stream per field that has posts, in the usual field order, centred in the space between the lines.
  const fields = FIELDS.filter((f) => items.some((i) => i.field === f));
  const names: readonly string[] = fields;
  const laneOf = (f: string) => (names.includes(f) ? names.indexOf(f) : Math.max(0, names.indexOf("Other")));
  const top = TOP + 34;
  const bottom = height - BOTTOM - 26;
  const gap = fields.length > 1 ? Math.min(64, (bottom - top) / (fields.length - 1)) : 0;
  const mid = (top + bottom) / 2;
  const laneY = (lane: number) => mid + (lane - (fields.length - 1) / 2) * gap;
  const wave = fields.map((f) => {
    const r = seededRandom(f);
    return [r() * Math.PI * 2, r() * Math.PI * 2];
  });
  const amp = fields.length > 1 ? Math.min(gap * 0.42, 22) : 22;
  // A stream's height at x: it starts near the middle and fans out to its lane, drifting up and down as it goes.
  const streamY = (lane: number, x: number) => {
    const u = (x - padX) / plotW;
    const spread = 0.3 + 0.7 * smooth(Math.min(1, Math.max(0, u * 1.35)));
    const [p1, p2] = wave[lane] ?? [0, 0];
    return mid + (laneY(lane) - mid) * spread + amp * (0.6 * Math.sin(u * 5.6 + p1) + 0.4 * Math.sin(u * 13 + p2));
  };
  const jitter = Math.max(9, gap * 0.32);
  const density = Math.min(1, items.length / 40);
  const grow = 1 + 0.5 * (1 - density); // fewer posts → bigger dots
  const clampX = (x: number) => Math.min(width - padX, Math.max(padX, x));

  const sections: Dot[] = [];
  const ideas: Dot[] = [];
  const papers: Dot[] = [];
  const at: Record<number, Dot> = {};
  items.forEach((item, i) => {
    const rand = seededRandom(item.id);
    const lane = laneOf(item.field);
    const x = clampX(sx(item.date) + (rand() - 0.5) * 10);
    const y = streamY(lane, x) + (rand() - 0.5) * jitter;
    const hex = fieldHex(item.field);
    const t = last > first ? (item.date - first) / (last - first) : 1;
    const paper = kindOf(item) === "paper";
    const dot: Dot = { item: i, x, y, r: (paper ? 4.4 + Math.min(item.sections.length, 8) * 0.18 : 3.3) * grow, hex, t };
    at[i] = dot;
    (paper ? papers : ideas).push(dot);
    item.sections.forEach((section) => {
      const sxj = clampX(x + (rand() - 0.5) * 26);
      sections.push({ item: i, x: sxj, y: streamY(lane, sxj) + (rand() - 0.5) * jitter * 1.25, r: 1.8 * grow, hex, t, section });
    });
  });

  const index = new Map(items.map((item, i) => [item.id, i]));
  const links: [number, number][] = [];
  items.forEach((item, i) => {
    for (const target of item.links ?? []) {
      const j = index.get(target);
      if (j !== undefined) links.push([j, i]);
    }
  });

  let newest = -1;
  items.forEach((item, i) => {
    if (kindOf(item) === "paper" && (newest < 0 || item.date > items[newest].date)) newest = i;
  });
  if (newest < 0) newest = items.reduce((best, item, i) => (item.date > items[best].date ? i : best), 0);

  // Each field's stream as a faint line, from a little before its first post to a little after its last.
  const streams = fields.map((f, lane) => {
    const xs = items.filter((i) => i.field === f).map((i) => sx(i.date));
    const from = Math.max(padX, Math.min(...xs) - 40);
    const to = Math.min(width - padX, Math.max(...xs) + 40);
    const pts: [number, number][] = [];
    for (let x = from; x <= to; x += 6) pts.push([x, streamY(lane, x)]);
    return { hex: fieldHex(f), field: f, pts };
  });

  const ticks = timeTicks(t0, t1, Math.max(2, Math.floor(width / 110))).map(({ t, label }) => ({ x: sx(t), label }));
  return { streams, sparse: items.length <= 12, density, dots: [...sections, ...ideas, ...papers], at, links, ticks, newest };
}

// The bright climb: a steep S-curve from the lit dot up to the title line.
function climbPath(x0: number, y0: number, x1: number, y1: number) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const p = [
    [x0, y0],
    [x0 + dx * 0.4, y0 + dy * 0.04],
    [x1 - dx * 0.1, y0 + dy * 0.58],
    [x1, y1],
  ];
  return (u: number): [number, number] => {
    const v = 1 - u;
    const a = v * v * v, b = 3 * v * v * u, c = 3 * v * u * u, d = u * u * u;
    return [a * p[0][0] + b * p[1][0] + c * p[2][0] + d * p[3][0], a * p[0][1] + b * p[1][1] + c * p[2][1] + d * p[3][1]];
  };
}

function fit(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(s + "…").width > max) s = s.slice(0, -1);
  return s.trimEnd() + "…";
}

export default function PointCloud({ items, activeField, onPickField }: { items: CloudItem[]; activeField: string; onPickField: (field: string) => void }) {
  const router = useRouter();
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [w, setW] = useState(0); // the canvas width, following its container
  const [hover, setHover] = useState<{ item: number; section?: string } | null>(null);
  const [repaint, setRepaint] = useState(0); // bumped when the theme or the fonts change

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      setW(Math.round(entry.contentRect.width));
    });
    observer.observe(el);
    const theme = new MutationObserver(() => setRepaint((n) => n + 1));
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    document.fonts?.ready.then(() => setRepaint((n) => n + 1));
    return () => {
      observer.disconnect();
      theme.disconnect();
    };
  }, []);

  // Shorter on phones, and when there are only a few posts (so they don't float in empty space).
  const h = w < 640 || items.length <= 12 ? 330 : 440;
  const hues = useFieldColors(); // (someone's own field colors: lay the dots out again in them)
  const map = useMemo(() => (w > 0 && items.length > 0 ? layout(items, w, h) : null), [items, w, h, hues]); // eslint-disable-line react-hooks/exhaustive-deps

  // How far the intro has played: dots sweep in left → right, then the climb draws itself.
  const anim = useRef({ forMap: null as Layout | null, target: -1, reveal: 0, climb: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !map) return;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = w * ratio;
    canvas.height = h * ratio;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const target = hover?.item ?? map.newest;
    const a = anim.current;
    if (a.forMap !== map) {
      const first = a.forMap === null;
      a.forMap = map;
      a.reveal = still || !first ? 1 : 0; // the sweep plays once; resizing just redraws
      a.climb = still ? 1 : 0;
    }
    if (a.target !== target) {
      a.target = target;
      a.climb = still ? 1 : 0;
    }

    const day = isDay();
    const css = getComputedStyle(document.documentElement);
    const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
    const BRIGHT = v("--color-bright", "#ffffff");
    const FAINT = v("--color-faint", "#616161");
    const MUTED = v("--color-muted", "#9e9e9e");
    const mono = v("--font-plex", "ui-monospace, monospace");
    const tone = (hex: string) => (day ? dayInk(hex) : hex); // day: the field's day color (lib/locus/dayColor.ts)

    // Who is connected to the lit post: itself, the ideas built on it, the paper it builds on.
    const related = new Set<number>([target]);
    for (const [p, i] of map.links) {
      if (p === target) related.add(i);
      if (i === target) related.add(p);
    }
    const shown = (item: number) => activeField === "ALL" || items[item].field === activeField;

    const paint = () => {
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const revealX = 10 + a.reveal * (w - 20) * 1.08;
      const base = h - BOTTOM;

      // Time axis: one thin line, small ticks, dates underneath.
      ctx.globalAlpha = 1;
      ctx.strokeStyle = FAINT;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(10, base + 0.5);
      ctx.lineTo(w - 10, base + 0.5);
      ctx.stroke();
      ctx.font = `12px ${mono}`;
      ctx.fillStyle = MUTED;
      ctx.textBaseline = "top";
      for (const tick of map.ticks) {
        ctx.beginPath();
        ctx.moveTo(tick.x + 0.5, base);
        ctx.lineTo(tick.x + 0.5, base + 5);
        ctx.stroke();
        const tw = ctx.measureText(tick.label).width;
        ctx.textAlign = "left";
        ctx.fillText(tick.label, Math.min(Math.max(tick.x - tw / 2, 4), w - tw - 4), base + 11);
      }

      // The title line across the top.
      ctx.strokeStyle = BRIGHT;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.moveTo(10, TOP + 0.5);
      ctx.lineTo(w - 10, TOP + 0.5);
      ctx.stroke();

      // The streams: one faint line per field, drawn in as the sweep passes.
      ctx.lineWidth = 1;
      for (const st of map.streams) {
        const pts = st.pts.filter(([x]) => x <= revealX);
        if (pts.length < 2) continue;
        ctx.globalAlpha = activeField === "ALL" || activeField === st.field ? 0.22 : 0.05;
        ctx.strokeStyle = tone(st.hex);
        ctx.beginPath();
        pts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.stroke();
      }

      // Ideas tied to the papers they build on: faint arcs, bright when lit.
      for (const [p, i] of map.links) {
        const A = map.at[p];
        const B = map.at[i];
        if (Math.max(A.x, B.x) > revealX) continue;
        const lit = related.has(p) && related.has(i);
        ctx.globalAlpha = !shown(p) && !shown(i) ? 0.04 : lit ? 0.9 : 0.16;
        ctx.strokeStyle = lit ? BRIGHT : tone(B.hex);
        ctx.beginPath();
        ctx.moveTo(A.x, A.y);
        ctx.quadraticCurveTo((A.x + B.x) / 2, Math.min(A.y, B.y) - 24, B.x, B.y);
        ctx.stroke();
      }

      // The dots. Older ones fade; other fields dim when one is picked; pointing at a post dims the rest.
      for (const d of map.dots) {
        if (d.x > revealX) continue;
        let alpha = (1 - map.density * 0.58 * (1 - d.t)) * Math.min(1, (revealX - d.x) / 40);
        if (!shown(d.item)) alpha *= 0.12;
        else if (hover && !related.has(d.item)) alpha *= 0.3;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = tone(d.hex);
        ctx.shadowColor = d.hex;
        ctx.shadowBlur = d.section || day ? 0 : 10; // (a glow is light: none in day)
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;

      // With only a few posts, every post gets a small label beside it.
      if (map.sparse) {
        ctx.font = `11.5px ${mono}`;
        ctx.fillStyle = MUTED;
        ctx.textBaseline = "middle";
        for (const [key, d] of Object.entries(map.at)) {
          const i = Number(key);
          if (i === target || d.x > revealX || !shown(i)) continue;
          const right = d.x < w - 200;
          ctx.textAlign = right ? "left" : "right";
          ctx.globalAlpha = hover && !related.has(i) ? 0.35 : 0.9;
          ctx.fillText(fit(ctx, items[i].title, 190), d.x + (right ? d.r + 8 : -d.r - 8), d.y);
        }
      }

      if (a.reveal < 1) return;

      // The lit post: a ring, then the bright climb through one node per section up to the title line.
      const T = map.at[target];
      const item = items[target];
      const dir = T.x < w * 0.72 ? 1 : -1;
      const x1 = T.x + dir * Math.min(70, Math.max(24, (T.y - TOP) * 0.45));
      const curve = climbPath(T.x, T.y - T.r - 3, x1, TOP);
      const c = smooth(a.climb);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = BRIGHT;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(T.x, T.y, T.r + 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      for (let k = 0; k <= 48 * c; k++) {
        const [px, py] = curve(k / 48);
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      const nodes = Math.min(8, Math.max(2, item.sections.length));
      ctx.fillStyle = BRIGHT;
      for (let k = 1; k <= nodes; k++) {
        const u = k / (nodes + 1);
        if (u > c) break;
        const [px, py] = curve(u);
        ctx.beginPath();
        ctx.arc(px, py, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
      if (c < 1) return;
      ctx.shadowColor = BRIGHT;
      ctx.shadowBlur = day ? 0 : 8;
      ctx.beginPath();
      ctx.arc(x1, TOP + 0.5, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Its title above the line, written like the rest of the site: \paper[biology] · nov 28, then the title.
      const kind = kindOf(item);
      const when = new Date(item.date);
      const meta = `\\${kind}[${item.field.toLowerCase()}] · ${MONTHS[when.getMonth()]} ${when.getDate()}`;
      const title = hover?.section ? `${item.title} — ${hover.section}` : item.title;
      const left = x1 < w * 0.58;
      const room = left ? w - x1 - 22 : x1 - 22;
      ctx.textAlign = left ? "left" : "right";
      ctx.textBaseline = "alphabetic";
      const tx = left ? x1 + 10 : x1 - 10;
      ctx.font = `11.5px ${mono}`;
      ctx.fillStyle = MUTED;
      ctx.fillText(fit(ctx, meta, room), tx, TOP - 30);
      ctx.font = `14px ${mono}`;
      ctx.fillStyle = BRIGHT;
      ctx.fillText(fit(ctx, title, room), tx, TOP - 11);
    };

    let frame = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      if (a.reveal < 1) a.reveal = Math.min(1, a.reveal + dt / 1200);
      else if (a.climb < 1) a.climb = Math.min(1, a.climb + dt / (hover ? 280 : 700));
      paint();
      if (a.reveal < 1 || a.climb < 1) frame = requestAnimationFrame(step);
    };
    paint();
    if (a.reveal < 1 || a.climb < 1) frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [map, w, h, hover, activeField, items, repaint]);

  // The post under the pointer (within 12px). A section dot counts as its paper, plus which section.
  function hit(clientX: number, clientY: number): { item: number; section?: string } | null {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || !map) return null;
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    let best: Dot | null = null;
    let bestD = 12 * 12;
    for (const d of map.dots) {
      if (activeField !== "ALL" && items[d.item].field !== activeField) continue;
      const dist = (d.x - x) ** 2 + (d.y - y) ** 2 - (d.section ? 0 : 20); // big dots win close calls
      if (dist < bestD) {
        best = d;
        bestD = dist;
      }
    }
    return best ? { item: best.item, section: best.section } : null;
  }

  function open(i: number) {
    const href = items[i]?.href;
    if (!href) return;
    if (href.startsWith("#")) document.querySelector(href)?.scrollIntoView({ behavior: "smooth", block: "start" });
    else router.push(href);
  }

  return (
    <div>
      <div ref={wrapRef} className="relative" style={{ height: h }}>
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className={hover ? "cursor-pointer" : ""}
          onPointerMove={(e) => {
            const next = hit(e.clientX, e.clientY);
            if (next?.item !== hover?.item || next?.section !== hover?.section) setHover(next);
          }}
          onPointerLeave={() => setHover(null)}
          onClick={(e) => {
            const at = hit(e.clientX, e.clientY);
            if (at) open(at.item);
          }}
        />
      </div>

      <FieldLegend items={items} activeField={activeField} onPickField={onPickField} />
    </div>
  );
}

// Legend: one dot per field, with how many posts it has. Click to show only that field. (The nebula uses it too.)
export function FieldLegend({ items, activeField, onPickField }: { items: CloudItem[]; activeField: string; onPickField: (field: string) => void }) {
  const day = useTheme() === "white"; // (no glow round the dots in day)
  const fields = FIELDS.filter((f) => items.some((i) => i.field === f));
  const counts: Record<string, number> = {};
  for (const i of items) counts[i.field] = (counts[i.field] ?? 0) + 1;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-[13px]">
      <button type="button" onClick={() => onPickField("ALL")} aria-pressed={activeField === "ALL"} className={activeField === "ALL" ? "text-paper" : "text-muted hover:text-paper"}>
        all
      </button>
      {fields.map((f) => {
        const on = activeField === "ALL" || activeField === f;
        return (
          <button key={f} type="button" aria-pressed={activeField === f} onClick={() => onPickField(activeField === f ? "ALL" : f)} className="group flex items-center gap-2">
            <span aria-hidden="true" className="h-2 w-2 rounded-full transition-opacity" style={{ background: fieldMark(f), boxShadow: day ? undefined : `0 0 8px ${fieldMark(f)}`, opacity: on ? 1 : 0.3 }} />
            <span className={on ? "text-soft group-hover:text-paper" : "text-muted group-hover:text-soft"}>{f.toLowerCase()}</span>
            <span className="text-muted">{counts[f]}</span>
          </button>
        );
      })}
    </div>
  );
}
