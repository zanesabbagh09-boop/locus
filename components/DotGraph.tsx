"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import katex from "katex";
import "katex/dist/katex.min.css";
import { evaluate, parse, type Node } from "@/lib/graphs/expr";
import { toTex } from "@/lib/graphs/tex";
import { startPaperWithSurface } from "@/lib/documents/fromFormula";
import { pointOf, programOf } from "@/lib/locus/gl";

// A formula set in dots. Type another and the dots move into it; scroll, and the same dots become its graph,
// z = f(x, y), worked out from what was typed. The address follows (/graph?z=…), and the button puts it in a paper.
const FIRST = "sin(x) cos(y)";
const REACH = 5; // the graph runs from -5 to 5 both ways
const HIDDEN = 99; // the height of a dot where the formula has no value

const VERTEX = `
attribute vec2 aOld, aNew, aGrid;
attribute float aZ, aRand;
uniform vec2 uSize;
uniform float uType, uMix, uUnit, uYaw, uPitch, uDpr, uDot;
uniform vec3 uInk, uLow, uHigh;
varying vec3 vColor;
varying float vAlpha;
float ease(float t, float wait) { t = clamp((t - wait * .35) / .65, 0., 1.); return t * t * (3. - 2. * t); }
void main() {
  vec2 flat2 = mix(aOld, aNew, ease(uType, aRand));
  float gone = step(50., aZ);
  float z = gone > .5 ? 0. : aZ;
  float c = cos(uYaw), s = sin(uYaw);
  vec3 p = vec3(aGrid.x * c - aGrid.y * s, z * .34, aGrid.x * s + aGrid.y * c);
  float cp = cos(uPitch), sp = sin(uPitch);
  p = vec3(p.x, p.y * cp + p.z * sp, p.z * cp - p.y * sp);
  float near = 5. / (5. + p.z);
  float m = ease(uMix, aRand);
  vec2 at = mix(flat2, p.xy * near * uUnit + vec2(0., uSize.y * .05), m);
  gl_Position = vec4(at / uSize * 2., 0., 1.);
  gl_PointSize = mix(uDot, uDot * near * 1.25, m) * uDpr;
  vColor = mix(uInk, mix(uLow, uHigh, clamp(z * .5 + .5, 0., 1.)), m);
  vAlpha = mix(1., clamp(near * near * near, .5, 1.), m) * (1. - gone * m);
}`;

const read = (src: string): { node: Node } | { error: string } => {
  try {
    return { node: parse(src, ["x"], ["y"]) };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "that doesn't read as a formula" };
  }
};

// Where the ink of a typeset formula is: its letters, rules and roots painted from where KaTeX put them.
// n points, from left to right, around the middle, as large as fits w by h.
export function inkOf(el: HTMLElement, n: number, w: number, h: number): Float32Array | null {
  const box = el.getBoundingClientRect();
  if (!box.width || !box.height) return null;
  const k = Math.min(w / box.width, h / box.height, 2.4);
  const canvas = document.createElement("canvas");
  const pad = 20;
  canvas.width = Math.ceil(box.width * k) + pad * 2;
  canvas.height = Math.ceil(box.height * k) + pad * 2;
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  if (!pen) return null;
  pen.setTransform(k, 0, 0, k, pad - box.left * k, pad - box.top * k);
  const words = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (words.nextNode()) {
    if (words.currentNode.parentElement?.closest(".katex-mathml")) continue; // (the copy for screen readers)
    const text = words.currentNode.textContent ?? "";
    const style = getComputedStyle(words.currentNode.parentElement as Element);
    pen.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    range.selectNodeContents(words.currentNode);
    const r = range.getBoundingClientRect();
    pen.fillText(text, r.left, r.top + pen.measureText(text).fontBoundingBoxAscent);
  }
  for (const line of el.querySelectorAll(".frac-line")) {
    const r = line.getBoundingClientRect();
    pen.fillRect(r.left, r.top, r.width, Math.max(3, r.height));
  }
  for (const svg of el.querySelectorAll("svg")) {
    const r = (svg.parentElement as Element).getBoundingClientRect();
    const own = svg.getBoundingClientRect();
    const view = svg.viewBox.baseVal;
    const scale = own.height / view.height;
    pen.save();
    pen.beginPath();
    pen.rect(r.left, own.top, r.width, own.height);
    pen.clip();
    pen.translate(own.left, own.top);
    pen.scale(scale, scale);
    for (const path of svg.querySelectorAll("path")) pen.fill(new Path2D(path.getAttribute("d") ?? ""));
    pen.restore();
  }
  const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
  const ink: number[] = [];
  for (let x = 0; x < canvas.width; x++) for (let y = 0; y < canvas.height; y++) if (data[(y * canvas.width + x) * 4 + 3] > 120) ink.push(x, y);
  const found = ink.length / 2;
  if (!found) return null;
  const out = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const at = Math.min(found - 1, Math.floor(((i + Math.random()) / n) * found));
    out[i * 2] = ink[at * 2] + Math.random() - canvas.width / 2;
    out[i * 2 + 1] = canvas.height / 2 - ink[at * 2 + 1] - Math.random();
  }
  return out;
}

