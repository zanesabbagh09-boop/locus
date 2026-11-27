"use client";

import { useEffect, useRef, useState } from "react";

// Page 1 of a PDF as a small picture. Drawn only when it scrolls near the screen,
// so a long feed doesn't download every PDF at once.
export default function PdfThumb({ url, width = 88 }: { url: string; width?: number }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [nearScreen, setNearScreen] = useState(false);
  const [failed, setFailed] = useState(false);

  // 1) Wait until the thumbnail is within 200px of the screen.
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

  // 2) Then draw page 1 (same pdf.js setup as PdfViewer).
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
        // Fit the page to `width`, at the screen's real pixel density so it stays sharp.
        const pixelRatio = window.devicePixelRatio || 1;
        const fitScale = width / page.getViewport({ scale: 1 }).width;
        const viewport = page.getViewport({ scale: fitScale * pixelRatio });

        const canvas = document.createElement("canvas");
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        canvas.style.width = `${width}px`;
        canvas.style.height = `${viewport.height / pixelRatio}px`;
        canvas.className = "block bg-white";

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
  }, [nearScreen, url, width]);

  // A US-letter-shaped box (8.5 × 11). Blank white until the page is drawn.
  const height = Math.round((width * 11) / 8.5);
  if (failed) return <div aria-hidden="true" className="shrink-0 bg-paper/10" style={{ width, height }} />;
  return <div ref={boxRef} aria-hidden="true" className="shrink-0 overflow-hidden bg-white" style={{ width, height }} />;
}
