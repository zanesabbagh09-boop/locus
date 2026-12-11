"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FIELDS, fieldHex, fieldTextHex } from "@/lib/fields";
import { FIELD_COLORS_CHANGED } from "@/lib/fieldColors";
import { isDay } from "@/lib/useTheme";
import { texToPlain } from "@/lib/tex/plain";
import { FieldLegend, seededRandom, type CloudItem } from "@/components/PointCloud";
import { makeBloom, STORY, type BloomColors, type BloomStar } from "@/components/about/bloomEngine";

// Discover's map: the flower. Eight petals, one per field, and every post is a point of light resting on
// its field's petal: the oldest near the heart, the newest out at the tip. Papers are the bigger lights,
// ideas the smaller ones, and an idea is tied to the paper it builds on by a thread.
// It's really three-dimensional: drag it to turn it and tip it. Left alone it turns slowly and reads the
// posts back one at a time. Point at a post (here, or its tile in the feed) and it holds still on that one;
// click a post and the page finds it in the feed; click a field's name to filter by it.

const SCAN_EVERY = 4200; // ms the reader stays on one post
const OPEN_AT = STORY.done + 2600; // the open flower
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const kindOf = (item: CloudItem) => item.kind ?? (item.href?.startsWith("/p/") ? "paper" : "idea");
const petalOf = (field: string) => {
  const i = (FIELDS as readonly string[]).indexOf(field);
  return i < 0 ? FIELDS.length - 1 : i;
};

function fit(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(s + "…").width > max) s = s.slice(0, -1);
  return s.trimEnd() + "…";
}

// Where every post sits. Pure: the same posts always land in the same places.
function plant(items: CloudItem[]) {
  const stars: BloomStar[] = [];
  const byField = new Map<string, number[]>();
  items.forEach((item, i) => byField.set(item.field, [...(byField.get(item.field) ?? []), i]));
  const first = Math.min(...items.map((i) => i.date));
  const last = Math.max(...items.map((i) => i.date));
  const span = Math.max(1, last - first);
  const rank = new Map<number, number>(); // 0 (oldest in its field) … 1 (newest)
  for (const list of byField.values()) {
    const sorted = [...list].sort((a, b) => items[a].date - items[b].date);
    sorted.forEach((i, k) => rank.set(i, sorted.length === 1 ? 1 : k / (sorted.length - 1)));
  }
  items.forEach((item, i) => {
    const rand = seededRandom(item.id);
    const when = 0.5 * (rank.get(i) ?? 1) + 0.5 * ((item.date - first) / span); // order within the field, and the calendar
    const paper = kindOf(item) === "paper";
    stars.push({
      petal: petalOf(item.field),
      u: 0.26 + 0.68 * when,
      v: (rand() * 2 - 1) * 0.62,
      size: paper ? 3 + Math.min(1.6, item.sections.length * 0.22) : 2.1,
      alpha: paper ? 1 : 0.85,
      x: NaN,
      y: NaN,
      near: 0,
    });
  });
  const index = new Map(items.map((item, i) => [item.id, i]));
  const links: [number, number][] = [];
  items.forEach((item, i) => {
    for (const id of item.links ?? []) {
      const to = index.get(id);
      if (to !== undefined) links.push([to, i]);
    }
  });
  const order = items.map((_, i) => i).sort((a, b) => items[b].date - items[a].date); // the reader goes newest first
  return { stars, links, order, index };
}

