// What the world at \locus is drawn with (components/locus/World.tsx): plain dots and thin lines, on the graphics card.
//
// A dot is a flat disc with a hard round edge (gl.ts: PLAIN), about 2px wide where it's near and 1px where it's far, at
// full strength near and 55% far: those two are all that says how deep a thing is. A nearer dot covers a farther one (the
// depth buffer), so where two meet they look like two. A line is 1px of one color, a little bowed. Nothing gives off light,
// and behind it all there is nothing: black.
//
// A sculpture's dots are handed over once and stay where they are in its own space; where it stands, how big it is and
// which arrangement it's on its way to are a few numbers a frame.
import { fromOklch, oklab, parseHex, type RGB } from "../oklch.ts";
import { FOCAL, PLAIN, programOf, stillOf } from "./gl.ts";
import type { V3 } from "./map/sculpt.ts";

export const NEAR = 2; // how wide a dot is (px), near
export const FAR = 1; // and far
const FAINT = 0.55; // and how strong it is, far
// How deep "near" and "far" are, next to what's looked at. All on one plane (flat) everything is near.
const DEEP: [near: number, far: number] = [0.8, 1.35];

const SEEN = `
uniform mat3 uEye;
uniform vec3 uTarget;
uniform vec3 uLens; // how far back the eye is, the lens, the frame's width over its height
// (its depth is kept in even steps, so it's as fine far off as near)
vec4 seen(vec3 at) {
  vec3 r = uEye * (at - uTarget);
  float z = r.z + uLens.x;
  return z < 0.12 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(r.x * uLens.y / uLens.z, r.y * uLens.y, min(z / 80.0 - 1.0, 1.0) * z, z);
}`;
const DEPTH = `
uniform vec2 uDeep;
uniform vec2 uWide; // how wide a dot is, near and far (pixels)
float far(float z) { return clamp((z / uLens.x - uDeep.x) / (uDeep.y - uDeep.x), 0.0, 1.0); }`;

const DOTS = `${SEEN}${DEPTH}
attribute vec3 aAt; // in the sculpture's own space
attribute vec3 aHow; // how light its color is, how fine it is (0: always there; 1, 2: only from nearer), when it's drawn on
uniform vec4 uFrom, uTo; // where the sculpture stands and how big it is: in the arrangement it's leaving, and the next
uniform vec4 uHow; // how far between the two, how fine it's seen, how much of what's new is drawn, how strong it is
uniform vec3 uInk, uTint;
uniform float uBall; // a ball: only its near side shows
varying vec3 vColor;
varying vec2 vDisc;
void main() {
  gl_Position = seen(mix(uFrom.xyz + aAt * uFrom.w, uTo.xyz + aAt * uTo.w, uHow.x));
  float back = far(gl_Position.w);
  float there = clamp(uHow.y - aHow.y + 1.0, 0.0, 1.0) * clamp((uHow.z * 1.08 - aHow.z) / 0.08, 0.0, 1.0);
  if (there < 0.02 || uBall * (uEye * aAt).z > 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  float wide = mix(uWide.x, uWide.y, back) * there;
  gl_PointSize = wide + 1.0;
  vDisc = vec2(wide * 0.5, -1.0);
  vColor = mix(uInk, uTint, aHow.x) * mix(1.0, ${FAINT}, back) * uHow.w;
}`;

// A paper, an idea or a draft: one dot, bigger, or a ring.
const NODES = `${SEEN}${DEPTH}
attribute vec4 aNode; // where it is, and how wide (pixels; under 0: a ring as wide as that)
attribute vec3 aInk;
varying vec3 vColor;
varying vec2 vDisc;
void main() {
  gl_Position = seen(aNode.xyz);
  float back = far(gl_Position.w);
  float half_ = abs(aNode.w) * 0.5 * mix(1.0, uWide.y / uWide.x, back * 0.7);
  gl_PointSize = half_ * 2.0 + 1.0;
  gl_Position.z -= 0.004 * gl_Position.w; // (in front of the dots it stands among)
  vDisc = vec2(half_, aNode.w < 0.0 ? half_ - 0.5 * uWide.x : -1.0);
  vColor = aInk * mix(1.0, ${FAINT}, back);
}`;

