import { axesOf, originIn, type GraphSpec } from "./types";
import { withParam } from "./expr";
import { restParam, settled } from "./motion";
import { prepareGraph } from "./range";
import { niceTicks, prepare3D, viewOf, is3D } from "./three";
import { boxOf, CLOUD, points2D, points3D, TRAIL, ZS } from "./points";
import { paint2D, paintErrorDots } from "./paintPoints";
import { isHexColor, seriesColor } from "./colors";

// "Export as image": a points graph as a 300 dpi picture for the PDF (\includegraphics, lib/graphs/pgf.ts), for
// graphs too heavy to typeset quickly. Made in the browser from the same seeded points as the screen and the
// pgfplots figure, drawn in the paper's ink on a clear background, with a frame and numbers like pgfplots'.

const DPI = 300;
const PT = DPI / 72; // pixels per point
const WIDTH = 5.2 * DPI; // 0.8 of a 6.5in text width, the figure's width in the paper
const plain = (s: string) => s.replace(/[$\\{}]/g, "").replace(/\^/g, "").trim();
const fmt = (v: number) => (Math.abs(v) >= 1e5 || (v !== 0 && Math.abs(v) < 1e-3) ? v.toExponential(0) : String(Math.round(v * 1e6) / 1e6)).replace("-", "\u2212"); // a real minus, as TeX sets it

export type ImageInk = { ink: string; text: string }; // the points' default color, and the frame's and numbers'

const made = new Map<string, Promise<Uint8Array>>(); // (the same graph in the same ink: made once per visit)

export function graphImage(g: GraphSpec, o: ImageInk): Promise<Uint8Array> {
  const key = JSON.stringify([g, o]);
  let p = made.get(key);
  if (!p) {
    p = draw(g, o);
    p.catch(() => made.delete(key));
    if (made.size > 24) made.delete(made.keys().next().value!);
    made.set(key, p);
  }
  return p;
}

async function draw(asked: GraphSpec, o: ImageInk): Promise<Uint8Array> {
  const g = settled(asked);
  const three = is3D(g);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(WIDTH);
  canvas.height = Math.round((three ? 3.6 : 3) * DPI);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Couldn't draw the graph's picture.");
  const serif = getComputedStyle(document.documentElement).getPropertyValue("--font-serif").trim() || "Georgia, serif";
  const font = (pt: number) => `${Math.round(pt * PT)}px ${serif}`;
  await Promise.all([document.fonts?.load(font(9)), document.fonts?.load(font(10.5))]).catch(() => {});
  withParam(restParam(g), () => (three ? draw3D(ctx, g, o, font) : draw2D(ctx, g, o, font)));
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/png"));
  if (!blob) throw new Error("Couldn't make the graph's picture.");
  return new Uint8Array(await blob.arrayBuffer());
}

