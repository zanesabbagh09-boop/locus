"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import { getPublicationBySlug, syncUrlFor, type SyncLine } from "@/lib/publications";
import { useModal } from "@/lib/keyboard";
import Rose from "@/components/Rose";
import Waiting from "@/components/Waiting";

// \replay: a paper, performing itself. The source types itself on the left; on the right the real PDF is
// uncovered as the lines that set it arrive, so the page is typeset before your eyes. Where each line landed
// was saved when the paper was published (SyncTeX's map); for a paper published before that, the page is
// uncovered in step with how far through the source the typing is, which is close but not exact.
// Space pauses, the bar scrubs, Esc closes. People who prefer less motion get it paused at the start.

const MAX_PAGES = 12; // pages drawn (a long paper replays its first twelve)
const LEAD = 9; // points below a line's baseline to uncover (its descenders, and a little of what follows)

// One finished line of the source, in the editor's colors.
const TypedLine = memo(function TypedLine({ text }: { text: string }) {
  const cut = text.search(/(^|[^\\])%/);
  const code = cut === -1 ? text : text.slice(0, cut + (text[cut] === "%" ? 0 : 1));
  const comment = cut === -1 ? "" : text.slice(code.length);
  return (
    <>
      {code.split(/(\\(?:begin|end)(?![a-zA-Z])|\\[a-zA-Z@]+|\\.)/).map((piece, i) =>
        /^\\(begin|end)$/.test(piece) ? (
          <span key={i} className="text-hue-green">
            {piece}
          </span>
        ) : piece[0] === "\\" ? (
          <span key={i} className="text-hue-blue">
            {piece}
          </span>
        ) : (
          <span key={i}>{piece}</span>
        ),
      )}
      {comment && <span className="italic text-muted">{comment}</span>}
      {"\n"}
    </>
  );
});

type PageSize = { w: number; h: number; scale: number }; // in PDF points; scale = screen pixels per point
const BTN = "border border-rule px-3 py-1.5 font-mono text-[13px] text-soft transition-colors hover:border-accent hover:text-accent";

