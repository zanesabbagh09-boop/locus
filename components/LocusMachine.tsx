"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FIELDS, fieldHex } from "@/lib/fields";
import { FieldLegend, timeTicks, type CloudItem } from "@/components/PointCloud";

// \locus: a writing machine.
// The map is a ruled sheet: one ruled line per field (named in the margin), time running left to right,
// every post written on its field's line. Papers are small pages, ideas are dots, and a curve runs from
// each idea back to the paper it builds on.
// A pen on a gantry, like a plotter, first writes the whole sheet in one quick pass, then reads it back:
// it travels to each post, inks it, writes its name beside it, and moves on to the next.
// The stroke its tip leaves behind is the locus of the pen: one continuous line through everything.
// Point at a post (here, or its tile in the feed below) and the pen goes straight there and holds.
// Click one and the page finds it in the feed.

type Glyph = { item: number; x: number; y: number; lane: number; paper: boolean; hex: string; h: number; pw: number; r: number; lines: number };
type Sheet = {
  glyphs: Glyph[];
  lanes: { field: string; y: number }[];
  ticks: { x: number; label: string }[];
  links: [number, number][]; // [paper glyph, idea glyph]
  written: number[]; // glyphs oldest → newest: the order the first pass writes them in
  home: [number, number]; // where the pen parks: the locus mark in the margin
  left: number; // the margin line
  right: number;
  top: number; // the first ruled line
  base: number; // the time axis
  height: number;
  counts: { papers: number; ideas: number; sections: number };
};

const DAY = 86_400_000;
const GAP = 52; // between ruled lines
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
// Short field names for the margin on phones.
const SHORT: Record<string, string> = { Mathematics: "math", Physics: "phys", "Computer Science": "cs", Economics: "econ", Biology: "bio", Psychology: "psych", Philosophy: "phil", Other: "other" };
const kindOf = (item: CloudItem) => item.kind ?? (item.href?.startsWith("/p/") ? "paper" : "idea");
const ease = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2); // slow, fast, slow: like a motor
const clamp01 = (u: number) => Math.min(1, Math.max(0, u));

function layout(items: CloudItem[], w: number): Sheet {
  const narrow = w < 640;
  const left = narrow ? 64 : 168;
  const right = w - 14;
  const fields: string[] = FIELDS.filter((f) => items.some((i) => i.field === f));
  const lanesFor = fields.length ? fields : ["Other"];
  const top = 132; // the first ruled line: room above it for the readouts and the pen's carriage
  const lanes = lanesFor.map((field, k) => ({ field, y: top + k * GAP }));
  const laneOf = (f: string) => {
    const k = lanesFor.indexOf(f);
    return k >= 0 ? k : lanesFor.length - 1;
  };
  const base = top + (lanes.length - 1) * GAP + 40;
  const height = base + 44;

  const dates = items.map((i) => i.date);
  const first = Math.min(...dates);
  const last = Math.max(...dates);
  const pad = Math.max((last - first) * 0.04, DAY * 0.75);
  const t0 = first - pad;
  const t1 = last + pad;
  const x0 = left + 26;
  const sx = (t: number) => x0 + ((t - t0) / (t1 - t0)) * (right - 12 - x0);

  const big = items.length <= 12 ? 1.4 : 1; // a sheet with only a few posts writes them bigger
  const glyphs: Glyph[] = items.map((item, i) => {
    const paper = kindOf(item) === "paper";
    const lane = laneOf(item.field);
    const h = paper ? (12 + Math.min(item.sections.length, 6)) * big : 0;
    return { item: i, x: sx(item.date), y: lanes[lane].y, lane, paper, hex: fieldHex(item.field), h, pw: 9 * big, r: 3.2 * big, lines: Math.min(4, Math.max(2, item.sections.length)) };
  });
  // Posts on the same line never overlap: nudge them apart, left to right.
  for (let k = 0; k < lanes.length; k++) {
    const row = glyphs.filter((g) => g.lane === k).sort((a, b) => a.x - b.x);
    for (let j = 1; j < row.length; j++) row[j].x = Math.max(row[j].x, row[j - 1].x + 13);
    const over = row.length ? row[row.length - 1].x - (right - 6) : 0;
    if (over > 0) for (const g of row) g.x = Math.max(x0, g.x - over);
  }

  const index = new Map(items.map((item, i) => [item.id, i]));
  const links: [number, number][] = [];
  items.forEach((item, i) => {
    for (const target of item.links ?? []) {
      const j = index.get(target);
      if (j !== undefined) links.push([j, i]);
    }
  });

  const papers = items.filter((i) => kindOf(i) === "paper");
  return {
    glyphs,
    lanes,
    ticks: timeTicks(t0, t1, Math.max(2, Math.floor((right - x0) / 110))).map(({ t, label }) => ({ x: sx(t), label })),
    links,
    written: glyphs.map((_, i) => i).sort((a, b) => items[a].date - items[b].date),
    home: [left, 22],
    left,
    right,
    top,
    base,
    height,
    counts: { papers: papers.length, ideas: items.length - papers.length, sections: papers.reduce((s, p) => s + p.sections.length, 0) },
  };
}

