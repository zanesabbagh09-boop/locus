"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  url: string;
  maxWidth?: number; // the whole page is scaled down to fit inside this box (px)
  maxHeight?: number;
  onDark?: boolean; // draw the black lines light, straight on a dark background
};

// Page 1 of a PDF, whole and scaled to fit. For one-drawing PDFs (a molecule, a circuit).
export default function PdfPicture({ url, maxWidth = 420, maxHeight = 240, onDark = false }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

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
        canvas.style.height = `${viewport.height / pixelRatio}px`;
        await page.render({ canvas, viewport }).promise;
        if (!cancelled) boxRef.current?.replaceChildren(canvas);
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
  }, [url, maxWidth, maxHeight]);

  if (failed) return <p className="text-xs text-paper/40">Couldn&apos;t show the preview.</p>;
  // onDark: invert (white page → black, black lines → white), then "screen" blending makes the black vanish
  return <div ref={boxRef} aria-hidden="true" style={onDark ? { filter: "invert(1)", mixBlendMode: "screen" } : undefined} />;
}
