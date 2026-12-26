"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { openForPreview } from "@/lib/pdf/preview";
import { useMuted } from "@/lib/settings/useMuted";
import PageMargin, { type MarginActions } from "@/components/MarginNotes";
import OneTimeHint from "@/components/OneTimeHint";
import { addMarginNote, deleteMarginNote, listMarginNotes, type MarginNote } from "@/lib/social/margin";
import Rose from "@/components/Rose";
import CitedMarks, { type Spot } from "@/components/CitedMarks";
import { citedNumbers, citedSpots, ownLinks } from "@/lib/pdf/cited";
import type { PublicationSummary } from "@/lib/publications";

// The paper, as part of the page. Its pages flow down the reading page like any other content: scrolling
// the page scrolls the paper, with no box to scroll inside. A bar follows you down it (which page you're on,
// zoom, wide, full screen, download) with a line along its bottom edge showing how far through you are.
//   · Pages are drawn as they come near the screen and let go once they're far behind, so a long paper
//     costs no more than a short one. The file itself loads in pieces (lib/pdf/preview.ts).
//   · Each page has its real text laid over it, invisibly: you can select and copy, and the browser's
//     own find (⌘F) works inside the paper.
//   · Every page has an address: /p/<slug>#page-3 opens at page 3.
//   · The section titles are looked up in the text, so the contents beside the paper can jump to them.
//   · Where it cites another paper on locus, the number is a link with a small preview (components/CitedMarks.tsx).
//   · The margins are open: readers leave short notes down each page's right edge (components/MarginNotes.tsx).

const ZOOMS = [0.6, 0.8, 1, 1.25, 1.5, 2, 2.5, 3, 4]; // × "fit the width"
const NARROW = 560; // px: a page this narrow opens on its text, edge to edge, with its white margins off the screen
const NEAR = "1400px 0px"; // draw a page when it's within about a screen and a half
const tidy = (s: string) => s.toLowerCase().replace(/\\[a-z]+\*?/g, " ").replace(/[^a-z0-9]+/g, " ").trim();

const squash = (s: string) => tidy(s).replace(/ /g, "");
// A page's text in lines: what's written one after the other at the same height. y: the line's top, up from the page's foot.
function linesOf(content: { items: unknown[] }): { text: string; y: number }[] {
  const lines: { text: string; y: number; base: number }[] = [];
  for (const it of content.items as { str?: string; transform?: number[]; height?: number }[]) {
    if (!it.str?.trim() || !it.transform) continue;
    const base = it.transform[5];
    const last = lines.at(-1);
    if (last && Math.abs(last.base - base) < 2) last.text += ` ${it.str}`;
    else lines.push({ text: it.str, base, y: base + (it.height || 10) });
  }
  return lines.map((l) => ({ text: squash(l.text), y: l.y })).filter((l) => l.text);
}

// How far across its page a paper's text runs, going by its first two pages (one alone may be mostly title, or a figure).
async function textAcross(pdf: PDFDocumentProxy) {
  const w = (await pdf.getPage(1)).getViewport({ scale: 1 }).width;
  let [from, to] = [w, 0];
  for (let n = 1; n <= Math.min(2, pdf.numPages); n++)
    for (const it of (await (await pdf.getPage(n)).getTextContent()).items as { str?: string; transform?: number[]; width?: number }[]) {
      if (!it.str?.trim() || !it.transform) continue;
      from = Math.min(from, it.transform[4]);
      to = Math.max(to, it.transform[4] + (it.width ?? 0));
    }
  return to - from > w * 0.4 && from >= 0 && to <= w ? { from: from / w, to: to / w } : null;
}

const never = () => () => {};

type Size = { w: number; h: number }; // a page in PDF points
export type Place = { page: number; y: number }; // y: how far down the page, 0 to 1

const NO_NOTES: MarginNote[] = [];
const NO_CITED: PublicationSummary[] = [];

