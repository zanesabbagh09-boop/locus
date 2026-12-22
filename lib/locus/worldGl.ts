// What the world at \locus is drawn with (components/locus/World.tsx): sculptures, papers and links, on the graphics
// card. A sculpture's points are packed once (lib/locus/map/sculpt.ts, 16 bytes each) and stay where they are; where it
// is, how it's turned, which arrangement it's on its way to and how it's lit are a few numbers a frame. The point itself
// is the one Discover's field is drawn with (lib/locus/gl.ts), only here it covers some of what's behind it, so a crowd
// of them keeps its color. The links are light alone: they add up, and burn white where many cross.
//
// A point is lit by the way its surface faces: a soft light from the upper left, dimmer away from it. A solid hides what
// is behind it: before any light, every sculpture's points are laid down once as patches of depth only (solid), and a
// point deeper than the patch in front of it isn't drawn. So a brain is a mass, not a cloud you see through, from
// wherever you look. Inside points and lines are lit from everywhere, a sheet on both its sides; neither hides anything.
import { fromOklch, oklab, parseHex } from "../oklch.ts";
import { FOCAL, pointOf, programOf, stillOf } from "./gl.ts";
import { clamp, mix, SPAN, type Cast, type V3 } from "./map/sculpt.ts";

// (how deep a thing is, as the card keeps it: −1 at the eye, 1 as far as the world goes; in even steps, so it's as fine
// far off as near)
const DEEP = `
const float NEAR = 0.12;
const vec4 OUT = vec4(2.0, 2.0, 2.0, 1.0);
float deep(float z) { return min(z / 80.0 - 1.0, 1.0); }`;

