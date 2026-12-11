"use client";

import { useEffect, useRef, useState } from "react";
import { FIELDS, fieldHex, fieldMark, fieldTextHex } from "@/lib/fields";
import { FIELD_COLORS_CHANGED } from "@/lib/fieldColors";
import { isDay } from "@/lib/useTheme";
import { makeBloom, STORY, storyStep, type BloomColors } from "@/components/about/bloomEngine";
import { useCalm } from "@/components/about/Player";

// The about page's opening picture: a locus that blooms (the drawing itself is in bloomEngine.ts).
// It plays once, then keeps breathing and turning. It stops while it's off screen or the tab is hidden,
// leans a little toward your pointer, and people who prefer less motion see the open flower, still.

const CAPTIONS = [
  "a locus: every point where r = cos 5θ.",
  "change the rule to r = |cos 4θ|, and the locus changes with it.",
  "lift it off the page…",
  "…and it blooms. eight petals, one for each field. drag it.",
];
const NAMES = FIELDS.map((f) => f.toLowerCase());
const STILL = STORY.done + 2600; // the frame shown when it isn't playing the story

export default function Bloom() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const calm = useCalm();
  const [choice, setChoice] = useState<"play" | "pause" | null>(null); // what the viewer pressed, if anything
  const resting = choice === null && calm; // less motion, nothing pressed: the open flower, still
  const paused = choice ? choice === "pause" : calm;
  const [step, setStep] = useState(0);
  const engine = useRef<{ wake: () => void; restart: () => void; rest: () => void } | null>(null);
  const live = useRef({ paused });

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!wrap || !canvas || !ctx) return;

    let w = 0;
    let h = 0;
    let bloom: ReturnType<typeof makeBloom> | null = null;
    let t = 0;
    let gone = false;
    let frame = 0;
    let last = 0;
    let onScreen = true;
    let shown = -1;
    const tilt = { x: 0, y: 0, toX: 0, toY: 0 };
    const turn = { yaw: 0, pitch: 0, from: null as { x: number; y: number; touch: boolean } | null }; // dragging it around
    const wide = window.matchMedia("(min-width: 640px)"); // room to write the field names on the flower

    // Theme colors, read again whenever the theme flips.
    let colors: BloomColors;
    const readColors = () => {
      const day = isDay();
      const css = getComputedStyle(document.documentElement);
      const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
      colors = {
        fields: FIELDS.map((f) => fieldHex(f, day)),
        text: FIELDS.map((f) => fieldTextHex(f, day)), // (day: the field names a step deeper, to read on white)
        names: NAMES,
        accent: v("--color-accent", "#ffffff"),
        bright: v("--color-bright", "#ffffff"),
        faint: v("--color-faint", "#616161"),
        ink: v("--color-ink", "#000000"),
        mono: v("--font-plex", "ui-monospace, monospace"),
        day,
      };
    };
    readColors();

    const paint = () => {
      if (!bloom || w === 0) return;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      bloom.draw(ctx, w, h, t, { yaw: tilt.x * 0.35 + turn.yaw, pitch: tilt.y * 0.12 + turn.pitch, labels: wide.matches }, colors);
      const now = storyStep(t);
      if (now !== shown) {
        shown = now;
        setStep(now);
      }
    };
    const running = () => !live.current.paused && onScreen && !document.hidden;
    const tick = (now: number) => {
      frame = 0;
      const dt = last ? Math.min(64, now - last) : 16;
      last = now;
      t += dt;
      tilt.x += (tilt.toX - tilt.x) * 0.05;
      tilt.y += (tilt.toY - tilt.y) * 0.05;
      paint();
      if (running()) frame = requestAnimationFrame(tick);
    };
    const wake = () => {
      if (frame || !running()) return;
      last = 0;
      frame = requestAnimationFrame(tick);
    };
    engine.current = {
      wake: () => {
        if (!running()) paint(); // paused: still redraw once (a jump, a theme change)
        wake();
      },
      restart: () => {
        t = 0;
        paint();
        wake();
      },
      rest: () => {
        t = STILL;
        paint();
      },
    };

    const size = new ResizeObserver(([entry]) => {
      const box = entry.contentRect;
      w = Math.round(box.width);
      h = Math.round(box.height);
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      if (!bloom) bloom = makeBloom(w < 520 ? 3600 : 7600); // fewer points on phones
      paint();
    });
    size.observe(wrap);
    const seen = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      wake();
    });
    seen.observe(wrap);
    const visibility = () => wake();
    document.addEventListener("visibilitychange", visibility);
    const theme = new MutationObserver(() => {
      readColors();
      if (!running()) paint();
    });
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const recolor = () => {
      readColors();
      if (!running()) paint();
    };
    window.addEventListener(FIELD_COLORS_CHANGED, recolor); // someone's own field colors, chosen in \settings
    document.fonts?.ready.then(() => {
      if (gone) return;
      readColors();
      if (!running()) paint(); // the labels' font has arrived
    });
    // It's three-dimensional: drag to turn it, and (with a mouse) to tip it. On touch, up and down scrolls the page.
    const grab = (e: PointerEvent) => {
      turn.from = { x: e.clientX, y: e.clientY, touch: e.pointerType !== "mouse" };
      wrap.setPointerCapture(e.pointerId);
      wrap.style.cursor = "grabbing";
    };
    const release = () => {
      turn.from = null;
      wrap.style.cursor = "grab";
    };
    const point = (e: PointerEvent) => {
      if (turn.from) {
        turn.yaw -= (e.clientX - turn.from.x) * 0.0085;
        if (!turn.from.touch) turn.pitch = Math.min(0.72, Math.max(-0.62, turn.pitch - (e.clientY - turn.from.y) * 0.006));
        turn.from.x = e.clientX;
        turn.from.y = e.clientY;
        if (!running()) paint();
        return;
      }
      if (e.pointerType !== "mouse") return;
      const r = wrap.getBoundingClientRect();
      tilt.toX = ((e.clientX - r.left) / r.width - 0.5) * 2;
      tilt.toY = ((e.clientY - r.top) / r.height - 0.5) * 2;
    };
    const leave = () => {
      tilt.toX = 0;
      tilt.toY = 0;
    };
    wrap.addEventListener("pointerdown", grab);
    wrap.addEventListener("pointerup", release);
    wrap.addEventListener("pointercancel", release);
    wrap.addEventListener("pointermove", point);
    wrap.addEventListener("pointerleave", leave);
    wake();

    return () => {
      gone = true;
      cancelAnimationFrame(frame);
      size.disconnect();
      seen.disconnect();
      theme.disconnect();
      window.removeEventListener(FIELD_COLORS_CHANGED, recolor);
      document.removeEventListener("visibilitychange", visibility);
      wrap.removeEventListener("pointerdown", grab);
      wrap.removeEventListener("pointerup", release);
      wrap.removeEventListener("pointercancel", release);
      wrap.removeEventListener("pointermove", point);
      wrap.removeEventListener("pointerleave", leave);
      engine.current = null;
    };
  }, []);

  // Pausing and playing reach the running animation through the ref.
  useEffect(() => {
    live.current.paused = paused;
    if (resting) engine.current?.rest();
    else engine.current?.wake();
  }, [paused, resting]);

  const play = () => {
    if (choice === null && calm) engine.current?.restart(); // first play for someone who prefers less motion: from the start
    setChoice("play");
  };

  return (
    <div className="flex flex-col gap-3">
      <div ref={wrapRef} className="relative h-[340px] w-full cursor-grab touch-pan-y select-none sm:h-[440px] xl:h-[520px]">
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full"
          role="img"
          aria-label="A flower drawn in points. They gather into the locus mark, the five-petalled rose r = cos 5θ; slide onto the rose curve r = |cos 4θ|; then lift into a flower with eight petals, one for each field on locus."
        />
      </div>
      <div className="flex items-start justify-between gap-4">
        <p className="min-h-10 font-mono text-[12.5px] leading-5 text-muted">
          <span className="text-muted">% </span>
          {CAPTIONS[step]}
        </p>
        <div className="flex shrink-0 gap-3 font-mono text-[12.5px]">
          <button
            type="button"
            onClick={() => (paused ? play() : setChoice("pause"))}
            aria-label={paused ? "play the flower" : "pause the flower"}
            className="text-muted underline-offset-4 transition-colors hover:text-accent hover:underline"
          >
            {paused ? "\\play" : "\\pause"}
          </button>
          <button
            type="button"
            onClick={() => {
              setChoice("play");
              engine.current?.restart();
            }}
            aria-label="replay the flower from the start"
            className="text-muted underline-offset-4 transition-colors hover:text-accent hover:underline"
          >
            \replay
          </button>
        </div>
      </div>
      {/* Phones: the field names don't fit on the flower, so they're listed here. */}
      <ul className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11.5px] sm:hidden" aria-label="the petals">
        {FIELDS.map((f) => (
          <li key={f} className="flex items-center gap-1.5 text-muted">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full" style={{ background: fieldMark(f) }} />
            {f.toLowerCase()}
          </li>
        ))}
      </ul>
    </div>
  );
}