function PageView({
  doc,
  n,
  size,
  width,
  onSize,
  notes,
  margin,
  inset,
  numbers,
}: {
  doc: PDFDocumentProxy;
  n: number;
  size: Size;
  width: number;
  onSize: (n: number, size: Size) => void;
  notes: MarginNote[]; // the notes in this page's margin
  inset: number; // how much of the page is off the right of a phone's screen, 0 to 1
  margin: MarginActions | null; // null: the margins are closed
  numbers: Map<string, PublicationSummary>; // the papers on locus it cites, by the number it cites them with
}) {
  const ref = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [laid, setLaid] = useState<{ scale: number; links: Spot[] } | null>(null); // its text is over it, at this scale
  const [spots, setSpots] = useState<Spot[]>([]);
  const scale = width / size.w; // screen px per PDF point

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const seen = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { rootMargin: NEAR });
    seen.observe(el);
    return () => seen.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const text = textRef.current;
    if (!canvas || !text) return;
    if (!near) {
      // Far away: let the picture go (the space stays, so nothing jumps).
      canvas.width = 0;
      canvas.height = 0;
      text.replaceChildren();
      return;
    }
    if (doc.loadingTask.destroyed) return; // (coming back to this page: the pdf is being opened again)
    let cancelled = false;
    let task: RenderTask | null = null;
    (async () => {
      const page = await doc.getPage(n);
      if (cancelled) return;
      const natural = page.getViewport({ scale: 1 });
      if (Math.abs(natural.width - size.w) > 0.5 || Math.abs(natural.height - size.h) > 0.5) {
        onSize(n, { w: natural.width, h: natural.height }); // this page isn't the size page 1 is: fix its space, and draw on the next pass
        return;
      }
      // Sharp on Retina screens, but never so big the browser refuses the canvas.
      const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(16_000_000 / (natural.width * natural.height * scale * scale)));
      const viewport = page.getViewport({ scale: scale * ratio });
      const next = document.createElement("canvas"); // drawn off-screen, then swapped in: no blank flash on zoom
      next.width = Math.floor(viewport.width);
      next.height = Math.floor(viewport.height);
      task = page.render({ canvas: next, viewport });
      await task.promise;
      if (cancelled) return;
      canvas.width = next.width;
      canvas.height = next.height;
      canvas.getContext("2d")?.drawImage(next, 0, 0);

      // The page's text, laid over the picture: invisible, but selectable and findable.
      const pdfjs = await import("pdfjs-dist");
      if (cancelled) return;
      text.replaceChildren();
      await new pdfjs.TextLayer({ textContentSource: page.streamTextContent(), container: text, viewport: page.getViewport({ scale }) }).render();
      const links = await ownLinks(doc, page, scale).catch(() => []);
      if (!cancelled) setLaid({ scale, links });
    })().catch((err) => {
      if (!cancelled && !doc.loadingTask.destroyed && err?.name !== "RenderingCancelledException") console.error("[PaperPages] page", n, err);
    });
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [doc, n, near, scale, size.w, size.h, onSize]);

  // Its links: measured once its text is over it, and again when the numbers are known.
  useEffect(() => {
    const frame = requestAnimationFrame(() => setSpots(laid && textRef.current ? [...laid.links, ...citedSpots(textRef.current, numbers)] : []));
    return () => cancelAnimationFrame(frame);
  }, [laid, numbers]);

  return (
    <div className="mx-auto w-fit max-w-none">
      <div
        ref={ref}
        id={`page-${n}`}
        data-page={n}
        className="relative scroll-mt-16 bg-white shadow-[0_0_0_1px_var(--color-rule)]"
        style={{ width, height: size.h * scale, "--total-scale-factor": scale } as CSSProperties}
      >
        <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />
        <div ref={textRef} className="textLayer" />
        {near && spots.length > 0 && laid?.scale === scale && <CitedMarks spots={spots} width={width} />}
        {margin && <PageMargin page={n} notes={notes} actions={margin} inset={inset * width} />}
      </div>
      <p className="mb-4 mt-0.5 text-right">
        <a href={`#page-${n}`} title="A link to this page" className="inline-flex min-h-6 min-w-6 items-center justify-end font-mono text-[12px] text-muted underline-offset-4 transition-colors hover:text-accent hover:underline">
          p. {n}
        </a>
      </p>
    </div>
  );
}