function draw2D(ctx: CanvasRenderingContext2D, g: GraphSpec, o: ImageInk, font: (pt: number) => string) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const P = prepareGraph(g);
  const clouds = points2D(P, g.id, TRAIL);
  const [padL, padR, padT, padB] = [64 * PT, 12 * PT, 8 * PT, 38 * PT];
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const lx = (x: number) => (P.xLog ? Math.log10(x) : x);
  const ly = (y: number) => (P.yLog ? Math.log10(y) : y);
  const sx = (x: number) => padL + ((lx(x) - lx(P.xMin)) / (lx(P.xMax) - lx(P.xMin))) * plotW;
  const sy = (y: number) => padT + (1 - (ly(y) - ly(P.yMin)) / (ly(P.yMax) - ly(P.yMin))) * plotH;
  const logTicks = (a: number, b: number) => {
    const out: number[] = [];
    for (let k = Math.ceil(Math.log10(a)); k <= Math.floor(Math.log10(b)) && out.length < 40; k++) out.push(10 ** k);
    return out;
  };
  const cats = P.eg.categories;
  const xt = cats ? cats.map((_, j) => j + 1) : P.xLog ? logTicks(P.xMin, P.xMax) : niceTicks(P.xMin, P.xMax, 6);
  const yt = P.yLog ? logTicks(P.yMin, P.yMax) : niceTicks(P.yMin, P.yMax, 5);

  // the points, in the ink (series with a picked color keep it)
  paint2D(ctx, {
    clouds,
    sx,
    sy,
    clip: [padL, padT, plotW, plotH],
    colorOf: (c) => {
      const p = P.series[c.part];
      const base = seriesColor(p.s, p.s.slot, o.ink);
      return p.s.pointColors?.some(isHexColor) ? { base, at: (_x, j) => (j >= 0 && isHexColor(p.s.pointColors?.[j]) ? p.s.pointColors![j] : base) } : { base };
    },
    fine: "#7f7f7f",
    night: false,
    px: (0.6 * PT) / 1.5, // a trail point 0.6pt across, like the pgfplots marks
    drift: 1,
    dotR: (c) => ((Math.min(12, Math.max(2, P.series[c.part].s.markerSize ?? 6)) / 2) * 0.75 * PT) / ((0.6 * PT) / 1.5),
  });
  const bars = P.series.flatMap((p) => {
    const errs = p.s.kind === "data" ? p.s.errors : undefined;
    return errs ? p.points.flatMap(([x, y], j) => (errs[j] && (errs[j][0] > 0 || errs[j][1] > 0) ? [{ x: sx(x), lo: sy(y - errs[j][0]), hi: sy(y + errs[j][1]), color: seriesColor(p.s, p.s.slot, o.ink) }] : [])) : [];
  });
  if (bars.length) paintErrorDots(ctx, bars, (0.6 * PT) / 1.2, 3 * PT, 1, false);

  // the frame, ticks pointing in, numbers outside (minimal: the two axis lines through the origin; off: nothing)
  ctx.strokeStyle = o.text;
  ctx.fillStyle = o.text;
  ctx.lineWidth = 0.4 * PT;
  const axes = axesOf(g);
  if (axes === "minimal") {
    const [ox, oy] = [sx(originIn(P.xMin, P.xMax, P.xLog)), sy(originIn(P.yMin, P.yMax, P.yLog))];
    ctx.beginPath();
    ctx.moveTo(padL, oy);
    ctx.lineTo(padL + plotW, oy);
    ctx.moveTo(ox, padT);
    ctx.lineTo(ox, padT + plotH);
    ctx.stroke();
  }
  if (axes !== "full") return;
  ctx.strokeRect(padL, padT, plotW, plotH);
  ctx.font = font(9);
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  const inX = (v: number) => v >= P.xMin - 1e-9 && v <= P.xMax + 1e-9;
  const inY = (v: number) => v >= P.yMin - 1e-9 && v <= P.yMax + 1e-9;
  for (const v of xt.filter(inX)) {
    const x = sx(v);
    ctx.beginPath();
    ctx.moveTo(x, padT + plotH);
    ctx.lineTo(x, padT + plotH - 3 * PT);
    ctx.moveTo(x, padT);
    ctx.lineTo(x, padT + 3 * PT);
    ctx.stroke();
    ctx.fillText(cats ? plain(cats[v - 1] ?? "") : fmt(v), x, padT + plotH + 4 * PT);
  }
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const v of yt.filter(inY)) {
    const y = sy(v);
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(padL + 3 * PT, y);
    ctx.moveTo(padL + plotW, y);
    ctx.lineTo(padL + plotW - 3 * PT, y);
    ctx.stroke();
    ctx.fillText(fmt(v), padL - 4 * PT, y);
  }
  ctx.font = font(10.5);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(plain(g.xLabel), padL + plotW / 2, padT + plotH + 30 * PT);
  ctx.save();
  ctx.translate(16 * PT, padT + plotH / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textBaseline = "middle";
  ctx.fillText(plain(g.yLabel), 0, 0);
  ctx.restore();
}

