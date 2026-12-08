"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import type { Layout, LocusModel, V3 } from "@/lib/locus/build";

// The map of everything, drawn: every point of the model as a soft dot of light (WebGL, one draw call), on black.
// Drag to turn it, scroll or pinch to move in and out, press a point to pick the thing it belongs to.
// Changing the arrangement moves every point to its new place; the time cursor (`now`) shows only what
// existed by then. Words on the map, the ring round the picked thing and the name under the pointer are
// ordinary elements, moved to follow their points each frame.

const FOCAL = 2.4;
const CAMERA: Record<Layout, { target: V3; dist: number; pitch: number }> = {
  plant: { target: [0, -0.05, 0], dist: 8.7, pitch: 0.16 },
  fields: { target: [0, 0.2, 0], dist: 9.6, pitch: 0.42 },
  time: { target: [0, 0, 0], dist: 10.2, pitch: 1.32 },
  people: { target: [0, 0, 0], dist: 8.6, pitch: 0.28 },
};
// Half the width each arrangement needs: on a narrow screen the view stands further back so all of it fits.
const WIDE: Record<Layout, number> = { plant: 2.25, fields: 3.3, time: 3.2, people: 3.0 };
const FAR = 24; // as far back as the view goes
const VERTEX = `
attribute vec3 aFrom, aTo, aColor;
attribute vec2 aLook; // size, alpha
attribute float aBorn, aState, aSpin, aOnly;
uniform vec2 uYaw, uPitch;
uniform vec3 uTarget;
uniform float uDist, uAspect, uFocal, uPoint, uMix, uNow, uSpinFrom, uSpinTo, uPlantFrom, uPlantTo;
varying vec3 vColor;
varying float vAlpha;
vec3 round(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x); }
void main() {
  float seed = fract(sin(dot(aFrom.xy + aTo.zx, vec2(12.9898, 78.233))) * 43758.5453);
  float m = smoothstep(0.0, 1.0, clamp(uMix * 1.5 - seed * 0.5, 0.0, 1.0));
  vec3 p = mix(round(aFrom, aSpin * uSpinFrom), round(aTo, aSpin * uSpinTo), m) - uTarget;
  vec3 q = vec3(uYaw.y * p.x + uYaw.x * p.z, p.y, uYaw.y * p.z - uYaw.x * p.x);
  vec3 r = vec3(q.x, uPitch.y * q.y - uPitch.x * q.z, uPitch.x * q.y + uPitch.y * q.z);
  float z = r.z + uDist;
  float s = uFocal / max(z, 0.05);
  float alive = step(aBorn, uNow) * step(0.2, z);
  float fresh = uNow < 0.9995 ? smoothstep(0.05, 0.0, uNow - aBorn) : 0.0;
  // dust that is only the plant's shape is there in the plant, and nowhere else
  float here = mix(max(uPlantFrom, 1.0 - aOnly), max(uPlantTo, 1.0 - aOnly), m);
  gl_Position = here * alive * aState < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(r.x * s / uAspect, r.y * s, 0.0, 1.0);
  gl_PointSize = max(1.0, aLook.x * uPoint * s * (1.0 + 1.6 * fresh));
  vAlpha = aLook.y * aState * alive * here * mix(1.0, 0.45, smoothstep(uDist - 1.0, uDist + 3.5, z)) * (1.0 + 1.2 * fresh);
  vColor = mix(aColor, vec3(1.0), 0.5 * fresh);
}`;
const FRAGMENT = `
precision mediump float;
varying vec3 vColor;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.12, d) * vAlpha;
  gl_FragColor = vec4(vColor * a, a);
}`;

export type LocusHandle = { reset: () => void };

