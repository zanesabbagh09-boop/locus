"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import MathText from "@/components/MathText";
import LoadError from "@/components/LoadError";
import { FIELDS, fieldColor, fieldHex } from "@/lib/fields";
import { useFieldColors } from "@/lib/fieldColors";
import { useTheme } from "@/lib/useTheme";
import { builtOn, familyOf, loadRiver, riverFromLocus, type River } from "@/lib/locus/river";
import type { LocusSample } from "@/lib/locus/demo";
import ViewSwitch from "./ViewSwitch";
import Waiting from "@/components/Waiting";

// \locus, the river view (/locus?view=river): every paper on locus along time (months, left to right) and across the
// fields (a band each). A line runs from each paper to every paper it built on, in the newer one's field color, and a
// dot is bigger the more papers have been built on it. Point at a paper (or tap it, or walk them with the arrow keys)
// and its whole family stays lit: everything it built on, and everything built on it, all the way along.
//
// Drawn on two canvases: the river once (it only changes with the size, the theme or the colors), and above it, the
// family of the paper being pointed at, over a wash of the page's color. So pointing costs a few dots, not two thousand.
//
// With `sample` (the about page, components/about/Grow.tsx) it draws a made-up locus instead, inside its box: nothing
// is fetched, there's no header, it fits its box's width and height, nothing opens (the papers aren't real), and only
// the papers published by `sample.until` are drawn, on the whole sample's months.

