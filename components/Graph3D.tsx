"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { axesOf, originIn, type GraphSpec } from "@/lib/graphs/types";
import { DEFAULT_VIEW, heightColor, niceTicks, prepare3D, viewOf, type View } from "@/lib/graphs/three";
import { boxOf, CLOUD, isPoints, points3D, spins, ZS } from "@/lib/graphs/points";
import { glPoints, type GLPoints, type PointData } from "@/lib/graphs/glPoints";
import { seriesColor } from "@/lib/graphs/colors";
import { BLUEPRINT } from "@/lib/graphs/blueprint";
import { withParam } from "@/lib/graphs/expr";
import { dayInk } from "@/lib/locus/dayColor";
import { useTheme } from "@/lib/useTheme";

// A 3D graph on screen: surfaces z = f(x, y) and curves through space, inside a box of axes.
// Drag it to turn it (and, with a mouse, to tip it); double-click to go back to the starting view.
// In the editor, the view you leave it at is the view the PDF is drawn from (onView).
// The projection is the one pgfplots uses for view={az}{el}, so the PDF matches the screen.
// A points graph is drawn in three layers: the box's far sides, then its points (WebGL: lib/graphs/glPoints.ts),
// then the box's near edges and the numbers. Small previews draw their points on the canvas instead (a page can
// only hold a few WebGL drawings at once), and so does a browser without WebGL.
const plain = (s: string) => s.replace(/[$\\]/g, "");
const fmt = (v: number) => String(Math.round(v * 1e6) / 1e6);

type Props = {
  graph: GraphSpec;
  color?: string; // default color of the first series
  width?: number;
  height?: number;
  compact?: boolean; // no numbers or labels: for small previews
  onView?: (view: View) => void; // you turned it: the editor saves this as the PDF's view
};