const POINTS = `${DEEP}
attribute vec4 aPos, aNor, aLook;
attribute vec3 aSeat; // a node (a paper, an idea): where it sits on its sculpture
attribute vec4 aRing; // an idea's way round its paper: how far out, how fast, from where, how it leans
attribute vec3 aSpot; // a node: where it is in its box on the shelves (-1 … 1), and its number
uniform mat3 uEye, uTurnA, uTurnB;
uniform vec4 uA, uB; // where the sculpture is and how far it reaches: in the arrangement it's leaving, and the next
uniform vec3 uBoxA, uBoxB; // on the shelves: its box, half as wide and high, and 1 (0: it isn't in one)
uniform vec3 uTarget;
uniform vec3 uLens; // how far back the eye is, the lens, the frame's width over its height
uniform vec4 uPass; // laying down depth or not, how big a patch is (pixels), how far behind its surface it lies, and
// how deep the middle of the sculpture is (a point nearer than that is bigger, one behind it smaller)
uniform vec4 uGo; // how far between the two arrangements (0 … 1), the time, how much of it has arrived, a node or not
uniform vec4 uLit; // how bright, how big a point (pixels), the node pointed at, how much bigger nodes are drawn
uniform vec3 uHues[5];
varying vec3 vColor;
varying float vAlpha;
const vec3 KEY = vec3(-0.46, 0.68, -0.57);
vec3 placed(vec4 at, mat3 turn, vec3 box, vec3 p, vec3 seat, vec3 any) {
  vec3 stands = at.xyz + turn * (seat + p) * at.w;
  if (box.z < 0.5) return stands;
  vec2 q = uGo.w > 0.5 ? aSpot.xy : any.xy * 2.0 - 1.0;
  return at.xyz + vec3(q * box.xy, (any.z - 0.5) * 0.05) + (uGo.w > 0.5 ? p * at.w : vec3(0.0));
}
void main() {
  vec3 any = vec3(aPos.w, fract(aPos.w * 181.0 + aLook.w * 3.7), aLook.w);
  vec3 p = aPos.xyz * ${SPAN.toFixed(1)};
  float node = uGo.w;
  if (node > 0.5) {
    p *= uLit.w;
    if (aRing.x > 0.0) {
      float a = aRing.z * 6.2832 + uGo.y * aRing.y;
      vec3 o = vec3(cos(a), 0.0, sin(a)) * aRing.x * uLit.w;
      p += vec3(o.x, o.z * sin(aRing.w), o.z * cos(aRing.w));
    }
  }
  vec3 seat = aSeat;
  float go = smoothstep(0.0, 1.0, clamp(uGo.x * 1.6 - any.y * 0.6, 0.0, 1.0));
  vec3 a = placed(uA, uTurnA, uBoxA, p, seat, any);
  vec3 b = placed(uB, uTurnB, uBoxB, p, seat, any);
  vec3 w = mix(a, b, go);
  vec3 loose = sin(any * 71.0 + vec3(0.0, 2.1, 4.2));
  w += loose * sin(go * 3.14159) * 0.22 * (uA.w + uB.w) * (1.0 - node);
  // arriving: out of the dust
  float here = smoothstep(0.0, 1.0, clamp(uGo.z * 1.7 - any.x * 0.7, 0.0, 1.0));
  w += loose.zxy * (1.0 - here) * (1.0 - here) * uB.w * 5.0;
  vec3 r = uEye * (w - uTarget);
  float z = r.z + uLens.x;
  gl_Position = z < NEAR ? OUT : vec4(r.x * uLens.y / uLens.z, r.y * uLens.y, deep(z) * z, z);
  // the light on it
  float l = length(aNor.xyz);
  vec3 n = uEye * (go < 0.5 ? uTurnA * aNor.xyz : uTurnB * aNor.xyz) / max(l, 0.001);
  vec3 to = -normalize(vec3(r.xy, z));
  float key = dot(n, KEY);
  float facing = dot(n, to);
  if (uPass.x > 0.5) {
    // (a patch: a solid's near side only, not a point that stands off it, once it's standing still)
    float still = step(0.93, l) * step(0.12, facing) * step(0.98, here) * step(0.98, abs(go * 2.0 - 1.0)) * (1.0 - (go < 0.5 ? uBoxA.z : uBoxB.z));
    gl_Position = still < 0.5 || z < NEAR ? OUT : vec4(gl_Position.xy, deep(z + uPass.z) * z, z);
    gl_PointSize = max(2.0, uPass.y * clamp(uPass.w / z, 0.4, 3.0));
    return;
  }
  float solid = (0.5 + 0.62 * max(0.0, key) + 0.25 * pow(1.0 - abs(facing), 3.0)) * mix(0.06, 1.0, smoothstep(-0.15, 0.25, facing));
  float sheet = 0.5 + 0.55 * abs(key);
  float shade = l < 0.1 ? 0.82 : l < 0.75 ? sheet : solid;
  shade = mix(shade, 0.8, mix(uBoxA.z, uBoxB.z, go));
  float lum = aNor.w * 2.0;
  float hot = node * (1.0 - step(0.5, abs(aSpot.z - uLit.z)));
  float twinkle = 1.0 + 0.16 * sin(uGo.y * (0.7 + any.x) + any.z * 40.0);
  float fog = mix(1.0, 0.34, smoothstep(uLens.x * 1.05, uLens.x * 3.0, z));
  gl_PointSize = max(1.0, uLit.y * aLook.z * 4.0 * (0.78 + 0.44 * any.x) * clamp(uPass.w / z, 0.4, 3.0) * (1.0 + 0.7 * hot));
  float h = aLook.x * 4.0;
  int i = int(min(floor(h), 3.0));
  vec3 hue = mix(uHues[i], uHues[i + 1], h - float(i));
  vColor = mix(hue, vec3(1.0), clamp(aLook.y + 0.5 * hot, 0.0, 1.0));
  vAlpha = uLit.x * lum * shade * twinkle * fog * mix(0.25, 1.0, here) * (1.0 + 1.6 * hot);
}`;

// A patch of depth: round, and nothing to see.
const PATCH = `
precision mediump float;
void main() {
  if (length(gl_PointCoord - 0.5) > 0.5) discard;
  gl_FragColor = vec4(0.0);
}`;