export default function DotGraph({ first }: { first?: string }) {
  const router = useRouter();
  const [typed, setTyped] = useState(first ?? FIRST);
  const [good, setGood] = useState(() => (first && "node" in read(first) ? first : FIRST)); // the last thing typed that reads as a formula
  const now = useMemo(() => read(typed), [typed]);
  const node = useMemo(() => read(good) as { node: Node }, [good]).node;
  const html = useMemo(() => katex.renderToString(`z = ${toTex(node)}`, { throwOnError: false }), [node]);
  const section = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const formula = useRef<HTMLSpanElement>(null);
  const stage = useRef<{ show: (node: Node) => void } | null>(null);
  const latest = useRef(node);
  const [flat, setFlat] = useState(false); // no WebGL here: the formula is set as type instead

  useEffect(() => {
    const el = canvas.current;
    const root = section.current;
    const gl = el?.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false });
    const program = gl && programOf(gl, VERTEX, pointOf(1));
    if (!el || !root || !gl || !program) {
      const id = requestAnimationFrame(() => setFlat(true));
      return () => cancelAnimationFrame(id);
    }
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const phone = window.innerWidth < 640;
    const [cols, rows] = phone ? [104, 92] : [156, 132];
    const n = cols * rows;
    const grid = new Float32Array(n * 2);
    const rand = new Float32Array(n);
    const old = new Float32Array(n * 2);
    const fresh = new Float32Array(n * 2);
    const z = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      grid[i * 2] = (Math.floor(i / rows) / (cols - 1)) * 2 - 1;
      grid[i * 2 + 1] = ((i % rows) / (rows - 1)) * 2 - 1;
      rand[i] = Math.random();
    }

    gl.useProgram(program);
    const put = (name: string, data: Float32Array, size: number) => {
      const buffer = gl.createBuffer();
      const at = gl.getAttribLocation(program, name);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0);
      return () => {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
      };
    };
    put("aGrid", grid, 2);
    put("aRand", rand, 1);
    const [sendOld, sendNew, sendZ] = [put("aOld", old, 2), put("aNew", fresh, 2), put("aZ", z, 1)];
    const u = (name: string) => gl.getUniformLocation(program, name);
    const at = { size: u("uSize"), type: u("uType"), mix: u("uMix"), unit: u("uUnit"), yaw: u("uYaw"), pitch: u("uPitch"), dpr: u("uDpr"), dot: u("uDot"), ink: u("uInk"), low: u("uLow"), high: u("uHigh") };
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    let [w, h, dpr] = [1, 1, 1];
    let began = -1; // when the dots set off for the formula they're on their way to
    let [lean, tilt, leanTo, tiltTo] = [0, 0, 0, 0];
    let [mid, half] = [0, 1];
    let current = latest.current;
    let started = false;

    const ease = (t: number, wait: number) => {
      const v = Math.min(1, Math.max(0, (t - wait * 0.35) / 0.65));
      return v * v * (3 - 2 * v);
    };
    const typeAt = (t: number) => (began < 0 || calm ? 1 : Math.min(1, (t - began) / 1100));
    // The height the graph is drawn to: the middle nine tenths of its values, so one spike doesn't flatten the rest.
    const measure = () => {
      const all: number[] = [];
      for (let i = 0; i < n; i += 7) {
        const v = evaluate(current, grid[i * 2] * REACH, grid[i * 2 + 1] * REACH);
        if (Number.isFinite(v)) all.push(v);
      }
      all.sort((a, b) => a - b);
      const [lo, hi] = [all[Math.floor(all.length * 0.03)] ?? -1, all[Math.floor(all.length * 0.97)] ?? 1];
      mid = (lo + hi) / 2;
      half = Math.max(1e-6, (hi - lo) / 2);
      if (hi - lo < 1e-6) half = 1;
    };
    const aim = () => {
      const type = formula.current;
      const ink = type && inkOf(type, n, w * (w < 640 ? 0.86 : 0.78), h * 0.3);
      if (!ink) return;
      const t = typeAt(performance.now());
      for (let i = 0; i < n; i++) {
        const m = ease(t, rand[i]);
        for (const k of [i * 2, i * 2 + 1]) old[k] = started ? old[k] + (fresh[k] - old[k]) * m : (Math.random() - 0.5) * (k % 2 ? h : w) * 1.1;
      }
      started = true;
      fresh.set(ink);
      sendOld();
      sendNew();
      began = performance.now();
    };
    const colors = () => {
      const day = document.documentElement.dataset.theme === "white";
      gl.uniform3fv(at.ink, day ? [0.04, 0.04, 0.04] : [1, 1, 1]);
      gl.uniform3fv(at.low, day ? [0.1, 0.38, 0.8] : [0.35, 0.65, 1]);
      gl.uniform3fv(at.high, day ? [0.82, 0.16, 0.13] : [1, 0.45, 0.4]);
    };

    let [raf, seen, gone] = [0, false, false];
    const draw = (t: number) => {
      raf = requestAnimationFrame(draw);
      if (!started) return;
      const r = root.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - window.innerHeight)));
      let mix = Math.min(1, Math.max(0, (p - 0.06) / 0.66));
      if (calm) mix = mix > 0.5 ? 1 : 0;
      root.style.setProperty("--drawn", String(Math.min(1, Math.max(0, (mix - 0.35) / 0.3))));
      lean += (leanTo - lean) * 0.05;
      tilt += (tiltTo - tilt) * 0.05;
      if (mix > 0) {
        const slide = calm ? 0 : 1.6 * Math.sin(t * 0.00045);
        for (let i = 0; i < n; i++) {
          const v = (evaluate(current, grid[i * 2] * REACH + slide, grid[i * 2 + 1] * REACH) - mid) / half;
          if (!Number.isFinite(v)) z[i] = HIDDEN;
          else {
            const to = Math.min(1.5, Math.max(-1.5, v));
            z[i] = z[i] === HIDDEN || calm ? to : z[i] + (to - z[i]) * 0.14;
          }
        }
        sendZ();
      }
      gl.uniform1f(at.type, typeAt(t));
      gl.uniform1f(at.mix, mix);
      gl.uniform1f(at.yaw, 0.62 + lean * 0.5 + (calm ? 0 : 0.12 * Math.sin(t * 0.0002)));
      gl.uniform1f(at.pitch, 0.5 + tilt * 0.25);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.POINTS, 0, n);
    };
    const size = () => {
      [w, h] = [el.clientWidth, el.clientHeight];
      dpr = Math.min(2, window.devicePixelRatio || 1);
      el.width = w * dpr;
      el.height = h * dpr;
      gl.viewport(0, 0, el.width, el.height);
      gl.uniform2f(at.size, w, h);
      gl.uniform1f(at.dpr, dpr);
      gl.uniform1f(at.dot, w < 640 ? 1.7 : 2);
      gl.uniform1f(at.unit, Math.min(w * 0.33, h * 0.33));
      aim();
    };
    colors();
    measure();
    stage.current = {
      show: (next) => {
        current = next;
        measure();
        aim();
      },
    };
    let watch: ResizeObserver | null = null;
    // (KaTeX's letters have to be here before they can be painted)
    void document.fonts.load('20px "KaTeX_Math"').then(() => document.fonts.ready).then(() => {
      if (gone) return;
      watch = new ResizeObserver(size);
      watch.observe(el);
    });
    const look = new IntersectionObserver(([e]) => {
      if (e.isIntersecting === seen) return;
      seen = e.isIntersecting;
      cancelAnimationFrame(raf);
      if (seen) raf = requestAnimationFrame(draw);
    });
    look.observe(root);
    const theme = new MutationObserver(colors);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const move = (e: PointerEvent) => {
      if (e.pointerType === "touch" || calm) return;
      leanTo = e.clientX / window.innerWidth - 0.5;
      tiltTo = e.clientY / window.innerHeight - 0.5;
    };
    window.addEventListener("pointermove", move);
    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      watch?.disconnect();
      look.disconnect();
      theme.disconnect();
      window.removeEventListener("pointermove", move);
      stage.current = null;
    };
  }, []);

  useEffect(() => {
    if (latest.current === node) return;
    latest.current = node;
    let live = true;
    void document.fonts.ready.then(() => live && stage.current?.show(node));
    return () => {
      live = false;
    };
  }, [node]);

  const change = (to: string) => {
    setTyped(to);
    if (!("node" in read(to))) return;
    setGood(to);
    window.history.replaceState(window.history.state, "", `/graph?z=${encodeURIComponent(to)}`);
  };
  const [making, setMaking] = useState<"no" | "yes" | "failed">("no");
  const make = async () => {
    setMaking("yes");
    try {
      router.push(`/documents/${await startPaperWithSurface(good, REACH)}`);
    } catch {
      setMaking("failed");
    }
  };

  return (
    <section ref={section} aria-label="Write a formula, and see its graph" className="relative h-[280svh] [--drawn:0]">
      <div className="sticky top-16 flex h-[calc(100svh-4rem)] flex-col overflow-hidden">
        <h1 className="locus-hero relative z-10 mt-[5svh] grid text-center text-[clamp(44px,8vw,120px)]">
          <span className="col-start-1 row-start-1" style={{ opacity: "calc(1 - var(--drawn) * 2)" }}>
            write it.
          </span>
          <span className="col-start-1 row-start-1" style={{ opacity: "calc(var(--drawn) * 2 - 1)" }}>
            see it.
          </span>
        </h1>
        <canvas ref={canvas} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />
        {/* the formula, typeset: where the dots go, and what a screen reader reads */}
        <div className={flat ? "flex flex-1 items-center justify-center text-[clamp(28px,6vw,80px)]" : "pointer-events-none absolute left-0 top-0 whitespace-nowrap text-[90px] opacity-0"}>
          <span ref={formula} className="inline-block" dangerouslySetInnerHTML={{ __html: html }} />
        </div>
        <div className="relative z-10 mx-auto mt-auto w-full max-w-[44rem] px-6 pb-[5svh]">
          <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
          <label className="flex min-w-0 flex-[1_1_16rem] items-baseline gap-3 border-b border-paper pb-1 font-mono text-[18px] sm:text-[22px]">
            <span>z =</span>
            <input value={typed} onChange={(e) => change(e.target.value)} maxLength={60} spellCheck={false} autoCapitalize="off" autoComplete="off" aria-label="A formula in x and y" aria-invalid={"error" in now} className="min-h-11 min-w-0 flex-1 bg-transparent outline-none" />
          </label>
            <button type="button" onClick={make} disabled={"error" in now || making === "yes"} className="locus-control locus-primary min-h-11">
              put it in a paper
            </button>
          </div>
          <p role="status" className="mt-2 min-h-6 text-[15px]">
            {making === "failed" ? "that didn't save. try again." : "error" in now && typed.trim() ? now.error : ""}
          </p>
        </div>
      </div>
    </section>
  );
}
