// A paper's pages as pictures, drawn by pdf.js in the browser: one page at a time (a 300 dpi page is ~8M pixels),
// each canvas let go once its PNG is made.
//
//   pagePngs:  every page as it is, at 300 dpi.
//   phonePngs: every page as a 1080×1920 picture for a phone screen (TikTok, Instagram stories): drawn larger,
//              the empty margins cut away so the text fills the width, centered top to bottom on the page's own
//              color, then brought down to size in halving steps, so the type stays sharp.
import type { PDFDocumentProxy } from "pdfjs-dist";

const DPI = 300;
const PHONE = { w: 1080, h: 1920, margin: 56 }; // the margin keeps text clear of the screen's edges
const PHONE_DPI = 360; // drawn larger than it's shown: the cut page is then about twice 1080 wide

async function open(pdf: Blob): Promise<PDFDocumentProxy> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
  return pdfjs.getDocument({ data: new Uint8Array(await pdf.arrayBuffer()) }).promise;
}

async function draw(doc: PDFDocumentProxy, n: number, dpi: number): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(n);
  const viewport = page.getViewport({ scale: dpi / 72 });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#ffffff"; // (a page with no \pagecolor is white paper, not a transparent PNG)
  g.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: g, viewport, canvas }).promise;
  page.cleanup();
  return canvas;
}

const png = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("The page couldn't be made into a picture."))), "image/png"));
const free = (canvas: HTMLCanvasElement) => {
  canvas.width = canvas.height = 0; // gives the memory back now, not whenever the collector runs
};

export async function pagePngs(pdf: Blob, progress?: (done: number, of: number) => void): Promise<Blob[]> {
  const doc = await open(pdf);
  const out: Blob[] = [];
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      const canvas = await draw(doc, n, DPI);
      out.push(await png(canvas));
      free(canvas);
      progress?.(n, doc.numPages);
    }
  } finally {
    await doc.loadingTask.destroy();
  }
  return out;
}

// The page's own color (a corner, inside any bleed) and the box around what's printed on it: the text, not a page
// number or running head standing apart at the very bottom or top (left in, the text would sit high or low).
function inkBox(canvas: HTMLCanvasElement) {
  const { width: w, height: h } = canvas;
  const data = canvas.getContext("2d")!.getImageData(0, 0, w, h).data;
  const at = (x: number, y: number) => (y * w + x) * 4;
  const c = at(4, 4);
  const [r, g, b] = [data[c], data[c + 1], data[c + 2]];
  const ink = (i: number) => Math.abs(data[i] - r) + Math.abs(data[i + 1] - g) + Math.abs(data[i + 2] - b) > 36;
  // each row (every other one): where its ink starts and ends, if it has any
  const rows: { y: number; from: number; to: number }[] = [];
  for (let y = 0; y < h; y += 2) {
    let [from, to] = [w, -1];
    for (let x = 0; x < w; x += 2) if (ink(at(x, y))) [from, to] = [Math.min(from, x), x];
    if (to >= 0) rows.push({ y, from, to });
  }
  const color = `rgb(${r}, ${g}, ${b})`;
  if (rows.length === 0) return { color, box: null }; // a blank page
  // runs of rows with ink, split where the page is empty for a while
  const gap = h * 0.04;
  const runs: (typeof rows)[] = [[rows[0]]];
  for (let k = 1; k < rows.length; k++) {
    if (rows[k].y - rows[k - 1].y > gap) runs.push([rows[k]]);
    else runs.at(-1)!.push(rows[k]);
  }
  const small = (run: typeof rows) => run.at(-1)!.y - run[0].y < h * 0.03; // one short line
  if (runs.length > 1 && small(runs.at(-1)!)) runs.pop();
  if (runs.length > 1 && small(runs[0])) runs.shift();
  const kept = runs.flat();
  const [left, right] = [Math.min(...kept.map((k) => k.from)), Math.max(...kept.map((k) => k.to))];
  const [top, bottom] = [kept[0].y, kept.at(-1)!.y];
  const x = Math.max(0, left - 3);
  const y = Math.max(0, top - 3);
  return { color, box: { x, y, w: Math.min(w, right + 4) - x, h: Math.min(h, bottom + 4) - y } };
}

// From a big canvas region to a small size by halving (each step averages 2×2 pixels well), then one last step:
// one big jump in a single drawImage skips pixels and the type comes out ragged.
function shrink(src: HTMLCanvasElement, box: { x: number; y: number; w: number; h: number }, w: number, h: number): HTMLCanvasElement {
  let canvas = src;
  let region = box;
  while (region.w / 2 >= w && region.h / 2 >= h) {
    const half = document.createElement("canvas");
    half.width = Math.round(region.w / 2);
    half.height = Math.round(region.h / 2);
    const g = half.getContext("2d")!;
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    g.drawImage(canvas, region.x, region.y, region.w, region.h, 0, 0, half.width, half.height);
    if (canvas !== src) free(canvas);
    canvas = half;
    region = { x: 0, y: 0, w: half.width, h: half.height };
  }
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(w));
  out.height = Math.max(1, Math.round(h));
  const g = out.getContext("2d")!;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  g.drawImage(canvas, region.x, region.y, region.w, region.h, 0, 0, out.width, out.height);
  if (canvas !== src) free(canvas);
  return out;
}

export async function phonePngs(pdf: Blob, progress?: (done: number, of: number) => void): Promise<Blob[]> {
  const doc = await open(pdf);
  const out: Blob[] = [];
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await draw(doc, n, PHONE_DPI);
      const { color, box } = inkBox(page);
      const screen = document.createElement("canvas");
      screen.width = PHONE.w;
      screen.height = PHONE.h;
      const g = screen.getContext("2d")!;
      g.fillStyle = color;
      g.fillRect(0, 0, PHONE.w, PHONE.h);
      if (box) {
        // as wide as the screen allows; a page too tall for that is fitted by its height instead
        const fit = Math.min((PHONE.w - 2 * PHONE.margin) / box.w, (PHONE.h - 2 * PHONE.margin) / box.h);
        const small = shrink(page, box, box.w * fit, box.h * fit);
        g.drawImage(small, Math.round((PHONE.w - small.width) / 2), Math.round((PHONE.h - small.height) / 2));
        free(small);
      }
      free(page);
      out.push(await png(screen));
      free(screen);
      progress?.(n, doc.numPages);
    }
  } finally {
    await doc.loadingTask.destroy();
  }
  return out;
}
