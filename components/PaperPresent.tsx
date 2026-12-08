"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";

// \present: a paper as a talk. One page fills the screen at a time, close up (half a page per step, big enough
// to read from the back of a room) or whole. → and space step forward, ← back, ↓ and ↑ jump between sections.
// There's a clock, a laser pointer (L), a blank screen (B), and the bar gets out of the way when you stop moving.

export type PresentStop = { label: string; page: number }; // somewhere worth jumping to: a section and the page it starts on

const clock = () => Date.now();
const mmss = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
const KEYS: [string, string][] = [
  ["→ space", "forward"],
  ["←", "back"],
  ["↓ ↑", "next / previous section"],
  ["F", "whole page / close up"],
  ["L", "laser"],
  ["B", "blank"],
  ["esc", "leave"],
];

export default function PaperPresent({ title, pdfUrl, stops = [], onClose }: { title: string; pdfUrl: string; stops?: PresentStop[]; onClose: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [failed, setFailed] = useState(false);
  const [page, setPage] = useState(1);
  const [part, setPart] = useState(0); // close up: 0 = the top of the page, 1 = the bottom
  const [closeUp, setCloseUp] = useState(true);
  const [view, setView] = useState({ w: 0, h: 0 });
  const [shape, setShape] = useState<{ w: number; h: number; parts: number } | null>(null); // the page as drawn, in screen px
  const [blank, setBlank] = useState(false);
  const [laser, setLaser] = useState(false);
  const [dot, setDot] = useState<{ x: number; y: number } | null>(null);
  const [bar, setBar] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const [help, setHelp] = useState(false);
  const count = doc?.numPages ?? 0;

  // Open the file.
  useEffect(() => {
    let cancelled = false;
    let task: { destroy: () => void } | null = null;
    (async () => {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
      const pdf = await pdfjs.getDocument({ url: pdfUrl }).promise;
      task = pdf.loadingTask;
      if (cancelled) return void pdf.loadingTask.destroy();
      setDoc(pdf);
    })().catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      task?.destroy();
    };
  }, [pdfUrl]);

  // The screen's size; the page behind doesn't scroll; the keys land here.
  useEffect(() => {
    const measure = () => setView({ w: window.innerWidth, h: window.innerHeight });
    const frame = requestAnimationFrame(measure);
    window.addEventListener("resize", measure);
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    root.current?.focus();
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
      document.body.style.overflow = before;
    };
  }, []);

  // Draw the page: off to the side first, then swapped in whole, so there's no flash of white.
  useEffect(() => {
    if (!doc || view.w === 0) return;
    let cancelled = false;
    let task: { cancel: () => void } | null = null;
    (async () => {
      const p = await doc.getPage(page);
      const flat = p.getViewport({ scale: 1 });
      const room = { w: view.w - 32, h: view.h - 28 };
      const scale = closeUp ? Math.min(room.w, room.h * 1.55) / flat.width : Math.min(room.w / flat.width, room.h / flat.height);
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      const viewport = p.getViewport({ scale: scale * ratio });
      const sheet = document.createElement("canvas");
      sheet.width = viewport.width;
      sheet.height = viewport.height;
      const job = p.render({ canvas: sheet, viewport });
      task = job;
      await job.promise;
      const shown = canvas.current;
      if (cancelled || !shown) return;
      shown.width = sheet.width;
      shown.height = sheet.height;
      shown.getContext("2d")?.drawImage(sheet, 0, 0);
      const h = flat.height * scale;
      const parts = closeUp && h > room.h + 6 ? 2 : 1;
      setShape({ w: flat.width * scale, h, parts });
      setPart((now) => Math.min(now, parts - 1));
    })().catch(() => {});
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [doc, page, closeUp, view]);

  const parts = shape?.parts ?? 1;
  const forward = useCallback(() => {
    if (part < parts - 1) setPart(part + 1);
    else if (page < count) {
      setPage(page + 1);
      setPart(0);
    }
  }, [part, parts, page, count]);
  const back = useCallback(() => {
    if (part > 0) setPart(part - 1);
    else if (page > 1) {
      setPage(page - 1);
      setPart(1); // the bottom of the page before (pulled back to the top if it fits whole)
    }
  }, [part, page]);
  const jump = useCallback(
    (direction: 1 | -1) => {
      const pages = [...new Set(stops.map((s) => s.page))].sort((a, b) => a - b);
      const to = direction === 1 ? pages.find((n) => n > page) : [...pages].reverse().find((n) => n < page || (n === page && part > 0));
      if (to === undefined) return;
      setPage(to);
      setPart(0);
    },
    [stops, page, part],
  );

  // The keys.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const act: Record<string, () => void> = {
        ArrowRight: forward,
        " ": forward,
        PageDown: forward,
        Enter: forward,
        ArrowLeft: back,
        PageUp: back,
        Backspace: back,
        ArrowDown: () => jump(1),
        ArrowUp: () => jump(-1),
        Home: () => (setPage(1), setPart(0)),
        End: () => (setPage(Math.max(1, count)), setPart(0)),
        f: () => setCloseUp((on) => !on),
        b: () => setBlank((on) => !on),
        l: () => setLaser((on) => !on),
        "?": () => setHelp((on) => !on),
        Escape: onClose,
      };
      if (!act[key]) return;
      e.preventDefault();
      act[key]();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [forward, back, jump, count, onClose]);

  // Leaving full screen (esc does that first) leaves the talk.
  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement && wasFull.current) onClose();
      wasFull.current = !!document.fullscreenElement;
    };
    wasFull.current = !!document.fullscreenElement;
    document.addEventListener("fullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, [onClose]);
  const wasFull = useRef(false);

  // The clock.
  const startedAt = useRef(0);
  useEffect(() => {
    startedAt.current = clock();
    const timer = setInterval(() => setElapsed(Math.floor((clock() - startedAt.current) / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);

  // The bar shows while the pointer moves, and steps aside when it stops.
  const hide = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stir = (e: { clientX: number; clientY: number }) => {
    setBar(true);
    if (laser) setDot({ x: e.clientX, y: e.clientY });
    if (hide.current) clearTimeout(hide.current);
    hide.current = setTimeout(() => setBar(false), 2600);
  };
  useEffect(() => () => void (hide.current && clearTimeout(hide.current)), []);

  const offset = shape && part > 0 ? Math.max(0, shape.h - (view.h - 28)) : 0;
  const onPage = stops.filter((s) => s.page === page);
  const here = onPage.length === 1 ? onPage[0] : onPage.length === 0 ? stops.filter((s) => s.page < page).pop() : undefined; // several start on this page: don't guess which
  const progress = count ? (page - 1 + (part + 1) / parts) / count : 0;

  return (
    <div
      ref={root}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={`Presenting: ${title}`}
      className={`fixed inset-0 z-[70] bg-black outline-none ${laser ? "cursor-none" : ""}`}
      onPointerMove={stir}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("button")) return;
        if (e.clientX < view.w * 0.25) back();
        else forward();
      }}
    >
      {/* the page */}
      <div className="absolute inset-0 flex justify-center overflow-hidden pt-[14px]">
        {failed ? (
          <p className="self-center font-mono text-[14px] text-[#93a1a1]">the pdf couldn&apos;t be loaded.</p>
        ) : (
          <canvas
            ref={canvas}
            aria-hidden="true"
            className={`bg-white shadow-[0_0_60px_rgba(0,0,0,0.8)] transition-transform duration-500 ease-out ${shape ? "" : "opacity-0"}`}
            style={shape ? { width: shape.w, height: shape.h, transform: `translateY(${-offset}px)` } : undefined}
          />
        )}
      </div>
      {blank && <div className="absolute inset-0 bg-black" />}

      {/* the laser */}
      {laser && dot && <span aria-hidden="true" className="pointer-events-none fixed z-10 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#ff3b30] shadow-[0_0_14px_5px_rgba(255,59,48,0.65)]" style={{ left: dot.x, top: dot.y }} />}

      {/* the bar */}
      <div className={`absolute inset-x-0 top-0 flex items-center gap-4 bg-black/80 px-4 py-2 font-mono text-[12.5px] text-[#93a1a1] transition-opacity duration-500 ${bar || help ? "opacity-100" : "pointer-events-none opacity-0"}`}>
        <span className="text-[#ffc53d]">{"\\present"}</span>
        <span className="min-w-0 flex-1 truncate font-serif text-[15px] text-[#eee8d5]">
          {title}
          {here && <span className="ml-3 font-mono text-[12px] text-[#839496]">§ {here.label}</span>}
        </span>
        <span className="tabular-nums" role="timer" aria-label="Time since you started">
          {mmss(elapsed)}
        </span>
        <span className="tabular-nums">
          {page} / {count || "…"}
        </span>
        <button type="button" onClick={() => setCloseUp(!closeUp)} aria-pressed={closeUp} className="border border-[#586e75] px-2 py-0.5 text-[#eee8d5] transition-colors hover:border-[#ffc53d] hover:text-[#ffc53d]" title="Close up (half a page at a time) or the whole page (F)">
          {closeUp ? "close up" : "whole page"}
        </button>
        <button type="button" onClick={() => setLaser(!laser)} aria-pressed={laser} className={`border px-2 py-0.5 transition-colors hover:border-[#ffc53d] hover:text-[#ffc53d] ${laser ? "border-[#ff3b30] text-[#ff3b30]" : "border-[#586e75] text-[#eee8d5]"}`} title="A laser pointer (L)">
          laser
        </button>
        <button type="button" onClick={() => setHelp(!help)} aria-pressed={help} className="border border-[#586e75] px-2 py-0.5 text-[#eee8d5] transition-colors hover:border-[#ffc53d] hover:text-[#ffc53d]" title="The keys (?)">
          keys
        </button>
        <button type="button" onClick={onClose} aria-label="Leave the talk" className="px-1 text-[16px] text-[#eee8d5] transition-colors hover:text-[#ffc53d]">
          ✕
        </button>
      </div>
      {help && (
        <dl className="absolute right-4 top-12 grid grid-cols-[auto_auto] gap-x-5 gap-y-1 border border-[#586e75] bg-black/90 px-4 py-3 font-mono text-[12.5px]">
          {KEYS.map(([keys, what]) => (
            <div key={keys} className="contents">
              <dt className="text-[#ffc53d]">{keys}</dt>
              <dd className="text-[#93a1a1]">{what}</dd>
            </div>
          ))}
        </dl>
      )}
      {/* how far through */}
      <span aria-hidden="true" className="absolute bottom-0 left-0 h-[3px] bg-[#ffc53d] transition-[width] duration-300" style={{ width: `${progress * 100}%` }} />
    </div>
  );
}
