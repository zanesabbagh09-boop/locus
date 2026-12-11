// A 3D graph's points, drawn by the graphics card (WebGL): tens of thousands of round points, turned and
// shaded every frame without the page doing the work. The projection is the one Graph3D draws its box with
// (pgfplots' view={az}{el}), so the points sit inside the box exactly. Nearer points are bigger and stronger;
// at night they add up like light on black, by day they're laid on like ink, the nearest on top.

export type PointData = {
  pos: Float32Array; // box coordinates, 3 per point (x, y −1 … 1, z −0.72 … 0.72)
  dir: Float32Array; // 3 per point: where it drifts in from
  col: Float32Array; // 3 per point: its color, 0 … 1
  str: Float32Array; // 1 per point: how strong it is
};
export type Frame = {
  w: number; // the canvas in css pixels
  h: number;
  ratio: number; // device pixels per css pixel
  az: number; // degrees
  el: number;
  R: number; // the box's half-width in css pixels
  cx: number; // the box's middle
  cy: number;
  night: boolean;
  size: number; // a point's width in css pixels (the nearest are a little bigger)
  drift: number; // 0 … 1: how far into place the points have come
};
export type GLPoints = { set(d: PointData): void; draw(f: Frame): void; dispose(): void };

const VERT = `
attribute vec3 pos;
attribute vec3 dir;
attribute vec3 col;
attribute float str;
uniform vec2 view;
uniform vec4 rot;
uniform vec3 place;
uniform float drift;
uniform float size;
uniform float ratio;
uniform float night;
varying vec4 v;
void main() {
  float k = 1.0 - drift;
  vec3 p = pos + dir * k * k * 0.35;
  float ca = rot.x; float sa = rot.y; float ce = rot.z; float se = rot.w;
  float px = place.x + place.z * (ca * p.x + sa * p.y);
  float py = place.y - place.z * (-sa * se * p.x + ca * se * p.y + ce * p.z);
  float nr = p.x * sa * ce - p.y * ca * ce + p.z * se;
  float d = clamp((nr + 1.5) / 3.0, 0.0, 1.0);
  gl_Position = vec4(px / view.x * 2.0 - 1.0, 1.0 - py / view.y * 2.0, -nr * 0.25, 1.0);
  gl_PointSize = size * ratio * mix(0.8, 1.3, d);
  float a = str * drift;
  if (night > 0.5) {
    v = vec4(col * mix(0.55, 1.0, d), a * mix(0.22, 0.75, d)); // (dense near patches add up toward white: kept below it)
  } else {
    v = vec4(mix(vec3(1.0), col, mix(0.7, 1.0, d)), a * mix(0.45, 1.0, d));
  }
}`;
const FRAG = `
precision mediump float;
varying vec4 v;
void main() {
  float r = length(gl_PointCoord - 0.5);
  if (r > 0.5) discard;
  gl_FragColor = vec4(min(v.rgb, vec3(1.0)), v.a * smoothstep(0.5, 0.32, r));
}`;

export function glPoints(canvas: HTMLCanvasElement): GLPoints | null {
  const gl = canvas.getContext("webgl", { alpha: true, antialias: false, depth: true, premultipliedAlpha: true, preserveDrawingBuffer: false });
  if (!gl) return null;
  const shader = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  };
  const vs = shader(gl.VERTEX_SHADER, VERT);
  const fs = shader(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return null;
  const prog = gl.createProgram()!;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);

  const attr = (name: string, n: number) => {
    const loc = gl.getAttribLocation(prog, name);
    const buf = gl.createBuffer()!;
    return {
      set(data: Float32Array) {
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, n, gl.FLOAT, false, 0, 0);
      },
      buf,
    };
  };
  const A = { pos: attr("pos", 3), dir: attr("dir", 3), col: attr("col", 3), str: attr("str", 1) };
  const U = Object.fromEntries(["view", "rot", "place", "drift", "size", "ratio", "night"].map((n) => [n, gl.getUniformLocation(prog, n)]));
  let count = 0;

  return {
    set(d) {
      A.pos.set(d.pos);
      A.dir.set(d.dir);
      A.col.set(d.col);
      A.str.set(d.str);
      count = d.str.length;
    },
    draw(f) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clearDepth(1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (!count) return;
      gl.enable(gl.BLEND);
      if (f.night) {
        gl.disable(gl.DEPTH_TEST); // light adds up: a dense patch glows brighter
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ONE, gl.ONE);
      } else {
        gl.enable(gl.DEPTH_TEST); // ink: the nearest point is the one you see
        gl.depthFunc(gl.LEQUAL);
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      }
      const a = (f.az * Math.PI) / 180;
      const e = (f.el * Math.PI) / 180;
      gl.uniform2f(U.view, f.w, f.h);
      gl.uniform4f(U.rot, Math.cos(a), Math.sin(a), Math.cos(e), Math.sin(e));
      gl.uniform3f(U.place, f.cx, f.cy, f.R);
      gl.uniform1f(U.drift, f.drift);
      gl.uniform1f(U.size, f.size);
      gl.uniform1f(U.ratio, f.ratio);
      gl.uniform1f(U.night, f.night ? 1 : 0);
      gl.drawArrays(gl.POINTS, 0, count);
    },
    dispose() {
      for (const x of Object.values(A)) gl.deleteBuffer(x.buf);
      gl.deleteProgram(prog);
      gl.getExtension("WEBGL_lose_context")?.loseContext(); // give the context back: a page can only hold so many
    },
  };
}
