"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CLOUD_DIST, type CloudModel } from "@/lib/dots/cloud";
import { FOCAL, pointOf, programOf } from "@/lib/locus/gl";
import type { V3 } from "@/lib/locus/space";
import { isDay } from "@/lib/useTheme";

// A cloud of points, drawn (WebGL, one draw call, the point of light in lib/locus/gl.ts). Discover's cloud
// (Field.tsx) and /about's rose (DotRose.tsx) are this.
// It's seen flat from the front and never dragged, so it leaves the page's scrolling alone. It leans a little toward
// the pointer, its dust drifts, and the dust near the pointer stirs. Changing its shape sends every point to its new
// place. A few things (and the one pointed at) are named at the end of a thin line; pressing one picks it. It stops
// when it's off screen. Reduced motion: a still frame, and a change simply is.
export type Callout = { i: number; text: string }; // a thing named without being pointed at
export type Pose = { target: V3; dist: number }; // where the view goes: what's in its middle, and from how far back
const CALLOUTS = 12; // at most this many, besides the one pointed at

const VERTEX = `
attribute vec3 aFrom, aTo, aColor; // where it's leaving, and going to
attribute vec2 aLookFrom, aLookTo; // its size and how bright, there and there
attribute vec4 aSway; // which way it sways; w: 0 if it keeps still, else 1 + its place in the swing
attribute float aState; // how bright just now (0: not there, 1: as built)
uniform vec2 uYaw, uPitch;
uniform vec3 uTarget, uCursor; // uCursor: the pointer, where the picture is drawn (-1…1), and how much it stirs what's near it
uniform float uDist, uAspect, uPoint, uMix, uDay, uTime;
varying vec3 vColor;
varying float vAlpha;
void main() {
  float seed = fract(sin(dot(aFrom.xy + aTo.zx, vec2(12.9898, 78.233))) * 43758.5453); // (each sets off in its own time)
  float m = smoothstep(0.0, 1.0, clamp(uMix * 1.5 - seed * 0.5, 0.0, 1.0));
  vec2 look = mix(aLookFrom, aLookTo, m);
  vec3 p = mix(aFrom, aTo, m) + aSway.xyz * sin(uTime * 0.9 + aSway.w * 6.2832) - uTarget;
  vec3 q = vec3(uYaw.y * p.x + uYaw.x * p.z, p.y, uYaw.y * p.z - uYaw.x * p.x);
  vec3 r = vec3(q.x, uPitch.y * q.y - uPitch.x * q.z, uPitch.x * q.y + uPitch.y * q.z);
  float z = r.z + uDist;
  float s = ${FOCAL.toFixed(2)} / max(z, 0.05);
  // Near the pointer the drifting dust is pushed a little away from it, and everything there swells and brightens.
  vec2 clip = vec2(r.x * s / uAspect, r.y * s);
  vec2 away = (clip - uCursor.xy) * vec2(uAspect, 1.0);
  float near = uCursor.z * exp(-dot(away, away) * 22.0);
  clip += normalize(away + vec2(1e-5)) * near * 0.04 * step(0.5, aSway.w) / vec2(uAspect, 1.0);
  gl_Position = z < 0.2 || aState < 0.004 || look.y < 0.002 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(clip, 0.0, 1.0);
  gl_PointSize = max(1.0, look.x * uPoint * s * mix(1.0, 1.2, uDay) * (1.0 + 0.7 * near)); // day: a little bigger
  vAlpha = look.y * aState * mix(1.0, 0.45, smoothstep(uDist - 1.0, uDist + 3.5, z)) * (1.0 + 1.1 * near);
  vAlpha = mix(vAlpha, min(1.0, vAlpha * 1.6), uDay); // …and more opaque: on white nothing adds up to bright
  // Day: ink on paper, not light. Each color deepened and capped in lightness (lib/locus/dayColor.ts does the same
  // sums), so the pale dust comes out dark and the field hues keep their color.
  vec3 ink = pow(aColor, vec3(1.4)) * 0.95;
  float light = dot(ink, vec3(0.2126, 0.7152, 0.0722));
  ink *= light > 0.3 ? 0.3 / light : 1.0;
  vColor = mix(aColor, ink, uDay);
}`;
const WIDTH = { aFrom: 3, aTo: 3, aColor: 3, aLookFrom: 2, aLookTo: 2, aSway: 4, aState: 1 }; // numbers a point
const UNIFORMS = ["uYaw", "uPitch", "uTarget", "uCursor", "uDist", "uAspect", "uPoint", "uMix", "uDay", "uTime"] as const;
const ease = (t: number) => t * t * (3 - 2 * t);
const part = (v: number) => Math.min(1, Math.max(0, v)) - 0.5; // how far from the middle, to either edge at most
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export default function Cloud<Name extends string>({
  model,
  shape,
  state = null,
  pose = null,
  callouts = null,
  hot = null,
  onPick,
  onHover,
  keepOut = null,
  turned = 0,
  label,
}: {
  model: CloudModel<Name>;
  shape: Name; // which of its shapes it's in
  state?: Float32Array | null; // each point's brightness right now (0: hidden, 1: as built); none: all as built
  pose?: Pose | null;
  callouts?: Callout[] | null;
  hot?: number | null; // the thing lit from outside (its row in a list is pointed at)
  onPick?: (i: number) => void;
  onHover?: (i: number | null) => void; // the thing under the pointer, as it changes
  keepOut?: [number, number, number, number] | null; // where no name may be put (x0, y0, x1, y1 as parts of the frame: a headline lies there)
  turned?: 0 | 90 | -90; // the page has stood it on its side (CSS rotate), as a border: it follows the pointer wherever it is on the page, and names nothing
  label: string; // what the picture is, for a screen reader
}) {
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const over = useRef<HTMLCanvasElement>(null); // the thin lines, on a flat canvas over the points
  const words = useRef<HTMLDivElement>(null);
  const calls = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const [generation, setGeneration] = useState(0); // goes up when the drawing has to be set up again, on a fresh canvas
  const tries = useRef(0);
  const live = useRef({ callouts, hot, onPick, onHover, keepOut });
  useEffect(() => {
    live.current = { callouts, hot, onPick, onHover, keepOut };
  });
  // What the drawing loop shares with the effects below.
  const give = useRef<((name: keyof typeof WIDTH, data: Float32Array) => void) | null>(null);
  const cam = useRef({ yaw: 0, pitch: 0, dist: CLOUD_DIST, target: [0, 0, 0] as V3, distTo: CLOUD_DIST, targetTo: [0, 0, 0] as V3 });
  const morph = useRef<{ from: Name; to: Name; mix: number } | null>(null);
  const lit = useRef<Float32Array>(new Float32Array(0)); // how lit each thing is (0: filtered out)
  const labels = useMemo(() => (Object.keys(model.shapes) as Name[]).flatMap((of) => model.shapes[of].labels.map((l) => ({ ...l, of }))), [model]);

  // Set up: the program, the points, the loop.
  useEffect(() => {
    const el = canvas.current;
    const box = frame.current;
    const pen = over.current?.getContext("2d");
    if (!el || !box || !pen) return;
    // A fresh canvas (this one's picture is gone). If fresh ones keep failing, give up.
    const fresh = () => setGeneration((n) => n + 1);
    const again = () => (tries.current++ < 4 ? fresh() : setFailed(true));
    const gl = el.getContext("webgl", { antialias: false, alpha: true, premultipliedAlpha: true });
    if (!gl || gl.isContextLost()) {
      // (a canvas let go of here, when its page was put away, isn't a failure)
      const retry = requestAnimationFrame(!gl ? () => setFailed(true) : el.dataset.released ? fresh : again);
      return () => cancelAnimationFrame(retry);
    }
    const program = programOf(gl, VERTEX, pointOf(1));
    if (!program) {
      const fail = requestAnimationFrame(() => setFailed(true));
      return () => cancelAnimationFrame(fail);
    }
    gl.useProgram(program);
    const held = window.setTimeout(() => (tries.current = 0), 3000); // it held: forget earlier failures
    const buffers: Partial<Record<keyof typeof WIDTH, WebGLBuffer>> = {};
    const set = (name: keyof typeof WIDTH, data: Float32Array) => {
      const had = buffers[name];
      gl.bindBuffer(gl.ARRAY_BUFFER, (buffers[name] ??= gl.createBuffer() as WebGLBuffer));
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      if (had) return;
      const at = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, WIDTH[name], gl.FLOAT, false, 0, 0);
    };
    // (it opens in its first shape, and travels to the one asked for: the effect below)
    const first = Object.keys(model.shapes)[0] as Name;
    const m = (morph.current ??= { from: first, to: first, mix: 1 });
    set("aFrom", model.shapes[m.from].pos);
    set("aLookFrom", model.shapes[m.from].look);
    set("aTo", model.shapes[m.to].pos);
    set("aLookTo", model.shapes[m.to].look);
    set("aColor", model.color);
    set("aSway", model.sway);
    set("aState", new Float32Array(model.count).fill(1));
    give.current = set;
    const U = Object.fromEntries(UNIFORMS.map((n) => [n, gl.getUniformLocation(program, n)])) as Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);

    const size = { w: 1, h: 1, dpr: 1 };
    const fit = () => {
      Object.assign(size, { w: Math.max(1, box.clientWidth), h: Math.max(1, box.clientHeight), dpr: Math.min(1.5, window.devicePixelRatio || 1) });
      el.width = pen.canvas.width = Math.round(size.w * size.dpr);
      el.height = pen.canvas.height = Math.round(size.h * size.dpr);
      gl.viewport(0, 0, el.width, el.height);
    };
    fit();
    const resized = new ResizeObserver(fit);
    resized.observe(box);

    // Where a place in the cloud lands on the screen, and how far off it is (the same sums the shader does). The answer
    // is always the same object: it's asked of every thing in the cloud several times a second.
    const c = cam.current;
    const spot = { x: 0, y: 0, depth: 0 };
    const project = (px: number, py: number, pz: number) => {
      const [x, y, z] = [px - c.target[0], py - c.target[1], pz - c.target[2]];
      const [sy, cy, sp, cp] = [Math.sin(c.yaw), Math.cos(c.yaw), Math.sin(c.pitch), Math.cos(c.pitch)];
      const qz = cy * z - sy * x;
      spot.depth = sp * y + cp * qz + c.dist;
      const k = (FOCAL / Math.max(spot.depth, 0.05)) * (size.h / 2);
      spot.x = size.w / 2 + (cy * x + sy * z) * k;
      spot.y = size.h / 2 - (cp * y - sp * qz) * k;
      return spot;
    };
    const projectThing = (i: number) => {
      const [a, b, t] = [model.shapes[m.from].at, model.shapes[m.to].at, ease(m.mix)];
      const on = (k: number) => a[i * 3 + k] + (b[i * 3 + k] - a[i * 3 + k]) * t;
      return project(on(0), on(1), on(2));
    };

    // The pointer: over a thing it's named, and a press that doesn't move picks it.
    let pointer: { x: number; y: number } | null = null;
    let press: { id: number; x: number; y: number; moved: number } | null = null;
    let hovered = -1;
    const local = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      if (!turned) return { x: e.clientX - r.left, y: e.clientY - r.top };
      const [dx, dy] = [e.clientX - (r.left + r.right) / 2, e.clientY - (r.top + r.bottom) / 2];
      return turned > 0 ? { x: size.w / 2 + dy, y: size.h / 2 - dx } : { x: size.w / 2 - dy, y: size.h / 2 + dx };
    };
    const nearest = (at: { x: number; y: number }) => {
      let best = -1;
      let bestD = 18 * 18;
      for (let i = 0; i < model.things.length; i++) {
        if (lit.current[i] < 0.5) continue;
        const { x, y, depth } = projectThing(i);
        const d = (x - at.x) ** 2 + (y - at.y) ** 2;
        if (depth >= 0.3 && d < bestD) [best, bestD] = [i, d];
      }
      return best;
    };
    const down = (e: PointerEvent) => void (press = { id: e.pointerId, ...local(e), moved: 0 });
    const move = (e: PointerEvent) => {
      const at = local(e);
      if (press?.id === e.pointerId) press = { ...press, ...at, moved: press.moved + Math.abs(at.x - press.x) + Math.abs(at.y - press.y) };
      pointer = e.pointerType === "touch" ? null : at;
    };
    const up = (e: PointerEvent) => {
      const was = press;
      if (was?.id !== e.pointerId) return;
      press = null;
      const i = was.moved < 6 ? nearest(was) : -1;
      if (i >= 0) live.current.onPick?.(i);
    };
    const cancel = () => (press = null); // (the browser took it over, to scroll)
    const leave = () => (pointer = null);
    // If the graphics card drops the picture, start again on a fresh canvas.
    let dropped = 0;
    const lost = (e: Event) => {
      e.preventDefault();
      dropped = window.setTimeout(again, 400);
    };
    const heard = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: cancel, pointerleave: leave, webglcontextlost: lost };
    for (const [name, on] of Object.entries(heard)) el.addEventListener(name, on as EventListener);
    if (turned) {
      window.addEventListener("pointermove", move);
      document.documentElement.addEventListener("pointerleave", leave);
    }

    // The names: a thin line from a thing to its name.
    const spans = calls.current!.children;
    const name = (slot: number, i: number, text: string, strong: boolean, taken: number[][]) => {
      const span = spans[slot] as HTMLElement;
      const hide = () => void (span.style.opacity = "0");
      if (!model.things[i] || (!strong && (lit.current[i] < 0.5 || m.mix < 0.9))) return hide();
      const { x, y, depth } = projectThing(i);
      if (depth < 0.3) return hide();
      const side = x > size.w * 0.68 ? -1 : 1;
      const reach = strong ? 30 : 20 + ((i * 7) % 4) * 11;
      const [ex, ey] = [x + side * reach, y - reach * 0.62];
      const w = Math.min(300, text.length * 6.75) + 6;
      const lx = side > 0 ? ex + 8 : ex - 8 - w;
      const box = [lx - 4, ey - 11, lx + w + 4, ey + 11];
      if (!strong) {
        // wherever there's room: not on each other, not on the headline, not off the edge
        const hits = (o: number[]) => box[0] < o[2] && box[2] > o[0] && box[1] < o[3] && box[3] > o[1];
        const out = live.current.keepOut;
        if (box[0] < 8 || box[2] > size.w - 8 || box[1] < 72 || box[3] > size.h - 24) return hide();
        if (taken.some(hits) || (out && hits([out[0] * size.w, out[1] * size.h, out[2] * size.w, out[3] * size.h]))) return hide();
      }
      taken.push(box);
      pen.strokeStyle = `rgba(${isDay() ? "0,0,0" : "255,255,255"},${strong ? 0.95 : 0.5})`;
      pen.lineWidth = 1;
      pen.beginPath();
      pen.moveTo(Math.round(x) + 0.5, Math.round(y) + 0.5);
      pen.lineTo(Math.round(ex) + 0.5, Math.round(ey) + 0.5);
      pen.lineTo(Math.round(ex + side * 5) + 0.5, Math.round(ey) + 0.5);
      pen.stroke();
      if (strong) {
        pen.beginPath();
        pen.arc(x, y, 8, 0, Math.PI * 2);
        pen.stroke();
      }
      if (span.textContent !== text) span.textContent = text;
      span.style.opacity = strong ? "1" : "0.82";
      span.style.transform = `translate3d(${Math.round(lx)}px, ${Math.round(ey - 8)}px, 0)`;
    };
    const titleOf = (i: number) => {
      const t = (model.things[i]?.title ?? "").replace(/\$+/g, "");
      return t.length > 44 ? `${t.slice(0, 43)}…` : t;
    };

    // The loop (only while the cloud is on screen).
    const still = calm();
    const stir = { x: 0, y: 0, k: 0 }; // where the pointer stirs the points, and how strongly (eased in and out)
    let raf = 0;
    let seen = true;
    let clock = 0;
    let before = performance.now();
    let ticks = 0;
    const draw = (time: number) => {
      raf = requestAnimationFrame(draw);
      if (!words.current) return; // (the page was left between frames)
      const dt = Math.max(0, Math.min(0.07, (time - before) / 1000)); // (a frame stamped before the loop began counts as none: a negative step would push the view away)
      before = time;
      if (!seen || document.hidden) return;
      clock += dt;
      if (m.mix < 1) m.mix = Math.min(1, m.mix + dt / 1.7);
      // it leans a little toward the pointer, and the points near the pointer stir
      const lean = pointer && !still ? { x: part(pointer.x / size.w), y: part(pointer.y / size.h) } : { x: 0, y: 0 };
      if (pointer) Object.assign(stir, { x: (pointer.x / size.w) * 2 - 1, y: 1 - (pointer.y / size.h) * 2 });
      stir.k += ((pointer && !still ? 1 : 0) - stir.k) * (1 - Math.exp(-dt * 5)); // (reduced motion: the pointer names a dot, but stirs nothing)
      const k = still ? 1 : 1 - Math.exp(-dt * 4.5); // (reduced motion: the view is simply at its new place)
      c.yaw += (lean.x * 0.14 - c.yaw) * (1 - Math.exp(-dt * 2.2));
      c.pitch += (lean.y * 0.07 - c.pitch) * k;
      c.dist += (c.distTo - c.dist) * k;
      for (let i = 0; i < 3; i++) c.target[i] += (c.targetTo[i] - c.target[i]) * k;

      const [day, aspect] = [isDay(), size.w / size.h];
      gl.blendFunc(gl.ONE, day ? gl.ONE_MINUS_SRC_ALPHA : gl.ONE); // night: light adds up. day: ink lies over ink.
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(U.uYaw, Math.sin(c.yaw), Math.cos(c.yaw));
      gl.uniform2f(U.uPitch, Math.sin(c.pitch), Math.cos(c.pitch));
      gl.uniform3f(U.uTarget, c.target[0], c.target[1], c.target[2]);
      gl.uniform3f(U.uCursor, stir.x, stir.y, stir.k);
      gl.uniform1f(U.uDist, c.dist);
      gl.uniform1f(U.uAspect, aspect);
      gl.uniform1f(U.uPoint, Math.max(el.height, el.height * aspect * 0.42) * 0.0034); // (often a wide, low band: its points are sized by its width too, so they don't shrink with it)
      gl.uniform1f(U.uMix, m.mix);
      gl.uniform1f(U.uDay, day ? 1 : 0);
      gl.uniform1f(U.uTime, still ? 1.7 : clock % 4000);
      gl.drawArrays(gl.POINTS, 0, model.count);
      el.dataset.ready ??= "1";

      // the words of the shape it's in: they don't sit on each other (the nearer keeps its place)
      const at = m.mix > 0.5 ? m.to : m.from;
      const placed: { x: number; y: number; w: number }[] = [];
      const near = labels.map((l, i) => ({ i, w: l.text.length * 6.5 + 10, on: l.of === at && m.mix > 0.85, ...project(...l.at) })).sort((a, b) => a.depth - b.depth);
      for (const { i, w, on, x, y, depth } of near) {
        const span = words.current!.children[i] as HTMLElement;
        const clear = on && depth > 0.5 && placed.every((o) => Math.abs(x - o.x) > (w + o.w) / 2 || Math.abs(y - o.y) > 15);
        span.style.opacity = clear ? "1" : "0";
        if (on) span.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0) translate(-50%, -50%)`;
        if (clear) placed.push({ x, y, w });
      }

      // the thing pointed at (here, or from its row in a list) is named first, then the others wherever there's room
      const pointed = hovered;
      if (!pointer || turned) hovered = -1;
      else if (!press && ticks % 3 === 0) hovered = nearest(pointer);
      if (hovered !== pointed) live.current.onHover?.(hovered < 0 ? null : hovered);
      pen.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
      pen.clearRect(0, 0, size.w, size.h);
      const taken: number[][] = [];
      const strong = hovered >= 0 ? hovered : (live.current.hot ?? -1);
      name(CALLOUTS, strong, titleOf(strong), true, taken);
      for (let n = 0; n < CALLOUTS; n++) {
        const call = live.current.callouts?.[n];
        name(n, call && call.i !== strong ? call.i : -1, call?.text ?? "", false, taken);
      }
      el.style.cursor = hovered >= 0 ? "pointer" : "default";
      ticks++;
    };
    raf = requestAnimationFrame(draw);
    const watching = new IntersectionObserver(([entry]) => (seen = entry.isIntersecting));
    watching.observe(box);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(dropped);
      window.clearTimeout(held);
      watching.disconnect();
      resized.disconnect();
      for (const [name, on] of Object.entries(heard)) el.removeEventListener(name, on as EventListener);
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", leave);
      give.current = null;
      for (const buffer of Object.values(buffers)) gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    };
  }, [model, labels, generation, turned]);
  // When the cloud is put away (its page left, or kept in the background), give the picture back at once: a browser
  // only keeps so many. Coming back starts on a fresh canvas. (A new model keeps the same one.)
  useEffect(() => {
    const el = canvas.current;
    return () => {
      if (!el) return;
      el.dataset.released = "1";
      el.getContext("webgl")?.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, [generation]);

  // Which points are lit, and so which things: a thing is there if any of its own points are.
  useEffect(() => {
    const now = state?.length === model.count ? state : new Float32Array(model.count).fill(1);
    const things = new Float32Array(model.things.length);
    for (let i = 0; i < model.count; i++) if (model.owner[i] >= 0) things[model.owner[i]] = Math.max(things[model.owner[i]], now[i]);
    lit.current = things;
    give.current?.("aState", now);
  }, [model, state, generation]);
  // A new shape: every point sets off for its new place. (Reduced motion: it's simply there.)
  useEffect(() => {
    const m = morph.current;
    if (!m || m.to === shape) return;
    Object.assign(m, { from: m.to, to: shape, mix: calm() ? 1 : 0 });
    give.current?.("aFrom", model.shapes[m.from].pos);
    give.current?.("aLookFrom", model.shapes[m.from].look);
    give.current?.("aTo", model.shapes[m.to].pos);
    give.current?.("aLookTo", model.shapes[m.to].look);
  }, [model, shape, generation]);
  useEffect(() => {
    if (pose) Object.assign(cam.current, { targetTo: [...pose.target], distTo: pose.dist });
  }, [pose]);

  return (
    <div ref={frame} className="absolute inset-0 touch-pan-y overflow-hidden bg-ink">
      <canvas key={generation} ref={canvas} role="img" aria-label={label} className={`locus-field-canvas h-full w-full ${failed ? "hidden" : "block"}`} />
      <canvas ref={over} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />
      <div ref={words} aria-hidden="true" className="pointer-events-none absolute left-0 top-0">
        {labels.map((l) => (
          <span key={`${l.of} ${l.text}`} className="absolute left-0 top-0 whitespace-nowrap bg-ink px-1 font-mono text-[13px] opacity-0 transition-opacity duration-300 motion-reduce:transition-none" style={{ color: l.color }}>
            {l.text}
          </span>
        ))}
      </div>
      <div ref={calls} aria-hidden="true" className="pointer-events-none absolute left-0 top-0">
        {Array.from({ length: CALLOUTS + 1 }, (_, i) => (
          <span key={i} className={`absolute left-0 top-0 -ml-1 whitespace-nowrap bg-ink px-1 font-mono text-[13px] leading-4 opacity-0 transition-opacity duration-200 motion-reduce:transition-none ${i === CALLOUTS ? "text-paper" : "text-soft"}`} />
        ))}
      </div>
    </div>
  );
}