const TOOL = "flex h-8 min-w-8 pointer-coarse:h-10 pointer-coarse:min-w-10 shrink-0 items-center justify-center whitespace-nowrap px-1.5 font-mono text-[12.5px] text-muted transition-colors hover:text-accent disabled:opacity-35 disabled:hover:text-muted";

export default function PaperPages({
  url,
  title,
  download,
  sections = [],
  wide,
  onWide,
  onPages,
  onSectionPages,
  finds,
  onFinds,
  margin,
  cited = NO_CITED,
  quiet = false,
  tools,
}: {
  quiet?: boolean; // the calmer page: one small bar at the foot of the screen, with only what's needed
  tools?: React.ReactNode; // …and what the page puts in it
  url: string;
  title: string; // shown in the bar once you've scrolled past the page's own title
  download: string;
  sections?: { title: string; number: string }[]; // the paper's headings: each is looked up in the text
  wide: boolean; // the paper takes the whole width (the page hides what's beside it)
  onWide: (wide: boolean) => void;
  onPages?: (count: number) => void;
  onSectionPages?: (places: (Place | null)[]) => void; // where each section starts, where it could be found
  finds?: string[]; // more to look up in the text, in the order it appears ("Lemma 2", "Theorem 3"…)
  onFinds?: (pages: (number | null)[]) => void; // the page each was found on
  margin?: { paperId: string; paperAuthorId: string; me: string | null }; // given: readers can leave notes in the margins
  cited?: PublicationSummary[]; // the papers on locus it cites
}) {
  const [viewing, setViewing] = useState(false); // (quiet: the zoom and the rest, asked for)
  const rootRef = useRef<HTMLDivElement>(null);
  const fitRef = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [failed, setFailed] = useState(false);
  const [sizes, setSizes] = useState<Size[]>([]);
  const [fit, setFit] = useState(0); // the width the pages have to fit
  const [picked, setZoom] = useState<number | null>(null); // the zoom they chose; until then, the one that suits the screen
  const [text, setText] = useState<{ from: number; to: number } | null>(null); // where the words are across a page, 0 to 1
  const zoom = picked ?? (text && fit > 0 && fit < NARROW ? Math.min(2, Math.max(1, 1 / (text.to - text.from + 0.05))) : 1);
  const [page, setPage] = useState(1);
  const [progress, setProgress] = useState(0);
  const [full, setFull] = useState(false);
  const [jump, setJump] = useState<string | null>(null); // what's typed in the page box, while typing

  // The notes in the margins. null: closed (no table for them yet, or this isn't a published paper).
  const [notes, setNotes] = useState<MarginNote[] | null>(null);
  const [notesShown, setNotesShown] = useState(true);
  const paperId = margin?.paperId ?? null;
  useEffect(() => {
    if (!paperId) return;
    let cancelled = false;
    listMarginNotes(paperId)
      .then((list) => !cancelled && setNotes(list))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [paperId]);
  const { muted: list } = useMuted(); // (people you muted or blocked: their notes aren't shown to you)
  const muted = useMemo(() => new Set([...list.accounts.map((a) => a.accountId), ...list.blocked]), [list]);
  const notesByPage = useMemo(() => {
    const by = new Map<number, MarginNote[]>();
    for (const note of notes ?? []) if (!muted.has(note.authorId)) by.set(note.page, [...(by.get(note.page) ?? []), note]);
    return by;
  }, [notes, muted]);
  const me = margin?.me ?? null;
  const paperAuthorId = margin?.paperAuthorId ?? null;
  const marginsOpen = notes !== null && notesShown;
  const marginActions = useMemo<MarginActions | null>(
    () =>
      paperId && marginsOpen
        ? {
            me,
            canErase: (note) => !!me && (note.authorId === me || paperAuthorId === me),
            onAdd: async (page, y, body) => {
              const note = await addMarginNote(paperId, page, y, body);
              setNotes((all) => [...(all ?? []), note]);
            },
            onErase: async (id) => {
              await deleteMarginNote(id);
              setNotes((all) => (all ?? []).filter((n) => n.id !== id));
            },
          }
        : null,
    [paperId, marginsOpen, me, paperAuthorId],
  );

  // Open the paper. Every page starts with page 1's shape; a page that turns out different fixes itself.
  useEffect(() => {
    let cancelled = false;
    let opened: PDFDocumentProxy | null = null;
    (async () => {
      const pdf = await openForPreview(url);
      opened = pdf;
      if (cancelled) return void pdf.loadingTask.destroy();
      const first = (await pdf.getPage(1)).getViewport({ scale: 1 });
      if (cancelled) return;
      if (fitRef.current && fitRef.current.clientWidth < NARROW) {
        const across = await textAcross(pdf).catch(() => null);
        if (cancelled) return;
        setText(across);
      }
      setSizes(Array.from({ length: pdf.numPages }, () => ({ w: first.width, h: first.height })));
      setDoc(pdf);
      onPages?.(pdf.numPages);
    })().catch((err) => {
      if (cancelled) return;
      console.error("[PaperPages] could not open the paper:", err);
      setFailed(true);
    });
    return () => {
      cancelled = true;
      opened?.loadingTask.destroy();
    };
  }, [url, onPages]);

  const fixSize = useCallback((n: number, size: Size) => setSizes((all) => all.map((s, i) => (i === n - 1 ? size : s))), []);

  // The width to fit: follows the column (and waits for a resize to settle before redrawing).
  useEffect(() => {
    const el = fitRef.current;
    if (!el) return;
    let timer: number | undefined;
    let last = 0;
    const observer = new ResizeObserver(() => {
      const w = Math.floor(el.clientWidth);
      if (Math.abs(w - last) < 8) return;
      window.clearTimeout(timer);
      const apply = () => {
        last = w;
        setFit(w);
      };
      if (last === 0) apply();
      else timer = window.setTimeout(apply, 160);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, []);

  // Which page you're on, and how far through the paper: read off where the pages are on screen.
  const count = sizes.length;
  useEffect(() => {
    const root = rootRef.current;
    if (!root || count === 0) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const mark = window.innerHeight * 0.4;
      const els = root.querySelectorAll<HTMLElement>("[data-page]");
      let on = 1;
      let through = 0;
      for (const el of els) {
        const r = el.getBoundingClientRect();
        if (r.top <= mark) {
          on = Number(el.dataset.page);
          through = Math.min(1, Math.max(0, (mark - r.top) / Math.max(1, r.height)));
        } else break;
      }
      setPage(on);
      setProgress(Math.min(1, (on - 1 + through) / count));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    root.addEventListener("scroll", onScroll, { passive: true }); // full screen: the reader itself scrolls
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      root.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [count, fit, zoom]);

  const go = (n: number) => document.getElementById(`page-${Math.min(count, Math.max(1, n))}`)?.scrollIntoView({ block: "start" });

  // An address like …#page-3 opens at page 3 (once the pages have their places).
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || count === 0 || fit === 0) return;
    opened.current = true;
    const m = window.location.hash.match(/^#page-(\d+)$/);
    if (m) requestAnimationFrame(() => document.getElementById(`page-${m[1]}`)?.scrollIntoView({ block: "start" }));
  }, [count, fit]);

  // Where each section starts: the line that is its number and title and nothing else (in the paper's own table of
  // contents a page number follows, and in running text more words do). A long title may run over a few lines.
  useEffect(() => {
    if (!doc || sections.length === 0 || !onSectionPages) return;
    let cancelled = false;
    (async () => {
      const wanted = sections.map((s) => squash(`${s.number} ${s.title}`));
      const found: (Place | null)[] = wanted.map(() => null);
      let from = 0; // sections come in order: each is looked for after the one before it
      for (let n = 1; n <= Math.min(doc.numPages, 80) && from < wanted.length; n++) {
        const page = await doc.getPage(n);
        const lines = linesOf(await page.getTextContent());
        if (cancelled) return;
        const [, bottom, , top] = page.view;
        lines.forEach((line, l) => {
          let text = "";
          for (let k = l; k < Math.min(lines.length, l + 5); k++) {
            text += lines[k].text;
            const at = wanted.findIndex((w, i) => i >= from && w && w.startsWith(text));
            if (at < 0) return;
            const whole = wanted.findIndex((w, i) => i >= from && w === text);
            if (whole < 0) continue;
            found[whole] = { page: n, y: Math.min(1, Math.max(0, (top - line.y) / (top - bottom))) };
            from = whole + 1;
            return;
          }
        });
      }
      if (!cancelled) onSectionPages(found);
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [doc, sections, onSectionPages]);

  // The same for anything else asked for (the proof map's results), each looked for after the one before it.
  useEffect(() => {
    if (!doc || !finds?.length || !onFinds) return;
    let cancelled = false;
    (async () => {
      const wanted = finds.map(tidy);
      const found: (number | null)[] = wanted.map(() => null);
      let next = 0;
      for (let n = 1; n <= Math.min(doc.numPages, 80) && next < wanted.length; n++) {
        const content = await (await doc.getPage(n)).getTextContent();
        if (cancelled) return;
        const text = tidy(content.items.map((it) => ("str" in it ? it.str : "")).join(" "));
        let from = 0;
        while (next < wanted.length) {
          const at = wanted[next] ? text.indexOf(wanted[next], from) : -1;
          if (at < 0) break;
          found[next++] = n;
          from = at + 1;
        }
      }
      if (!cancelled) onFinds(found);
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [doc, finds, onFinds]);

  // The numbers it cites papers on locus by.
  const [numbers, setNumbers] = useState<Map<string, PublicationSummary>>(() => new Map());
  useEffect(() => {
    if (!doc || cited.length === 0) return;
    let cancelled = false;
    citedNumbers(doc, cited)
      .then((found) => !cancelled && setNumbers(found))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [doc, cited]);

  // Full screen: the reader fills the screen and scrolls by itself. (Not every phone allows it: the button hides.)
  const canFull = useSyncExternalStore(never, () => document.fullscreenEnabled === true, () => false);
  useEffect(() => {
    const change = () => setFull(document.fullscreenElement === rootRef.current);
    document.addEventListener("fullscreenchange", change);
    return () => document.removeEventListener("fullscreenchange", change);
  }, []);
  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void rootRef.current?.requestFullscreen().catch(() => {});
  };

  const width = Math.max(120, Math.floor(Math.min(fit, 1000) * zoom)); // "fit" stops at a comfortable reading width
  const smaller = ZOOMS.findLast((z) => z < zoom - 0.01);
  const bigger = ZOOMS.find((z) => z > zoom + 0.01);
  // Zoomed, what was in the middle stays there; the first time on a narrow screen, the text starts at its left edge.
  const pan = useRef<HTMLDivElement>(null);
  const was = useRef(0);
  useLayoutEffect(() => {
    const el = pan.current;
    if (!el || count === 0) return;
    if (was.current === 0) el.scrollLeft = text && width > el.clientWidth ? text.from * width - (el.clientWidth - (text.to - text.from) * width) / 2 : 0;
    else el.scrollLeft = ((el.scrollLeft + el.clientWidth / 2) / was.current) * width - el.clientWidth / 2;
    was.current = width;
  }, [width, count, text]);

  return (
    <div ref={rootRef} className="locus-reader">
      {quiet && (
        <div className={`calm-reader-bar ${tools ? "" : "calm-corner"}`}>
          <div className={`flex min-h-12 items-center ${tools && viewing ? "max-sm:flex-wrap" : ""}`}>
            {tools}
            <span className={`flex items-center gap-1 px-2 ${tools ? "border-l border-rule" : ""}`}>
              <label className="flex shrink-0 items-center gap-1 text-[14px] tabular-nums text-muted">
                <span className="sr-only">page</span>
                <input
                  inputMode="numeric"
                  aria-label="Go to page"
                  value={jump ?? String(page)}
                  onChange={(e) => setJump(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  onFocus={(e) => e.target.select()}
                  onBlur={() => setJump(null)}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    if (jump) go(Number(jump));
                    setJump(null);
                    e.currentTarget.blur();
                  }}
                  className="h-8 w-8 bg-transparent text-right text-[14px] text-paper outline-offset-0"
                />
                <span className="whitespace-nowrap">of {count || "…"}</span>
              </label>
              <button type="button" className={`${TOOL} font-sans! text-[14px]!`} aria-expanded={viewing} onClick={() => setViewing(!viewing)}>
                {viewing ? "done" : "view"}
              </button>
              {viewing && <span className="flex items-center">
                <button type="button" className={TOOL} disabled={!smaller} onClick={() => smaller && setZoom(smaller)} aria-label="Zoom out" title="Zoom out">
                  −
                </button>
                <button type="button" className={TOOL} disabled={!bigger} onClick={() => bigger && setZoom(bigger)} aria-label="Zoom in" title="Zoom in">
                  +
                </button>
                {canFull && (
                  <button type="button" className={`${TOOL} font-sans! text-[14px]!`} aria-pressed={full} onClick={toggleFull}>
                    {full ? "leave full screen" : "full screen"}
                  </button>
                )}
                {notes !== null && (
                  <button type="button" className={`${TOOL} font-sans! text-[14px]! ${notesShown ? "text-accent" : ""}`} aria-pressed={notesShown} onClick={() => setNotesShown(!notesShown)} title="Notes readers left in the margins. Press a page's right edge to leave one.">
                    notes{notes.length > 0 ? ` ${notes.length}` : ""}
                  </button>
                )}
              </span>}
            </span>
          </div>
        </div>
      )}
      {/* The bar that follows you down the paper. */}
      {!quiet && <div className="sticky top-[var(--reader-top,0px)] z-20 max-sm:-mx-6 max-sm:px-4 border-y border-rule bg-ink">
        <div className="flex h-11 items-center gap-1 px-2 sm:px-3">
          <span className="hidden shrink-0 font-mono text-[12.5px] text-soft sm:inline">\pdf</span>
          <span className={`ml-2 hidden min-w-0 flex-1 truncate text-[15px] text-paper transition-opacity duration-300 motion-reduce:transition-none md:block ${page > 1 || progress > 0.02 ? "" : "opacity-0"}`}>{title}</span>
          <span className="flex-1 md:hidden" />
          <label className="flex shrink-0 items-center gap-1.5 font-mono text-[12.5px] text-muted">
            <span className="sr-only">page</span>
            <input
              inputMode="numeric"
              aria-label="Go to page"
              value={jump ?? String(page)}
              onChange={(e) => setJump(e.target.value.replace(/\D/g, "").slice(0, 4))}
              onFocus={(e) => e.target.select()}
              onBlur={() => setJump(null)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                if (jump) go(Number(jump));
                setJump(null);
                e.currentTarget.blur();
              }}
              className="h-7 w-10 border border-rule bg-transparent text-center text-[12.5px] text-paper focus:border-accent pointer-coarse:h-9"
            />
            <span className="text-muted">/ {count || <Rose />}</span>
          </label>
          <span aria-hidden="true" className="mx-1 h-5 w-px shrink-0 bg-rule" />
          <button type="button" className={TOOL} disabled={!smaller} onClick={() => smaller && setZoom(smaller)} aria-label="Zoom out" title="Zoom out">
            −
          </button>
          <button type="button" className={`${TOOL} w-12 tabular-nums max-sm:hidden`} onClick={() => setZoom(1)} title="Fit the width">
            {Math.round(zoom * 100)}%
          </button>
          <button type="button" className={TOOL} disabled={!bigger} onClick={() => bigger && setZoom(bigger)} aria-label="Zoom in" title="Zoom in">
            +
          </button>
          <span aria-hidden="true" className="mx-1 h-5 w-px shrink-0 bg-rule" />
          {!full && (
            <button type="button" className={`${TOOL} hidden lg:flex`} aria-label="Give the paper the whole width" aria-pressed={wide} onClick={() => onWide(!wide)} title={wide ? "Bring the side notes back" : "Give the paper the whole width"}>
              {wide ? "→ ←" : "← →"}
            </button>
          )}
          {canFull && (
            <button type="button" className={TOOL} aria-label="Full screen" aria-pressed={full} onClick={toggleFull} title={full ? "Leave full screen (esc)" : "Full screen"}>
              {full ? "exit ⤡" : "full ⤢"}
            </button>
          )}
          {notes !== null && (
            <button
              type="button"
              className={`${TOOL} ${notesShown ? "text-accent" : ""}`}
              aria-label={`Notes in the margins, ${notes.length}`}
              aria-pressed={notesShown}
              onClick={() => setNotesShown(!notesShown)}
              title={notesShown ? "Hide the notes in the margins" : "Show the notes in the margins. Press a page's right edge to leave one."}
            >
              ✎{notes.length > 0 ? ` ${notes.length}` : ""}
            </button>
          )}
          <a href={download} className={TOOL} title="Download the PDF" aria-label="Download the PDF">
            ↓
          </a>
        </div>
        <span aria-hidden="true" className="absolute -bottom-px left-0 h-px bg-accent transition-[width] duration-150 motion-reduce:transition-none" style={{ width: `${progress * 100}%` }} />
      </div>}

      {/* the margins are open: said once, and only where they are */}
      {marginsOpen && !full && !quiet && (
        <OneTimeHint id="margins" className="mt-4">
          % margins open: press a page&apos;s right edge to write
        </OneTimeHint>
      )}
      <div ref={fitRef} className="max-sm:-mx-6 sm:mx-auto sm:w-full sm:max-w-full">
        <div ref={pan} className={`pt-6 ${zoom > 1 ? "overflow-x-auto" : ""}`}>
          {failed ? (
            <p className="py-16 text-center font-mono text-[13px] text-muted">
              the pdf couldn&apos;t be shown here.{" "}
              <a href={download} className="text-accent underline-offset-4 hover:underline">
                download it instead
              </a>
            </p>
          ) : !doc || fit === 0 ? (
            <div className="mx-auto mb-6 flex aspect-[8.5/11] w-full max-w-[820px] items-center justify-center bg-panel text-paper">
              <Rose size="page" pad={false} label="loading the paper" />
            </div>
          ) : (
            sizes.map((size, i) => <PageView key={i} doc={doc} n={i + 1} size={size} width={width} onSize={fixSize} notes={notesByPage.get(i + 1) ?? NO_NOTES} margin={marginActions} numbers={numbers} inset={picked === null && text && zoom > 1 ? Math.max(0, 1 - text.to - 0.025) : 0} />)
          )}
        </div>
      </div>
    </div>
  );
}
