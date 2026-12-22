// The locus's two kinds of point, and the few things every drawing of them needs (WebGL): a point of light, for Discover's
// cloud and /about's rose (components/dots/Cloud.tsx), and a plain dot, for the world at \locus (lib/locus/worldGl.ts).

export const FOCAL = 2.4; // the lens: how much bigger a thing is, one unit nearer

// A point: round, soft at the edge, light (premultiplied). cover: how much of what's behind it it hides. At 0 light only
// adds up, and a crowd of points burns white; higher, each keeps its own color however many there are.
export const pointOf = (cover: number) => `
precision mediump float;
varying vec3 vColor;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.12, d) * vAlpha;
  gl_FragColor = vec4(vColor * a, a * ${cover.toFixed(2)});
}`;

// A plain dot: a flat disc with a hard round edge, eased over one pixel and no more. It gives off no light, and blended
// over what's behind it, it covers it. vDisc: how far out its edge is, and how far out a hole in it goes (pixels; under 0:
// no hole. With one it's a ring). Its square is a pixel wider than it is, so the edge fits.
export const PLAIN = `
precision mediump float;
varying vec3 vColor;
varying vec2 vDisc;
void main() {
  float d = length(gl_PointCoord - 0.5) * (vDisc.x * 2.0 + 1.0);
  float a = clamp(vDisc.x - d + 0.5, 0.0, 1.0) * clamp(d - vDisc.y + 0.5, 0.0, 1.0);
  if (a < 0.02) discard;
  gl_FragColor = vec4(vColor, a);
}`;

export function programOf(gl: WebGLRenderingContext, vertex: string, fragment: string): WebGLProgram | null {
  const program = gl.createProgram() as WebGLProgram;
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const s = gl.createShader(type) as WebGLShader;
    gl.shaderSource(s, source);
    gl.compileShader(s);
    gl.attachShader(program, s);
  }
  gl.linkProgram(program);
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
  if (process.env.NODE_ENV !== "production") console.error("locus: the shaders didn't build", gl.getProgramInfoLog(program), ...gl.getAttachedShaders(program)!.map((s) => gl.getShaderInfoLog(s)));
  return null;
}

// A still: what `paint` draws, w by h pixels, on a canvas of its own (light on solid black).
export function stillOf(gl: WebGLRenderingContext, width: number, height: number, paint: (w: number, h: number) => void): HTMLCanvasElement | null {
  const most = Math.min(4096, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number);
  const scale = Math.min(1, most / width, most / height);
  const [w, h] = [Math.round(width * scale), Math.round(height * scale)];
  const target = gl.createFramebuffer();
  const picture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, picture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, picture, 0);
  const depth = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
  let out: HTMLCanvasElement | null = null;
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) {
    gl.viewport(0, 0, w, h);
    paint(w, h);
    const raw = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, raw);
    out = document.createElement("canvas");
    out.width = w;
    out.height = h;
    const image = new ImageData(w, h);
    // (it comes back bottom row first, as light on black: turned over, and made solid)
    for (let y = 0; y < h; y++) image.data.set(raw.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    for (let i = 3; i < image.data.length; i += 4) image.data[i] = 255;
    out.getContext("2d")?.putImageData(image, 0, 0);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(target);
  gl.deleteTexture(picture);
  gl.deleteRenderbuffer(depth);
  gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
  return out;
}
