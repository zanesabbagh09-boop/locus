"use client";

import { useEffect, useRef } from "react";
import DotFrame from "@/components/dots/DotFrame";
import { FIELDS, fieldHex } from "@/lib/fields";
import { isDay } from "@/lib/useTheme";

// Where /about's moving graphs are drawn (Graphs.tsx has the graphs): one flat canvas each, points and 1px lines and
// a few small names, nothing else. It moves only while it's on screen. Reduced motion: one still picture, already
// grown (and drawn again when it's pressed).
export type Pointer = { x: number; y: number; down: boolean } | null;
export type Frame = {
  pen: CanvasRenderingContext2D;
  w: number;
  h: number;
  t: number; // seconds it has been moving
  dt: number;
  pointer: Pointer;
  paper: string; // the brightest ink
  soft: string;
  rule: string;
  ground: string;
  field: (i: number) => string; // a field's color, by its place in FIELDS
  dot: (x: number, y: number, r: number, color: string, alpha?: number) => void;
  line: (x0: number, y0: number, x1: number, y1: number, color: string, alpha?: number) => void;
  word: (text: string, x: number, y: number, color: string, align?: CanvasTextAlign, alpha?: number) => void;
};
export type Scene = (f: Frame) => void;

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export default function Stage({ make, label, caption, tall = false, settle = 14 }: { make: () => Scene; label: string; caption: string; tall?: boolean; settle?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const making = useRef(make); // (a graph is made once: what it's told afterwards, it reads for itself)

  useEffect(() => {
    const el = canvas.current;
    const pen = el?.getContext("2d");
    if (!el || !pen) return;
    const scene = making.current();
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mono = getComputedStyle(el).fontFamily;
    let ink = { paper: "", soft: "", rule: "", ground: "", fields: [] as string[] };
    const colors = () => {
      const css = getComputedStyle(document.documentElement);
      const of = (name: string) => css.getPropertyValue(name).trim();
      ink = { paper: of("--color-head") || of("--color-paper"), soft: of("--color-muted"), rule: of("--color-rule-strong"), ground: of("--color-ink"), fields: FIELDS.map((f) => fieldHex(f, isDay())) };
    };
    colors();
    let [w, h, dpr] = [1, 1, 1];
    let pointer: Pointer = null;
    let t = 0;
    const frame = (dt: number) => {
      t += dt;
      pen.setTransform(dpr, 0, 0, dpr, 0, 0);
      pen.clearRect(0, 0, w, h);
      pen.font = `14px ${mono}`;
      pen.textBaseline = "middle";
      pen.lineWidth = 1;
      scene({
        pen, w, h, t, dt, pointer,
        paper: ink.paper, soft: ink.soft, rule: ink.rule, ground: ink.ground,
        field: (i) => ink.fields[i % ink.fields.length],
        dot(x, y, r, color, alpha = 1) {
          pen.globalAlpha = alpha;
          pen.fillStyle = color;
          pen.beginPath();
          pen.arc(x, y, r, 0, Math.PI * 2);
          pen.fill();
          pen.globalAlpha = 1;
        },
        line(x0, y0, x1, y1, color, alpha = 1) {
          pen.globalAlpha = alpha;
          pen.strokeStyle = color;
          pen.beginPath();
          pen.moveTo(x0, y0);
          pen.lineTo(x1, y1);
          pen.stroke();
          pen.globalAlpha = 1;
        },
        word(text, x, y, color, align = "left", alpha = 1) {
          pen.globalAlpha = alpha;
          pen.fillStyle = color;
          pen.textAlign = align;
          pen.fillText(text, x, y);
          pen.globalAlpha = 1;
        },
      });
    };
    const grown = () => {
      for (let i = 0; i < settle * 30; i++) frame(1 / 30);
    };
    const fit = () => {
      [w, h, dpr] = [Math.max(1, el.clientWidth), Math.max(1, el.clientHeight), Math.min(2, window.devicePixelRatio || 1)];
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
      if (still) grown();
      else frame(0);
    };
    fit();
    const sized = new ResizeObserver(fit);
    sized.observe(el);
    const themed = new MutationObserver(() => (colors(), frame(0)));
    themed.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "style"] });

    let raf = 0;
    let before = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0, (now - before) / 1000));
      before = now;
      if (!document.hidden) frame(dt);
    };
    const seen = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(raf);
      before = performance.now();
      if (entry.isIntersecting && !still) raf = requestAnimationFrame(tick);
    });
    seen.observe(el);

    const at = (e: PointerEvent, down: boolean) => {
      const r = el.getBoundingClientRect();
      pointer = { x: e.clientX - r.left, y: e.clientY - r.top, down };
      if (still) frame(0);
    };
    const move = (e: PointerEvent) => at(e, pointer?.down ?? false);
    const press = (e: PointerEvent) => {
      if (e.pointerType !== "touch") el.setPointerCapture(e.pointerId);
      at(e, true);
    };
    const lift = (e: PointerEvent) => (e.pointerType === "touch" ? leave() : at(e, false));
    const leave = () => {
      pointer = null;
      if (still) frame(0);
    };
    const redraw = () => still && grown();
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerdown", press);
    el.addEventListener("pointerup", lift);
    el.addEventListener("pointercancel", leave);
    el.addEventListener("pointerleave", leave);
    el.addEventListener("told", redraw);
    return () => {
      cancelAnimationFrame(raf);
      seen.disconnect();
      sized.disconnect();
      themed.disconnect();
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerdown", press);
      el.removeEventListener("pointerup", lift);
      el.removeEventListener("pointercancel", leave);
      el.removeEventListener("pointerleave", leave);
      el.removeEventListener("told", redraw);
    };
  }, [settle]);

  return (
    <DotFrame caption={caption}>
      <canvas ref={canvas} data-stage role="img" aria-label={label} className={`block w-full touch-pan-y font-mono ${tall ? "h-[440px] lg:h-[620px]" : "h-[360px] lg:h-[440px]"}`} />
    </DotFrame>
  );
}
