"use client";

import { useEffect, useRef, useState } from "react";

type PdfViewerProps = {
  url: string; // the PDF to show
  className?: string; // the scroll box; default: fills its (positioned) parent and scrolls inside it
  onPageCount?: (count: number) => void; // tells the editor how many pages there are
  onPage?: (page: number) => void; // tells the editor which page is in view (1, 2, …)
  onPick?: (spot: { page: number; x: number; y: number }) => void; // a click on a page: where, in PDF points from its top-left corner
  // Light the line at this spot (a baseline) for a moment, scrolling to it; `n` changes to ask again.
  // quiet: only scroll when the spot is out of view (for following the cursor, which shouldn't keep moving the page).
  mark?: { page: number; x: number; y: number; n: number; quiet?: boolean } | null;
};

export default function PdfViewer({ url, onPageCount, onPage, onPick, mark, className = "absolute inset-0 overflow-auto px-6 py-6" }: PdfViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0); // the panel's width; 0 while it's hidden

  // Watch the panel's width: nothing is drawn while it's hidden (0 wide), and the pages re-fit when it's resized.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let timer: number | undefined;
    let last = 0;
    const observer = new ResizeObserver(() => {
      const w = el.clientWidth;
      if (Math.abs(w - last) < 24) return; // a scrollbar coming or going isn't worth a redraw
      window.clearTimeout(timer);
      const apply = () => {
        last = w;
        setWidth(w);
      };
      if (last === 0) apply(); // just became visible: draw right away
      else timer = window.setTimeout(apply, 150); // being resized: wait for it to settle
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, []);

  // Which page is in view: the last one whose top has scrolled past the upper third of the panel.
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !onPage) return;
    const onScroll = () => {
      const mark = el.scrollTop + el.clientHeight / 3;
      let n = 1;
      Array.from(el.children).forEach((child, i) => {
        if ((child as HTMLElement).offsetTop <= mark) n = i + 1;
      });
      onPage(n);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [onPage]);

  useEffect(() => {
    if (width < 120) return; // hidden or tiny: wait until the panel has room
    // If a newer PDF (or a new width) arrives while this one is still drawing, stop drawing this one.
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
      const availableWidth = container.clientWidth - 56; // the panel's side padding, plus room for the scrollbar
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
        canvas.className = "mx-auto mb-6 block bg-white shadow-[0_10px_40px_rgba(0,0,0,0.45)]";
        canvas.dataset.page = String(pageNumber);
        canvas.dataset.scale = String(fitScale); // screen pixels per PDF point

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
  }, [url, onPageCount, width]);

  // A click on a page: tell the editor where (it finds the line of the source that set it).
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !onPick) return;
    const pick = (e: MouseEvent) => {
      const canvas = e.target instanceof HTMLCanvasElement ? e.target : null;
      const scale = Number(canvas?.dataset.scale);
      if (!canvas || !scale) return;
      const box = canvas.getBoundingClientRect();
      onPick({ page: Number(canvas.dataset.page), x: (e.clientX - box.left) / scale, y: (e.clientY - box.top) / scale });
    };
    el.addEventListener("click", pick);
    return () => el.removeEventListener("click", pick);
  }, [onPick]);

  // Asked to show a spot: bring it a third of the way down the panel (when quiet, only if it's out of view),
  // and light the line: a gold band that holds for a moment, then fades.
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !mark) return;
    const canvas = el.querySelector<HTMLCanvasElement>(`canvas[data-page="${mark.page}"]`);
    const scale = Number(canvas?.dataset.scale);
    if (!canvas || !scale) return;
    const top = canvas.offsetTop + (mark.y - 10) * scale; // a line of text above the baseline…
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const inView = top > el.scrollTop + 24 && top + 14 * scale < el.scrollTop + el.clientHeight - 24;
    if (!mark.quiet || !inView) el.scrollTo({ top: Math.max(0, top - el.clientHeight / 3), behavior: still ? "auto" : "smooth" });
    const band = document.createElement("div");
    band.setAttribute("aria-hidden", "true");
    band.style.cssText = `position:absolute;pointer-events:none;left:${canvas.offsetLeft}px;width:${canvas.clientWidth}px;top:${top}px;height:${14 * scale}px;background:#ffc53d;mix-blend-mode:multiply;`; // …and a little below it
    el.appendChild(band);
    const fade = band.animate([{ opacity: 0.7 }, { opacity: 0.7, offset: 0.45 }, { opacity: 0 }], { duration: 2400, easing: "ease-out" });
    fade.onfinish = () => band.remove();
    return () => band.remove();
  }, [mark]);

  return <div ref={containerRef} className={onPick ? `${className} [&_canvas]:cursor-pointer` : className} />;
}