const LINES = `${SEEN}
attribute vec2 aAlong; // how far along (0 … 1), and which edge of the line (-1, 1)
attribute vec3 aStart, aEnd;
attribute vec4 aTint;
attribute float aBow; // how far it bows, next to how long it is
uniform vec2 uLine; // the frame's height, and how wide a line is (pixels)
varying vec4 vTint;
varying vec2 vEdge; // how far from its middle, and how far its edge is (pixels)
vec4 at(float t) {
  vec3 way = aEnd - aStart;
  vec3 side = normalize(cross(way, vec3(0.31, 0.2, 1.0)) + vec3(1e-4));
  vec3 bend = mix(aStart, aEnd, 0.5) + side * aBow * length(way);
  return seen(mix(mix(aStart, bend, t), mix(bend, aEnd, t), t));
}
void main() {
  float t = aAlong.x;
  vec4 p = at(t);
  vec4 q = at(t < 0.5 ? t + 0.02 : t - 0.02);
  vec2 d = (q.xy / q.w - p.xy / p.w) * vec2(uLens.z, 1.0) * (t < 0.5 ? 1.0 : -1.0);
  vec2 n = normalize(vec2(-d.y, d.x) + vec2(1e-6));
  vEdge = vec2(aAlong.y * (0.5 * uLine.y + 0.5), 0.5 * uLine.y);
  p.xy += n / vec2(uLens.z, 1.0) * (2.0 * vEdge.x / uLine.x) * p.w;
  gl_Position = p;
  vTint = aTint;
}`;
const LINE = `
precision mediump float;
varying vec4 vTint;
varying vec2 vEdge;
void main() {
  gl_FragColor = vec4(vTint.rgb, vTint.a * clamp(vEdge.y + 0.5 - abs(vEdge.x), 0.0, 1.0));
}`;

// A subject's color, and the lighter tint of it that what grows on a finished sculpture has.
export function inksOf(hex: string): { ink: RGB; tint: RGB } {
  const [L, a, b] = oklab(hex);
  return { ink: parseHex(hex), tint: parseHex(fromOklch(L + (0.95 - L) * 0.6, Math.hypot(a, b) * 0.6, Math.atan2(b, a))) };
}

// The way the eye is turned, as nine numbers (columns: where x, y and z go): round the vertical, then nodding.
export function turnOf(yaw: number, pitch = 0, out = new Float32Array(9)): Float32Array {
  const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
  out[0] = cy;
  out[1] = sp * sy;
  out[2] = -cp * sy;
  out[3] = 0;
  out[4] = cp;
  out[5] = sp;
  out[6] = sy;
  out[7] = -sp * cy;
  out[8] = cp * cy;
  return out;
}

export type Eye = { yaw: number; pitch: number; dist: number; target: V3 };
export type Place = { at: V3; r: number }; // a sculpture in an arrangement: where its middle is, and how big it is
export const DOT = 6; // numbers a dot: x, y, z in its sculpture's own space; how light, how fine, when it's drawn on (aHow)
export const NODE = 7; // a node: x, y, z in the world, how wide (pixels; under 0: a ring), r, g, b
export const LINK = 11; // a line: start, end, r, g, b, how strong, how far it bows
export type Dots = { n: number; buffer: WebGLBuffer };
export type Shown = {
  dots: Dots;
  from: Place;
  to: Place;
  ink: RGB;
  tint: RGB;
  fine?: number; // how fine it's seen, 0 … 2: come close, and dots fill in between its dots
  drawn?: number; // how much of what's new in it is drawn, 0 … 1
  strong?: number;
  ball?: boolean; // it's a ball: only its near side shows
};

export type Stage = {
  gl: WebGLRenderingContext;
  dots: (data: Float32Array) => Dots;
  drop: (dots: Dots) => void;
  begin: (eye: Eye, w: number, h: number, dpr: number, go: number, flat: number) => void;
  show: (s: Shown) => void;
  nodes: (data: Float32Array, n: number) => void;
  links: (data: Float32Array, n: number) => void;
  still: (w: number, h: number, paint: (w: number, h: number) => void) => HTMLCanvasElement | null;
  dispose: () => void; // lets go of everything on the card
};

