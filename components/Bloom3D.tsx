"use client";

import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from "react";
import { dayInk, dayText } from "@/lib/locus/dayColor";
import { useTheme } from "@/lib/useTheme";

// A flower in three dimensions, made of points of light, like the one on Discover but small enough to sit
// beside a title. Each petal is a curved surface of dots that leans out from the stem as it opens: a bud is
// only an outline standing close to the stem; an open petal fills in and bends out and over. The flower turns
// slowly by itself, can be dragged to see it from another side, and its petals can be pointed at and pressed.
// It is drawn on a canvas, and only while it's on screen. People who prefer less motion get a still flower
// that moves only when they drag it.

export type BloomPetal = {
  key: string;
  color: string; // a hex color, or "accent" for the theme's gold (anything with a #rrggbb in it works)
  open: number; // 0 = a closed bud, 1 = fully open
  length?: number; // 0 to 1: how long the petal is next to the others (default 1)
  label?: string; // written at its tip
  name?: string; // what a screen reader calls it (pickable petals)
  pickable?: boolean; // it can be pointed at and pressed
};

type Props = {
  petals: BloomPetal[];
  size: number; // width in px
  height?: number; // default: the same as the width
  lit?: string | null; // this petal at full strength, the rest dimmed
  onPoint?: (key: string | null) => void;
  onPick?: (key: string) => void;
  spin?: number; // how fast it turns by itself (1 = the usual slow turn, 0 = still)
  shape?: { curl?: number; plump?: number }; // a flower of its own: how much the petals bend, and how wide they are (1 = as usual)
  title: string;
  className?: string;
};

const TAU = Math.PI * 2;
const HEART = 60; // dots along the mark's stroke at the flower's heart
const RING = 12; // petals in a full ring; more than this and the rest make a second, inner ring
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (v: number) => {
  const x = clamp(v, 0, 1);
  return x * x * (3 - 2 * x);
};
// The same "random" numbers every time, so a flower looks the same each time it's drawn.
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rgb = (color: string, accent: string): [number, number, number] => {
  const hex = /#([0-9a-f]{6})/i.exec(color === "accent" ? accent : color)?.[1] ?? /#([0-9a-f]{6})/i.exec(accent)?.[1] ?? "ffc53d";
  return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
};

type Dot = { u: number; v: number; size: number; edge: boolean; tw: number };
const STEPS = 14; // pieces of a petal's spine