// A link: a thin bright line between two places, a little bowed, and the pulse that goes along it.
const LINKS = `${DEEP}
attribute vec2 aAlong; // how far along (0 … 1), and which edge of the line (-1, 1)
attribute vec3 aStart, aEnd;
attribute vec4 aTint; // its color where it starts, and how bright it is; and its color where it ends
attribute vec3 aInto;
attribute vec3 aBow; // how far it bows, when its pulse sets off, how wide it is
uniform mat3 uEye;
uniform vec3 uTarget;
uniform vec3 uLens;
uniform vec4 uLine; // the frame's height in pixels, the time, how much the pulses show, a pixel's width
varying vec4 vTint;
varying vec2 vEdge; // how far from its middle, and how far its edge is (pixels)
vec4 at(float t) {
  vec3 mid = mix(aStart, aEnd, 0.5);
  vec3 way = aEnd - aStart;
  vec3 side = normalize(cross(way, vec3(0.31, 0.2, 1.0)) + vec3(1e-4));
  vec3 bend = mid + side * aBow.x * length(way);
  vec3 p = mix(mix(aStart, bend, t), mix(bend, aEnd, t), t);
  vec3 r = uEye * (p - uTarget);
  float z = r.z + uLens.x;
  return vec4(r.x * uLens.y / uLens.z, r.y * uLens.y, deep(max(z, NEAR)) * z, z);
}
void main() {
  float t = aAlong.x;
  vec4 p = at(t);
  vec4 q = at(t < 0.5 ? t + 0.02 : t - 0.02);
  vec2 a = p.xy / max(p.w, 0.1);
  vec2 b = q.xy / max(q.w, 0.1);
  vec2 d = (b - a) * vec2(uLens.z, 1.0) * (t < 0.5 ? 1.0 : -1.0);
  vec2 n = normalize(vec2(-d.y, d.x) + vec2(1e-6));
  float half_ = 0.5 * aBow.z * uLine.w;
  float wide = half_ + 4.0 * uLine.w; // (room for the light it gives off)
  p.xy += n / vec2(uLens.z, 1.0) * aAlong.y * (2.0 * wide / uLine.x) * p.w;
  gl_Position = p;
  vEdge = vec2(aAlong.y * wide, half_);
  float gone = fract(uLine.y * 0.11 + aBow.y) * 1.5 - 0.25 - t;
  float pulse = exp(-gone * gone * 420.0) * uLine.z;
  float fog = mix(1.0, 0.4, smoothstep(uLens.x * 1.05, uLens.x * 3.0, p.w));
  vTint = vec4(mix(mix(aTint.rgb, aInto, smoothstep(0.1, 0.9, t)), vec3(1.0), 0.55 * pulse), aTint.a * fog * (1.0 + 1.8 * pulse));
}`;
const LINE = `
precision mediump float;
varying vec4 vTint;
varying vec2 vEdge;
uniform float uGlow; // how far its light goes (pixels)
void main() {
  float d = abs(vEdge.x);
  float off = d / uGlow;
  float a = vTint.a * (clamp(vEdge.y + 0.5 - d, 0.0, 1.0) + 0.14 * exp(-off * off));
  gl_FragColor = vec4(vTint.rgb * a, a);
}`;

// ---- a subject's family of colors ----------------------------------------------------------------------------------
// Its field's color in the middle, and the hues either side of it (a quarter of the wheel and a little each way): five
// stops, r, g and b each. Neon: each as full as that hue gets on a screen, and light enough to be light.
const FULL = 0.37; // more chroma than any hue has: fromOklch brings it down to what there is
const chromaOf = (hex: string) => {
  const [, a, b] = oklab(hex);
  return Math.hypot(a, b);
};
function neon(h: number): string {
  let best = "";
  let most = -1;
  for (let L = 0.64; L <= 0.86; L += 0.03) {
    const hex = fromOklch(L, FULL, h);
    const c = chromaOf(hex) - Math.max(0, L - 0.72) * 0.25; // (of two as full, the deeper)
    if (c > most) [best, most] = [hex, c];
  }
  return best;
}
export function familyOf(hex: string): Float32Array {
  const [L, a, b] = oklab(hex);
  const h = Math.atan2(b, a);
  const grey = Math.hypot(a, b) < 0.03; // (someone may have picked one for a field: then it's greys, light to dark)
  const out = new Float32Array(15);
  [-1, -0.5, 0, 0.5, 1].forEach((t, i) => out.set(parseHex(grey ? fromOklch(Math.min(0.95, Math.max(0.5, L) + t * 0.12), 0.01, h) : neon(h + t * 1.75)), i * 3));
  return out;
}