export default function PaperReplay({ slug, title, pdfUrl, onClose }: { slug: string; title: string; pdfUrl: string; onClose: () => void }) {
  const [source, setSource] = useState<string | null>(null);
  const [sync, setSync] = useState<SyncLine[] | null>(null);
  const [pages, setPages] = useState<PageSize[] | null>(null);
  const [paper, setPaper] = useState("#ffffff"); // the page's own background, to cover what isn't typeset yet
  const [failed, setFailed] = useState(false);
  const [n, setN] = useState(0); // characters typed so far
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const typedRef = useRef(0);
  const sourcePane = useRef<HTMLPreElement>(null);
  const pdfPane = useRef<HTMLDivElement>(null);
  const canvases = useRef<(HTMLCanvasElement | null)[]>([]);
  const root = useRef<HTMLDivElement>(null);

  // The source, and where its lines landed.
  useEffect(() => {
    let cancelled = false;
    getPublicationBySlug(slug)
      .then((p) => {
        if (cancelled) return;
        if (!p) return setFailed(true);
        setSource(p.source.replace(/\r\n?/g, "\n"));
      })
      .catch(() => !cancelled && setFailed(true));
    fetch(syncUrlFor(pdfUrl))
      .then((r) => (r.ok ? r.json() : null))
      .then((lines) => !cancelled && Array.isArray(lines) && setSync(lines as SyncLine[]))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [slug, pdfUrl]);

  // The pages: measured first (so their places exist), then drawn.
  useEffect(() => {
    let cancelled = false;
    let task: { destroy: () => void } | null = null;
    (async () => {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
      const pdf = await pdfjs.getDocument({ url: pdfUrl }).promise;
      task = pdf.loadingTask;
      const pane = pdfPane.current;
      if (cancelled || !pane) return;
      const width = Math.min(820, pane.clientWidth - 48);
      const count = Math.min(MAX_PAGES, pdf.numPages);
      const sizes: PageSize[] = [];
      for (let k = 1; k <= count; k++) {
        const v = (await pdf.getPage(k)).getViewport({ scale: 1 });
        sizes.push({ w: v.width, h: v.height, scale: width / v.width });
      }
      if (cancelled) return;
      setPages(sizes);
      await new Promise((r) => requestAnimationFrame(r)); // let the canvases exist
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      for (let k = 1; k <= count && !cancelled; k++) {
        const canvas = canvases.current[k - 1];
        if (!canvas) continue;
        const page = await pdf.getPage(k);
        const viewport = page.getViewport({ scale: sizes[k - 1].scale * ratio });
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await page.render({ canvas, viewport }).promise;
        if (k === 1) {
          const px = canvas.getContext("2d")?.getImageData(3, 3, 1, 1).data;
          if (px && !cancelled) setPaper(`rgb(${px[0]},${px[1]},${px[2]})`);
        }
      }
    })().catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      task?.destroy();
    };
  }, [pdfUrl]);

  // Where each line starts, where the body begins, and how far down the paper each line gets it.
  const plan = useMemo(() => {
    if (!source || !pages) return null;
    const lines = source.split("\n");
    const starts: number[] = [];
    let at = 0;
    for (const line of lines) {
      starts.push(at);
      at += line.length + 1;
    }
    const body = Math.max(0, lines.findIndex((l) => /\\begin\s*\{document\}/.test(l)));
    // front[i]: after line i is typed, the paper is uncovered down to [page, points from its top]
    const front: [number, number][] = [];
    let page = 0;
    let y = 0;
    const exact = !!sync && sync.some((s) => s);
    const total = pages.reduce((sum, p) => sum + p.h, 0);
    lines.forEach((_, i) => {
      if (exact) {
        const s = sync![i];
        if (s && s[0] <= pages.length && (s[0] > page || (s[0] === page && s[1] > y))) [page, y] = s;
      } else if (i > body) {
        let left = ((i - body) / Math.max(1, lines.length - 1 - body)) * total; // as far down the paper as through the body
        page = 1;
        while (page < pages.length && left > pages[page - 1].h) left -= pages[page++ - 1].h;
        y = Math.min(left, pages[page - 1].h);
      }
      front.push([page, y]);
    });
    if (front.length) front[front.length - 1] = [pages.length, pages[pages.length - 1].h]; // the last line finishes the paper
    return { lines, starts, bodyAt: starts[body] ?? 0, front, exact };
  }, [source, pages, sync]);

  // Start by itself once everything is in (unless less motion is preferred).
  const ready = plan !== null;
  useEffect(() => {
    if (!ready || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const frame = requestAnimationFrame(() => setPlaying(true));
    return () => cancelAnimationFrame(frame);
  }, [ready]);

  // The typing: a whole paper takes about 45 seconds, with the preamble (which sets nothing) hurried through.
  useEffect(() => {
    if (!plan || !source || !playing) return;
    let frame = 0;
    let last = performance.now();
    let typed = typedRef.current >= source.length ? 0 : typedRef.current;
    const rate = Math.max(70, source.length / 45);
    const tick = (now: number) => {
      const dt = Math.min(100, now - last);
      last = now;
      typed = Math.min(source.length, typed + (rate * speed * (typed < plan.bodyAt ? 7 : 1) * dt) / 1000);
      if (Math.floor(typed) !== typedRef.current) {
        typedRef.current = Math.floor(typed);
        setN(typedRef.current);
      }
      if (typed >= source.length) return setPlaying(false);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [plan, source, playing, speed]);

  useModal(root);
  // Keys, and the page behind stays put.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === " " && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        setPlaying((on) => !on);
      }
    };
    window.addEventListener("keydown", onKey);
    root.current?.focus(); // so the keys land here, not on the button that opened it
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = before;
    };
  }, [onClose]);

  // The line being typed, and how far the paper is uncovered.
  let line = 0;
  if (plan) {
    let lo = 0;
    let hi = plan.starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (plan.starts[mid] <= n) lo = mid;
      else hi = mid - 1;
    }
    line = lo;
  }
  const done = !!source && n >= source.length;
  const [frontPage, frontY] = plan ? (done ? plan.front[plan.front.length - 1] : line > 0 ? plan.front[line - 1] : [0, 0]) : [0, 0];

  // Follow the typing, and the edge of what's typeset.
  useEffect(() => {
    const pre = sourcePane.current;
    if (pre) pre.scrollTop = pre.scrollHeight;
  }, [line]);
  useEffect(() => {
    const pane = pdfPane.current;
    const canvas = canvases.current[frontPage - 1];
    if (!pane || !canvas || !pages) return;
    const edge = (canvas.parentElement?.offsetTop ?? 0) + frontY * pages[frontPage - 1].scale;
    pane.scrollTop = Math.max(0, edge - pane.clientHeight * 0.62);
  }, [frontPage, frontY, pages]);

  const scrub = (to: number) => {
    setPlaying(false); // dragging the bar takes over; \play carries on from there
    typedRef.current = to;
    setN(to);
  };

  return (
    <div ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`Replay of ${title}`} className="fixed inset-0 z-[60] flex flex-col bg-ink text-paper outline-none">
      <header className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-rule px-4 py-2.5">
        <p className="min-w-0 flex-1 truncate font-mono text-[13px] text-muted">
          \replay <span className="ml-2 text-[16px] text-paper">{title}</span>
        </p>
        <div className="flex items-center gap-2">
          <button type="button" className={`${BTN} ${playing ? "" : "border-accent text-accent"}`} disabled={!plan} onClick={() => setPlaying((on) => !on)}>
            {playing ? "\\pause" : done ? "\\again" : "\\play"}
          </button>
          {[1, 2, 4].map((s) => (
            <button key={s} type="button" aria-pressed={speed === s} className={`${BTN} px-2 ${speed === s ? "border-accent text-accent" : ""}`} onClick={() => setSpeed(s)}>
              {s}×
            </button>
          ))}
          <button type="button" className={BTN} onClick={onClose} aria-label="Close the replay">
            ✕
          </button>
        </div>
      </header>
      <input
        type="range"
        aria-label="Where in the replay"
        min={0}
        max={source?.length ?? 1}
        value={n}
        onChange={(e) => scrub(Number(e.target.value))}
        disabled={!plan}
        className="h-1.5 w-full shrink-0 cursor-pointer accent-[var(--color-accent)]"
      />

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* the source, typing itself */}
        <pre
          ref={sourcePane}
          aria-hidden="true"
          className="h-[36%] shrink-0 overflow-y-auto whitespace-pre-wrap break-words border-b border-rule bg-panel px-5 py-4 font-mono text-[13.5px] leading-6 text-paper [scrollbar-width:thin] lg:h-auto lg:w-[44%] lg:border-b-0 lg:border-r"
        >
          {plan ? (
            <>
              {plan.lines.slice(0, line).map((text, i) => (
                <TypedLine key={i} text={text} />
              ))}
              {plan.lines[line]?.slice(0, n - plan.starts[line])}
              {!done && <span className="locus-caret ml-px inline-block h-4 w-[2px] translate-y-0.5 bg-accent" />}
            </>
          ) : (
            <span className="text-muted">{failed ? "% this paper couldn't be loaded." : <><Rose label={null} /> % finding the source…</>}</span>
          )}
        </pre>

        {/* the paper, uncovered as its lines arrive */}
        <div ref={pdfPane} className="locus-desk relative min-h-0 flex-1 overflow-y-auto px-6 py-6">
          {pages?.map((p, i) => {
            const k = i + 1;
            const cover = k < frontPage ? null : k === frontPage ? Math.min(p.h, frontY + LEAD) * p.scale : 0; // where the cover starts (null: no cover)
            return (
              <div key={k} className="relative mx-auto mb-6 overflow-hidden shadow-[0_10px_40px_rgba(0,0,0,0.45)]" style={{ width: p.w * p.scale, height: p.h * p.scale, background: paper }}>
                <canvas
                  ref={(el) => {
                    canvases.current[i] = el;
                  }}
                  className="block h-full w-full"
                />
                {cover !== null && !done && (
                  <>
                    <div className="absolute inset-x-0 bottom-0" style={{ top: cover, background: paper }} />
                    {k === frontPage && <div className="absolute inset-x-0 h-[2px] bg-[#ffc53d]" style={{ top: cover }} />}
                  </>
                )}
              </div>
            );
          })}
          {!pages && !failed && <Waiting className="p-6">% setting the pages out…</Waiting>}
        </div>
      </div>

      <footer className="flex shrink-0 items-center justify-between gap-4 border-t border-rule px-4 py-2 font-mono text-[12px] text-muted">
        <span>{plan ? (done ? "∎ the paper, as published" : `line ${line + 1} of ${plan.lines.length}`) : <Rose />}</span>
        <span className="hidden sm:inline">{plan && !plan.exact ? "% an older paper: the page keeps pace with the source, roughly" : "space pauses, esc closes"}</span>
      </footer>
    </div>
  );
}
