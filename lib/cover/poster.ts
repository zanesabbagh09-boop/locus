// Poster covers: four layouts drawn on a canvas, from words and one picture. No LaTeX to know.
//
// The same drawing makes every shape of the cover: the PDF's page 1 (as a picture filling the page: see
// cover.ts), a 1080×1920 picture for a phone screen, and the small previews in the \cover panel. Every length
// here is a share of the canvas's width or height, so a layout reflows to whatever shape it's asked for.
//
//   stack   a color, the title one or two words to a line, a small picture between the lines
//   plate   black; the picture above, then the byline, a rule and the title in large capitals
//   banner  black; the picture as a band that fades out, the title in capitals across the full width
//   split   white; the title in tall narrow letters on the left, the picture down the right
//
// Nothing here touches the page or the network: the caller hands in the canvas, the picture and the fonts.

export type PosterLayout = "stack" | "plate" | "banner" | "split";
export const POSTER_LAYOUTS: PosterLayout[] = ["stack", "plate", "banner", "split"];
export const isPoster = (layout: string): layout is PosterLayout => (POSTER_LAYOUTS as string[]).includes(layout);

export type PosterFont = "cormorant" | "playfair" | "gothic" | "cm" | "fira";
export type Treatment = "original" | "bw" | "fade" | "dots";

// One typeface as the canvas needs it: its CSS family, and the weights for the title and for the small lines.
export type Face = { family: string; title: number; small: number };
export type Faces = Record<PosterFont, Face>;

export type PosterSpec = {
  layout: PosterLayout;
  title: string; // "\n" forces a line break
  subtitle: string;
  author: string;
  date: string;
  tagline: string;
  handle: string;
  byline: boolean; // show the author and the date
  bg: string | null; // "#RRGGBB"; null = the layout's own
  ink: string | null;
  dots: string | null; // the color of a picture drawn as dots; null = the ink
  font: PosterFont | ""; // "" = the layout's own
  size: number; // the title: 1 = as large as fits; 0.5–1 smaller
  perLine: number; // words per title line: 0 = balanced automatically
  rules: boolean;
  treatment: Treatment;
  x: number; // the picture, moved inside its place: -1 … 1
  y: number;
  zoom: number; // 1 … 3
};

export const LOOK: Record<PosterLayout, { bg: string; ink: string; font: PosterFont; name: string }> = {
  stack: { bg: "#7A0000", ink: "#FFFFFF", font: "cormorant", name: "stack" },
  plate: { bg: "#000000", ink: "#FFFFFF", font: "playfair", name: "plate" },
  banner: { bg: "#000000", ink: "#FFFFFF", font: "playfair", name: "banner" },
  split: { bg: "#FFFFFF", ink: "#000000", font: "gothic", name: "split" },
};

export const FONT_NAMES: { value: PosterFont; label: string }[] = [
  { value: "cormorant", label: "cormorant" },
  { value: "playfair", label: "playfair" },
  { value: "gothic", label: "league gothic" },
  { value: "cm", label: "computer modern" },
  { value: "fira", label: "fira sans" },
];

type G = CanvasRenderingContext2D;
type Picture = CanvasImageSource & { width: number; height: number };
type Box = { x: number; y: number; w: number; h: number };

// ---------- colors ----------

const rgb = (hex: string): [number, number, number] => {
  const h = /^#?([0-9a-f]{6})$/i.exec(hex)?.[1] ?? "000000";
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
};
const rgba = (hex: string, a: number) => {
  const [r, g, b] = rgb(hex);
  return `rgba(${r},${g},${b},${a})`;
};
const luminance = (hex: string) => {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
// How well two colors read against each other (WCAG): 4.5 and up is fine for text.
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
}
export const posterColors = (s: PosterSpec) => ({ bg: s.bg ?? LOOK[s.layout].bg, ink: s.ink ?? LOOK[s.layout].ink });

// ---------- words ----------

