"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import katex from "katex";
import "katex/dist/katex.min.css";
import { inkOf } from "@/components/DotGraph";
import { CLEAN_COLORS } from "@/lib/graphs/clean";
import { FIELDS, fieldHex } from "@/lib/fields";
import { pointOf, programOf } from "@/lib/locus/gl";

// One set of dots, and everything in locus made of it in turn: a formula, its graph, a molecule, a circuit, a template,
// and at the end Discover, where each paper is a dot. Scrolling moves them from one to the next. Every shape is traced
// from what the tool itself draws (KaTeX, public/drawings, public/templates), none is a picture of the tool.
// The last scene can be "land": the dots settle on the curve of the graph inside `children`, which takes their place.
export type Scene = { cmd: string; says: string; from: { tex: string } | { ink: string; tall?: number } | "graph" | "cloud" | "land" };
const KINDS = { graph: 1, cloud: 2, land: 3 };
const kindOf = ({ from }: Scene) => (typeof from === "string" ? KINDS[from] : 0);

const VERTEX = `
attribute vec2 aA, aB, aGrid;
attribute vec3 aField;
attribute float aRand;
uniform vec2 uSize;
uniform float uKindA, uKindB, uMix, uTime, uUnit, uYaw, uTilt, uDpr, uDot, uLift;
uniform vec3 uInk, uLow, uHigh, uLand;
varying vec3 vColor;
varying float vAlpha;
float ease(float t, float wait) { t = clamp((t - wait * .4) / .6, 0., 1.); return t * t * (3. - 2. * t); }
// where a dot is in one shape (x, y in px, and how near), and its color there
vec3 place(float kind, vec2 at, out vec3 color) {
  if (kind > .5 && kind < 1.5) {
    float x = aGrid.x * 5., y = aGrid.y * 5.;
    float z = sin(x + uTime * .5) * cos(y);
    float yaw = .62 + uYaw * 1.6 + .1 * sin(uTime * .2), c = cos(yaw), s = sin(yaw);
    vec3 p = vec3(aGrid.x * c - aGrid.y * s, z * .3, aGrid.x * s + aGrid.y * c);
    float cp = cos(.52 + uTilt), sp = sin(.52 + uTilt);
    p = vec3(p.x, p.y * cp + p.z * sp, p.z * cp - p.y * sp);
    float near = 5. / (5. + p.z);
    color = mix(uLow, uHigh, z * .5 + .5);
    return vec3(p.xy * near * uUnit, near);
  }
  if (kind > 2.5) {
    color = uLand;
    return vec3(at - vec2(0., uLift), .95);
  }
  if (kind > 1.5) {
    color = aField;
    float t = uTime * .22 + aRand * 60.;
    return vec3(at + vec2(sin(t), cos(t * 1.3)) * 14. - vec2(uYaw, -uTilt) * 90. * (aRand + .3), 1. + pow(aRand, 6.) * 3.2);
  }
  color = uInk;
  float turn = uYaw * .9 + .07 * sin(uTime * .35);
  float near = 1100. / (1100. + at.x * sin(turn) - at.y * uTilt);
  return vec3(at.x * cos(turn) * near, at.y * near, near);
}
void main() {
  float m = ease(uMix, aRand);
  vec3 ca, cb;
  vec3 a = place(uKindA, aA, ca), b = place(uKindB, aB, cb);
  vec3 p = mix(a, b, m);
  float out1 = sin(m * 3.14159);
  p.xy += vec2(cos(aRand * 97.), sin(aRand * 97.)) * out1 * 46.;
  gl_Position = vec4((p.xy + vec2(0., uLift)) / uSize * 2., 0., 1.);
  gl_PointSize = uDot * p.z * uDpr;
  vColor = mix(ca, cb, m);
  vAlpha = clamp(p.z * p.z, .45, 1.);
}`;

const hexOf = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