function fit(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(s + "…").width > max) s = s.slice(0, -1);
  return s.trimEnd() + "…";
}

export default function LocusMachine({
  items,
  activeField,
  onPickField,
  focus,
  onPickPost,
}: {
  items: CloudItem[];
  activeField: string;
  onPickField: (field: string) => void;
  focus?: { readonly current: string | null }; // the post you're pointing at in the feed: the pen goes there too
  onPickPost?: (id: string) => boolean; // a click on a post; true when the page showed it (in the feed)
}) {
  const router = useRouter();
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [w, setW] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const sheet = useMemo(() => (w > 0 && items.length > 0 ? layout(items, w) : null), [items, w]);
  const h = sheet?.height ?? 320;

  const live = useRef({ hover: null as number | null, field: activeField, visible: true });
  useEffect(() => {
    live.current.hover = hover;
    live.current.field = activeField;
  }, [hover, activeField]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const size = new ResizeObserver(([entry]) => setW(Math.round(entry.contentRect.width)));
    size.observe(el);
    const seen = new IntersectionObserver(([entry]) => (live.current.visible = entry.isIntersecting));
    seen.observe(el);
    return () => {
      size.disconnect();
      seen.disconnect();
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !sheet) return;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = w * ratio;
    canvas.height = h * ratio;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const { glyphs } = sheet;
    const newestFirst = [...sheet.written].reverse();

    // ---- the machine's state ----
    let clock = 0;
    let mode: "write" | "read" | "hold" = still ? "read" : "write";
    const inked = new Float32Array(glyphs.length).fill(still ? 1 : 0); // 0 = not written yet … 1 = fully inked
    let pen: [number, number] = [...sheet.home];
    // The pen's current move: a curve from one point to another (control point in the middle, pushed to one side).
    let move = { from: [...sheet.home] as [number, number], to: [...sheet.home] as [number, number], ctrl: [...sheet.home] as [number, number], start: 0, ms: 1 };
    let side = 1; // which way the next swoop bends: alternates, so the trail reads like handwriting
    let target = -1; // the glyph being read
    let arrived = 0; // when the pen reached it
    let step = 0; // place in the reading order
    let writeStep = 0; // place in the first pass
    let leaveAt = Infinity;
    let lastHover: number | null = null;
    const trail: { x: number; y: number; t: number }[] = []; // the locus of the pen
    const notes: { g: number; t: number }[] = []; // names already written, drying
    const shown = (g: number) => live.current.field === "ALL" || items[glyphs[g].item].field === live.current.field;
    // The post you're pointing at: on the sheet, else its tile in the feed (glyph i is item i).
    const index = new Map(items.map((item, i) => [item.id, i]));
    const pointed = (): number | null => {
      if (live.current.hover !== null) return live.current.hover;
      const g = focus?.current ? index.get(focus.current) : undefined;
      return g !== undefined && shown(g) ? g : null;
    };

    const curveTo = (to: [number, number], ms: number, lift?: number) => {
      const [x0, y0] = pen;
      const d = Math.hypot(to[0] - x0, to[1] - y0) || 1;
      let ctrl: [number, number];
      if (lift !== undefined) {
        ctrl = [(x0 + to[0]) / 2, Math.min(y0, to[1]) - lift]; // over the top, like the curve between an idea and its paper
      } else {
        side = -side;
        const k = side * Math.min(80, d * 0.28);
        ctrl = [(x0 + to[0]) / 2 + (-(to[1] - y0) / d) * k, (y0 + to[1]) / 2 + ((to[0] - x0) / d) * k];
      }
      move = { from: [x0, y0], to, ctrl, start: clock, ms };
    };
    const travel = (to: [number, number], speed: number, lift?: number) => {
      const d = Math.hypot(to[0] - pen[0], to[1] - pen[1]);
      curveTo(to, Math.max(140, Math.min(1100, d * speed)), lift);
    };
    const spot = (g: number): [number, number] => [glyphs[g].x, glyphs[g].y - (glyphs[g].paper ? glyphs[g].h + 6 : glyphs[g].r * 2 + 4)];
    const nextRead = () => {
      // the next post to read: newest first, skipping fields that are filtered out
      for (let k = 0; k < newestFirst.length; k++) {
        const g = newestFirst[(step + k) % newestFirst.length];
        if (shown(g)) {
          step = (step + k + 1) % newestFirst.length;
          return g;
        }
      }
      return -1;
    };
    const beginRead = (g: number, speed = 1.3) => {
      const before = target;
      if (before >= 0) notes.push({ g: before, t: clock });
      target = g;
      if (g < 0) return;
      // going between an idea and the paper it builds on, the pen follows the curve between them
      const linked = sheet.links.some(([p, i]) => (p === before && i === g) || (i === before && p === g));
      travel(spot(g), speed, linked ? 30 : undefined);
      arrived = Infinity;
      leaveAt = Infinity;
    };
    if (still) {
      target = newestFirst[0];
      pen = spot(target);
      arrived = 0;
    }

    const paint = () => {
      const css = getComputedStyle(document.documentElement);
      const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
      const BRIGHT = v("--color-bright", "#fdf6e3");
      const FAINT = v("--color-faint", "#586e75");
      const MUTED = v("--color-muted", "#839496");
      const SOFT = v("--color-soft", "#93a1a1");
      const ACCENT = v("--color-accent", "#ffc53d");
      const INK = v("--color-ink", "#002b36");
      const mono = v("--font-cm-mono", "ui-monospace, monospace");
      const tone = (hex: string) => hex; // field colors as they are (both themes are dark)
      const field = live.current.field;
      const pointing = pointed();
      const { left, right, base } = sheet;
      const t = clock;

      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.globalAlpha = 1;
      ctx.lineWidth = 1;

      // Graph paper: a faint dot every 18px.
      ctx.fillStyle = FAINT;
      ctx.globalAlpha = 0.22;
      for (let x = left + 18; x < right; x += 18) for (let y = 60; y < base; y += 18) ctx.fillRect(x, y, 1, 1);

      // The margin line, and one ruled line per field, named in the margin.
      ctx.globalAlpha = 0.45;
      ctx.strokeStyle = "#dc322f";
      ctx.beginPath();
      ctx.moveTo(left + 0.5, 44);
      ctx.lineTo(left + 0.5, base);
      ctx.stroke();
      ctx.font = `12px ${mono}`;
      ctx.textBaseline = "middle";
      ctx.textAlign = "right";
      for (const lane of sheet.lanes) {
        const on = field === "ALL" || field === lane.field;
        ctx.globalAlpha = on ? 0.5 : 0.15;
        ctx.strokeStyle = FAINT;
        ctx.beginPath();
        ctx.moveTo(left, lane.y + 0.5);
        ctx.lineTo(right, lane.y + 0.5);
        ctx.stroke();
        ctx.globalAlpha = on ? 1 : 0.3;
        ctx.fillStyle = tone(fieldHex(lane.field));
        ctx.beginPath();
        ctx.arc(left - 14, lane.y, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = on ? SOFT : FAINT;
        const name = lane.field.toLowerCase();
        ctx.fillText(w < 640 ? (SHORT[lane.field] ?? name) : name, left - 24, lane.y);
      }

      // Time, along the bottom.
      ctx.globalAlpha = 1;
      ctx.strokeStyle = FAINT;
      ctx.beginPath();
      ctx.moveTo(left, base + 0.5);
      ctx.lineTo(right, base + 0.5);
      ctx.stroke();
      ctx.textBaseline = "top";
      ctx.textAlign = "center";
      ctx.fillStyle = MUTED;
      for (const tick of sheet.ticks) {
        ctx.beginPath();
        ctx.moveTo(tick.x + 0.5, base);
        ctx.lineTo(tick.x + 0.5, base + 5);
        ctx.stroke();
        ctx.fillText(tick.label, tick.x, base + 10);
      }

      // Curves from each idea back to the paper it builds on.
      for (const [p, i] of sheet.links) {
        const ink = Math.min(inked[p], inked[i]);
        if (ink <= 0) continue;
        const A = glyphs[p];
        const B = glyphs[i];
        const lit = target === p || target === i;
        ctx.globalAlpha = (lit ? 0.9 : 0.3) * ink * (shown(p) || shown(i) ? 1 : 0.2);
        ctx.strokeStyle = lit ? BRIGHT : tone(B.hex);
        ctx.setLineDash(lit ? [] : [3, 4]);
        const ay = A.y - A.h - 2;
        const by = B.y - 4;
        ctx.beginPath();
        ctx.moveTo(A.x, ay);
        ctx.quadraticCurveTo((A.x + B.x) / 2, Math.min(ay, by) - 30, B.x, by);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // The locus of the pen: its trail, fading with age.
      if (trail.length > 1) {
        ctx.strokeStyle = ACCENT;
        ctx.lineWidth = 1;
        for (let k = 1; k < trail.length; k++) {
          const age = (t - trail[k].t) / (mode === "write" ? 1800 : 9000);
          if (age > 1) continue;
          ctx.globalAlpha = (1 - age) * 0.5;
          ctx.beginPath();
          ctx.moveTo(trail[k - 1].x, trail[k - 1].y);
          ctx.lineTo(trail[k].x, trail[k].y);
          ctx.stroke();
        }
        ctx.lineWidth = 1;
      }

      // The posts. Papers are little pages whose lines fill in as they're inked; ideas are dots.
      for (let g = 0; g < glyphs.length; g++) {
        const ink = inked[g];
        if (ink <= 0) continue;
        const G = glyphs[g];
        const on = shown(g);
        const lit = g === target || g === pointing;
        ctx.globalAlpha = (on ? 1 : 0.15) * Math.min(1, ink * 1.5);
        const color = tone(G.hex);
        if (G.paper) {
          const pw = G.pw;
          ctx.strokeStyle = color;
          ctx.fillStyle = INK;
          ctx.lineWidth = lit ? 1.6 : 1.2;
          ctx.beginPath();
          ctx.rect(G.x - pw / 2, G.y - G.h, pw, G.h);
          ctx.fill();
          ctx.stroke();
          ctx.lineWidth = 1;
          // its lines of text, written one after another
          const lines = Math.floor(G.lines * clamp01((ink - 0.35) / 0.65) + 1e-6);
          ctx.fillStyle = color;
          const gap = Math.max(3, (G.h - 6) / (G.lines + 1));
          for (let k = 0; k < lines; k++) ctx.fillRect(G.x - pw / 2 + 2, G.y - G.h + 3 + k * gap, k === lines - 1 ? pw * 0.35 : pw - 4, 1);
        } else {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(G.x, G.y - G.r - 0.5, lit ? G.r + 0.8 : G.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Names already written, drying: they fade out after the pen moves on.
      ctx.textBaseline = "alphabetic";
      ctx.textAlign = "left";
      for (const n of notes) {
        const age = (t - n.t) / 2600;
        if (age >= 1 || n.g === target) continue;
        const G = glyphs[n.g];
        ctx.globalAlpha = (1 - age) * 0.5;
        ctx.font = `12.5px ${mono}`;
        ctx.fillStyle = SOFT;
        const leftSide = G.x > right - 260;
        ctx.textAlign = leftSide ? "right" : "left";
        ctx.fillText(fit(ctx, items[G.item].title, leftSide ? G.x - left - 24 : right - G.x - 20), leftSide ? G.x - 12 : G.x + 12, G.y - (G.paper ? G.h : 6) - 10);
      }
      while (notes.length && t - notes[0].t > 2600) notes.shift();

      // The pen: a gantry across the sheet, a carriage on top, and the tip.
      const [px, py] = pen;
      ctx.globalAlpha = 0.16;
      ctx.strokeStyle = BRIGHT;
      ctx.beginPath();
      ctx.moveTo(px + 0.5, 50);
      ctx.lineTo(px + 0.5, base);
      ctx.stroke();
      ctx.globalAlpha = 0.07;
      ctx.beginPath();
      ctx.moveTo(left, py + 0.5);
      ctx.lineTo(right, py + 0.5);
      ctx.stroke();
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = BRIGHT;
      ctx.fillRect(px - 8, 45, 16, 5);
      const writing = target >= 0 && t >= arrived && t < leaveAt;
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(px, py, 2.6, 0, Math.PI * 2);
      ctx.fill();
      if (writing || mode === "hold") {
        ctx.strokeStyle = BRIGHT;
        ctx.globalAlpha = still ? 0.8 : 0.45 + 0.35 * Math.sin(t / 160);
        ctx.beginPath();
        ctx.arc(px, py, 6.5, 0, Math.PI * 2);
        ctx.stroke();
      }

      // What the pen is writing: the post's kind, field and date, then its name, typed out beside it.
      if (target >= 0 && t >= arrived) {
        const G = glyphs[target];
        const item = items[G.item];
        const when = new Date(item.date);
        const meta = `\\${kindOf(item)}[${item.field.toLowerCase()}] · ${MONTHS[when.getMonth()]} ${when.getDate()}`;
        const since = t - arrived;
        const typed = still || mode === "hold" ? 1e9 : Math.floor(since / 20);
        const leftSide = G.x > right - 260;
        const room = leftSide ? G.x - left - 24 : right - G.x - 20;
        const lx = leftSide ? G.x - 12 : G.x + 12;
        const ly = G.y - (G.paper ? G.h : 6) - 10;
        ctx.textAlign = leftSide ? "right" : "left";
        ctx.font = `11.5px ${mono}`;
        const metaText = fit(ctx, meta, room);
        ctx.font = `14px ${mono}`;
        const titleText = fit(ctx, item.title, room);
        const shownTitle = titleText.slice(0, Math.max(0, typed - metaText.length));
        // each word gets a halo of paper color, so rules and posts don't run through it
        const halo = (text: string, x: number, y: number) => {
          ctx.lineWidth = 5;
          ctx.lineJoin = "round";
          ctx.strokeStyle = INK;
          ctx.strokeText(text, x, y);
          ctx.fillText(text, x, y);
          ctx.lineWidth = 1;
        };
        ctx.globalAlpha = 1;
        ctx.font = `11.5px ${mono}`;
        ctx.fillStyle = MUTED;
        halo(metaText.slice(0, typed), lx, ly - 18);
        ctx.font = `14px ${mono}`;
        ctx.fillStyle = BRIGHT;
        halo(shownTitle + (shownTitle.length < titleText.length && Math.floor(t / 280) % 2 ? "▍" : ""), lx, ly);
      }

      // The pen's home: the locus mark (12 dots around one) at the top of the margin. It turns while the pen is out.
      const [hx, hy] = sheet.home;
      ctx.fillStyle = ACCENT;
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2 + (still ? 0 : t / 2400);
        ctx.globalAlpha = 0.5 + 0.5 * ((Math.sin(a) + 1) / 2);
        ctx.beginPath();
        ctx.arc(hx + Math.cos(a) * 9, hy + Math.sin(a) * 9, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(hx, hy, 1.8, 0, Math.PI * 2);
      ctx.fill();

      // Readouts: the machine's name, what it's doing, what's on the sheet, and where the pen is.
      ctx.textBaseline = "alphabetic";
      ctx.textAlign = "left";
      ctx.font = `13px ${mono}`;
      ctx.fillStyle = BRIGHT;
      ctx.fillText("\\locus", hx + 20, hy + 4);
      ctx.font = `11.5px ${mono}`;
      ctx.fillStyle = MUTED;
      const { papers, ideas, sections } = sheet.counts;
      if (w >= 640) ctx.fillText(`${papers} papers · ${sections} sections · ${ideas} ideas`, hx + 110, hy + 4);
      ctx.textAlign = "right";
      const status = `\\${mode}`;
      ctx.fillStyle = SOFT;
      ctx.fillText(status, right, hy + 4);
      const sw = ctx.measureText(status).width;
      ctx.globalAlpha = mode === "hold" || still ? 1 : 0.35 + 0.65 * Math.abs(Math.sin(t / 420));
      ctx.fillStyle = mode === "write" ? "#dc322f" : mode === "hold" ? BRIGHT : ACCENT;
      ctx.beginPath();
      ctx.arc(right - sw - 10, hy, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = FAINT;
      if (w >= 640) ctx.fillText(`x ${String(Math.round(px - left)).padStart(4, "0")}  y ${String(Math.round(base - py)).padStart(4, "0")}`, right - sw - 26, hy + 4);
    };

    let frame = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(50, now - last);
      last = now;
      if (live.current.visible) {
        clock += dt;
        const t = clock;
        const hv = pointed();

        // You point at a post: the pen goes straight there and holds.
        if (hv !== lastHover) {
          if (hv !== null) {
            mode = "hold";
            for (let g = 0; g < inked.length; g++) inked[g] = 1; // finish the first pass at once
            beginRead(hv, 0.45);
          } else if (mode === "hold") {
            mode = "read";
            leaveAt = t + 600; // linger a moment, then carry on reading
          }
          lastHover = hv;
        }

        // Move the pen along its path (a gentle arc when it follows a curve), leaving its trail.
        const u = clamp01((t - move.start) / move.ms);
        const e = ease(u);
        const mx = (1 - e) * (1 - e) * move.from[0] + 2 * (1 - e) * e * move.ctrl[0] + e * e * move.to[0];
        const my = (1 - e) * (1 - e) * move.from[1] + 2 * (1 - e) * e * move.ctrl[1] + e * e * move.to[1];
        pen = [mx, my];
        const lastPoint = trail[trail.length - 1];
        if (!lastPoint || Math.hypot(lastPoint.x - mx, lastPoint.y - my) > 2) trail.push({ x: mx, y: my, t });
        while (trail.length > 1600 || (trail.length && t - trail[0].t > 9000)) trail.shift();

        if (mode === "write") {
          // The first pass: a quick run through every post, oldest to newest, inking each one.
          if (u >= 1) {
            if (writeStep > 0) inked[sheet.written[writeStep - 1]] = Math.max(inked[sheet.written[writeStep - 1]], 0.01);
            if (writeStep < sheet.written.length) {
              const g = sheet.written[writeStep++];
              const to = spot(g);
              const d = Math.hypot(to[0] - pen[0], to[1] - pen[1]);
              curveTo(to, Math.max(18, Math.min(260, d * 0.35, 2800 / sheet.written.length)));
            } else {
              mode = "read";
              inked.fill(1);
              trail.length = 0; // a clean start for reading
              beginRead(nextRead());
            }
          }
          for (const g of sheet.written.slice(0, writeStep)) if (inked[g] > 0 && inked[g] < 1) inked[g] = Math.min(1, inked[g] + dt / 300);
        } else if (target >= 0) {
          if (u >= 1 && arrived === Infinity) {
            arrived = t;
            inked[target] = Math.min(inked[target], 0.35); // re-ink it: its lines fill in again as the name is written
            const title = items[glyphs[target].item].title;
            if (mode === "read") leaveAt = t + 450 + (title.length + 30) * 20 + 1400;
          }
          if (t >= arrived && inked[target] < 1) inked[target] = Math.min(1, inked[target] + dt / 450);
          if (mode === "read" && t >= leaveAt) beginRead(nextRead());
        } else if (mode === "read") {
          beginRead(nextRead());
        }
        paint();
      }
      frame = requestAnimationFrame(loop);
    };
    if (still) {
      paint();
      const repaint = () => {
        const hv = pointed();
        target = hv ?? newestFirst[0];
        pen = spot(target);
        paint();
      };
      window.addEventListener("locus-machine-repaint", repaint);
      window.addEventListener("locus-focus", repaint); // pointing at a tile in the feed
      return () => {
        window.removeEventListener("locus-machine-repaint", repaint);
        window.removeEventListener("locus-focus", repaint);
      };
    }
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [sheet, items, w, h, focus]);

  useEffect(() => {
    window.dispatchEvent(new Event("locus-machine-repaint"));
  }, [hover, activeField]);

  // The post under the pointer: within 12px of its page or dot.
  function hit(clientX: number, clientY: number): number | null {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || !sheet) return null;
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    let best: number | null = null;
    let bestD = 12 * 12;
    sheet.glyphs.forEach((g, i) => {
      if (activeField !== "ALL" && items[g.item].field !== activeField) return;
      const cy = g.paper ? g.y - g.h / 2 : g.y - 3.5;
      const d = (g.x - x) ** 2 + (cy - y) ** 2;
      if (d < bestD) {
        best = i;
        bestD = d;
      }
    });
    return best;
  }

  function open(g: number) {
    const item = sheet ? items[sheet.glyphs[g].item] : undefined;
    if (!item) return;
    if (onPickPost?.(item.id)) return; // the page found it in the feed
    if (!item.href) return;
    if (item.href.startsWith("#")) document.querySelector(item.href)?.scrollIntoView({ behavior: "smooth", block: "center" });
    else router.push(item.href);
  }

  return (
    <div>
      <div ref={wrapRef} className="relative" style={{ height: h }}>
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className={hover !== null ? "cursor-pointer" : ""}
          onPointerMove={(e) => {
            const next = hit(e.clientX, e.clientY);
            if (next !== hover) setHover(next);
          }}
          onPointerLeave={() => setHover(null)}
          onClick={(e) => {
            const at = hit(e.clientX, e.clientY);
            if (at !== null) open(at);
          }}
        />
      </div>
      <FieldLegend items={items} activeField={activeField} onPickField={onPickField} />
    </div>
  );
}