function draw3D(ctx: CanvasRenderingContext2D, g: GraphSpec, o: ImageInk, font: (pt: number) => string) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const P = prepare3D(g);
  const clouds = points3D(P, g.id, CLOUD);
  const B = boxOf(P);
  const view = viewOf(g);
  const a = (view.az * Math.PI) / 180;
  const e = (view.el * Math.PI) / 180;
  const [ca, sa, ce, se] = [Math.cos(a), Math.sin(a), Math.cos(e), Math.sin(e)];
  const pad = 40 * PT;
  const R = Math.min((W / 2 - pad) / 1.42, (H / 2 - pad * 0.6) / (Math.abs(se) * 1.42 + ce * ZS));
  const cx = W / 2;
  const cy = H / 2;
  const px = (X: number, Y: number) => cx + R * (ca * X + sa * Y);
  const py = (X: number, Y: number, Z: number) => cy - R * (-sa * se * X + ca * se * Y + ce * Z);
  const near = (X: number, Y: number, Z: number) => X * sa * ce - Y * ca * ce + Z * se;
  const line = (X1: number, Y1: number, Z1: number, X2: number, Y2: number, Z2: number) => {
    ctx.beginPath();
    ctx.moveTo(px(X1, Y1), py(X1, Y1, Z1));
    ctx.lineTo(px(X2, Y2), py(X2, Y2, Z2));
    ctx.stroke();
  };
  const xN = sa >= 0 ? 1 : -1;
  const yN = ca < 0 ? 1 : -1;
  const zF = (se >= 0 ? -1 : 1) * ZS;
  const xt = niceTicks(P.x[0], P.x[1], 5);
  const yt = niceTicks(P.y[0], P.y[1], 5);
  const zt = niceTicks(P.z[0], P.z[1], 4);

  // the far sides' grid, faint, then their outlines (minimal: the three axis lines through the origin; off: nothing)
  ctx.strokeStyle = o.text;
  ctx.lineWidth = 0.3 * PT;
  ctx.globalAlpha = 0.18;
  const axes = axesOf(g);
  if (axes === "minimal") {
    const [ox, oy, oz] = [B.X(originIn(P.x[0], P.x[1])), B.Y(originIn(P.y[0], P.y[1])), B.Z(originIn(P.z[0], P.z[1]))];
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 0.4 * PT;
    line(-1, oy, oz, 1, oy, oz);
    line(ox, -1, oz, ox, 1, oz);
    line(ox, oy, -ZS, ox, oy, ZS);
  }
  if (axes === "full") {
  for (const t of xt) {
    line(B.X(t), -1, zF, B.X(t), 1, zF);
    line(B.X(t), -yN, -ZS, B.X(t), -yN, ZS);
  }
  for (const t of yt) {
    line(-1, B.Y(t), zF, 1, B.Y(t), zF);
    line(-xN, B.Y(t), -ZS, -xN, B.Y(t), ZS);
  }
  for (const t of zt) {
    line(-xN, -1, B.Z(t), -xN, 1, B.Z(t));
    line(-1, -yN, B.Z(t), 1, -yN, B.Z(t));
  }
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = 0.4 * PT;
  line(-1, -1, zF, 1, -1, zF);
  line(1, -1, zF, 1, 1, zF);
  line(1, 1, zF, -1, 1, zF);
  line(-1, 1, zF, -1, -1, zF);
  line(-xN, -yN, -ZS, -xN, -yN, ZS);
  line(-xN, yN, -ZS, -xN, yN, ZS);
  line(xN, -yN, -ZS, xN, -yN, ZS);
  }

  // the points: far ones first and fainter, like the screen by day
  const parts = [...P.surfaces, ...P.curves];
  const s = 0.6 * PT;
  const items: { d: number; x: number; y: number; c: string }[] = [];
  for (const c of clouds) {
    const { s: series, slot } = parts[c.part];
    const color = seriesColor(series, slot, o.ink);
    for (let i = 0; i < c.x.length; i++) {
      const X = B.X(c.x[i]);
      const Y = B.Y(c.y[i]);
      const Z = B.Z(c.z[i]);
      items.push({ d: near(X, Y, Z), x: px(X, Y), y: py(X, Y, Z), c: color });
    }
  }
  items.sort((p, q) => p.d - q.d);
  for (const it of items) {
    ctx.globalAlpha = 0.3 + 0.7 * Math.min(1, Math.max(0, (it.d + 1.5) / 3));
    ctx.fillStyle = it.c;
    ctx.beginPath();
    ctx.arc(it.x, it.y, s / 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // the near edges, numbers and axis names
  if (axes !== "full") return;
  ctx.globalAlpha = 0.7;
  line(xN, -1, -zF, xN, 1, -zF);
  line(-1, yN, -zF, 1, yN, -zF);
  line(xN, yN, -ZS, xN, yN, ZS);
  ctx.globalAlpha = 1;
  ctx.fillStyle = o.text;
  ctx.font = font(9);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const out = (x0: number, y0: number, x1: number, y1: number, by: number): [number, number] => {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy) || 1;
    return [x0 + (dx / len) * by, y0 + (dy / len) * by];
  };
  for (const t of xt) ctx.fillText(fmt(t), ...out(px(B.X(t), yN), py(B.X(t), yN, zF), px(B.X(t), yN * 1.2), py(B.X(t), yN * 1.2, zF), 12 * PT));
  for (const t of yt) ctx.fillText(fmt(t), ...out(px(xN, B.Y(t)), py(xN, B.Y(t), zF), px(xN * 1.2, B.Y(t)), py(xN * 1.2, B.Y(t), zF), 12 * PT));
  const corner = px(xN, -yN) < px(-xN, yN) ? [xN, -yN] : [-xN, yN];
  ctx.textAlign = "right";
  for (const t of zt) ctx.fillText(fmt(t), px(corner[0], corner[1]) - 6 * PT, py(corner[0], corner[1], B.Z(t)));
  ctx.font = font(10.5);
  ctx.textAlign = "center";
  ctx.fillText(plain(g.xLabel) || "x", ...out(px(0, yN), py(0, yN, zF), px(0, yN * 1.2), py(0, yN * 1.2, zF), 28 * PT));
  ctx.fillText(plain(g.yLabel) || "y", ...out(px(xN, 0), py(xN, 0, zF), px(xN * 1.2, 0), py(xN * 1.2, 0, zF), 28 * PT));
  ctx.textAlign = "right";
  ctx.fillText(plain(g.zLabel ?? "") || "z", px(corner[0], corner[1]) - 6 * PT, py(corner[0], corner[1], ZS) - 16 * PT);
}