export default function Bloom3D(props: Props) {
  const { size, height = size, title, className } = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const latest = useRef(props); // what to draw, as of the latest render (the drawing loop reads it)
  const wake = useRef<() => void>(() => {}); // draw a frame (for when nothing is moving by itself)
  const theme = useTheme();
  useEffect(() => {
    latest.current = props;
    wake.current();
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const style = getComputedStyle(document.documentElement);
    const accent = style.getPropertyValue("--color-accent").trim() || "#ffffff";
    // Day: ink on white. Colors deepened (lib/locus/dayColor.ts), nothing adds up, every mark a little more opaque.
    const day = theme === "white";
    const K = day ? 1.7 : 1;
    const tint = (color: string) => (day && color !== "accent" ? dayInk(color) : color);
    const mono = style.getPropertyValue("--font-plex").trim() || "ui-monospace, monospace";
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(size * ratio);
    canvas.height = Math.round(height * ratio);

    let dots: Dot[][] = [];
    let opened: number[] = []; // how open each petal is drawn right now (it eases toward what it should be)
    let spots: { key: string; x: number; y: number; near: number }[] = []; // where each pickable petal is on screen
    let yaw = 0.6;
    let pitch = 0.74;
    let last = 0;
    let born = 0;
    let frame = 0;
    let visible = true;
    let pointed: string | null = null;
    let drag: { x: number; y: number; moved: number } | null = null;

    const plant = (count: number) => {
      const per = clamp(Math.round((size * height) / 46 / Math.max(1, count)), 30, 150);
      dots = Array.from({ length: count }, (_, i) => {
        const rand = seeded(i * 7919 + count * 104729 + 17);
        return Array.from({ length: per }, (): Dot => {
          const edge = rand() < 0.3;
          return { u: 0.03 + 0.97 * Math.pow(rand(), 0.85), v: edge ? (rand() < 0.5 ? -1 : 1) : rand() * 2 - 1, size: 1.2 + rand() * 1.7, edge, tw: rand() * TAU };
        });
      });
      opened = Array.from({ length: count }, () => 0);
    };

    function draw(now: number) {
      frame = 0;
      const { petals, lit = null, spin = 1, shape } = latest.current;
      if (petals.length !== dots.length) plant(petals.length);
      if (!born) born = now;
      const dt = last ? Math.min(60, now - last) : 16;
      last = now;
      if (!calm && !drag && pointed === null) yaw += dt * 0.00016 * spin;

      const w = size;
      const h = height;
      const labelled = petals.some((p) => p.label);
      const R = Math.min(w, h * 1.08) * (labelled ? 0.34 : 0.46); // how far an open petal reaches
      const cx = w / 2;
      const cy = h * (labelled ? 0.6 : 0.62);
      const F = Math.max(w, h) * 2.4; // how far away the eye is
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const cosP = Math.cos(pitch);
      const sinP = Math.sin(pitch);
      const project = (x: number, y: number, z: number): [number, number, number, number] => {
        const x1 = x * cosY - z * sinY;
        const z1 = x * sinY + z * cosY;
        const y2 = y * cosP + z1 * sinP;
        const z2 = -y * sinP + z1 * cosP;
        const p = F / (F + z2);
        return [cx + x1 * p, cy - y2 * p, p, clamp(0.5 - z2 / (2.2 * R), 0, 1)];
      };

      ctx!.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx!.clearRect(0, 0, w, h);
      ctx!.globalCompositeOperation = day ? "source-over" : "lighter"; // night: light adds up on a dark page
      const scale = Math.max(0.72, Math.sqrt(Math.min(w, h) / 300));
      spots = [];
      let moving = false;

      // the heart: the locus mark, its rose r = cos 5θ in dots around one
      const [ar, ag, ab] = rgb("accent", accent);
      for (let i = 0; i <= HEART; i++) {
        const a = (i * Math.PI) / HEART;
        const r = i === HEART ? 0 : R * 0.12 * Math.cos(5 * a);
        const [x, y, p, near] = project(Math.cos(a) * r, R * 0.04, Math.sin(a) * r);
        const s = (i === HEART ? 2.6 : 1.2) * scale * p;
        ctx!.fillStyle = `rgba(${ar},${ag},${ab},${0.55 + 0.4 * near})`;
        ctx!.beginPath();
        ctx!.arc(x, y, s, 0, TAU);
        ctx!.fill();
      }

      const spineR = new Float32Array(STEPS + 1);
      const spineY = new Float32Array(STEPS + 1);
      const spineA = new Float32Array(STEPS + 1);
      const labels: { text: string; x: number; y: number; near: number; color: string; right: boolean }[] = [];
      petals.forEach((petal, i) => {
        // which ring it's in, and where around that ring
        const ring = Math.floor(i / RING);
        const inRing = Math.min(RING, petals.length - ring * RING);
        const azimuth = (((i % RING) + (ring % 2) * 0.5) / inRing) * TAU;
        // ease toward how open it should be (petals open one after another when the flower first appears)
        const waited = calm || now - born > i * 70;
        const want = waited ? clamp(petal.open, 0, 1) : 0;
        if (calm) opened[i] = want;
        else opened[i] += (want - opened[i]) * (1 - Math.exp(-dt / 190));
        if (Math.abs(want - opened[i]) > 0.004) moving = true;
        const o = clamp(opened[i] + (calm ? 0 : 0.025 * Math.sin(now / 2100 + i * 0.8)), 0, 1); // it breathes a little
        const length = R * (0.45 + 0.55 * (petal.length ?? 1)) * (1 - 0.2 * ring) * (0.72 + 0.28 * o);
        const lean = 0.16 + 0.78 * o - 0.26 * ring * o; // how far the petal leans from the stem at its base…
        const bend = (0.12 + 0.62 * o) * (shape?.curl ?? 1); // …and how much further by its tip
        const half = length * clamp(2.3 / inRing, 0.12, 0.32) * (0.6 + 0.4 * o) * (shape?.plump ?? 1);
        spineR[0] = R * 0.07;
        spineY[0] = 0;
        for (let k = 0; k <= STEPS; k++) {
          const a = lean + bend * (k / STEPS);
          spineA[k] = a;
          if (k < STEPS) {
            spineR[k + 1] = spineR[k] + (Math.sin(a) * length) / STEPS;
            spineY[k + 1] = spineY[k] + (Math.cos(a) * length) / STEPS;
          }
        }
        const ca = Math.cos(azimuth);
        const sa = Math.sin(azimuth);
        // a point on the petal: u along it (0 to 1), v across it (-1 to 1); the edges curl up a little
        const at = (u: number, v: number) => {
          const f = clamp(u, 0, 1) * STEPS;
          const k = Math.min(STEPS - 1, Math.floor(f));
          const m = f - k;
          const a = spineA[k] + (spineA[k + 1] - spineA[k]) * m;
          const width = half * Math.pow(Math.sin(Math.PI * Math.pow(u, 1.2)), 0.75);
          const cup = 0.34 * v * v * width;
          const r = spineR[k] + (spineR[k + 1] - spineR[k]) * m - Math.cos(a) * cup;
          const y = spineY[k] + (spineY[k + 1] - spineY[k]) * m + Math.sin(a) * cup - R * 0.3;
          const t = v * width;
          return project(ca * r - sa * t, y, sa * r + ca * t);
        };
        const [cr, cg, cb] = rgb(tint(petal.color), accent);
        const [lr, lg, lb] = day && petal.color !== "accent" ? rgb(dayText(petal.color), accent) : [cr, cg, cb]; // its name's color
        const strength = lit === null || lit === petal.key ? 1 : 0.28;
        const fill = 0.2 + 0.8 * smooth((o - 0.2) / 0.6); // a bud is mostly its outline; the inside fills in as it opens
        // the petal's surface: a sheet of faint light (light adds up where petals overlap), with a vein down the middle
        if (fill > 0.03) {
          let nearSum = 0;
          ctx!.beginPath();
          for (let k = 0; k <= STEPS; k++) {
            const [x, y, , near] = at(k / STEPS, -1);
            nearSum += near;
            if (k === 0) ctx!.moveTo(x, y);
            else ctx!.lineTo(x, y);
          }
          for (let k = STEPS; k >= 0; k--) {
            const [x, y] = at(k / STEPS, 1);
            ctx!.lineTo(x, y);
          }
          ctx!.closePath();
          ctx!.fillStyle = `rgba(${cr},${cg},${cb},${Math.min(1, (0.07 + 0.2 * (nearSum / (STEPS + 1))) * strength * fill * K)})`;
          ctx!.fill();
          ctx!.beginPath();
          for (let k = 1; k <= STEPS; k++) {
            const [x, y] = at(k / STEPS, 0);
            if (k === 1) ctx!.moveTo(x, y);
            else ctx!.lineTo(x, y);
          }
          ctx!.lineWidth = Math.max(0.6, scale * 0.7);
          ctx!.strokeStyle = `rgba(${cr},${cg},${cb},${Math.min(1, 0.22 * strength * fill * K)})`;
          ctx!.stroke();
        }
        for (const d of dots[i]) {
          const inside = d.edge ? 1 : fill;
          if (inside < 0.03) continue;
          const [x, y, p, near] = at(d.u, d.v);
          const twinkle = calm ? 1 : 0.82 + 0.18 * Math.sin(now / 700 + d.tw);
          const alpha = (0.3 + 0.7 * near) * strength * inside * twinkle * (d.edge ? 1 : 0.85);
          const s = d.size * scale * p * (lit === petal.key ? 1.25 : 1);
          ctx!.fillStyle = `rgba(${cr},${cg},${cb},${Math.min(1, alpha * K)})`;
          ctx!.fillRect(x - s / 2, y - s / 2, s, s);
        }
        // its two edges, as faint lines, so the shape reads even when it's small
        ctx!.lineWidth = Math.max(0.6, scale * 0.8);
        for (const side of [-1, 1]) {
          ctx!.beginPath();
          let nearSum = 0;
          for (let k = 0; k <= STEPS; k++) {
            const [x, y, , near] = at(k / STEPS, side);
            nearSum += near;
            if (k === 0) ctx!.moveTo(x, y);
            else ctx!.lineTo(x, y);
          }
          ctx!.strokeStyle = `rgba(${cr},${cg},${cb},${Math.min(1, (0.3 + 0.5 * (nearSum / (STEPS + 1))) * strength * K)})`;
          ctx!.stroke();
        }
        const [mx, my, , mnear] = at(0.62, 0);
        if (petal.pickable) spots.push({ key: petal.key, x: mx, y: my, near: mnear });
        if (petal.label) {
          const [tx, ty, , tnear] = at(1, 0);
          const away = Math.hypot(tx - cx, ty - cy) || 1;
          labels.push({ text: petal.label, x: tx + ((tx - cx) / away) * 9, y: ty + ((ty - cy) / away) * 9, near: tnear, color: `rgba(${lr},${lg},${lb},${Math.min(1, (0.45 + 0.55 * tnear) * strength * (day ? 1.4 : 1))})`, right: tx >= cx });
        }
      });

      // the words at the petals' tips
      if (labels.length) {
        ctx!.globalCompositeOperation = "source-over";
        ctx!.font = `${Math.round(clamp(11.5 * scale, 10.5, 13))}px ${mono}`;
        ctx!.textBaseline = "middle";
        for (const l of labels) {
          // kept inside the picture: a word that would run off an edge is pushed back in
          const wide = ctx!.measureText(l.text).width;
          const x = l.right ? Math.min(l.x, w - 3 - wide) : Math.max(l.x, wide + 3);
          ctx!.textAlign = l.right ? "left" : "right";
          ctx!.fillStyle = l.color;
          ctx!.fillText(l.text, x, clamp(l.y, 8, h - 8));
        }
      }

      const turning = !calm && spin !== 0 && !drag && pointed === null;
      if (visible && !document.hidden && (moving || turning || !calm)) frame = requestAnimationFrame(draw);
    }
    wake.current = () => {
      if (!frame && visible) frame = requestAnimationFrame(draw);
    };

    // which petal is under the pointer: the nearest one's middle, the one in front if two are close
    const petalAt = (e: PointerEvent | ReactPointerEvent) => {
      const box = canvas.getBoundingClientRect();
      const k = size / (box.width || size); // the canvas may be shown smaller than it's drawn (a narrow screen)
      const x = (e.clientX - box.left) * k;
      const y = (e.clientY - box.top) * k;
      const reach = Math.max(16, size * 0.085);
      let best: { key: string; score: number } | null = null;
      for (const s of spots) {
        const d = Math.hypot(s.x - x, s.y - y);
        if (d > reach) continue;
        const score = d - s.near * reach * 0.6;
        if (!best || score < best.score) best = { key: s.key, score };
      }
      return best?.key ?? null;
    };
    const point = (key: string | null) => {
      if (key === pointed) return;
      pointed = key;
      canvas.style.cursor = key && latest.current.onPick ? "pointer" : "grab";
      latest.current.onPoint?.(key);
      wake.current();
    };
    const down = (e: PointerEvent) => {
      drag = { x: e.clientX, y: e.clientY, moved: 0 };
      canvas.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (drag) {
        const dx = e.clientX - drag.x;
        const dy = e.clientY - drag.y;
        drag.moved += Math.abs(dx) + Math.abs(dy);
        if (drag.moved > 5) {
          yaw += dx * 0.011;
          pitch = clamp(pitch + dy * 0.006, 0.2, 1.25);
        }
        drag.x = e.clientX;
        drag.y = e.clientY;
        wake.current();
      } else if (e.pointerType === "mouse") point(petalAt(e));
    };
    const up = (e: PointerEvent) => {
      const pressed = drag && drag.moved <= 5 ? petalAt(e) : null;
      drag = null;
      if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
      if (pressed) latest.current.onPick?.(pressed);
      wake.current();
    };
    const leave = () => !drag && point(null);
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    canvas.addEventListener("pointerleave", leave);

    const watcher = new IntersectionObserver((entries) => {
      visible = entries.some((e) => e.isIntersecting);
      if (visible) wake.current();
    });
    watcher.observe(canvas);
    const onShow = () => !document.hidden && wake.current();
    document.addEventListener("visibilitychange", onShow);
    wake.current();
    return () => {
      cancelAnimationFrame(frame);
      frame = 0;
      wake.current = () => {};
      watcher.disconnect();
      document.removeEventListener("visibilitychange", onShow);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("pointerleave", leave);
    };
  }, [size, height, theme]);

  const pickable = props.petals.filter((p) => p.pickable);
  return (
    <span className={`relative inline-block ${className ?? ""}`} style={{ width: `min(100%, ${size}px)`, aspectRatio: `${size} / ${height}` }}>
      <canvas ref={canvasRef} role="img" aria-label={title} className="block h-full w-full cursor-grab touch-pan-y select-none" />
      {/* for the keyboard and screen readers: each petal that can be pressed, as a button nobody sees */}
      {pickable.length > 0 && (
        <span className="sr-only">
          {pickable.map((p) => (
            <button key={p.key} type="button" onFocus={() => props.onPoint?.(p.key)} onBlur={() => props.onPoint?.(null)} onClick={() => props.onPick?.(p.key)}>
              {p.name ?? p.label ?? p.key}
            </button>
          ))}
        </span>
      )}
    </span>
  );
}