// n points spread over a picture's ink (its opaque pixels, or a page's dark ones), left to right, w by h at most.
async function tracePicture(src: string, n: number, w: number, h: number): Promise<Float32Array> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [img.naturalWidth, img.naturalHeight];
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  const out = new Float32Array(n * 2);
  if (!pen) return out;
  pen.drawImage(img, 0, 0);
  const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
  const page = data[3] > 200; // (a template is a white page; a drawing is ink on nothing)
  const ink: number[] = [];
  for (let x = 0; x < canvas.width; x++)
    for (let y = 0; y < canvas.height; y++) {
      const i = (y * canvas.width + x) * 4;
      const edge = page && (x < 3 || y < 3 || x > canvas.width - 4 || y > canvas.height - 4);
      if (edge || (page ? data[i] < 150 : data[i + 3] > 110)) ink.push(x, y);
    }
  const k = Math.min(w / canvas.width, h / canvas.height);
  const found = ink.length / 2;
  for (let i = 0; i < n && found; i++) {
    const at = Math.min(found - 1, Math.floor(((i + Math.random()) / n) * found));
    out[i * 2] = (ink[at * 2] + Math.random() - canvas.width / 2) * k;
    out[i * 2 + 1] = (canvas.height / 2 - ink[at * 2 + 1] - Math.random()) * k;
  }
  return out;
}

// n points along the curve drawn inside `land`, from the middle of `el`.
function traceCurve(land: HTMLElement | null, el: HTMLElement, n: number): Float32Array {
  const out = new Float32Array(n * 2);
  const path = land?.querySelector<SVGPathElement>("g[clip-path] path");
  const to = path?.getScreenCTM();
  const length = path?.getTotalLength();
  if (!path || !to || !length) return out;
  const box = el.getBoundingClientRect();
  const steps = Array.from({ length: 900 }, (_, i) => path.getPointAtLength((i / 899) * length).matrixTransform(to));
  for (let i = 0; i < n; i++) {
    const p = steps[Math.floor((i / n) * 899)];
    const q = steps[Math.floor((i / n) * 899) + 1];
    const k = Math.random();
    out[i * 2] = p.x + (q.x - p.x) * k - box.left - box.width / 2 + (Math.random() - 0.5) * 1.6;
    out[i * 2 + 1] = box.top + box.height / 2 - p.y - (q.y - p.y) * k + (Math.random() - 0.5) * 1.6;
  }
  return out;
}