export default function LocusMap({
  model,
  layout,
  colors,
  state,
  now,
  turning,
  speed,
  labels,
  selected,
  focus,
  onPick,
  ref,
}: {
  model: LocusModel;
  layout: Layout;
  colors: Float32Array;
  state: Float32Array; // each point's brightness right now (0: hidden, 1: as built), from the filters and what's picked
  now: number; // 0…1: show what existed by then
  turning: boolean;
  speed: number;
  labels: boolean;
  selected: number | null;
  focus: { i: number; n: number } | null; // fly to this thing
  onPick: (i: number | null) => void;
  ref?: Ref<LocusHandle>;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLSpanElement>(null);
  const readout = useRef<HTMLSpanElement>(null);
  const [failed, setFailed] = useState(false);
  const [generation, setGeneration] = useState(0); // goes up when the drawing has to be set up again
  const live = useRef({ layout, now, turning, speed, labels, selected, onPick });
  useEffect(() => {
    live.current = { layout, now, turning, speed, labels, selected, onPick };
  });
  // What the drawing loop shares with the effects below.
  const gl = useRef<{ context: WebGLRenderingContext; buffers: Record<string, WebGLBuffer>; set: (name: string, data: Float32Array) => void } | null>(null);
  const cam = useRef({ yaw: 0.6, pitch: CAMERA.plant.pitch, dist: CAMERA.plant.dist, target: [...CAMERA.plant.target] as V3, pitchTo: CAMERA.plant.pitch, distTo: CAMERA.plant.dist, targetTo: [...CAMERA.plant.target] as V3, follow: -1 });
  const morph = useRef({ from: layout, to: layout, mix: 1 });
  const shape = useRef({ wide: 1.3, settled: false }); // the frame's width over its height; whether the first view has been set
  const homeOf = (which: Layout) => ({ ...CAMERA[which], dist: Math.min(FAR - 2, Math.max(CAMERA[which].dist, (WIDE[which] * FOCAL) / shape.current.wide)) });
  const lit = useRef<Float32Array>(new Float32Array(0)); // how lit each thing is (0: filtered out)
  useImperativeHandle(ref, () => ({
    reset: () => {
      const home = homeOf(live.current.layout);
      Object.assign(cam.current, { pitchTo: home.pitch, distTo: home.dist, targetTo: [...home.target], follow: -1 });
    },
  }));

  // Set up: the program, the points, the loop.
  useEffect(() => {
    const el = canvas.current;
    const box = frame.current;
    if (!el || !box) return;
    const context = el.getContext("webgl", { antialias: false, alpha: true, premultipliedAlpha: true });
    if (!context) {
      const fail = requestAnimationFrame(() => setFailed(true));
      return () => cancelAnimationFrame(fail);
    }
    if (context.isContextLost()) {
      // dropped for now: set up when it's given back
      const back = () => setGeneration((n) => n + 1);
      el.addEventListener("webglcontextrestored", back, { once: true });
      return () => el.removeEventListener("webglcontextrestored", back);
    }
    const shader = (type: number, source: string) => {
      const s = context.createShader(type) as WebGLShader;
      context.shaderSource(s, source);
      context.compileShader(s);
      return s;
    };
    const program = context.createProgram() as WebGLProgram;
    context.attachShader(program, shader(context.VERTEX_SHADER, VERTEX));
    context.attachShader(program, shader(context.FRAGMENT_SHADER, FRAGMENT));
    context.linkProgram(program);
    if (!context.getProgramParameter(program, context.LINK_STATUS)) {
      const fail = requestAnimationFrame(() => setFailed(true));
      return () => cancelAnimationFrame(fail);
    }
    context.useProgram(program);
    const buffers: Record<string, WebGLBuffer> = {};
    const set = (name: string, data: Float32Array) => {
      buffers[name] ??= context.createBuffer() as WebGLBuffer;
      context.bindBuffer(context.ARRAY_BUFFER, buffers[name]);
      context.bufferData(context.ARRAY_BUFFER, data, context.DYNAMIC_DRAW);
    };
    const point = (name: string, attribute: string, width: number) => {
      const at = context.getAttribLocation(program, attribute);
      if (at < 0) return;
      context.bindBuffer(context.ARRAY_BUFFER, buffers[name]);
      context.enableVertexAttribArray(at);
      context.vertexAttribPointer(at, width, context.FLOAT, false, 0, 0);
    };
    set("from", model.pos[morph.current.from]);
    set("to", model.pos[morph.current.to]);
    set("color", model.base);
    const look = new Float32Array(model.count * 2);
    for (let i = 0; i < model.count; i++) {
      look[2 * i] = model.size[i];
      look[2 * i + 1] = model.alpha[i];
    }
    set("look", look);
    set("only", model.only);
    set("born", model.born);
    set("spin", model.spin);
    set("state", new Float32Array(model.count).fill(1));
    gl.current = { context, buffers, set };
    const uniform = (name: string) => context.getUniformLocation(program, name);
    const U = Object.fromEntries(["uYaw", "uPitch", "uTarget", "uDist", "uAspect", "uFocal", "uPoint", "uMix", "uNow", "uSpinFrom", "uSpinTo", "uPlantFrom", "uPlantTo"].map((n) => [n, uniform(n)]));
    context.disable(context.DEPTH_TEST);
    context.enable(context.BLEND);
    context.blendFunc(context.ONE, context.ONE); // light adds up
    context.clearColor(0, 0, 0, 0);

    let size = { w: 1, h: 1, dpr: 1 };
    const fit = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      size = { w: Math.max(1, box.clientWidth), h: Math.max(1, box.clientHeight), dpr };
      el.width = Math.round(size.w * dpr);
      el.height = Math.round(size.h * dpr);
      context.viewport(0, 0, el.width, el.height);
      shape.current.wide = size.w / size.h;
    };
    fit();
    if (!shape.current.settled) {
      // the first view: far enough back for this screen
      shape.current.settled = true;
      cam.current.dist = cam.current.distTo = homeOf(morph.current.to).dist;
    }
    const resized = new ResizeObserver(fit);
    resized.observe(box);

    // Where a point of the world lands on the screen (the same sums the shader does).
    const c = cam.current;
    const project = (p: V3): [number, number, number] => {
      const [x, y, z] = [p[0] - c.target[0], p[1] - c.target[1], p[2] - c.target[2]];
      const [sy, cy, sp, cp] = [Math.sin(c.yaw), Math.cos(c.yaw), Math.sin(c.pitch), Math.cos(c.pitch)];
      const [qx, qz] = [cy * x + sy * z, cy * z - sy * x];
      const [ry, rz] = [cp * y - sp * qz, sp * y + cp * qz];
      const depth = rz + c.dist;
      const s = FOCAL / Math.max(depth, 0.05);
      return [size.w / 2 + qx * s * (size.h / 2), size.h / 2 - ry * s * (size.h / 2), depth];
    };
    let clock = 0;
    const ease = (t: number) => t * t * (3 - 2 * t);
    const place = (i: number): V3 => {
      const e = model.entities[i];
      const m = morph.current;
      const turn = (p: V3, on: boolean): V3 => {
        if (!on || !e.spin) return p;
        const [co, si] = [Math.cos(e.spin * clock), Math.sin(e.spin * clock)];
        return [co * p[0] + si * p[2], p[1], co * p[2] - si * p[0]];
      };
      const [a, b, t] = [turn(e.at[m.from], m.from === "plant"), turn(e.at[m.to], m.to === "plant"), ease(m.mix)];
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    };

    // The pointer: drag turns, pinch and wheel move in and out, a press that doesn't move picks.
    const fingers = new Map<number, { x: number; y: number }>();
    let moved = 0;
    let pinch = 0;
    let over: { x: number; y: number } | null = null;
    let hovered = -1;
    const local = (e: PointerEvent | WheelEvent) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const nearest = (at: { x: number; y: number }) => {
      let best = -1;
      let bestD = 18 * 18;
      const shown = live.current.now;
      for (const e of model.entities) {
        if (lit.current[e.i] < 0.5 || (e.date - model.span[0]) / (model.span[1] - model.span[0]) > shown + 1e-6) continue;
        const [x, y, depth] = project(place(e.i));
        if (depth < 0.3) continue;
        const d = (x - at.x) ** 2 + (y - at.y) ** 2;
        if (d < bestD) [best, bestD] = [e.i, d];
      }
      return best;
    };
    const down = (e: PointerEvent) => {
      el.setPointerCapture(e.pointerId);
      fingers.set(e.pointerId, local(e));
      moved = 0;
      pinch = 0;
    };
    const move = (e: PointerEvent) => {
      const at = local(e);
      const was = fingers.get(e.pointerId);
      if (!was) return void (over = at);
      fingers.set(e.pointerId, at);
      if (fingers.size === 2) {
        const [a, b] = [...fingers.values()];
        const apart = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch) c.distTo = Math.min(FAR, Math.max(1.3, c.distTo * (pinch / apart)));
        pinch = apart;
        moved = 99;
        return;
      }
      moved += Math.abs(at.x - was.x) + Math.abs(at.y - was.y);
      c.yaw += (at.x - was.x) * 0.006;
      c.pitch = c.pitchTo = Math.min(1.5, Math.max(-1.2, c.pitch + (at.y - was.y) * 0.005));
    };
    const up = (e: PointerEvent) => {
      const at = fingers.get(e.pointerId);
      fingers.delete(e.pointerId);
      pinch = 0;
      if (at && moved < 6) {
        const i = nearest(at);
        live.current.onPick(i < 0 ? null : i);
      }
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      c.distTo = Math.min(FAR, Math.max(1.3, c.distTo * Math.exp(e.deltaY * 0.0012)));
    };
    const leave = () => (over = null);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("pointerleave", leave);
    el.addEventListener("wheel", wheel, { passive: false });
    // If the graphics card drops the picture, ask for it back and set everything up again.
    const lost = (e: Event) => e.preventDefault();
    const restored = () => setGeneration((n) => n + 1);
    el.addEventListener("webglcontextlost", lost);
    el.addEventListener("webglcontextrestored", restored);

    // The loop (only while the map is on screen).
    let raf = 0;
    let seen = true;
    let before = performance.now();
    let ticks = 0;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const draw = (time: number) => {
      raf = requestAnimationFrame(draw);
      const dt = Math.min(0.05, (time - before) / 1000);
      before = time;
      if (!seen || document.hidden) return;
      clock += dt;
      const now2 = live.current;
      const m = morph.current;
      if (m.mix < 1) m.mix = Math.min(1, m.mix + dt / 1.7);
      if (now2.turning && !still && fingers.size === 0) c.yaw += dt * 0.11 * now2.speed;
      if (c.follow >= 0) c.targetTo = place(c.follow);
      const k = 1 - Math.exp(-dt * 4.5);
      c.pitch += (c.pitchTo - c.pitch) * k;
      c.dist += (c.distTo - c.dist) * k;
      for (let i = 0; i < 3; i++) c.target[i] += (c.targetTo[i] - c.target[i]) * k;

      context.clear(context.COLOR_BUFFER_BIT);
      context.uniform2f(U.uYaw, Math.sin(c.yaw), Math.cos(c.yaw));
      context.uniform2f(U.uPitch, Math.sin(c.pitch), Math.cos(c.pitch));
      context.uniform3f(U.uTarget, c.target[0], c.target[1], c.target[2]);
      context.uniform1f(U.uDist, c.dist);
      context.uniform1f(U.uAspect, size.w / size.h);
      context.uniform1f(U.uFocal, FOCAL);
      context.uniform1f(U.uPoint, el.height * 0.0034);
      context.uniform1f(U.uMix, m.mix);
      context.uniform1f(U.uNow, now2.now >= 1 ? 2 : now2.now);
      context.uniform1f(U.uSpinFrom, m.from === "plant" ? clock : 0);
      context.uniform1f(U.uSpinTo, m.to === "plant" ? clock : 0);
      context.uniform1f(U.uPlantFrom, m.from === "plant" ? 1 : 0);
      context.uniform1f(U.uPlantTo, m.to === "plant" ? 1 : 0);
      for (const [name, attribute, width] of [
        ["from", "aFrom", 3],
        ["to", "aTo", 3],
        ["color", "aColor", 3],
        ["look", "aLook", 2],
        ["born", "aBorn", 1],
        ["state", "aState", 1],
        ["spin", "aSpin", 1],
        ["only", "aOnly", 1],
      ] as [string, string, number][])
        point(name, attribute, width);
      context.drawArrays(context.POINTS, 0, model.count);
      if (!el.dataset.ready) el.dataset.ready = "1";

      // the words, the ring round what's picked, the name under the pointer
      const spans = words.current?.children;
      const shownLabels = model.labels[m.mix > 0.5 ? m.to : m.from];
      if (spans) {
        const placing: { span: HTMLElement; x: number; y: number; depth: number; w: number; small: boolean }[] = [];
        for (let i = 0; i < spans.length; i++) {
          const span = spans[i] as HTMLElement;
          const label = shownLabels[i];
          if (!label || !now2.labels || m.mix <= 0.85) {
            span.style.opacity = "0";
            continue;
          }
          const [x, y, depth] = project(label.at);
          if (depth <= 0.5) {
            span.style.opacity = "0";
            continue;
          }
          const w = label.text.length * (label.small ? 6.5 : 7.4) + 10;
          const at = x + (label.aside ? label.aside + w / 2 - 5 : 0); // (some words stand to the right of their place)
          span.style.transform = `translate3d(${Math.round(at)}px, ${Math.round(y)}px, 0) translate(-50%, -50%)`;
          placing.push({ span, x: at, y, depth, w, small: !!label.small });
        }
        // words don't sit on top of each other: the bigger, then the nearer, keeps its place; the other waits its turn
        placing.sort((a, b) => Number(a.small) - Number(b.small) || a.depth - b.depth);
        const placed: typeof placing = [];
        for (const word of placing) {
          const clear = placed.every((other) => Math.abs(word.x - other.x) > (word.w + other.w) / 2 || Math.abs(word.y - other.y) > 15);
          word.span.style.opacity = clear ? String(Math.min(1, Math.max(0.25, 1.5 - word.depth / (c.dist + 2)))) : "0";
          if (clear) placed.push(word);
        }
      }
      if (ring.current) {
        const i = now2.selected;
        if (i === null || !model.entities[i]) ring.current.style.opacity = "0";
        else {
          const [x, y, depth] = project(place(i));
          ring.current.style.opacity = depth > 0.3 ? "1" : "0";
          ring.current.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0) translate(-50%, -50%)`;
        }
      }
      if (over && fingers.size === 0 && ticks % 3 === 0) hovered = nearest(over);
      if (!over) hovered = -1;
      if (tip.current) {
        const e = model.entities[hovered];
        if (!e) tip.current.style.opacity = "0";
        else {
          const [x, y] = project(place(hovered));
          tip.current.style.opacity = "1";
          tip.current.style.transform = `translate3d(${Math.round(x + 14)}px, ${Math.round(y - 10)}px, 0)`;
          if (tip.current.dataset.i !== String(hovered)) {
            tip.current.dataset.i = String(hovered);
            tip.current.textContent = `${e.kind} · ${e.title.replace(/\$+/g, "").slice(0, 70)}${e.title.length > 70 ? "…" : ""}`;
          }
        }
        el.style.cursor = e ? "pointer" : fingers.size ? "grabbing" : "grab";
      }
      if (readout.current && ticks++ % 8 === 0) {
        const az = ((((c.yaw * 180) / Math.PI) % 360) + 360) % 360;
        readout.current.textContent = `az ${az.toFixed(0).padStart(3, "0")}°  el ${((c.pitch * 180) / Math.PI).toFixed(0)}°  ×${(homeOf(m.to).dist / c.dist).toFixed(2)}  ·  ${model.count.toLocaleString()} points`;
      }
    };
    raf = requestAnimationFrame(draw);
    const watching = new IntersectionObserver(([entry]) => (seen = entry.isIntersecting));
    watching.observe(box);
    return () => {
      cancelAnimationFrame(raf);
      watching.disconnect();
      resized.disconnect();
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("pointerleave", leave);
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("webglcontextlost", lost);
      el.removeEventListener("webglcontextrestored", restored);
      gl.current = null;
      // (The context itself is kept: this canvas is set up again when the page comes back from the background.)
      for (const buffer of Object.values(buffers)) context.deleteBuffer(buffer);
      context.deleteProgram(program);
    };
  }, [model, generation]);

  // Which points are lit. (The loop's picking reads which things that leaves: a thing is there if its own points are lit.)
  useEffect(() => {
    const things = new Float32Array(model.entities.length);
    for (let i = 0; i < model.count; i++) {
      const owner = model.owner[i];
      if (owner >= 0 && model.owner2[i] < 0 && state[i] > things[owner]) things[owner] = state[i];
    }
    lit.current = things;
    gl.current?.set("state", state);
  }, [model, state, generation]);
  useEffect(() => {
    gl.current?.set("color", colors);
  }, [model, colors, generation]);
  // A new arrangement: every point sets off for its new place, and the view goes to that arrangement's.
  useEffect(() => {
    const m = morph.current;
    if (m.to === layout) return;
    m.from = m.to;
    m.to = layout;
    m.mix = 0;
    gl.current?.set("from", model.pos[m.from]);
    gl.current?.set("to", model.pos[m.to]);
    const home = homeOf(layout);
    Object.assign(cam.current, { pitchTo: home.pitch, distTo: home.dist, targetTo: [...home.target], follow: -1 });
  }, [model, layout]);
  // Fly to a thing.
  useEffect(() => {
    if (!focus || !model.entities[focus.i]) return;
    Object.assign(cam.current, { follow: focus.i, distTo: Math.min(cam.current.distTo, 3.4) });
  }, [model, focus]);

  return (
    <div ref={frame} className="absolute inset-0 touch-none overflow-hidden bg-black">
      <canvas ref={canvas} aria-label="The locus of everything: a map of every paper, idea, problem and person on locus, as points of light" role="img" className={`h-full w-full cursor-grab ${failed ? "hidden" : "block"}`} />
      {failed && <p className="absolute inset-0 flex items-center justify-center px-6 text-center font-mono text-[13px] text-[#93a1a1]">this browser can&apos;t draw the map (it needs WebGL). the list on the left still has everything.</p>}
      <div ref={words} aria-hidden="true" className="pointer-events-none absolute left-0 top-0">
        {Array.from({ length: Math.max(...Object.values(model.labels).map((l) => l.length), 0) }, (_, i) => {
          const label = model.labels[layout][i];
          return (
            <span key={i} className={`absolute left-0 top-0 whitespace-nowrap font-mono opacity-0 transition-opacity duration-300 ${label?.small ? "text-[10.5px]" : "text-[12px]"}`} style={{ color: label?.color ?? "#93a1a1" }}>
              {label?.text}
            </span>
          );
        })}
      </div>
      <span ref={ring} aria-hidden="true" className="pointer-events-none absolute left-0 top-0 h-7 w-7 rounded-full border border-[#ffc53d] opacity-0 shadow-[0_0_12px_rgba(255,197,61,0.7)]" />
      <div ref={tip} aria-hidden="true" className="pointer-events-none absolute left-0 top-0 max-w-[320px] truncate border border-[#586e75] bg-black/85 px-2 py-1 font-mono text-[11.5px] text-[#eee8d5] opacity-0" />
      <span ref={readout} aria-hidden="true" className="pointer-events-none absolute bottom-2 left-1/2 hidden -translate-x-1/2 whitespace-pre font-mono text-[11px] text-[#586e75] sm:block" />
    </div>
  );
}
