"use client";

import { useEffect, useRef, useState } from "react";
import { useTheme } from "@/lib/useTheme";

type Props = {
  url: string;
  maxWidth?: number; // the whole page is scaled down to fit inside this box (px)
  maxHeight?: number;
  onDrawn?: () => void; // the picture of this url is on the screen
  onDark?: boolean; // draw the lines in the page's text color with no white page behind them (for the dark themes)
};

// Black lines on a white page → lines of one color on nothing: how dark a pixel is becomes how opaque it is.
// Drawn into a new canvas, because pdf.js renders into an opaque one (it would ignore the see-through parts).
function recolor(page: HTMLCanvasElement, [r, g, b]: number[]): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = page.width;
  out.height = page.height;
  out.style.cssText = page.style.cssText;
  const from = page.getContext("2d");
  const to = out.getContext("2d");
  if (!from || !to) return page;
  const img = from.getImageData(0, 0, page.width, page.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const ink = 255 - Math.min(d[i], d[i + 1], d[i + 2]); // 0 = blank page, 255 = black line
    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
    d[i + 3] = ink;
  }
  to.putImageData(img, 0, 0);
  return out;
}

// Page 1 of a PDF, whole and scaled to fit. For one-drawing PDFs (a molecule, a circuit).
export default function PdfPicture({ url, maxWidth = 420, maxHeight = 240, onDark = false, onDrawn }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const drawn = useRef(onDrawn);
  useEffect(() => {
    drawn.current = onDrawn;
  });
  const theme = useTheme(); // redraw in the new color when the theme flips

  useEffect(() => {
    let cancelled = false;
    async function draw() {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
      const pdf = await pdfjs.getDocument({ url }).promise;
      try {
        if (cancelled) return;
        const page = await pdf.getPage(1);
        const base = page.getViewport({ scale: 1 });
        const fit = Math.min(maxWidth / base.width, maxHeight / base.height, 3); // never blow tiny ones up more than 3×
        const pixelRatio = window.devicePixelRatio || 1;
        const viewport = page.getViewport({ scale: fit * pixelRatio });
        const canvas = document.createElement("canvas");
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        canvas.style.width = `${viewport.width / pixelRatio}px`;
        canvas.style.height = "auto"; // with the max-width: on a narrow panel it shrinks, keeping its shape
        canvas.style.maxWidth = "100%";
        await page.render({ canvas, viewport }).promise;
        if (cancelled || !boxRef.current) return;
        // onDark: the lines take the box's text color, the theme's (text-paper below): "rgb(238, 178, 31)" → [238, 178, 31]
        const rgb = (getComputedStyle(boxRef.current).color.match(/[\d.]+/g) ?? ["255", "255", "255"]).slice(0, 3).map(Number);
        boxRef.current.replaceChildren(onDark ? recolor(canvas, rgb) : canvas);
        drawn.current?.();
      } finally {
        pdf.loadingTask.destroy();
      }
    }
    draw().catch(() => {
      if (!cancelled) setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, [url, maxWidth, maxHeight, onDark, theme]);

  if (failed) return <p className="font-mono text-[14px] text-muted">% couldn&apos;t show the preview</p>;
  return <div ref={boxRef} aria-hidden="true" className={onDark ? "max-w-full text-paper" : "max-w-full"} />;
}
