// A still picture of a map, drawn on a 2D canvas: for \share, and for /about's sample (which keeps the page to one live
// canvas). The same points as the live map, seen from where it's first seen, light added on black; each topic named in
// mono on a 1px leader line. Nothing else: no fills, no gradients, no shapes.
import { fieldHex } from "@/lib/fields";
import { FIELD_NAMES } from "@/lib/locus/map/classify";
import type { MapResult } from "@/lib/locus/map";

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const FOCAL = 2.4;

export function drawMapPicture(canvas: HTMLCanvasElement, map: MapResult, { width, height, names = true, header }: { width: number; height: number; names?: boolean; header?: { title: string; line: string } }) {
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext("2d");
  if (!pen) return;
  pen.fillStyle = "#000";
  pen.fillRect(0, 0, width, height);
  const top = header ? Math.round(height * 0.14) : 0;
  const [w, h] = [width, height - top];
  const aspect = w / h;
  const home = map.home;
  const dist = Math.max(home.dist, (home.wide * FOCAL) / aspect) * 1.05;
  const [sy, cy, sp, cp] = [Math.sin(home.yaw), Math.cos(home.yaw), Math.sin(home.pitch), Math.cos(home.pitch)];
  const project = (x: number, y: number, z: number) => {
    const [px, py, pz] = [x - home.target[0], y - home.target[1], z - home.target[2]];
    const [qx, qz] = [cy * px + sy * pz, cy * pz - sy * px];
    const [ry, rz] = [cp * py - sp * qz, sp * py + cp * qz];
    const depth = rz + dist;
    const s = FOCAL / Math.max(depth, 0.05);
    return [w / 2 + qx * s * (h / 2), top + h / 2 - ry * s * (h / 2), depth, s] as const;
  };
  const palette = FIELD_NAMES.map((f) => rgb(fieldHex(f)));
  const unit = h * 0.0034; // (as the live map sizes its points)
  const m = map.model;
  pen.globalCompositeOperation = "lighter";
  for (let i = 0; i < m.count; i++) {
    const [x, y, depth, s] = project(m.pos.home[i * 3], m.pos.home[i * 3 + 1], m.pos.home[i * 3 + 2]);
    if (depth < 0.2) continue;
    const r = Math.max(0.5, (m.size[i] * unit * s) / 2) * 0.62;
    const far = 1 - 0.55 * Math.min(1, Math.max(0, (depth - dist + 1) / 4.5));
    const a = Math.min(1, m.alpha[i] * far * 0.9);
    if (a < 0.01 || x < -r || y < -r || x > w + r || y > height + r) continue;
    const c = palette[map.fieldOf[i]] ?? palette[7];
    const t = map.tone[i];
    pen.fillStyle = `rgba(${Math.round(c[0] + (255 - c[0]) * t)},${Math.round(c[1] + (255 - c[1]) * t)},${Math.round(c[2] + (255 - c[2]) * t)},${a})`;
    pen.beginPath();
    pen.arc(x, y, r, 0, Math.PI * 2);
    pen.fill();
  }
  pen.globalCompositeOperation = "source-over";
  // (the site's own faces, as next/font named them)
  const css = getComputedStyle(document.documentElement);
  const plex = css.getPropertyValue("--font-plex").trim() || '"IBM Plex Mono"';
  const serif = css.getPropertyValue("--font-cm-serif").trim() || '"CMU Serif"';
  const mono = (px: number) => `${px}px ${plex}, ui-monospace, monospace`;
  if (names) {
    const font = Math.max(11, Math.round(h * 0.017));
    pen.font = mono(font);
    pen.textBaseline = "middle";
    const taken: number[][] = [];
    for (const t of map.topics) {
      const [x, y] = project(t.at[0], t.at[1] + t.r * 1.02, t.at[2]);
      const side = x > w * 0.62 ? -1 : 1;
      const [ex, ey] = [x + side * font * 1.6, y - font * 1.2];
      const text = t.tex ? t.tex : t.name;
      const tw = pen.measureText(text).width;
      const lx = side > 0 ? ex + font * 0.5 : ex - font * 0.5 - tw;
      const box = [lx - 4, ey - font, lx + tw + 4, ey + font];
      if (box[0] < 6 || box[2] > w - 6 || box[1] < top + 6 || box[3] > height - 6 || taken.some((o) => box[0] < o[2] && box[2] > o[0] && box[1] < o[3] && box[3] > o[1])) continue;
      taken.push(box);
      pen.strokeStyle = "rgba(255,255,255,0.45)";
      pen.lineWidth = 1;
      pen.beginPath();
      pen.moveTo(Math.round(x) + 0.5, Math.round(y) + 0.5);
      pen.lineTo(Math.round(ex) + 0.5, Math.round(ey) + 0.5);
      pen.lineTo(Math.round(ex + side * 6) + 0.5, Math.round(ey) + 0.5);
      pen.stroke();
      pen.fillStyle = "rgba(255,255,255,0.8)";
      pen.fillText(text, lx, ey);
    }
  }
  if (header) {
    const pad = Math.round(width * 0.06);
    pen.fillStyle = "#fff";
    pen.font = `500 ${Math.round(width * 0.06)}px ${serif}, Georgia, serif`;
    pen.textBaseline = "alphabetic";
    pen.fillText(header.title, pad, Math.round(top * 0.55));
    pen.fillStyle = "rgba(255,255,255,0.65)";
    pen.font = mono(Math.round(width * 0.022));
    pen.fillText(header.line, pad, Math.round(top * 0.85));
  }
}

// \share: the picture, offered to the phone's share sheet, or saved as a file.
export async function sharePicture(canvas: HTMLCanvasElement, file: string, title: string): Promise<void> {
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
  if (!blob) return;
  const asFile = new File([blob], file, { type: "image/png" });
  try {
    if (navigator.canShare?.({ files: [asFile] })) return void (await navigator.share({ files: [asFile], title }));
  } catch {
    // (shut, or not allowed: save it instead)
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = file;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
