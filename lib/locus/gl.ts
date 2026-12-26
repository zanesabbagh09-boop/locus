// A point of light, and the few things a drawing made of them needs (WebGL): Discover's cloud and /about's rose
// (components/dots/Cloud.tsx).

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
