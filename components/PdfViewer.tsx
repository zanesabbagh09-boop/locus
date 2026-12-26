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
  // url: the spot is in this PDF, so wait until it's the one drawn. down: how far down the panel it goes (a third). unlit: no band.
  mark?: { page: number; x: number; y: number; n: number; quiet?: boolean; url?: string; down?: number; unlit?: boolean } | null;
  // Text selected on a page: what it says, where it starts (PDF points), and its box on screen.
  onSelectText?: (picked: { page: number; x: number; y: number; text: string; box: { left: number; top: number; bottom: number } }) => void;
};

export default function PdfViewer({ url, onPageCount, onPage, onPick, mark, onSelectText, className = "absolute inset-0 overflow-auto px-6 py-6" }: PdfViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [attempt, setAttempt] = useState(0); // drawing it failed (its reader didn't download): again in a moment, or once there's a connection
  const [drawn, setDrawn] = useState(""); // the PDF whose pages are up
  const shownRef = useRef(0); // the last mark shown (its n)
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
      el.querySelectorAll<HTMLElement>("[data-page]").forEach((sheet) => {
        if (sheet.offsetTop <= mark) n = Number(sheet.dataset.page);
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
      // Each page: its picture, and its real text laid invisibly over it, so it can be selected.
      const pages: HTMLDivElement[] = [];
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
        const page = await pdf.getPage(pageNumber);
        const fitScale = availableWidth / page.getViewport({ scale: 1 }).width;
        const viewport = page.getViewport({ scale: fitScale * pixelRatio });

        const canvas = document.createElement("canvas");
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        canvas.style.width = `${viewport.width / pixelRatio}px`;
        canvas.style.height = `${viewport.height / pixelRatio}px`;
        canvas.className = "block";
        const wrap = document.createElement("div");
        wrap.className = "relative mx-auto mb-6 w-fit bg-white shadow-[0_0_0_1px_var(--color-rule)]";
        wrap.dataset.page = String(pageNumber);
        wrap.dataset.scale = String(fitScale); // screen pixels per PDF point
        wrap.style.setProperty("--total-scale-factor", String(fitScale));
        const text = document.createElement("div");
        text.className = "textLayer";
        wrap.append(canvas, text);

        await page.render({ canvas, viewport }).promise;
        await new pdfjs.TextLayer({ textContentSource: page.streamTextContent(), container: text, viewport: page.getViewport({ scale: fitScale }) }).render();
        if (cancelled) {
          pdf.loadingTask.destroy();
          return;
        }
        pages.push(wrap);
      }

      // 2) ...then swap them all in at once: no blank flash, scroll position kept.
      container.replaceChildren(...pages);
      setDrawn(url);
      pdf.loadingTask.destroy();
    }

    draw().catch((err) => {
      if (cancelled) return;
      console.error("[PdfViewer] could not draw PDF:", err);
      if (attempt < 5) timer = window.setTimeout(again, 2000 * 2 ** attempt);
      window.addEventListener("online", again, { once: true });
    });

    let timer: number | undefined;
    const again = () => setAttempt((n) => n + 1);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener("online", again);
    };
  }, [url, onPageCount, width, attempt]);

  // A click on a page: tell the editor where (it finds the line of the source that set it).
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !onPick) return;
    const pick = (e: MouseEvent) => {
      if (!(window.getSelection()?.isCollapsed ?? true)) return; // the end of a selection, not a click
      const page = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-page]") : null;
      const scale = Number(page?.dataset.scale);
      if (!page || !scale) return;
      const box = page.getBoundingClientRect();
      onPick({ page: Number(page.dataset.page), x: (e.clientX - box.left) / scale, y: (e.clientY - box.top) / scale });
    };
    el.addEventListener("click", pick);
    return () => el.removeEventListener("click", pick);
  }, [onPick]);

  // Text selected on a page (with the mouse, a finger, or the keyboard): say what and where, once it settles.
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !onSelectText) return;
    let timer: number | undefined;
    const report = () => {
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed || !selection.rangeCount) return;
      const range = selection.getRangeAt(0);
      if (!el.contains(range.commonAncestorContainer)) return;
      const start = range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement;
      const page = start?.closest<HTMLElement>("[data-page]");
      const scale = Number(page?.dataset.scale);
      const rects = Array.from(range.getClientRects()).filter((r) => r.width > 0);
      const text = selection.toString();
      if (!page || !scale || !rects.length || !text.trim()) return;
      const box = page.getBoundingClientRect();
      const first = rects[0];
      onSelectText({
        page: Number(page.dataset.page),
        x: (first.left - box.left) / scale,
        y: (first.bottom - box.top) / scale,
        text,
        box: { left: Math.min(...rects.map((r) => r.left)), top: Math.min(...rects.map((r) => r.top)), bottom: Math.max(...rects.map((r) => r.bottom)) },
      });
    };
    const settle = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(report, 250);
    };
    el.addEventListener("mouseup", settle);
    el.addEventListener("keyup", settle);
    el.addEventListener("touchend", settle);
    return () => {
      window.clearTimeout(timer);
      el.removeEventListener("mouseup", settle);
      el.removeEventListener("keyup", settle);
      el.removeEventListener("touchend", settle);
    };
  }, [onSelectText]);

  // Asked to show a spot: bring it a third of the way down the panel (when quiet, only if it's out of view),
  // and light the line: a gold band that holds for a moment, then fades.
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !mark || (mark.url && mark.url !== drawn)) return;
    if (mark.n === shownRef.current) return; // (only new pages, for one already shown)
    const canvas = el.querySelector<HTMLElement>(`[data-page="${mark.page}"]`);
    const scale = Number(canvas?.dataset.scale);
    if (!canvas || !scale) return;
    shownRef.current = mark.n;
    const top = canvas.offsetTop + (mark.y - 10) * scale; // a line of text above the baseline…
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const inView = top > el.scrollTop + 24 && top + 14 * scale < el.scrollTop + el.clientHeight - 24;
    if (!mark.quiet || !inView) el.scrollTo({ top: Math.max(0, top - el.clientHeight * (mark.down ?? 1 / 3)), behavior: still ? "auto" : "smooth" });
    if (mark.unlit) return;
    const band = document.createElement("div");
    band.setAttribute("aria-hidden", "true");
    band.style.cssText = `position:absolute;pointer-events:none;left:${canvas.offsetLeft}px;width:${canvas.clientWidth}px;top:${top}px;height:${14 * scale}px;background:#ffc53d;mix-blend-mode:multiply;`; // …and a little below it
    el.appendChild(band);
    const fade = band.animate([{ opacity: 0.7 }, { opacity: 0.7, offset: 0.45 }, { opacity: 0 }], { duration: 2400, easing: "ease-out" });
    fade.onfinish = () => band.remove();
  }, [mark, drawn]);

  return <div ref={containerRef} className={`locus-pdf ${onPick ? `${className} [&_canvas]:cursor-pointer` : className}`} />;
}