// A title as plain words: the $ of inline math and LaTeX's escapes dropped (a canvas can't typeset them).
export const plain = (t: string) =>
  t
    .replace(/\\\\/g, "\n")
    .replace(/\\([&%#_$])/g, "$1")
    .replace(/\\[a-zA-Z]+\*?\s*/g, "")
    .replace(/[{}$]/g, "")
    .replace(/[ \t]+/g, " ")
    .trim();

const font = (g: G, face: Face, weight: number, px: number) => {
  g.font = `${weight} ${px}px ${face.family}`;
};
// A line's width at 100px, so a size can be solved for and not searched for.
function width100(g: G, face: Face, weight: number, text: string): number {
  font(g, face, weight, 100);
  return Math.max(1, g.measureText(text).width);
}

// The words on k lines, as even as they go: the widest line as narrow as it can be.
function balanced(g: G, face: Face, weight: number, words: string[], k: number): string[] {
  const n = words.length;
  k = Math.max(1, Math.min(k, n));
  const w = (i: number, j: number) => width100(g, face, weight, words.slice(i, j).join(" ")); // words i … j-1
  // best[c][j]: the smallest "widest line" for the first j words on c lines
  const best: number[][] = Array.from({ length: k + 1 }, () => Array<number>(n + 1).fill(Infinity));
  const cut: number[][] = Array.from({ length: k + 1 }, () => Array<number>(n + 1).fill(0));
  best[0][0] = 0;
  for (let c = 1; c <= k; c++)
    for (let j = c; j <= n; j++)
      for (let i = c - 1; i < j; i++) {
        const widest = Math.max(best[c - 1][i], w(i, j));
        if (widest < best[c][j]) {
          best[c][j] = widest;
          cut[c][j] = i;
        }
      }
  const lines: string[] = [];
  for (let c = k, j = n; c > 0; c--) {
    const i = cut[c][j];
    lines.unshift(words.slice(i, j).join(" "));
    j = i;
  }
  return lines;
}

// The title's lines: where the author broke it, else so many words to a line, else balanced on k lines.
function titleLines(g: G, face: Face, weight: number, s: PosterSpec, text: string, k: number): string[] {
  const forced = text.split("\n").map((l) => l.trim()).filter(Boolean);
  if (forced.length > 1) return forced;
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return ["Untitled"];
  if (s.perLine > 0) {
    const lines: string[] = [];
    for (let i = 0; i < words.length; i += s.perLine) lines.push(words.slice(i, i + s.perLine).join(" "));
    return lines;
  }
  return balanced(g, face, weight, words, k);
}
const fixedLines = (s: PosterSpec, text: string) => s.perLine > 0 || text.split("\n").filter((l) => l.trim()).length > 1;

// The largest the title can be in a box: every count of lines from kMin to kMax is tried, the largest letters win.
function fitTitle(g: G, face: Face, weight: number, s: PosterSpec, text: string, box: { w: number; h: number }, kMin: number, kMax: number, leading: number) {
  const words = text.split(/\s+/).filter(Boolean).length || 1;
  let out = { lines: ["Untitled"], px: 1 };
  const counts = fixedLines(s, text) ? [1] : Array.from({ length: Math.max(1, Math.min(kMax, words) - Math.min(kMin, words) + 1) }, (_, i) => Math.min(kMin, words) + i);
  for (const k of counts) {
    const lines = titleLines(g, face, weight, s, text, k);
    const widest = Math.max(...lines.map((l) => width100(g, face, weight, l)));
    const px = Math.min((box.w / widest) * 100, box.h / (lines.length * leading));
    if (px > out.px) out = { lines, px };
  }
  return out;
}

function line(g: G, face: Face, weight: number, px: number, text: string, x: number, y: number, align: CanvasTextAlign, color: string) {
  font(g, face, weight, px);
  g.textAlign = align;
  g.textBaseline = "middle";
  g.fillStyle = color;
  g.fillText(text, x, y);
}

// ---------- the picture ----------

// The picture in its place: filling it ("cover") or whole inside it ("contain"), moved and zoomed as the author
// left it, then treated (black and white, faded edges, or redrawn as dots).
function picture(g: G, img: Picture, box: Box, mode: "cover" | "contain", s: PosterSpec, o: { bg: string; ink: string; cell: number; ax?: number; ay?: number; fade?: "all" | "tb" | null }) {
  const bw = Math.max(2, Math.round(box.w));
  const bh = Math.max(2, Math.round(box.h));
  const fit = mode === "cover" ? Math.max(bw / img.width, bh / img.height) : Math.min(bw / img.width, bh / img.height);
  const scale = fit * Math.min(3, Math.max(1, s.zoom));
  const dw = img.width * scale;
  const dh = img.height * scale;
  const clamp = (v: number) => Math.max(-1, Math.min(1, v));
  const dx = (bw - dw) / 2 + clamp((o.ax ?? 0) + s.x) * (Math.abs(bw - dw) / 2);
  const dy = (bh - dh) / 2 + clamp((o.ay ?? 0) + s.y) * (Math.abs(bh - dh) / 2);

  const c = document.createElement("canvas");
  c.width = bw;
  c.height = bh;
  const p = c.getContext("2d", { willReadFrequently: s.treatment === "bw" || s.treatment === "dots" });
  if (!p) return;
  p.imageSmoothingQuality = "high";
  p.drawImage(img, dx, dy, dw, dh);

  if (s.treatment === "bw") {
    const data = p.getImageData(0, 0, bw, bh);
    const d = data.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const k = Math.max(0, Math.min(255, (v - 128) * 1.12 + 128)); // a little more contrast, like a print
      d[i] = d[i + 1] = d[i + 2] = k;
    }
    p.putImageData(data, 0, 0);
  } else if (s.treatment === "dots") {
    // Redrawn as dots on a grid: each dot as large as its spot is bright (as dark, on a light page).
    const cell = Math.max(3, o.cell);
    const cols = Math.max(1, Math.round(bw / cell));
    const rows = Math.max(1, Math.round(bh / cell));
    const small = document.createElement("canvas");
    small.width = cols;
    small.height = rows;
    const q = small.getContext("2d", { willReadFrequently: true });
    if (q) {
      q.imageSmoothingQuality = "high";
      q.drawImage(c, 0, 0, cols, rows);
      const d = q.getImageData(0, 0, cols, rows).data;
      const light = luminance(o.bg) > 0.5;
      p.clearRect(0, 0, bw, bh);
      p.fillStyle = s.dots ?? o.ink;
      const sx = bw / cols;
      const sy = bh / rows;
      for (let r = 0; r < rows; r++)
        for (let k = 0; k < cols; k++) {
          const i = (r * cols + k) * 4;
          const bright = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
          const amount = (d[i + 3] / 255) * (light ? 1 - bright : bright);
          if (amount < 0.06) continue;
          p.beginPath();
          p.arc((k + 0.5) * sx, (r + 0.5) * sy, Math.sqrt(amount) * Math.min(sx, sy) * 0.52, 0, Math.PI * 2);
          p.fill();
        }
    }
  }

  // Edges that fade into the page: all four (the "fade" treatment), or top and bottom (the banner's band).
  const fade = s.treatment === "fade" ? "all" : o.fade ?? null;
  if (fade) {
    p.globalCompositeOperation = "destination-in";
    const edge = (x0: number, y0: number, x1: number, y1: number, stops: [number, number][]) => {
      const grad = p.createLinearGradient(x0, y0, x1, y1);
      for (const [at, a] of stops) grad.addColorStop(at, `rgba(0,0,0,${a})`);
      p.fillStyle = grad;
      p.fillRect(0, 0, bw, bh);
    };
    const soft: [number, number][] = [[0, 0], [0.22, 1], [0.78, 1], [1, 0]];
    edge(0, 0, 0, bh, soft);
    if (fade === "all") edge(0, 0, bw, 0, soft);
    p.globalCompositeOperation = "source-over";
  }
  g.drawImage(c, Math.round(box.x), Math.round(box.y));
}

// ---------- the four layouts ----------

export function drawPoster(g: G, W: number, H: number, s: PosterSpec, img: Picture | null, faces: Faces) {
  const { bg, ink } = posterColors(s);
  const face = faces[s.font || LOOK[s.layout].font];
  const u = W / 100; // one hundredth of the width: the unit every size is given in
  const soft = rgba(ink, 0.62);
  const title = plain(s.title) || "Untitled";
  const subtitle = plain(s.subtitle).replace(/\n/g, " ");
  const author = s.byline ? plain(s.author).replace(/\n/g, " ") : "";
  const date = s.byline ? plain(s.date).replace(/\n/g, " ") : "";
  const tagline = plain(s.tagline).replace(/\n/g, " ");
  const handle = plain(s.handle).replace(/\n/g, " ");
  const size = Math.max(0.4, Math.min(1, s.size || 1));
  const cell = W / 130;
  const rule = (x: number, y: number, w: number, t: number, color = ink) => {
    g.fillStyle = color;
    g.fillRect(x, y - t / 2, w, t);
  };

  g.save();
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);

  if (s.layout === "stack") {
    const m = 8 * u;
    const top = 0.06 * H;
    const bottom = 0.94 * H;
    if (s.rules) {
      rule(m, top, W - 2 * m, 0.45 * u);
      rule(m, bottom, W - 2 * m, 0.45 * u);
    }
    const chars = title.replace(/\s+/g, " ").length;
    const lines = titleLines(g, face, face.title, s, title, Math.max(2, Math.min(6, Math.ceil(chars / 9))));
    const grow = lines.map((_, i) => (lines.length > 1 && i === lines.length - 1 ? 1.3 : 1)); // the last line is the largest
    const hp = img ? 0.17 * H : 0;
    const items = lines.length + (img ? 1 : 0);
    const room = bottom - top - 0.07 * H;
    const byWidth = Math.min(...lines.map((l, i) => ((0.84 * W) / (width100(g, face, face.title, l) * grow[i])) * 100));
    const sum = grow.reduce((a, b) => a + b, 0);
    const px = Math.min(byWidth, (room - hp) / (sum + 0.3 * (items - 1))) * size;
    const gap = items > 1 ? (room - hp - px * sum) / (items - 1) : 0;
    const after = Math.ceil(lines.length / 2); // the picture sits after this many lines
    let y = top + 0.035 * H + (items === 1 ? (room - px) / 2 : 0);
    lines.forEach((text, i) => {
      if (img && i === after) {
        picture(g, img, { x: W / 2 - 0.26 * W, y, w: 0.52 * W, h: hp }, "contain", s, { bg, ink, cell });
        y += hp + gap;
      }
      line(g, face, face.title, px * grow[i], text, W / 2, y + (px * grow[i]) / 2, "center", ink);
      y += px * grow[i] + gap;
    });
    const foot = [handle, [author, date].filter(Boolean).join(", ")].filter(Boolean).join("   ·   ");
    if (foot) line(g, face, face.small, 2.5 * u, foot, W / 2, bottom + 0.03 * H, "center", soft);
  } else if (s.layout === "plate") {
    const m = 5 * u;
    const small = 3.3 * u;
    const by = [author, date].filter(Boolean);
    const byH = by.length * small * 1.3 + (by.length ? 1.4 * u : 0);
    const ruleH = s.rules ? 2.6 * u : 0;
    const subMax = subtitle ? 4.2 * u : 0;
    const tagH = tagline ? 4.4 * u : 0;
    const top = img ? 0.53 * H : 0.16 * H;
    const room = H - m - top - byH - ruleH - (subtitle ? subMax * 1.5 : 0) - tagH;
    const t = fitTitle(g, face, face.title, s, title.toUpperCase(), { w: W - 2 * m, h: Math.min(room, img ? 0.3 * H : 0.5 * H) }, 1, 4, 1.14);
    const px = t.px * size;
    const blockH = byH + ruleH + t.lines.length * px * 1.14 + (subtitle ? subMax * 1.5 : 0) + tagH;
    if (img) picture(g, img, { x: 0.22 * W, y: 0.1 * H, w: 0.75 * W, h: 0.4 * H }, "contain", s, { bg, ink, cell, ax: 1 });
    let y = img ? top : (H - blockH) / 2;
    for (const text of by) {
      line(g, face, face.small, small, text, m, y + small / 2, "left", ink);
      y += small * 1.3;
    }
    if (by.length) y += 1.4 * u;
    if (s.rules) {
      rule(m, y + 0.3 * u, 0.55 * W, 0.42 * u);
      y += ruleH;
    }
    for (const text of t.lines) {
      line(g, face, face.title, px, text, m, y + (px * 1.14) / 2, "left", ink);
      y += px * 1.14;
    }
    if (subtitle) {
      const sp = Math.min(subMax, ((W - 2 * m) / width100(g, face, face.small, subtitle)) * 100);
      line(g, face, face.small, sp, subtitle, m, y + subMax * 0.8, "left", ink);
      y += subMax * 1.5;
    }
    if (tagline) line(g, face, face.small, 2.6 * u, tagline, m, y + 2.4 * u, "left", soft);
  } else if (s.layout === "banner") {
    const m = 3 * u;
    const small = 2.7 * u;
    const by = [author, date].filter(Boolean).join(", ");
    const byH = by || s.rules ? small * 2 : 0;
    const upper = title.toUpperCase();
    // one line across the width, like a masthead; a long title takes two or three so the letters stay large
    const forced = fixedLines(s, upper);
    const one = forced ? null : fitTitle(g, face, face.title, s, upper, { w: W - 2 * m, h: 0.2 * H }, 1, 1, 1.08);
    const many = !one || one.px < 8 * u ? fitTitle(g, face, face.title, s, upper, { w: W - 2 * m, h: 0.26 * H }, forced ? 1 : 2, 3, 1.08) : one;
    const best = one && one.px >= many.px ? one : many;
    const px = best.px * size;
    const lines = best.lines;
    const subPx = subtitle ? Math.min(px * 0.45, ((W - 2 * m) / width100(g, face, face.small, subtitle.toUpperCase())) * 100) : 0;
    const tagH = tagline ? 5 * u : 0;
    const blockH = byH + lines.length * px * 1.08 + (subtitle ? subPx * 1.5 : 0) + tagH;
    if (img) picture(g, img, { x: 0, y: 0.2 * H, w: W, h: 0.34 * H }, "cover", s, { bg, ink, cell, fade: "tb" });
    let y = img ? 0.56 * H : (H - blockH) / 2;
    if (byH) {
      let x = m;
      if (by) {
        line(g, face, face.small, small, by, m, y + small / 2, "left", ink);
        x = m + g.measureText(by).width + 1.6 * u;
      }
      if (s.rules) rule(x, y + small / 2, W - x, 0.34 * u);
      y += byH;
    }
    for (const text of lines) {
      line(g, face, face.title, px, text, m, y + (px * 1.08) / 2, "left", ink);
      y += px * 1.08;
    }
    if (subtitle) {
      line(g, face, face.small, subPx, subtitle.toUpperCase(), m, y + subPx * 0.75, "left", ink);
      y += subPx * 1.5;
    }
    if (tagline) {
      if (s.rules) rule(0, y + 2.6 * u, 8 * u, 0.34 * u, soft);
      line(g, face, face.small, 2.7 * u, tagline, s.rules ? 9.2 * u : m, y + 2.6 * u, "left", soft);
    }
  } else {
    const m = 5 * u;
    if (img) picture(g, img, { x: 0.5 * W, y: 0, w: 0.5 * W, h: H }, "cover", s, { bg, ink, cell });
    const left = { x: m, w: (img ? 0.5 * W : W) - (img ? 1.5 : 2) * m };
    const by = [author, date].filter(Boolean).join(", ");
    const foot = by || handle ? 7 * u : 0;
    const t = fitTitle(g, face, face.title, s, title, { w: left.w, h: 0.8 * H - foot }, img ? 2 : 1, 6, 1.2);
    const px = t.px * size;
    const blockH = t.lines.length * px * 1.2;
    let y = (H - foot - blockH) / 2;
    for (const text of t.lines) {
      line(g, face, face.title, px, text, left.x + left.w / 2, y + (px * 1.2) / 2, "center", ink);
      y += px * 1.2;
    }
    if (subtitle) line(g, faces.fira, 400, Math.min(3 * u, ((left.w / width100(g, faces.fira, 400, subtitle)) * 100)), subtitle, left.x + left.w / 2, y + 3 * u, "center", soft);
    const footText = [by, handle].filter(Boolean).join("   ·   ");
    if (footText) line(g, faces.fira, 500, Math.min(2.5 * u, (left.w / width100(g, faces.fira, 500, footText)) * 100), footText, left.x + left.w / 2, H - m - 1.2 * u, "center", soft);
  }
  g.restore();
}

// ---------- sizes ----------

// The canvas for a shape, in pixels.
export const PAGE_WIDTH = 2000; // the PDF's page 1: about 235 dots to the inch on letter paper
export const PHONE = { w: 1080, h: 1920 };
export const pageSize = (aspect: number) => ({ w: PAGE_WIDTH, h: Math.round(PAGE_WIDTH / aspect) });