export function stageOn(canvas: HTMLCanvasElement): Stage | null {
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "high-performance" });
  if (!gl || gl.isContextLost()) return null;
  const many = gl.getExtension("ANGLE_instanced_arrays");
  const make = <U extends string, A extends string>(vertex: string, fragment: string, uniforms: U[], attributes: A[]) => {
    const program = programOf(gl, vertex, fragment);
    if (!program) return null;
    const of = <K extends string, T>(names: K[], get: (name: string) => T) => Object.fromEntries(names.map((n) => [n, get(n)])) as Record<K, T>;
    return { program, U: of(["uEye", "uTarget", "uLens", ...uniforms], (n) => gl.getUniformLocation(program, n)), A: of(attributes, (n) => gl.getAttribLocation(program, n)) };
  };
  const dots = make(DOTS, PLAIN, ["uDeep", "uWide", "uFrom", "uTo", "uHow", "uInk", "uTint", "uBall"], ["aAt", "aHow"]);
  const nodes = make(NODES, PLAIN, ["uDeep", "uWide"], ["aNode", "aInk"]);
  const lines = make(LINES, LINE, ["uLine"], ["aAlong", "aStart", "aEnd", "aTint", "aBow"]);
  if (!dots || !nodes || !lines || !many) return null;
  const buffer = (data: Float32Array | number, how: number = gl.STATIC_DRAW) => {
    const b = gl.createBuffer() as WebGLBuffer;
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    if (typeof data === "number") gl.bufferData(gl.ARRAY_BUFFER, data, how);
    else gl.bufferData(gl.ARRAY_BUFFER, data as BufferSource, how);
    return b;
  };
  const STEPS = 28;
  const strip = buffer(Float32Array.from({ length: (STEPS + 1) * 4 }, (_, i) => (i % 2 ? (i % 4 === 1 ? -1 : 1) : Math.floor(i / 4) / STEPS)));
  const moving = buffer(0, gl.DYNAMIC_DRAW); // (what's worked out again each frame: nodes, lines)
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 1);
  const sight = new Float32Array(9);
  let going = 0;
  // the numbers of one attribute after another, `size` of them each
  const read = (parts: [at: number, size: number][], each: number, once = false) => {
    let offset = 0;
    for (const [at, size] of parts) {
      if (at >= 0) {
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, size, gl.FLOAT, false, each * 4, offset);
        many.vertexAttribDivisorANGLE(at, once ? 1 : 0);
      }
      offset += size * 4;
    }
  };

  return {
    gl,
    dots: (data) => ({ n: data.length / DOT, buffer: buffer(data) }),
    drop: (d) => gl.deleteBuffer(d.buffer),
    begin: (e, w, h, dpr, go, flat) => {
      going = go;
      turnOf(e.yaw, e.pitch, sight);
      gl.viewport(0, 0, w, h);
      for (const { program, U } of [dots, nodes, lines]) {
        gl.useProgram(program);
        gl.uniformMatrix3fv(U.uEye, false, sight);
        gl.uniform3fv(U.uTarget, e.target);
        gl.uniform3f(U.uLens, e.dist, FOCAL, w / h);
      }
      gl.uniform2f(lines.U.uLine, h, dpr);
      for (const { program, U } of [dots, nodes]) {
        gl.useProgram(program);
        gl.uniform2f(U.uDeep, DEEP[0] + 0.25 * flat, DEEP[1] + 0.25 * flat);
        gl.uniform2f(U.uWide, NEAR * dpr, FAR * dpr);
      }
      gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    },
    show: ({ dots: d, from, to, ink, tint, fine = 0, drawn = 1, strong = 1, ball = false }) => {
      if (!d.n) return;
      const { U, A } = dots;
      gl.useProgram(dots.program);
      gl.bindBuffer(gl.ARRAY_BUFFER, d.buffer);
      read([[A.aAt, 3], [A.aHow, 3]], DOT);
      gl.uniform4f(U.uFrom, ...from.at, from.r);
      gl.uniform4f(U.uTo, ...to.at, to.r);
      gl.uniform4f(U.uHow, going, fine, drawn, strong);
      gl.uniform3fv(U.uInk, ink);
      gl.uniform3fv(U.uTint, tint);
      gl.uniform1f(U.uBall, ball ? 1 : 0);
      gl.drawArrays(gl.POINTS, 0, d.n);
    },
    nodes: (data, n) => {
      if (n <= 0) return;
      gl.useProgram(nodes.program);
      gl.bindBuffer(gl.ARRAY_BUFFER, moving);
      gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, n * NODE), gl.DYNAMIC_DRAW);
      read([[nodes.A.aNode, 4], [nodes.A.aInk, 3]], NODE);
      gl.drawArrays(gl.POINTS, 0, n);
    },
    // (after the dots: one behind a dot is hidden by it, one in front lies over it)
    links: (data, n) => {
      if (n <= 0) return;
      const { A } = lines;
      gl.useProgram(lines.program);
      gl.depthMask(false);
      gl.bindBuffer(gl.ARRAY_BUFFER, moving);
      gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, n * LINK), gl.DYNAMIC_DRAW);
      read([[A.aStart, 3], [A.aEnd, 3], [A.aTint, 4], [A.aBow, 1]], LINK, true);
      gl.bindBuffer(gl.ARRAY_BUFFER, strip);
      read([[A.aAlong, 2]], 2);
      many.drawArraysInstancedANGLE(gl.TRIANGLE_STRIP, 0, (STEPS + 1) * 2, n);
      for (const at of Object.values(A)) {
        many.vertexAttribDivisorANGLE(at, 0);
        gl.disableVertexAttribArray(at);
      }
      gl.depthMask(true);
    },
    still: (w, h, paint) => stillOf(gl, w, h, paint),
    dispose: () => {
      gl.deleteBuffer(strip);
      gl.deleteBuffer(moving);
      for (const p of [dots, nodes, lines]) gl.deleteProgram(p.program);
    },
  };
}