const FEW = 10; // fewer papers than this and the river says it's still filling in
const month = (t: number) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
};
const addMonths = (t: number, n: number) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth() + n, 1).getTime();
};
const shortMonth = (t: number) => new Date(t).toLocaleDateString("en-US", { month: "short" }).toLowerCase();
const longDate = (t: number) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }).toLowerCase();
// Where in its band a paper sits: from its id, so it stays put from one visit to the next.
const spot = (id: string) => {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
};
const css = (name: string, fallback: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

export default function RiverView({ sample }: { sample?: LocusSample } = {}) {
  const router = useRouter();
  const day = useTheme() === "white";
  const hues = useFieldColors();
  const [loaded, setLoaded] = useState<{ river: River; at: number; demo?: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [pointed, setActive] = useState<number | null>(null); // the paper whose family is lit
  const [held, setHeld] = useState(false); // chosen by a tap or a key (it stays), not just pointed at
  const [frameW, setFrameW] = useState(0);
  const [phone, setPhone] = useState(false);
  const [bandH, setBandH] = useState(56);

  const [sampleData, sampleAt] = [sample?.data, sample?.at];
  useEffect(() => {
    let cancelled = false;
    if (sampleData && sampleAt !== undefined) {
      const frame = requestAnimationFrame(() => !cancelled && setLoaded({ river: riverFromLocus(sampleData), at: sampleAt }));
      return () => {
        cancelled = true;
        cancelAnimationFrame(frame);
      };
    }
    // /locus?view=river&demo=2000, in development only: made-up papers (lib/locus/demo.ts), never saved.
    const asked = process.env.NODE_ENV !== "production" ? Number(new URLSearchParams(window.location.search).get("demo")) : 0;
    if (process.env.NODE_ENV !== "production" && asked > 0) {
      import("@/lib/locus/demo").then(({ demoLocus }) => {
        if (cancelled) return;
        const at = Date.now();
        const river = riverFromLocus(demoLocus(asked, at));
        setLoaded({ river, at, demo: river.papers.length });
      });
    } else {
      loadRiver(attempt > 0).then(
        (river) => !cancelled && setLoaded({ river, at: Date.now() }),
        () => !cancelled && setFailed(true),
      );
    }
    return () => {
      cancelled = true;
    };
  }, [attempt, sampleData, sampleAt]);

  // How much room there is: the frame's width, and a band's height from the window's.
  const frame = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLElement>(null);
  const boxed = !!sample;
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const measure = () => {
      setFrameW(el.clientWidth);
      const small = window.innerWidth < 640;
      setPhone(small);
      // (a sample fills its box: the bands share its height, less the months along the bottom)
      if (boxed && box.current) setBandH(Math.floor(Math.min(84, Math.max(26, (box.current.clientHeight - 64) / FIELDS.length))));
      else setBandH(small ? 48 : Math.round(Math.min(84, Math.max(44, (window.innerHeight - 250) / FIELDS.length))));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      watch.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [loaded, boxed]);

  // A sample shows only what was published by `until` (the papers come oldest first, so that's the first so many).
  const whole = loaded?.river ?? null;
  const until = sample?.until;
  const river = useMemo(() => {
    if (!whole || until === undefined) return whole;
    let n = 0;
    while (n < whole.papers.length && whole.papers[n].at <= until) n++;
    return n === whole.papers.length ? whole : { papers: whole.papers.slice(0, n).map((p) => (p.on.every((j) => j < n) ? p : { ...p, on: p.on.filter((j) => j < n) })) };
  }, [whole, until]);
  const active = pointed !== null && river && pointed < river.papers.length ? pointed : null;
  const under = useMemo(() => (river ? builtOn(river) : []), [river]);

  // Where everything goes. At least six months are shown, ending with this one.
  const layout = useMemo(() => {
    if (!river || !whole || frameW === 0) return null;
    const end = addMonths(month(loaded!.at), 1);
    const start = Math.min(month(whole.papers[0]?.at ?? end), addMonths(end, -6));
    const months: number[] = [];
    for (let m = start; m < end; m = addMonths(m, 1)) months.push(m);
    const width = boxed ? frameW : Math.max(frameW, months.length * (phone ? 58 : 40));
    const [padL, padR] = [14, 18];
    const x = (t: number) => padL + ((t - start) / (end - start)) * (width - padL - padR);
    const n = river.papers.length;
    const many = boxed ? whole.papers.length : n; // (a sample's dots keep one size as it grows)
    const base = many > 400 ? 2.2 : many > 60 ? 3 : 4;
    const xs = new Float32Array(n);
    const ys = new Float32Array(n);
    const rs = new Float32Array(n);
    river.papers.forEach((p, k) => {
      const band = Math.max(0, FIELDS.indexOf(p.field as (typeof FIELDS)[number]));
      xs[k] = x(p.at);
      ys[k] = band * bandH + bandH * (0.2 + 0.6 * spot(p.id));
      rs[k] = Math.min(16, base + 2.2 * Math.sqrt(under[k].length));
    });
    const every = Math.max(1, Math.ceil(36 / (x(addMonths(start, 1)) - x(start)))); // label every month there's room for
    return { months, x, xs, ys, rs, width, height: bandH * FIELDS.length, every };
  }, [river, whole, under, frameW, phone, bandH, loaded, boxed]);

  // On a phone the river is wider than the screen: start at its newest end.
  const started = useRef(false);
  useLayoutEffect(() => {
    if (!layout || started.current || !frame.current) return;
    started.current = true;
    frame.current.scrollLeft = frame.current.scrollWidth;
  }, [layout]);

  // The river itself.
  const base = useRef<HTMLCanvasElement>(null);
  const top = useRef<HTMLCanvasElement>(null);
  const ratio = typeof window === "undefined" ? 1 : Math.min(2, window.devicePixelRatio || 1);
  useEffect(() => {
    const canvas = base.current;
    if (!canvas || !layout || !river) return;
    const g = canvas.getContext("2d");
    if (!g) return;
    const { xs, ys, rs, width, height, months, x } = layout;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, width, height);
    // months and bands, in hairlines
    g.strokeStyle = css("--color-rule", day ? "#d9d9d9" : "#262626");
    g.lineWidth = 1;
    g.beginPath();
    for (const m of months.slice(1)) {
      const at = Math.round(x(m)) + 0.5;
      g.moveTo(at, 0);
      g.lineTo(at, height);
    }
    for (let b = 1; b < FIELDS.length; b++) {
      g.moveTo(0, b * bandH + 0.5);
      g.lineTo(width, b * bandH + 0.5);
    }
    g.stroke();
    // what built on what: one path per field (the newer paper's), curving like water between the two
    g.lineWidth = 1;
    g.globalAlpha = day ? 0.42 : 0.38;
    for (const field of FIELDS) {
      g.strokeStyle = fieldHex(field, day);
      g.beginPath();
      river.papers.forEach((p, k) => {
        if (p.field !== field) return;
        for (const j of p.on) curve(g, xs[j], ys[j], xs[k], ys[k]);
      });
      g.stroke();
    }
    // the papers, the most built-on on top
    g.globalAlpha = 0.92;
    g.strokeStyle = css("--color-ink", day ? "#ffffff" : "#000000");
    const order = river.papers.map((_, k) => k).sort((a, b) => rs[a] - rs[b]);
    for (const k of order) {
      g.fillStyle = fieldHex(river.papers[k].field, day);
      g.beginPath();
      g.arc(xs[k], ys[k], rs[k], 0, Math.PI * 2);
      g.fill();
      if (rs[k] > 3) g.stroke(); // (a thin edge of the page's color keeps touching dots apart)
    }
    g.globalAlpha = 1;
  }, [layout, river, day, hues, ratio, bandH]);

  // The family of the paper being pointed at, over a wash that sends the rest back.
  const family = useMemo(() => (river && active !== null ? familyOf(river, under, active) : null), [river, under, active]);
  useEffect(() => {
    const canvas = top.current;
    if (!canvas || !layout || !river) return;
    const g = canvas.getContext("2d");
    if (!g) return;
    const { xs, ys, rs, width, height } = layout;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, width, height);
    if (!family || active === null) return;
    g.globalAlpha = 0.84;
    g.fillStyle = css("--color-ink", day ? "#ffffff" : "#000000");
    g.fillRect(0, 0, width, height);
    g.globalAlpha = 1;
    g.lineWidth = 1.6;
    for (const k of family) {
      const p = river.papers[k];
      g.strokeStyle = fieldHex(p.field, day);
      g.beginPath();
      for (const j of p.on) if (family.has(j)) curve(g, xs[j], ys[j], xs[k], ys[k]);
      g.stroke();
    }
    for (const k of family) {
      g.fillStyle = fieldHex(river.papers[k].field, day);
      g.beginPath();
      g.arc(xs[k], ys[k], rs[k], 0, Math.PI * 2);
      g.fill();
    }
    // the paper itself, ringed in the text color
    g.strokeStyle = css("--color-paper", day ? "#000000" : "#ffffff");
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(xs[active], ys[active], rs[active] + 3.5, 0, Math.PI * 2);
    g.stroke();
  }, [family, active, layout, river, day, hues, ratio]);

  // Which paper is under a point (the nearest within reach), if any.
  const at = (px: number, py: number) => {
    if (!layout || !river) return null;
    let best: number | null = null;
    let bestD = Infinity;
    for (let k = 0; k < river.papers.length; k++) {
      const d = Math.hypot(layout.xs[k] - px, layout.ys[k] - py);
      if (d < Math.max(layout.rs[k] + 4, 9) && d < bestD) [best, bestD] = [k, d];
    }
    return best;
  };
  const pointer = useRef<string>("mouse");
  const open = (k: number) => river && !boxed && router.push(`/p/${river.papers[k].slug}`);
  const show = (k: number | null, stay: boolean) => {
    setActive(k);
    setHeld(k !== null && stay);
  };
  // keep a chosen paper in view as the keys walk along
  const reveal = (k: number) => {
    const el = frame.current;
    if (!el || !layout) return;
    const x = layout.xs[k];
    if (x < el.scrollLeft + 40 || x > el.scrollLeft + el.clientWidth - 40) el.scrollLeft = x - el.clientWidth / 2;
  };
  const key = (e: React.KeyboardEvent) => {
    if (!river || river.papers.length === 0) return;
    const last = river.papers.length - 1;
    let next: number | null = null;
    if (e.key === "ArrowRight") next = active === null ? 0 : Math.min(last, active + 1);
    else if (e.key === "ArrowLeft") next = active === null ? last : Math.max(0, active - 1);
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = last;
    else if (e.key === "Enter" && active !== null) return open(active);
    else if (e.key === "Escape") return show(null, false);
    else return;
    e.preventDefault();
    show(next, true);
    reveal(next);
  };

  const paper = river && active !== null ? river.papers[active] : null;
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const p of river?.papers ?? []) c[p.field] = (c[p.field] ?? 0) + 1;
    return c;
  }, [river]);
  const labelW = phone ? 92 : 168;
  const Frame = boxed ? "div" : "main"; // (on the about page it's a box in that page's main)
  const cardW = 264;

  return (
    <Frame className={boxed ? "absolute inset-0 bg-ink text-paper" : "min-h-screen bg-ink text-paper"}>
      {!boxed && <SiteHeader active="locus" />}
      <section ref={box} aria-label="The river" className={boxed ? "h-full overflow-y-auto px-3 pb-2 pt-4 sm:px-5" : "px-4 pb-16 pt-4 sm:px-6 sm:pt-5"}>
        {!boxed && <div className="max-w-[560px]">
          <h1 className="text-[24px] leading-[1.05] text-accent sm:text-[30px]">The river.</h1>
          <p className="mt-2 font-mono text-[11px] leading-5 text-muted">
            % every paper here, by when it was published and in which field. a line joins each paper to the papers it built on, and the more papers have built on one, the bigger its dot.
          </p>
          {river && (
            <p className="font-mono text-[11px] leading-5 text-muted">
              {river.papers.length < FEW ? "% the river fills in as people build on each other's papers." : "% point at a paper to light up its family, and press it to read it."}
            </p>
          )}
          <ViewSwitch view="river" className="mt-3" />
        </div>}

        {failed && <LoadError what="the river" onRetry={() => (setFailed(false), setAttempt((n) => n + 1))} className="mt-10 max-w-md" />}
        {!failed && !river && (
          <Waiting className="mt-16">% following the river…</Waiting>
        )}

        {river && (
          <>
            <div className={boxed ? "flex" : "mt-8 flex"}>
              {/* the fields, down the left, in their colors */}
              <ul aria-label="Fields" className="shrink-0 pr-3" style={{ width: labelW }}>
                {FIELDS.map((f) => (
                  <li key={f} className="flex flex-col justify-center font-mono leading-tight" style={{ height: bandH }}>
                    <span className="text-[11.5px] sm:text-[12.5px]" style={{ color: fieldColor(f) }}>
                      {f.toLowerCase()}
                    </span>
                    <span className="text-[11px] tabular-nums text-muted">{counts[f] ?? 0}</span>
                  </li>
                ))}
              </ul>

              {/* the river, which scrolls sideways when it's wider than the screen */}
              <div ref={frame} className="min-w-0 flex-1 overflow-x-auto overscroll-x-contain border-l border-rule">
                {layout && (
                  <div className="relative" style={{ width: layout.width }}>
                    <div
                      tabIndex={0}
                      role="application"
                      aria-roledescription="river of papers"
                      aria-label={`The river: ${river.papers.length} ${river.papers.length === 1 ? "paper" : "papers"}. Left and right arrows go through them by date, Enter opens one, Escape lets go.`}
                      onKeyDown={key}
                      className="relative cursor-default outline-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-accent"
                      style={{ height: layout.height }}
                      onPointerDown={(e) => (pointer.current = e.pointerType)}
                      onPointerMove={(e) => {
                        if (e.pointerType !== "mouse" || held) return;
                        const k = at(e.nativeEvent.offsetX, e.nativeEvent.offsetY);
                        if (k !== active) show(k, false);
                      }}
                      onPointerLeave={(e) => e.pointerType === "mouse" && !held && show(null, false)}
                      onClick={(e) => {
                        const k = at(e.nativeEvent.offsetX, e.nativeEvent.offsetY);
                        if (k === null) return show(null, false);
                        if (!boxed && (pointer.current === "mouse" || (held && k === active))) return open(k);
                        show(k, true); // a tap: show it first; a second tap opens it
                      }}
                    >
                      <canvas ref={base} width={Math.round(layout.width * ratio)} height={Math.round(layout.height * ratio)} className="absolute inset-0" style={{ width: layout.width, height: layout.height }} />
                      <canvas ref={top} width={Math.round(layout.width * ratio)} height={Math.round(layout.height * ratio)} className="absolute inset-0" style={{ width: layout.width, height: layout.height }} />
                    </div>

                    {/* the months, along the bottom */}
                    <div aria-hidden="true" className="relative h-10 border-t border-rule">
                      {layout.months.map((m, i) =>
                        i % layout.every !== 0 ? null : (
                          <span key={m} className="absolute top-1.5 whitespace-nowrap pl-1.5 font-mono text-[11px] leading-4 text-muted" style={{ left: layout.x(m) }}>
                            {shortMonth(m)}
                            {(i === 0 || new Date(m).getMonth() === 0) && <span className="block">{new Date(m).getFullYear()}</span>}
                          </span>
                        ),
                      )}
                    </div>

                    {/* the paper pointed at */}
                    {paper && active !== null && (
                      <div
                        className={`absolute z-10 border border-rule-strong bg-ink px-3 py-2.5 ${held ? "" : "pointer-events-none"}`}
                        style={{
                          width: cardW,
                          left: Math.max(4, layout.xs[active] + 16 + cardW > layout.width ? layout.xs[active] - 16 - cardW : layout.xs[active] + 16),
                          top: Math.min(Math.max(0, layout.ys[active] - 14), layout.height - 96),
                        }}
                      >
                        <p className="line-clamp-3 text-[15px] leading-snug text-paper">
                          <MathText inline text={paper.title} />
                        </p>
                        <p className="mt-1 font-mono text-[11.5px] text-muted">
                          {paper.by}, {longDate(paper.at)}
                        </p>
                        {held && !boxed && (
                          <Link href={`/p/${paper.slug}`} className="mt-2 inline-block font-mono text-[12.5px] text-accent underline-offset-4 hover:underline">
                            open it
                          </Link>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <p aria-live="polite" className="sr-only">
              {paper ? `${paper.title}, by ${paper.by}, ${longDate(paper.at)}. ${under[active!].length} built on it.` : ""}
            </p>
            {process.env.NODE_ENV !== "production" && loaded?.demo !== undefined && (
              <p className="mt-5 font-mono text-[11px] text-muted">% demo: {loaded.demo.toLocaleString()} made-up papers, kept in memory and never saved.</p>
            )}
          </>
        )}
      </section>
    </Frame>
  );
}

// A line from an older paper to a newer one, leaving and arriving level, like a river's braid.
function curve(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) {
  const mid = (x0 + x1) / 2;
  g.moveTo(x0, y0);
  g.bezierCurveTo(mid, y0, mid, y1, x1, y1);
}