export type Turned = Float32Array; // a turn, as nine numbers
export function turnOf(yaw: number, pitch = 0, out: Turned = new Float32Array(9)): Turned {
  const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
  // (columns: where x, y and z go; round the vertical, then nodding)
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
export type Place = { at: V3; r: number; box: [number, number] | null }; // a sculpture in an arrangement
export type Body = { most: number; there: number; pos: WebGLBuffer; nor: WebGLBuffer; look: WebGLBuffer; seat?: WebGLBuffer; ring?: WebGLBuffer; spot?: WebGLBuffer };
export type Nodes = { count: number; seat: Float32Array; ring: Float32Array; spot: Float32Array }; // (with a cast: each point's node)
export type Drawn = {
  body: Body;
  first?: number;
  count: number;
  from: Place;
  to: Place;
  turnFrom: Turned;
  turnTo: Turned;
  hues: Float32Array;
  light: number;
  size: number; // a point's width at its middle, in the picture's own pixels
  deep: number; // how far from the eye its middle is
  patch?: number; // a patch of depth's (none: it hides nothing)
  sink?: number; // how far behind its surface the patches lie, next to how far it reaches (0.055)
  behind?: number; // how much of its light comes through what's in front of it (a paper, inside a sculpture)
  here?: number; // how much of it has arrived (1)
  hot?: number; // the node pointed at
  grow?: number; // how much bigger its nodes are drawn, to be seen from far off
};
// How many points a sculpture wants at the size it's seen, and, given how many it gets, how wide each is and how wide a
// patch of depth (all in the picture's own pixels). Far off it's fewer and bigger ones; come close and it fills in.
// px: how far it reaches. cover: how many times over its points would cover the round it fills, side by side.
export const FINEST = 1.15; // a point's least width (times the pixels to a pixel)
const COARSEST = 3.4;
export const coverOf = (full: number) => mix(7.5, 17, full); // (little written: it stays sparse)
export const wantOf = (px: number, cover: number, dpr: number) => Math.max(600, Math.ceil((cover * px * px) / (FINEST * dpr) ** 2));
export const sizeOf = (px: number, cover: number, count: number, dpr: number) => clamp(px * Math.sqrt(cover / Math.max(1, count)), FINEST * dpr, COARSEST * dpr);
export const patchOf = (px: number, count: number) => Math.max(2.5, 5.3 * (px / Math.sqrt(Math.max(1, count))));

export const LINK = 16; // numbers a link: start, end, r g b strength, r g b where it ends, bow, phase, width

export type Stage = {
  gl: WebGLRenderingContext;
  body: (most: number, nodes?: Nodes) => Body;
  fill: (body: Body, cast: Cast) => void; // hands over the points cast since the last time
  drop: (body: Body) => void;
  begin: (eye: Eye, w: number, h: number, go: number, time: number) => void;
  solid: (d: Drawn) => void; // lay down its depth: before any light, all of them
  points: (d: Drawn) => void;
  links: (data: Float32Array, n: number, pulses: number, px: number) => void;
  still: (w: number, h: number, paint: (w: number, h: number) => void) => HTMLCanvasElement | null;
  dispose: () => void; // lets go of everything on the card
};

export function stageOn(canvas: HTMLCanvasElement): Stage | null {
  const gl = canvas.getContext("webgl", { antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: "high-performance" });
  if (!gl || gl.isContextLost()) return null;
  const points = programOf(gl, POINTS, pointOf(0.7));
  const patches = programOf(gl, POINTS, PATCH);
  const lines = programOf(gl, LINKS, LINE);
  const many = gl.getExtension("ANGLE_instanced_arrays");
  if (!points || !patches || !lines) return null;
  const uniforms = (p: WebGLProgram, names: string) => Object.fromEntries(names.split(" ").map((n) => [n, gl.getUniformLocation(p, n)]));
  const attributes = (p: WebGLProgram, names: string) => Object.fromEntries(names.split(" ").map((n) => [n, gl.getAttribLocation(p, n)]));
  const [lit, under] = [points, patches].map((program) => ({ program, P: uniforms(program, "uEye uTurnA uTurnB uA uB uBoxA uBoxB uTarget uLens uPass uGo uLit uHues"), A: attributes(program, "aPos aNor aLook aSeat aRing aSpot") }));
  const L = uniforms(lines, "uEye uTarget uLens uLine uGlow");
  const B = attributes(lines, "aAlong aStart aEnd aTint aInto aBow");
  const buffer = (data: ArrayBufferView | number, how: number = gl.STATIC_DRAW) => {
    const b = gl.createBuffer() as WebGLBuffer;
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    if (typeof data === "number") gl.bufferData(gl.ARRAY_BUFFER, data, how);
    else gl.bufferData(gl.ARRAY_BUFFER, data as BufferSource, how);
    return b;
  };
  const STEPS = 28;
  const strip = buffer(Float32Array.from({ length: (STEPS + 1) * 4 }, (_, i) => (i % 2 ? (i % 4 === 1 ? -1 : 1) : Math.floor(i / 4) / STEPS)));
  const joined = buffer(0, gl.DYNAMIC_DRAW);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);
  let eye: Eye = { yaw: 0, pitch: 0, dist: 1, target: [0, 0, 0] };
  const seen = new Float32Array(9);
  let [width, height, going, clock] = [1, 1, 1, 0];
  const read = (at: number, b: WebGLBuffer | undefined, size: number, type: number, unit: boolean) => {
    if (at < 0) return;
    if (!b) {
      gl.disableVertexAttribArray(at);
      gl.vertexAttrib4f(at, 0, 0, 0, 0);
      return;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, type, unit, 0, 0);
  };
  const cast = (d: Drawn, patch: number, light = d.light) => {
    const count = Math.min(d.count, d.body.there - (d.first ?? 0));
    if (count <= 0) return;
    const { program, P, A } = patch ? under : lit;
    gl.useProgram(program);
    const { body } = d;
    read(A.aPos, body.pos, 4, gl.SHORT, true);
    read(A.aNor, body.nor, 4, gl.BYTE, true);
    read(A.aLook, body.look, 4, gl.UNSIGNED_BYTE, true);
    read(A.aSeat, body.seat, 3, gl.FLOAT, false);
    read(A.aRing, body.ring, 4, gl.FLOAT, false);
    read(A.aSpot, body.spot, 3, gl.FLOAT, false);
    gl.uniform4f(P.uA, d.from.at[0], d.from.at[1], d.from.at[2], d.from.r);
    gl.uniform4f(P.uB, d.to.at[0], d.to.at[1], d.to.at[2], d.to.r);
    gl.uniform3f(P.uBoxA, d.from.box?.[0] ?? 0, d.from.box?.[1] ?? 0, d.from.box ? 1 : 0);
    gl.uniform3f(P.uBoxB, d.to.box?.[0] ?? 0, d.to.box?.[1] ?? 0, d.to.box ? 1 : 0);
    gl.uniformMatrix3fv(P.uTurnA, false, d.turnFrom);
    gl.uniformMatrix3fv(P.uTurnB, false, d.turnTo);
    gl.uniform4f(P.uGo, going, clock, d.here ?? 1, body.seat ? 1 : 0);
    gl.uniform4f(P.uLit, light, d.size, d.hot ?? -9, d.grow ?? 1);
    gl.uniform3fv(P.uHues, d.hues);
    // (its patches lie a little behind it, so they never hide the surface they stand for)
    gl.uniform4f(P.uPass, patch ? 1 : 0, patch, (d.sink ?? 0.055) * mix(d.from.r, d.to.r, going), d.deep);
    gl.drawArrays(gl.POINTS, d.first ?? 0, count);
  };
  const quiet = (list: Record<string, number>) => Object.values(list).forEach((at) => at >= 0 && gl.disableVertexAttribArray(at));

  return {
    gl,
    body: (most, nodes) => ({
      most,
      there: 0,
      pos: buffer(most * 8),
      nor: buffer(most * 4),
      look: buffer(most * 4),
      ...(nodes ? { seat: buffer(nodes.seat), ring: buffer(nodes.ring), spot: buffer(nodes.spot) } : {}),
    }),
    fill: (body, cast) => {
      if (cast.count > body.most) {
        // (it's been cast finer than there was room for: twice the room, and all of it again)
        body.most = Math.min(cast.pos.length / 4, Math.max(cast.count, body.most * 2));
        body.there = 0;
        for (const [b, bytes] of [[body.pos, 8], [body.nor, 4], [body.look, 4]] as const) {
          gl.bindBuffer(gl.ARRAY_BUFFER, b);
          gl.bufferData(gl.ARRAY_BUFFER, body.most * bytes, gl.STATIC_DRAW);
        }
      }
      const [from, to] = [body.there, cast.count];
      if (to <= from) return;
      for (const [b, data, bytes] of [[body.pos, cast.pos, 8], [body.nor, cast.nor, 4], [body.look, cast.look, 4]] as const) {
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferSubData(gl.ARRAY_BUFFER, from * bytes, data.subarray(from * 4, to * 4));
      }
      body.there = to;
    },
    drop: (body) => [body.pos, body.nor, body.look, body.seat, body.ring, body.spot].forEach((b) => b && gl.deleteBuffer(b)),
    begin: (e, w, h, go, time) => {
      eye = e;
      [width, height, going, clock] = [w, h, go, time];
      turnOf(e.yaw, e.pitch, seen);
      gl.viewport(0, 0, w, h);
      for (const { program, P } of [lit, under]) {
        gl.useProgram(program);
        gl.uniformMatrix3fv(P.uEye, false, seen);
        gl.uniform3fv(P.uTarget, e.target);
        gl.uniform3f(P.uLens, e.dist, FOCAL, w / h);
      }
      gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.depthMask(false);
    },
    solid: (d) => {
      if (!d.patch) return;
      gl.colorMask(false, false, false, false);
      gl.depthMask(true);
      cast(d, d.patch);
      gl.depthMask(false);
      gl.colorMask(true, true, true, true);
    },
    points: (d) => {
      if (d.behind) {
        gl.depthFunc(gl.GREATER);
        cast(d, 0, d.light * d.behind);
        gl.depthFunc(gl.LEQUAL);
      }
      cast(d, 0);
    },
    links: (data, n, pulses, px) => {
      if (!many || n <= 0) return;
      quiet(lit.A);
      gl.useProgram(lines);
      gl.uniformMatrix3fv(L.uEye, false, seen);
      gl.uniform3fv(L.uTarget, eye.target);
      gl.uniform3f(L.uLens, eye.dist, FOCAL, width / height);
      gl.uniform4f(L.uLine, height, clock, pulses, px);
      gl.uniform1f(L.uGlow, 1.9 * px);
      read(B.aAlong, strip, 2, gl.FLOAT, false);
      gl.bindBuffer(gl.ARRAY_BUFFER, joined);
      gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, n * LINK), gl.DYNAMIC_DRAW);
      let offset = 0;
      for (const [at, size] of [[B.aStart, 3], [B.aEnd, 3], [B.aTint, 4], [B.aInto, 3], [B.aBow, 3]] as const) {
        if (at >= 0) {
          gl.enableVertexAttribArray(at);
          gl.vertexAttribPointer(at, size, gl.FLOAT, false, LINK * 4, offset);
          many.vertexAttribDivisorANGLE(at, 1);
        }
        offset += size * 4;
      }
      gl.blendFunc(gl.ONE, gl.ONE);
      many.drawArraysInstancedANGLE(gl.TRIANGLE_STRIP, 0, (STEPS + 1) * 2, n);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      for (const at of [B.aStart, B.aEnd, B.aTint, B.aInto, B.aBow]) if (at >= 0) many.vertexAttribDivisorANGLE(at, 0);
      quiet(B);
    },
    still: (w, h, paint) => stillOf(gl, w, h, paint),
    dispose: () => {
      gl.deleteBuffer(strip);
      gl.deleteBuffer(joined);
      for (const p of [points, patches, lines]) gl.deleteProgram(p);
    },
  };
}