export default function Flower({
  items,
  activeField,
  onPickField,
  focus,
  onPickPost,
  onLit,
  className = "h-[420px] sm:h-[540px]",
  legend = true,
  quiet = false,
}: {
  items: CloudItem[];
  activeField: string;
  onPickField: (field: string) => void;
  focus?: { readonly current: string | null }; // the post you're pointing at in the feed
  onPickPost?: (id: string) => boolean; // a click on a post; true when the page showed it (in the feed)
  onLit?: (id: string | null) => void; // the post the flower is showing right now
  className?: string; // the canvas's size
  legend?: boolean;
  quiet?: boolean; // small versions: no captions on the canvas
}) {
  const router = useRouter();
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const garden = useMemo(() => (items.length ? plant(items) : null), [items]);
  const [cursor, setCursor] = useState<"grab" | "grabbing" | "pointer">("grab");
  const [turned, setTurned] = useState(false); // you've dragged it: the hint can go

  // Everything the animation reads without restarting.
  const live = useRef({
    field: activeField,
    hover: null as number | null,
    yaw: 0,
    pitch: 0,
    vyaw: 0, // the spin you gave it, dying away
    dragging: false,
    visible: true,
    onLit,
    onPickField,
  });
  useEffect(() => {
    live.current.field = activeField;
    live.current.onLit = onLit;
    live.current.onPickField = onPickField;
    window.dispatchEvent(new Event("locus-flower-repaint"));
  }, [activeField, onLit, onPickField]);
  const labels = useRef<{ petal: number; x: number; y: number; w: number; h: number }[]>([]);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!wrap || !canvas || !ctx || !garden) return;
    const { stars, links, order, index } = garden;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let w = 0;
    let h = 0;
    let bloom: ReturnType<typeof makeBloom> | null = null;
    let t = calm ? OPEN_AT : STORY.bloom - 150; // it opens as the page loads
    let clock = 0; // ms the reader has been running
    let step = 0;
    let lit = -1;
    let litAt = 0;
    let told: number | null = -2;
    let frame = 0;
    let last = 0;

    let colors: BloomColors;
    const readColors = () => {
      const day = isDay();
      const css = getComputedStyle(document.documentElement);
      const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
      colors = {
        fields: FIELDS.map((f) => fieldHex(f, day)),
        text: FIELDS.map((f) => fieldTextHex(f, day)), // (day: the field names a step deeper, to read on white)
        names: FIELDS.map((f) => f.toLowerCase()),
        accent: v("--color-accent", "#ffffff"),
        bright: v("--color-bright", "#ffffff"),
        faint: v("--color-faint", "#616161"),
        ink: v("--color-ink", "#000000"),
        mono: v("--font-plex", "ui-monospace, monospace"),
        day,
      };
    };
    readColors();

    const shown = (i: number) => live.current.field === "ALL" || items[i].field === live.current.field;
    const pointed = (): number | null => {
      if (live.current.hover !== null) return live.current.hover;
      const i = focus?.current ? index.get(focus.current) : undefined;
      return i !== undefined && shown(i) ? i : null;
    };

    const paint = () => {
      if (!bloom || w === 0) return;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const field = live.current.field;
      const active = field === "ALL" ? -1 : petalOf(field);
      const wide = w >= 560 && !quiet;
      bloom.draw(
        ctx,
        w,
        h,
        t,
        { yaw: live.current.yaw, pitch: live.current.pitch, labels: wide, zoom: wide ? 0.94 : 1.04, dim: (p) => (active < 0 || p === active ? 1 : 0.16), stars },
        colors,
      );
      labels.current = bloom.labelsAt.slice();
      const open = Math.min(1, Math.max(0, (t - STORY.bloom - 1200) / 1500));
      if (open <= 0) return;

      // The lit post: the one you point at, else the reader's.
      const hv = pointed();
      const visible = order.filter(shown);
      const reading = visible.length ? visible[step % visible.length] : -1;
      const now = hv ?? reading;
      if (now !== lit) {
        lit = now;
        litAt = performance.now();
      }
      if (lit !== told) {
        told = lit;
        live.current.onLit?.(lit >= 0 ? items[lit].id : null);
      }

      // Threads: each idea to the paper it builds on.
      ctx.lineWidth = 1;
      for (const [a, b] of links) {
        const A = stars[a];
        const B = stars[b];
        if (!shown(a) && !shown(b)) continue;
        if (Number.isNaN(A.x) || Number.isNaN(B.x)) continue;
        const on = a === lit || b === lit;
        ctx.globalAlpha = (on ? 0.75 : 0.22) * open;
        ctx.strokeStyle = on ? colors.bright : colors.fields[B.petal];
        ctx.beginPath();
        ctx.moveTo(A.x, A.y);
        ctx.quadraticCurveTo((A.x + B.x) / 2, Math.min(A.y, B.y) - 14, B.x, B.y);
        ctx.stroke();
      }

      if (lit >= 0 && !Number.isNaN(stars[lit].x)) {
        const star = stars[lit];
        const item = items[lit];
        const color = (colors.text ?? colors.fields)[star.petal];
        const age = performance.now() - litAt;
        // A ring that settles onto the post.
        const settle = calm ? 1 : Math.min(1, age / 320);
        ctx.globalAlpha = open;
        ctx.strokeStyle = colors.bright;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(star.x, star.y, star.size + 5 + (1 - settle) * 14, 0, Math.PI * 2);
        ctx.stroke();
        if (!quiet) {
          // Its title, typed out above it, with a line down to the post.
          const d = new Date(item.date);
          const meta = `${kindOf(item)} · ${item.field.toLowerCase()} · ${MONTHS[d.getMonth()]} ${d.getDate()}`;
          const typed = calm ? 999 : Math.floor(age / 16);
          ctx.font = `14px ${colors.mono}`;
          const title = fit(ctx, texToPlain(item.title), Math.min(360, w - 24)); // a canvas can't typeset math: α, ℝⁿ and the like as plain characters
          const tw = Math.max(ctx.measureText(title).width, 120);
          const up = star.y > 78;
          const ly = up ? star.y - 40 : star.y + 52;
          const lx = Math.min(w - tw - 10, Math.max(10, star.x - tw / 2));
          ctx.globalAlpha = 0.6 * open;
          ctx.strokeStyle = colors.bright;
          ctx.setLineDash([2, 4]);
          ctx.beginPath();
          ctx.moveTo(star.x, star.y + (up ? -(star.size + 6) : star.size + 6));
          ctx.lineTo(star.x, up ? ly + 6 : ly - 30);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.textAlign = "left";
          ctx.textBaseline = "alphabetic";
          ctx.lineJoin = "round";
          ctx.lineWidth = 4;
          ctx.strokeStyle = colors.ink;
          ctx.globalAlpha = open;
          ctx.font = `11.5px ${colors.mono}`;
          ctx.strokeText(meta.slice(0, typed), lx, ly - 18);
          ctx.fillStyle = color;
          ctx.fillText(meta.slice(0, typed), lx, ly - 18);
          ctx.font = `14px ${colors.mono}`;
          const shownTitle = title.slice(0, Math.max(0, typed - meta.length));
          ctx.strokeText(shownTitle, lx, ly);
          ctx.fillStyle = colors.bright;
          ctx.fillText(shownTitle, lx, ly);
        }
      }
      ctx.globalAlpha = 1;
    };

    const holding = () => live.current.dragging || pointed() !== null;
    const running = () => live.current.visible && !document.hidden;
    const tick = (now: number) => {
      frame = 0;
      const dt = last ? Math.min(64, now - last) : 16;
      last = now;
      if (!calm && !holding()) {
        t += dt;
        clock += dt;
        if (clock >= SCAN_EVERY) {
          clock = 0;
          step++;
        }
      }
      if (!live.current.dragging && Math.abs(live.current.vyaw) > 0.00002) {
        live.current.yaw += live.current.vyaw * dt; // it keeps turning a little after you let go
        live.current.vyaw *= Math.pow(0.994, dt);
      }
      paint();
      if (running() && (!calm || live.current.dragging || Math.abs(live.current.vyaw) > 0.00002)) frame = requestAnimationFrame(tick);
    };
    const wake = () => {
      if (frame || !running()) return;
      last = 0;
      frame = requestAnimationFrame(tick);
    };

    const size = new ResizeObserver(([entry]) => {
      w = Math.round(entry.contentRect.width);
      h = Math.round(entry.contentRect.height);
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      if (!bloom) bloom = makeBloom(w < 520 ? 3200 : 6000);
      paint();
    });
    size.observe(wrap);
    const seen = new IntersectionObserver(([entry]) => {
      live.current.visible = entry.isIntersecting;
      wake();
    });
    seen.observe(wrap);
    const again = () => {
      readColors();
      wake();
    };
    document.addEventListener("visibilitychange", again);
    window.addEventListener("locus-flower-repaint", again);
    window.addEventListener(FIELD_COLORS_CHANGED, again); // someone's own field colors, chosen in \settings
    window.addEventListener("locus-focus", again); // pointing at a tile in the feed
    const theme = new MutationObserver(again);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    let gone = false;
    document.fonts?.ready.then(() => !gone && again());
    wake();

    return () => {
      gone = true;
      cancelAnimationFrame(frame);
      size.disconnect();
      seen.disconnect();
      theme.disconnect();
      document.removeEventListener("visibilitychange", again);
      window.removeEventListener("locus-flower-repaint", again);
      window.removeEventListener(FIELD_COLORS_CHANGED, again);
      window.removeEventListener("locus-focus", again);
    };
  }, [garden, items, focus, quiet]);

  // The post under the pointer (within 14px; the nearer one wins), or a field's name.
  function hit(clientX: number, clientY: number): { star: number } | { petal: number } | null {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || !garden) return null;
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    let best = -1;
    let bestD = 14 * 14;
    garden.stars.forEach((s, i) => {
      if (Number.isNaN(s.x) || (activeField !== "ALL" && items[i].field !== activeField)) return;
      const d = (s.x - x) ** 2 + (s.y - y) ** 2 - s.size * s.size - s.near * 20;
      if (d < bestD) {
        best = i;
        bestD = d;
      }
    });
    if (best >= 0) return { star: best };
    const label = labels.current.find((l) => x >= l.x - 4 && x <= l.x + l.w + 4 && y >= l.y - 2 && y <= l.y + l.h + 2);
    return label ? { petal: label.petal } : null;
  }

  function open(star: number) {
    const item = items[star];
    if (!item) return;
    if (onPickPost?.(item.id)) return; // the page found it in the feed
    if (!item.href) return;
    if (item.href.startsWith("#")) document.querySelector(item.href)?.scrollIntoView({ behavior: "smooth", block: "center" });
    else router.push(item.href);
  }

  const drag = useRef<{ x: number; y: number; moved: number; at: number; touch: boolean } | null>(null);
  const repaint = () => window.dispatchEvent(new Event("locus-flower-repaint"));
  const papers = items.filter((i) => kindOf(i) === "paper").length;

  return (
    <div>
      <div ref={wrapRef} className={`relative w-full ${className}`}>
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={`A flower with eight petals, one for each field. ${papers} papers and ${items.length - papers} ideas rest on the petals as points of light, the newest at the tips.`}
          className="absolute inset-0 h-full w-full touch-pan-y select-none"
          style={{ cursor }}
          onPointerDown={(e) => {
            drag.current = { x: e.clientX, y: e.clientY, moved: 0, at: e.timeStamp, touch: e.pointerType !== "mouse" };
            live.current.dragging = true;
            live.current.vyaw = 0;
            e.currentTarget.setPointerCapture(e.pointerId);
            setCursor("grabbing");
            repaint();
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (d) {
              const dx = e.clientX - d.x;
              const dy = e.clientY - d.y;
              const dt = Math.max(1, e.timeStamp - d.at);
              d.moved += Math.abs(dx) + Math.abs(dy);
              live.current.yaw -= dx * 0.0085;
              live.current.vyaw = (-dx * 0.0085) / dt;
              if (!d.touch) live.current.pitch = Math.min(0.72, Math.max(-0.62, live.current.pitch - dy * 0.006)); // on touch, up and down scrolls the page
              d.x = e.clientX;
              d.y = e.clientY;
              d.at = e.timeStamp;
              if (d.moved > 6 && !turned) setTurned(true);
              return;
            }
            const at = hit(e.clientX, e.clientY);
            const star = at && "star" in at ? at.star : null;
            if (star !== live.current.hover) {
              live.current.hover = star;
              repaint();
            }
            setCursor(at ? "pointer" : "grab");
          }}
          onPointerUp={(e) => {
            const d = drag.current;
            drag.current = null;
            live.current.dragging = false;
            if (e.timeStamp - (d?.at ?? 0) > 80) live.current.vyaw = 0; // you stopped before letting go
            setCursor("grab");
            if (d && d.moved <= 6) {
              const at = hit(e.clientX, e.clientY);
              if (at && "star" in at) open(at.star);
              else if (at) onPickField(activeField === FIELDS[at.petal] ? "ALL" : FIELDS[at.petal]);
            }
            repaint();
          }}
          onPointerCancel={() => {
            drag.current = null;
            live.current.dragging = false;
            setCursor("grab");
          }}
          onPointerLeave={() => {
            if (live.current.hover !== null) {
              live.current.hover = null;
              repaint();
            }
          }}
        />
        {!quiet && (
          <p className={`pointer-events-none absolute bottom-1 left-0 font-mono text-[11.5px] text-muted transition-opacity duration-700 ${turned ? "opacity-0" : ""}`}>
            % drag to turn it · heart = oldest · tips = newest
          </p>
        )}
      </div>
      {legend && <FieldLegend items={items} activeField={activeField} onPickField={onPickField} />}
    </div>
  );
}
