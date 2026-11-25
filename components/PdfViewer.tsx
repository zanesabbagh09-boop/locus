"use client";

import { useEffect, useRef } from "react";

type PdfViewerProps = {
  url: string; // the PDF to show
  onPageCount?: (count: number) => void; // tells the editor how many pages there are
};

export default function PdfViewer({ url, onPageCount }: PdfViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // If a newer PDF arrives while this one is still drawing, stop drawing this one.
    let cancelled = false;

    async function draw() {
      // Loaded here, not at the top, so it only ever runs in the browser.
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";

      const pdf = await pdfjs.getDocument({ url }).promise;
      if (cancelled) {
        pdf.loadingTask.destroy();
        return;
      }
      onPageCount?.(pdf.numPages);

      const container = containerRef.current;
      if (!container) return;

      // Fit each page to the panel's width (minus padding and scrollbar),
      // drawn at the screen's real pixel density so text is sharp on Retina displays.
      const availableWidth = container.clientWidth - 40;
      const pixelRatio = window.devicePixelRatio || 1;

      // 1) Draw every page OFF-SCREEN first (the old pages stay visible meanwhile)...
      const canvases: HTMLCanvasElement[] = [];
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
        const page = await pdf.getPage(pageNumber);
        const fitScale = availableWidth / page.getViewport({ scale: 1 }).width;
        const viewport = page.getViewport({ scale: fitScale * pixelRatio });

        const canvas = document.createElement("canvas");
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        canvas.style.width = `${viewport.width / pixelRatio}px`;
        canvas.style.height = `${viewport.height / pixelRatio}px`;
        canvas.className = "mx-auto mb-4 block bg-white shadow-sm";

        await page.render({ canvas, viewport }).promise;
        if (cancelled) {
          pdf.loadingTask.destroy();
          return;
        }
        canvases.push(canvas);
      }

      // 2) ...then swap them all in at once: no blank flash, scroll position kept.
      container.replaceChildren(...canvases);
      pdf.loadingTask.destroy();
    }

    draw().catch((err) => {
      if (!cancelled) console.error("[PdfViewer] could not draw PDF:", err);
    });

    return () => {
      cancelled = true;
    };
  }, [url, onPageCount]);

  return <div ref={containerRef} className="h-full w-full overflow-auto p-4" />;
}