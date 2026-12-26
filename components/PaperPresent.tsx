"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { useModal } from "@/lib/keyboard";
import Rose from "@/components/Rose";

// \present: a paper as a talk. One page fills the screen at a time, close up (half a page per step, big enough
// to read from the back of a room) or whole. → and space step forward, ← back, ↓ and ↑ jump between sections.
// There's a clock, a laser pointer (L), a blank screen (B), and the bar gets out of the way when you stop moving.
// In a seminar the same screen is shared: the host's every move is told (`onMove`), and everyone else's screen
// follows it (`lead`): the same page, the same half, the laser where the host points.

export type PresentStop = { label: string; page: number }; // somewhere worth jumping to: a section and the page it starts on
// Where a talk is: the page, which half (close up), whether the screen is blanked, and the laser (as a share of the page's width and height).
export type PresentState = { page: number; part: number; closeUp: boolean; blank: boolean; dot: { x: number; y: number } | null };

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

export default function PaperPresent({
  title,
  pdfUrl,
  stops = [],
  onClose,
  lead,
  onMove,
  label = "\\present",
  children,
}: {
  title: string;
  pdfUrl: string;
  stops?: PresentStop[];
  onClose: () => void;
  lead?: PresentState | null; // follow someone else's talk (your own keys don't move it)
  onMove?: (state: PresentState) => void; // tell where your talk is, as it moves
  label?: string;
  children?: ReactNode; // drawn over the talk (a seminar's room: who's here, the questions)
}) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [failed, setFailed] = useState(false);
  const [ownPage, setPage] = useState(1);
  const [ownPart, setPart] = useState(0); // close up: 0 = the top of the page, 1 = the bottom
  const [ownCloseUp, setCloseUp] = useState(true);
  const [view, setView] = useState({ w: 0, h: 0 });
  const [shape, setShape] = useState<{ w: number; h: number; parts: number } | null>(null); // the page as drawn, in screen px
  const [ownBlank, setBlank] = useState(false);
  const [laser, setLaser] = useState(false);
  const [ownDot, setDot] = useState<{ x: number; y: number } | null>(null);
  // Following: the host's place is the place.
  const following = !!lead;
  const [page, part, closeUp, blank] = lead ? [lead.page, lead.part, lead.closeUp, lead.blank] : [ownPage, ownPart, ownCloseUp, ownBlank];
  const [bar, setBar] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const [help, setHelp] = useState(false);
  const [drawn, setDrawn] = useState(0); // the page that's on the screen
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

  useModal(root);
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
      setDrawn(page);
    })().catch(() => {});
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [doc, page, closeUp, view]);

  const parts = shape?.parts ?? 1;
  const forward = useCallback(() => {
    if (following) return;
    if (part < parts - 1) setPart(part + 1);
    else if (page < count) {
      setPage(page + 1);
      setPart(0);
    }
  }, [following, part, parts, page, count]);
  const back = useCallback(() => {
    if (following) return;
    if (part > 0) setPart(part - 1);
    else if (page > 1) {
      setPage(page - 1);
      setPart(1); // the bottom of the page before (pulled back to the top if it fits whole)
    }
  }, [following, part, page]);
  const jump = useCallback(
    (direction: 1 | -1) => {
      if (following) return;
      const pages = [...new Set(stops.map((s) => s.page))].sort((a, b) => a - b);
      const to = direction === 1 ? pages.find((n) => n > page) : [...pages].reverse().find((n) => n < page || (n === page && part > 0));
      if (to === undefined) return;
      setPage(to);
      setPart(0);
    },
    [following, stops, page, part],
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
        Home: () => !following && (setPage(1), setPart(0)),
        End: () => !following && (setPage(Math.max(1, count)), setPart(0)),
        f: () => !following && setCloseUp((on) => !on),
        b: () => !following && setBlank((on) => !on),
        l: () => !following && setLaser((on) => !on),
        "?": () => setHelp((on) => !on),
        Escape: onClose,
      };
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA") && key !== "Escape") return; // (typing a question)
      if (!act[key]) return;
      if ((key === "Enter" || key === " ") && el?.closest("button, a")) return; // (on a button, they press it)
      e.preventDefault();
      act[key]();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [following, forward, back, jump, count, onClose]);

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
    if (laser && !following) setDot({ x: e.clientX, y: e.clientY });
    if (hide.current) clearTimeout(hide.current);
    hide.current = setTimeout(() => setBar(false), 2600);
  };
  useEffect(() => () => void (hide.current && clearTimeout(hide.current)), []);

  const offset = shape && part > 0 ? Math.max(0, shape.h - (view.h - 28)) : 0;
  // The laser, on your own screen (where the pointer is) or on a follower's (the same spot on the page).
  const pageLeft = shape ? (view.w - shape.w) / 2 : 0;
  const dot = lead ? (lead.dot && shape ? { x: pageLeft + lead.dot.x * shape.w, y: 14 - offset + lead.dot.y * shape.h } : null) : laser ? ownDot : null;
  // Tell where the talk is, as it moves (the laser a dozen times a second at most).
  const told = useRef({ at: 0, timer: 0 as number | ReturnType<typeof setTimeout> });
  const laserOn = laser && !following;
  useEffect(() => {
    if (!onMove || following) return;
    const say = () => {
      told.current.at = clock();
      onMove({ page, part, closeUp, blank, dot: laserOn && ownDot && shape ? { x: (ownDot.x - pageLeft) / shape.w, y: (ownDot.y - 14 + offset) / shape.h } : null });
    };
    clearTimeout(told.current.timer);
    const wait = 85 - (clock() - told.current.at);
    if (wait <= 0) say();
    else told.current.timer = setTimeout(say, wait);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- told when the place changes, not when the teller does
  }, [page, part, closeUp, blank, laserOn, ownDot, shape, pageLeft, offset, following]);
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
      className={`fixed inset-0 z-[70] bg-black outline-none ${laser && !following ? "cursor-none" : ""}`}
      onPointerMove={stir}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("button, input, textarea, a, [data-room]")) return;
        if (e.clientX < view.w * 0.25) back();
        else forward();
      }}
    >
      {/* the page */}
      <div className="absolute inset-0 flex justify-center overflow-hidden pt-[14px]">
        {failed ? (
          <p className="self-center font-mono text-[14px] text-[#b3b3b3]">the pdf couldn&apos;t be loaded.</p>
        ) : (
          <canvas
            ref={canvas}
            aria-hidden="true"
            className={`bg-white transition-transform duration-500 ease-out ${shape && drawn === page ? "" : shape ? "opacity-60" : "opacity-0"}`}
            style={shape ? { width: shape.w, height: shape.h, transform: `translateY(${-offset}px)` } : undefined}
          />
        )}
      </div>
      {blank && <div className="absolute inset-0 bg-black" />}

      {/* the laser */}
      {dot && <span aria-hidden="true" className="pointer-events-none fixed z-10 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#ff3b30]" style={{ left: dot.x, top: dot.y }} />}

      {/* the bar */}
      <div className={`absolute inset-x-0 top-0 flex items-center gap-4 bg-black/80 px-4 py-2 pointer-coarse:gap-2 font-mono text-[12.5px] text-[#b3b3b3] transition-opacity duration-500 ${bar || help ? "opacity-100" : "pointer-events-none opacity-0"}`}>
        <span className="text-[#ffffff] max-sm:hidden">{label}</span>
        <span className="min-w-0 flex-1 truncate text-[15px] text-[#e6e6e6]">
          {title}
          {here && <span className="ml-3 font-mono text-[12px] text-[#8f8f8f]">{here.label}</span>}
        </span>
        <span className="tabular-nums max-sm:hidden" role="timer" aria-label="Time since you started">
          {mmss(elapsed)}
        </span>
        <span className="tabular-nums">
          {page} / {count || <Rose />}
        </span>
        {following ? (
          <span className="text-[#8f8f8f]">following the host</span>
        ) : (
          <>
            <button type="button" onClick={() => setCloseUp(!closeUp)} aria-pressed={closeUp} className="shrink-0 border border-[#5a5a5a] px-2 py-0.5 pointer-coarse:min-h-10 text-[#e6e6e6] transition-colors hover:border-[#ffffff] hover:text-[#ffffff]" title="Close up (half a page at a time) or the whole page (F)">
              {closeUp ? "close up" : "whole page"}
            </button>
            <button type="button" onClick={() => setLaser(!laser)} aria-pressed={laser} className={`border px-2 py-0.5 transition-colors hover:border-[#ffffff] hover:text-[#ffffff] pointer-coarse:hidden ${laser ? "border-[#ff3b30] text-[#ff3b30]" : "border-[#5a5a5a] text-[#e6e6e6]"}`} title="A laser pointer (L)">
              laser
            </button>
          </>
        )}
        <button type="button" onClick={() => setHelp(!help)} aria-pressed={help} className="pointer-coarse:hidden border border-[#5a5a5a] px-2 py-0.5 text-[#e6e6e6] transition-colors hover:border-[#ffffff] hover:text-[#ffffff]" title="The keys (?)">
          keys
        </button>
        <button type="button" onClick={onClose} aria-label="Leave the talk" className="shrink-0 px-1 pointer-coarse:h-10 pointer-coarse:w-10 text-[16px] text-[#e6e6e6] transition-colors hover:text-[#ffffff]">
          ✕
        </button>
      </div>
      {help && (
        <dl className="absolute right-4 top-12 grid grid-cols-[auto_auto] gap-x-5 gap-y-1 border border-[#5a5a5a] bg-black/90 px-4 py-3 font-mono text-[12.5px]">
          {KEYS.map(([keys, what]) => (
            <div key={keys} className="contents">
              <dt className="text-[#ffffff]">{keys}</dt>
              <dd className="text-[#b3b3b3]">{what}</dd>
            </div>
          ))}
        </dl>
      )}
      {children}
      {/* how far through */}
      <span aria-hidden="true" className="absolute bottom-0 left-0 h-[3px] bg-[#ffffff] transition-[width] duration-300" style={{ width: `${progress * 100}%` }} />
    </div>
  );
}