export default function DotFilm({ scenes, label, children }: { scenes: Scene[]; label: string; children?: (landed: boolean) => ReactNode }) {
  const LAST = scenes.length - 1;
  const lands = scenes[LAST].from === "land";
  const land = useRef<HTMLDivElement>(null);
  const [landed, setLanded] = useState(false);
  const first = scenes[0].from;
  const tex = typeof first === "object" && "tex" in first ? first.tex : "";
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const formula = useRef<HTMLSpanElement>(null);
  const [at, setAt] = useState(0);
  const html = useMemo(() => tex && katex.renderToString(tex, { throwOnError: false }), [tex]);

  useEffect(() => {
    const [el, section] = [canvas.current, root.current];
    const gl = el?.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false });
    const program = gl && programOf(gl, VERTEX, pointOf(1));
    if (!section) return;
    // where the page is among the scenes: 1.5 is halfway from the second to the third
    const place = () => {
      const r = section.getBoundingClientRect();
      return Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - window.innerHeight))) * LAST;
    };
    // the graph the dots land on comes up through them, once they're there
    const arrive = (shown: number) => {
      const on = lands ? Math.min(1, Math.max(0, (shown - LAST + 0.26) / 0.12)) : 0;
      section.style.setProperty("--land", String(on));
      setLanded(on > 0.5);
    };
    if (!el || !gl || !program) {
      // no WebGL: the words still turn, and the line to type on still comes
      const turn = () => {
        setAt(Math.round(place()));
        arrive(place());
      };
      turn();
      window.addEventListener("scroll", turn, { passive: true });
      return () => window.removeEventListener("scroll", turn);
    }
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const [cols, rows] = window.innerWidth < 640 ? [104, 92] : [156, 126];
    const n = cols * rows;
    const grid = new Float32Array(n * 2);
    const rand = new Float32Array(n);
    const field = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      grid[i * 2] = (Math.floor(i / rows) / (cols - 1)) * 2 - 1;
      grid[i * 2 + 1] = ((i % rows) / (rows - 1)) * 2 - 1;
      rand[i] = Math.random();
    }
    gl.useProgram(program);
    const put = (name: string, size: number, data?: Float32Array) => {
      const buffer = gl.createBuffer();
      const where = gl.getAttribLocation(program, name);
      const send = (d: Float32Array) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW);
      };
      send(data ?? new Float32Array(n * size));
      gl.enableVertexAttribArray(where);
      gl.vertexAttribPointer(where, size, gl.FLOAT, false, 0, 0);
      return send;
    };
    put("aGrid", 2, grid);
    put("aRand", 1, rand);
    const [sendA, sendB, sendField] = [put("aA", 2), put("aB", 2), put("aField", 3)];
    const names = ["uSize", "uKindA", "uKindB", "uMix", "uTime", "uUnit", "uYaw", "uTilt", "uDpr", "uDot", "uLift", "uInk", "uLow", "uHigh", "uLand"] as const;
    const u = Object.fromEntries(names.map((k) => [k, gl.getUniformLocation(program, k)])) as Record<(typeof names)[number], WebGLUniformLocation | null>;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const colors = () => {
      const day = document.documentElement.dataset.theme === "white";
      gl.uniform3fv(u.uInk, day ? [0.04, 0.04, 0.04] : [1, 1, 1]);
      gl.uniform3fv(u.uLow, day ? [0.1, 0.38, 0.8] : [0.35, 0.65, 1]);
      gl.uniform3fv(u.uHigh, day ? [0.82, 0.16, 0.13] : [1, 0.45, 0.4]);
      gl.uniform3fv(u.uLand, hexOf(CLEAN_COLORS[1]));
      const hues = FIELDS.map((f) => hexOf(fieldHex(f, day)));
      for (let i = 0; i < n; i++) field.set(hues[Math.floor(((rand[i] * 7919) % 1) * hues.length)], i * 3);
      sendField(field);
    };

    let shapes: Float32Array[] = [];
    let [pair, raf, seen, gone, made] = [-1, 0, false, false, 0];
    let shown = -1;
    let [yaw, tilt, yawTo, tiltTo] = [0, 0, 0, 0];
    const size = async () => {
      const [w, h] = [el.clientWidth, el.clientHeight];
      if (!w || !h) return;
      const mine = ++made;
      const phone = w < 640;
      const [fw, fh] = [w * (phone ? 0.86 : 0.66), h * (phone ? 0.42 : 0.52)];
      const next = await Promise.all(
        scenes.map(async ({ from }) => {
          if (from === "land") return traceCurve(land.current, el, n);
          if (from === "graph") return new Float32Array(n * 2);
          if (from === "cloud") {
            const out = new Float32Array(n * 2);
            for (let i = 0; i < n; i++) {
              const g = Math.random() + Math.random() + Math.random() - 1.5;
              out[i * 2] = (grid[i * 2] + (Math.random() - 0.5) * 0.1) * w * 0.56;
              out[i * 2 + 1] = g * h * 0.24 + Math.sin(grid[i * 2] * 3) * h * 0.06;
            }
            return out;
          }
          if ("tex" in from) return (formula.current && inkOf(formula.current, n, fw, fh * 0.8)) || new Float32Array(n * 2);
          return tracePicture(from.ink, n, fw, from.tall ? h * from.tall : fh * 0.9);
        }),
      ).catch(() => null);
      if (!next || gone || mine !== made) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      [el.width, el.height] = [w * dpr, h * dpr];
      gl.viewport(0, 0, el.width, el.height);
      gl.uniform2f(u.uSize, w, h);
      gl.uniform1f(u.uDpr, dpr);
      gl.uniform1f(u.uDot, phone ? 1.6 : 1.9);
      gl.uniform1f(u.uUnit, Math.min(w * 0.36, h * 0.4));
      gl.uniform1f(u.uLift, h * (phone ? 0.1 : 0.11));
      shapes = next;
      pair = -1;
    };
    const draw = (t: number) => {
      raf = requestAnimationFrame(draw);
      if (!shapes.length) return;
      const to = place();
      shown = shown < 0 || calm ? to : shown + (to - shown) * 0.14;
      const i = Math.min(LAST - 1, Math.floor(shown));
      let mix = Math.min(1, Math.max(0, (shown - i - 0.24) / 0.5));
      if (calm) mix = Math.round(mix);
      if (i !== pair) {
        pair = i;
        sendA(shapes[i]);
        sendB(shapes[i + 1]);
        gl.uniform1f(u.uKindA, kindOf(scenes[i]));
        gl.uniform1f(u.uKindB, kindOf(scenes[i + 1]));
      }
      arrive(shown);
      setAt(mix > 0.5 ? i + 1 : i);
      yaw += (yawTo - yaw) * 0.05;
      tilt += (tiltTo - tilt) * 0.05;
      gl.uniform1f(u.uMix, mix);
      gl.uniform1f(u.uTime, calm ? 0 : t / 1000);
      gl.uniform1f(u.uYaw, yaw);
      gl.uniform1f(u.uTilt, tilt);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.POINTS, 0, n);
    };
    colors();
    let watch: ResizeObserver | null = null;
    void Promise.all([document.fonts.load('20px "KaTeX_Math"'), document.fonts.load('20px "KaTeX_Main"'), document.fonts.load('20px "KaTeX_Size1"')]).then(() => {
      if (gone) return;
      watch = new ResizeObserver(() => void size());
      watch.observe(el);
    });
    const look = new IntersectionObserver(([e]) => {
      if (e.isIntersecting === seen) return;
      seen = e.isIntersecting;
      cancelAnimationFrame(raf);
      if (seen) raf = requestAnimationFrame(draw);
    });
    look.observe(section);
    const theme = new MutationObserver(colors);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const move = (e: PointerEvent) => {
      if (e.pointerType === "touch" || calm) return;
      yawTo = e.clientX / window.innerWidth - 0.5;
      tiltTo = (e.clientY / window.innerHeight - 0.5) * 0.4;
    };
    window.addEventListener("pointermove", move);
    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      watch?.disconnect();
      look.disconnect();
      theme.disconnect();
      window.removeEventListener("pointermove", move);
    };
  }, [scenes, LAST, lands]);

  return (
    <section ref={root} aria-label={label} className="relative [--land:0]" style={{ height: `${scenes.length * 110}svh` }}>
      <div className="sticky top-0 h-[100svh] overflow-hidden">
        <canvas ref={canvas} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" style={{ opacity: "calc(1 - var(--land))" }} />
        <span ref={formula} aria-hidden="true" className="pointer-events-none absolute left-0 top-0 whitespace-nowrap text-[90px] opacity-0" dangerouslySetInnerHTML={{ __html: html }} />
        <div className="absolute inset-x-0 bottom-0">
          <div className="locus-wrap grid items-end pb-[6svh]">
            {tex && (
            <div inert={at !== 0} className={`col-start-1 row-start-1 flex flex-wrap items-end justify-between gap-x-10 gap-y-6 transition-opacity duration-300 ${at === 0 ? "" : "opacity-0"}`}>
              <h1 className="locus-hero text-[clamp(38px,11.4vw,96px)] lg:text-[clamp(72px,7.4vw,124px)]">
                write it here.
                <br />
                publish it here.
              </h1>
              <Link href="/create" className="locus-control locus-primary mb-2 font-mono">
                \create
              </Link>
            </div>
            )}
            {scenes.map((s, i) => s.cmd && (
              <div key={s.cmd} className={`col-start-1 row-start-1 flex flex-wrap items-baseline justify-between gap-x-10 gap-y-3 transition-opacity duration-300 ${at === i ? "" : "opacity-0"}`}>
                <h2 className="font-mono text-[clamp(46px,14vw,96px)] leading-none tracking-[-0.05em] text-head lg:text-[clamp(72px,8vw,132px)]">{s.cmd}</h2>
                <p className="text-[19px] leading-[1.35] text-paper lg:text-[24px]">{s.says}</p>
              </div>
            ))}
          </div>
        </div>
        {children && (
          <div
            ref={land}
            className={`absolute inset-x-0 bottom-0 top-[var(--bar-h)] ${landed ? "" : "pointer-events-none"}`}
            style={{ opacity: "var(--land)" }}
            onFocusCapture={() => {
              // (reached with the keyboard before the dots are there: go to where they land)
              const el = root.current;
              if (el && !landed) window.scrollTo({ top: el.offsetTop + el.offsetHeight - window.innerHeight, behavior: "instant" });
            }}
          >
            {children(landed)}
          </div>
        )}
      </div>
    </section>
  );
}
