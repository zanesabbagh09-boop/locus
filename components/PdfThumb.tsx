"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  url: string;
  width?: number; // size of the preview box, in px
  height?: number;
  zoom?: number; // the page is drawn this wide, then cropped to the box, so text is legible
  top?: number; // how far down the page the crop starts (0.1 = skip the top 10%, the empty margin)
};

// The top of page 1 of a PDF, cropped like a picture. Drawn only when it scrolls near the screen,
// so a long feed doesn't download every PDF at once.
export default function PdfThumb({ url, width = 176, height = 110, zoom = 260, top = 0.1 }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [nearScreen, setNearScreen] = useState(false);
  const [failed, setFailed] = useState(false);

  // 1) Wait until the preview is within 200px of the screen.
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setNearScreen(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  // 2) Then draw page 1 at `zoom` width and place it so the box shows its top-centre.
  useEffect(() => {
    if (!nearScreen) return;
    let cancelled = false;

    async function draw() {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
      const pdf = await pdfjs.getDocument({ url }).promise;
      try {
        if (cancelled) return;
        const page = await pdf.getPage(1);
        const pixelRatio = window.devicePixelRatio || 1;
        const fitScale = zoom / page.getViewport({ scale: 1 }).width;
        const viewport = page.getViewport({ scale: fitScale * pixelRatio });
        const cssHeight = viewport.height / pixelRatio;

        const canvas = document.createElement("canvas");
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        canvas.style.position = "absolute";
        canvas.style.width = `${zoom}px`;
        canvas.style.height = `${cssHeight}px`;
        canvas.style.left = `${(width - zoom) / 2}px`; // centred horizontally
        canvas.style.top = `${-top * cssHeight}px`; // skip the top margin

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
  }, [nearScreen, url, width, zoom, top]);

  if (failed) return <div aria-hidden="true" className="shrink-0 rounded-sm bg-paper/10" style={{ width, height }} />;
  return (
    <div
      ref={boxRef}
      aria-hidden="true"
      className="relative shrink-0 overflow-hidden rounded-sm bg-white"
      style={{ width, height }}
    />
  );
}