export default function Graph3D({ graph, color: given = "#268bd2", width = 480, height = 300, compact = false, onView, at = 1 }: Props & { at?: number }) {
  const day = useTheme() === "white";
  const color = day ? dayInk(given) : given; // day: the field's day color, or the color deepened for white
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glRef = useRef<HTMLCanvasElement>(null);
  const topRef = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const dots = isPoints(graph);
  const P = useMemo(() => withParam(at, () => prepare3D(graph)), [graph, at]); // (at: what the letter a is worth in this frame, for a moving graph)
  const saved = viewOf(graph);
  // Points: the same seeded cloud as the PDF's, laid out for the graphics card (box coordinates, a color each).
  const blueLook = graph.look === "blueprint";
  const axesNow = axesOf(graph); // what's drawn of the box and axes (never where the cloud sits)
  const cloud = useMemo((): PointData | null => {
    if (!dots) return null;
    const clouds = withParam(at, () => points3D(P, graph.id, compact ? 1500 : CLOUD));
    const B = boxOf(P);
    const parts = [...P.surfaces, ...P.curves];
    const n = clouds.reduce((k, c) => k + c.x.length, 0);
    const d: PointData = { pos: new Float32Array(n * 3), dir: new Float32Array(n * 3), col: new Float32Array(n * 3), str: new Float32Array(n) };
    let k = 0;
    for (const c of clouds) {
      const { s, slot } = parts[c.part];
      const hex = blueLook ? seriesColor(s, slot, BLUEPRINT.chalk, BLUEPRINT.extras) : seriesColor(s, slot, color);
      const rgb = [1, 3, 5].map((o) => parseInt(hex.slice(o, o + 2), 16) / 255);
      for (let i = 0; i < c.x.length; i++, k++) {
        d.pos.set([B.X(c.x[i]), B.Y(c.y[i]), B.Z(c.z[i])], k * 3);
        d.dir.set([c.d[3 * i], c.d[3 * i + 1], c.d[3 * i + 2]], k * 3);
        d.col.set(rgb, k * 3);
        d.str[k] = c.a[i];
      }
    }
    return d;
  }, [dots, at, P, graph.id, compact, color, blueLook]);
  const live = useRef({ az: saved.az, el: saved.el, dragging: false, P, color, compact, start: 0, drawn: false, blue: blueLook, day, cloud, fresh: true, axes: axesNow });
  const [turned, setTurned] = useState(false);
  const paintRef = useRef<() => void>(() => {});

  // New numbers from outside: take them, and repaint.
  useEffect(() => {
    live.current.P = P;
    live.current.color = color;
    live.current.blue = graph.look === "blueprint";
    live.current.compact = compact;
    live.current.day = day;
    live.current.cloud = cloud;
    live.current.axes = axesNow;
    live.current.fresh = true; // (new points for the graphics card)
    paintRef.current();
  }, [P, color, compact, graph.look, day, cloud, axesNow]);
  // (the view is only taken when it changes, not with every new set of numbers: a moving graph gets new
  // numbers thirty times a second, and that mustn't undo the turn you've given it)
  useEffect(() => {
    if (live.current.dragging) return;
    live.current.az = saved.az;
    live.current.el = saved.el;
    paintRef.current();
  }, [saved.az, saved.el]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const topCtx = topRef.current?.getContext("2d") ?? null; // points graphs: the near edges and numbers, over the points
    let gl: GLPoints | null = null;
    if (dots && !compact && glRef.current) gl = glPoints(glRef.current);
    let w = 0;
    let h = 0;
    let frame = 0;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches || canvas.closest(".locus-still") !== null;

    const paint = () => {
      frame = 0;
      if (w === 0) return;
      const { P, compact } = live.current;
      const now = performance.now();
      if (!live.current.start) live.current.start = now;
      const reveal = calm || dots ? 1 : Math.min(1, (now - live.current.start) / 1100); // it draws itself in, sweeping along x
      const t = calm || !dots ? 1 : Math.min(1, (now - live.current.start) / 600); // points drift into place instead
      const drift = 1 - (1 - t) ** 3;
      const css = getComputedStyle(canvas); // (from the canvas, not the page: a blueprint sheet around it sets its own colors)
      const blue = live.current.blue;
      const axes = live.current.axes;
      const colorOf = (s: { color?: string }, slot: number) => (blue ? seriesColor(s, slot, BLUEPRINT.chalk, BLUEPRINT.extras) : seriesColor(s, slot, live.current.color));
      const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
      const FAINT = v("--color-faint", "#616161");
      const MUTED = v("--color-muted", "#9e9e9e");
      const SOFT = v("--color-soft", "#bdbdbd");
      const INK = v("--color-ink", "#000000");
      const mono = v("--font-cm-mono", "ui-monospace, monospace");

      const ratio = Math.min(2, window.devicePixelRatio || 1);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, w, h);
      let g = ctx; // where the box's lines go: its far sides under the points, its near edges over them
      if (topCtx) {
        topCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
        topCtx.clearRect(0, 0, w, h);
      }

      const a = (live.current.az * Math.PI) / 180;
      const e = (live.current.el * Math.PI) / 180;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const ce = Math.cos(e);
      const se = Math.sin(e);
      // As big as fits whichever way it's turned (so it doesn't swell and shrink as you drag sideways), with room for the numbers.
      const pad = compact ? 6 : 40;
      const R = Math.max(10, Math.min((w / 2 - pad - 14) / 1.42, (h / 2 - pad) / (Math.abs(se) * 1.42 + ce * ZS)));
      const cx = w / 2;
      const cy = h / 2 - (compact ? 0 : 4);
      // Box coordinates (-1 … 1, z a little less) → the screen, and how near the viewer.
      const px = (X: number, Y: number) => cx + R * (ca * X + sa * Y);
      const py = (X: number, Y: number, Z: number) => cy - R * (-sa * se * X + ca * se * Y + ce * Z);
      const near = (X: number, Y: number, Z: number) => X * sa * ce - Y * ca * ce + Z * se;
      const nx = (x: number) => (2 * (x - P.x[0])) / (P.x[1] - P.x[0]) - 1;
      const ny = (y: number) => (2 * (y - P.y[0])) / (P.y[1] - P.y[0]) - 1;
      const nz = (z: number) => ((2 * (Math.min(P.z[1], Math.max(P.z[0], z)) - P.z[0])) / (P.z[1] - P.z[0]) - 1) * ZS;

      // The box: its three far sides carry the grid; the numbers run along the near bottom edges.
      const xN = sa >= 0 ? 1 : -1; // the side of the box nearest you
      const yN = ca < 0 ? 1 : -1;
      const zF = (se >= 0 ? -1 : 1) * ZS; // the floor (or, seen from below, the ceiling)
      const line = (X1: number, Y1: number, Z1: number, X2: number, Y2: number, Z2: number) => {
        g.beginPath();
        g.moveTo(px(X1, Y1), py(X1, Y1, Z1));
        g.lineTo(px(X2, Y2), py(X2, Y2, Z2));
        g.stroke();
      };
      const xt = niceTicks(P.x[0], P.x[1], compact ? 3 : 5);
      const yt = niceTicks(P.y[0], P.y[1], compact ? 3 : 5);
      const zt = niceTicks(P.z[0], P.z[1], compact ? 3 : 4);
      ctx.lineWidth = 1;
      ctx.strokeStyle = FAINT;
      ctx.globalAlpha = 0.28;
      if (axes === "minimal") {
        // just the three axis lines through the origin (or the nearest side, when 0 is outside the window)
        const ox = nx(originIn(P.x[0], P.x[1]));
        const oy = ny(originIn(P.y[0], P.y[1]));
        const oz = nz(originIn(P.z[0], P.z[1]));
        ctx.globalAlpha = 0.75;
        line(-1, oy, oz, 1, oy, oz);
        line(ox, -1, oz, ox, 1, oz);
        line(ox, oy, -ZS, ox, oy, ZS);
      }
      if (axes === "full") {
      for (const t of xt) {
        line(nx(t), -1, zF, nx(t), 1, zF);
        line(nx(t), -yN, -ZS, nx(t), -yN, ZS);
      }
      for (const t of yt) {
        line(-1, ny(t), zF, 1, ny(t), zF);
        line(-xN, ny(t), -ZS, -xN, ny(t), ZS);
      }
      for (const t of zt) {
        line(-xN, -1, nz(t), -xN, 1, nz(t));
        line(-1, -yN, nz(t), 1, -yN, nz(t));
      }
      ctx.globalAlpha = 0.75;
      // the far sides' outlines
      line(-1, -1, zF, 1, -1, zF);
      line(1, -1, zF, 1, 1, zF);
      line(1, 1, zF, -1, 1, zF);
      line(-1, 1, zF, -1, -1, zF);
      line(-xN, -yN, -ZS, -xN, -yN, ZS);
      line(-xN, yN, -ZS, -xN, yN, ZS);
      line(xN, -yN, -ZS, xN, -yN, ZS);
      line(-xN, -1, -zF, -xN, 1, -zF);
      line(-1, -yN, -zF, 1, -yN, -zF);
      }

      // Everything drawn inside the box, far to near.
      type Item = { d: number; draw: () => void };
      const items: Item[] = [];
      const span = P.z[1] - P.z[0];
      for (const { s, slot, n, z } of dots ? [] : P.surfaces) {
        const base = colorOf(s, slot);
        const look = s.look ?? "height";
        const solid: [number, number, number] = [1, 3, 5].map((o) => parseInt(base.slice(o, o + 2), 16)) as [number, number, number];
        const X: number[] = [];
        const Y: number[] = [];
        for (let i = 0; i <= n; i++) {
          X.push((2 * i) / n - 1);
          Y.push((2 * i) / n - 1);
        }
        for (let j = 0; j < n; j++) {
          for (let i = 0; i < n; i++) {
            if ((i + 1) / n > reveal + 1e-9) continue;
            const k = j * (n + 1) + i;
            const z00 = z[k];
            const z10 = z[k + 1];
            const z01 = z[k + n + 1];
            const z11 = z[k + n + 2];
            if (Number.isNaN(z00) || Number.isNaN(z10) || Number.isNaN(z01) || Number.isNaN(z11)) continue;
            const hi = Math.max(z00, z10, z01, z11);
            const lo = Math.min(z00, z10, z01, z11);
            if (lo > P.z[1] || hi < P.z[0]) continue; // wholly outside the window
            const Z00 = nz(z00);
            const Z10 = nz(z10);
            const Z01 = nz(z01);
            const Z11 = nz(z11);
            const mid = (Z00 + Z10 + Z01 + Z11) / 4;
            // How squarely this patch faces you: tilted patches are a little darker, which is what gives the shape away.
            const ux = X[i + 1] - X[i];
            const vy = Y[j + 1] - Y[j];
            const dzx = (Z10 + Z11 - Z00 - Z01) / 2;
            const dzy = (Z01 + Z11 - Z00 - Z10) / 2;
            const nxv = -dzx * vy;
            const nyv = -dzy * ux;
            const nzv = ux * vy;
            const facing = Math.abs(near(nxv, nyv, nzv)) / Math.hypot(nxv, nyv, nzv);
            const shade = 0.58 + 0.42 * Math.pow(facing, 0.7);
            const f = (mid / ZS + 1) / 2;
            const rgb = look === "height" && !blue ? heightColor(f) : solid; // (on a blueprint a surface is one color: a sheet of chalk)
            const fill = `rgb(${Math.round(rgb[0] * shade)},${Math.round(rgb[1] * shade)},${Math.round(rgb[2] * shade)})`;
            const xs = [px(X[i], Y[j]), px(X[i + 1], Y[j]), px(X[i + 1], Y[j + 1]), px(X[i], Y[j + 1])];
            const ys = [py(X[i], Y[j], Z00), py(X[i + 1], Y[j], Z10), py(X[i + 1], Y[j + 1], Z11), py(X[i], Y[j + 1], Z01)];
            items.push({
              d: near((X[i] + X[i + 1]) / 2, (Y[j] + Y[j + 1]) / 2, mid),
              draw: () => {
                ctx.beginPath();
                ctx.moveTo(xs[0], ys[0]);
                ctx.lineTo(xs[1], ys[1]);
                ctx.lineTo(xs[2], ys[2]);
                ctx.lineTo(xs[3], ys[3]);
                ctx.closePath();
                if (look === "wire") {
                  ctx.globalAlpha = 0.9;
                  ctx.strokeStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
                  ctx.lineWidth = 0.9;
                  ctx.stroke();
                } else if (blue) {
                  // a see-through sheet with its mesh showing, brighter where it faces you
                  ctx.globalAlpha = 0.1 + 0.2 * shade;
                  ctx.fillStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
                  ctx.fill();
                  ctx.globalAlpha = 0.5;
                  ctx.strokeStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
                  ctx.lineWidth = 0.7;
                  ctx.stroke();
                } else {
                  ctx.globalAlpha = 0.94;
                  ctx.fillStyle = fill;
                  ctx.fill();
                  ctx.globalAlpha = 0.4;
                  ctx.strokeStyle = INK;
                  ctx.lineWidth = 0.6;
                  ctx.stroke();
                }
              },
            });
          }
        }
      }
      for (const { s, slot, pts } of dots ? [] : P.curves) {
        const c = colorOf(s, slot);
        const wd = Math.min(6, Math.max(1, s.width ?? 2));
        const upTo = Math.floor((pts.length - 1) * reveal);
        for (let i = 0; i < upTo; i++) {
          const [x1, y1, z1] = pts[i];
          const [x2, y2, z2] = pts[i + 1];
          if (Math.max(z1, z2) > P.z[1] + span * 1e-6 || Math.min(z1, z2) < P.z[0] - span * 1e-6) continue;
          const A = [nx(x1), ny(y1), nz(z1)];
          const B = [nx(x2), ny(y2), nz(z2)];
          if (Math.abs(A[0]) > 1.001 || Math.abs(A[1]) > 1.001 || Math.abs(B[0]) > 1.001 || Math.abs(B[1]) > 1.001) continue;
          items.push({
            d: near((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2) + 0.01,
            draw: () => {
              ctx.globalAlpha = 1;
              ctx.strokeStyle = c;
              ctx.lineWidth = wd;
              ctx.lineCap = "round";
              ctx.setLineDash(s.dash === "dashed" ? [7, 5] : s.dash === "dotted" ? [1, 4] : []);
              ctx.beginPath();
              ctx.moveTo(px(A[0], A[1]), py(A[0], A[1], A[2]));
              ctx.lineTo(px(B[0], B[1]), py(B[0], B[1], B[2]));
              ctx.stroke();
              ctx.setLineDash([]);
            },
          });
        }
      }
      items.sort((p, q) => p.d - q.d);
      for (const it of items) it.draw();

      // Points: on the graphics card, or (small previews, no WebGL) here, faint far ones first.
      const { cloud, day } = live.current;
      const night = !day || blue;
      const size = compact ? 1.4 : night ? 1.6 : 1.8;
      if (cloud && gl) {
        if (live.current.fresh) gl.set(cloud);
        live.current.fresh = false;
        gl.draw({ w, h, ratio, az: live.current.az, el: live.current.el, R, cx, cy, night, size, drift });
      } else if (cloud) {
        paintCloud(ctx, cloud, { px, py, near, night, size, drift });
      }
      if (topCtx) {
        ctx.globalAlpha = 1;
        g = topCtx;
      }

      // The near top edges, over everything: the box reads as a box.
      g.globalAlpha = 0.35;
      g.strokeStyle = FAINT;
      g.lineWidth = 1;
      if (axes === "full") {
        line(xN, -1, -zF, xN, 1, -zF);
        line(-1, yN, -zF, 1, yN, -zF);
        line(xN, yN, -ZS, xN, yN, ZS);
      }

      if (!compact && axes === "full") {
        // Numbers along the near bottom edges, pushed outward; z's up the left-hand upright.
        g.font = `12px ${mono}`;
        g.textBaseline = "middle";
        const out = (x0: number, y0: number, x1: number, y1: number, by: number): [number, number] => {
          const dx = x1 - x0;
          const dy = y1 - y0;
          const len = Math.hypot(dx, dy) || 1;
          return [x0 + (dx / len) * by, y0 + (dy / len) * by + 7];
        };
        g.textAlign = "center";
        g.fillStyle = MUTED;
        g.globalAlpha = 1;
        for (const t of xt) {
          const [lx, ly] = out(px(nx(t), yN), py(nx(t), yN, zF), px(nx(t), yN * 1.2), py(nx(t), yN * 1.2, zF), 13);
          g.fillText(fmt(t), lx, ly);
        }
        for (const t of yt) {
          const [lx, ly] = out(px(xN, ny(t)), py(xN, ny(t), zF), px(xN * 1.2, ny(t)), py(xN * 1.2, ny(t), zF), 13);
          g.fillText(fmt(t), lx, ly);
        }
        const leftCorner = px(xN, -yN) < px(-xN, yN) ? [xN, -yN] : [-xN, yN];
        g.textAlign = "right";
        for (const t of zt) g.fillText(fmt(t), px(leftCorner[0], leftCorner[1]) - 9, py(leftCorner[0], leftCorner[1], nz(t)));
        // Axis names.
        g.fillStyle = SOFT;
        g.textAlign = "center";
        const xl = out(px(0, yN), py(0, yN, zF), px(0, yN * 1.2), py(0, yN * 1.2, zF), 34);
        g.fillText(plain(graph.xLabel) || "x", xl[0], xl[1]);
        const yl = out(px(xN, 0), py(xN, 0, zF), px(xN * 1.2, 0), py(xN * 1.2, 0, zF), 34);
        g.fillText(plain(graph.yLabel) || "y", yl[0], yl[1]);
        g.textAlign = "right";
        g.fillText(plain(graph.zLabel ?? "") || "z", px(leftCorner[0], leftCorner[1]) - 9, py(leftCorner[0], leftCorner[1], ZS) - 20);
      }
      if (!compact) {
        // Names of the things plotted, along the bottom (whatever the axes).
        g.font = `12px ${mono}`;
        g.textBaseline = "middle";
        g.globalAlpha = 1;
        const named = [...P.surfaces, ...P.curves].filter((x) => plain(x.s.label ?? "").trim() !== "");
        let lx = 6;
        g.textAlign = "left";
        for (const x of named) {
          const label = plain(x.s.label).trim().slice(0, 28);
          g.fillStyle = colorOf(x.s, x.slot);
          g.beginPath();
          g.arc(lx + 4, h - 10, 3.5, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = MUTED;
          g.fillText(label, lx + 13, h - 10);
          lx += 13 + g.measureText(label).width + 18;
        }
      }
      g.globalAlpha = 1;
      if (reveal < 1 || t < 1) frame = requestAnimationFrame(paint);
    };
    paintRef.current = () => {
      if (!frame) frame = requestAnimationFrame(paint);
    };

    const size = new ResizeObserver(([entry]) => {
      w = Math.round(entry.contentRect.width);
      h = Math.round(entry.contentRect.height);
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      for (const c of [canvas, glRef.current, topRef.current]) {
        if (!c) continue;
        c.width = Math.round(w * ratio);
        c.height = Math.round(h * ratio);
      }
      paintRef.current();
    });
    size.observe(canvas);
    const theme = new MutationObserver(() => paintRef.current());
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    let gone = false;
    document.fonts?.ready.then(() => !gone && paintRef.current());
    return () => {
      gone = true;
      cancelAnimationFrame(frame);
      size.disconnect();
      theme.disconnect();
      gl?.dispose();
      paintRef.current = () => {};
    };
  }, [graph.xLabel, graph.yLabel, graph.zLabel, dots, compact]);

  // Spinning: it turns slowly by itself, and stops for good once you take hold of it. (Points graphs spin
  // unless the author turned it off, except as small previews in a feed.) Only while it's on screen.
  const spin = spins(graph) && !turned && !(compact && dots);
  useEffect(() => {
    if (!spin || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    let last = performance.now();
    let seen = true;
    const watch = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting;
    });
    if (boxRef.current) watch.observe(boxRef.current);
    const step = (now: number) => {
      frame = requestAnimationFrame(step);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (live.current.dragging || !seen) return;
      live.current.az = (live.current.az + 14 * dt) % 360;
      paintRef.current();
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
    };
  }, [spin]);

  const drag = useRef<{ x: number; y: number; touch: boolean; moved: number } | null>(null);
  const what = [...P.surfaces.map((x) => `the surface z = ${x.s.expr}`), ...P.curves.map(() => "a curve through space")].join(", ") || "nothing yet";

  return (
    <div
      ref={boxRef}
      role="img"
      aria-label={`A 3D graph: ${what}. Drag to turn it.`}
      className="relative mx-auto w-full cursor-grab touch-pan-y select-none active:cursor-grabbing"
      style={{ maxWidth: width, aspectRatio: `${width} / ${height}` }}
      onPointerDown={(e) => {
        drag.current = { x: e.clientX, y: e.clientY, touch: e.pointerType !== "mouse", moved: 0 };
        live.current.dragging = true;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const dx = e.clientX - d.x;
        const dy = e.clientY - d.y;
        d.moved += Math.abs(dx) + Math.abs(dy);
        live.current.az = (((live.current.az - dx * 0.5) % 360) + 360) % 360;
        if (!d.touch) live.current.el = Math.min(89, Math.max(-30, live.current.el + dy * 0.4)); // on touch, up and down scrolls the page
        d.x = e.clientX;
        d.y = e.clientY;
        if (d.moved > 6 && !turned) setTurned(true);
        paintRef.current();
      }}
      onPointerUp={() => {
        const d = drag.current;
        drag.current = null;
        live.current.dragging = false;
        if (d && d.moved > 3) onView?.({ az: Math.round(live.current.az), el: Math.round(live.current.el) });
      }}
      onPointerCancel={() => {
        drag.current = null;
        live.current.dragging = false;
      }}
      onDoubleClick={() => {
        live.current.az = DEFAULT_VIEW.az;
        live.current.el = DEFAULT_VIEW.el;
        paintRef.current();
        onView?.(DEFAULT_VIEW);
      }}
    >
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />
      {dots && !compact && <canvas ref={glRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />}
      {dots && <canvas ref={topRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />}
      {!compact && (
        <p className={`pointer-events-none absolute bottom-0 right-1 font-mono text-[11px] text-muted transition-opacity duration-700 ${turned ? "opacity-0" : ""}`}>% drag to turn it</p>
      )}
    </div>
  );
}

// A cloud of points drawn on a 2D canvas (small previews, or no WebGL): far ones first and fainter, in a few
// batches by nearness, each point a tiny square.
function paintCloud(
  ctx: CanvasRenderingContext2D,
  d: PointData,
  o: { px: (X: number, Y: number) => number; py: (X: number, Y: number, Z: number) => number; near: (X: number, Y: number, Z: number) => number; night: boolean; size: number; drift: number },
) {
  const LEVELS = 5;
  const n = d.str.length;
  const k = 1 - o.drift;
  const away = k * k * 0.35;
  const batches = new Map<string, Path2D[]>(); // per color, one path per nearness
  const s = o.size;
  for (let i = 0; i < n; i++) {
    const X = d.pos[3 * i] + d.dir[3 * i] * away;
    const Y = d.pos[3 * i + 1] + d.dir[3 * i + 1] * away;
    const Z = d.pos[3 * i + 2] + d.dir[3 * i + 2] * away;
    const level = Math.min(LEVELS - 1, Math.max(0, Math.floor(((o.near(X, Y, Z) + 1.5) / 3) * LEVELS)));
    const key = `${d.col[3 * i]},${d.col[3 * i + 1]},${d.col[3 * i + 2]}`;
    let paths = batches.get(key);
    if (!paths) batches.set(key, (paths = Array.from({ length: LEVELS }, () => new Path2D())));
    paths[level].rect(o.px(X, Y) - s / 2, o.py(X, Y, Z) - s / 2, s, s);
  }
  ctx.save();
  ctx.globalCompositeOperation = o.night ? "lighter" : "source-over";
  for (const [key, paths] of batches) {
    const [r, g, b] = key.split(",").map((v) => Math.round(Number(v) * 255));
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    paths.forEach((p, level) => {
      const f = (level + 0.5) / LEVELS;
      ctx.globalAlpha = (o.night ? 0.25 + 0.6 * f : 0.3 + 0.7 * f) * o.drift;
      ctx.fill(p);
    });
  }
  ctx.restore();
}
