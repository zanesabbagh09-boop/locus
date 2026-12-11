"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import Bloom3D from "@/components/Bloom3D";
import { FIELDS, fieldHex } from "@/lib/fields";
import { useFieldColors } from "@/lib/fieldColors";

// What locus is, shown rather than told: the about page's compile demo, small.
// A few lines of LaTeX type themselves; beside them the page typesets as they arrive (the heading once its
// line is written, then the sentence, then the formula); when the paper is done the flower beside it opens,
// the way a published paper joins Discover. Then it starts over. It only runs while it's on screen, and
// people who prefer less motion see it finished and still.

const SOURCE = String.raw`\section{A result}
The reciprocal squares add up to
\[ \sum_{n=1}^{\infty} \frac{1}{n^2} = \frac{\pi^2}{6} \]`;
const LINES = SOURCE.split("\n");
const AFTER = [LINES[0].length, LINES[0].length + 1 + LINES[1].length, SOURCE.length]; // how many characters in each line is done
const FORMULA = katex.renderToString(String.raw`\sum_{n=1}^{\infty} \frac{1}{n^2} = \frac{\pi^2}{6}`, { displayMode: true, throwOnError: false });
const HOLD = 90; // steps to rest on the finished paper before starting over (about 3.5 s)
const STEP_MS = 40;

// The source so far, with its \commands in the editor's blue.
function Typed({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\\[a-zA-Z]+|\\\[|\\\])/).map((piece, i) =>
        /^\\/.test(piece) ? (
          <span key={i} className="text-hue-blue">
            {piece}
          </span>
        ) : (
          <span key={i}>{piece}</span>
        ),
      )}
    </>
  );
}

const STEP = "font-mono text-[12.5px] text-muted";

export default function HowItWorks({ heading, note, actions, onHide }: { heading: string; note?: string; actions?: ReactNode; onHide?: () => void }) {
  useFieldColors(); // (redraw in someone's own field colors when they change them)
  const [tick, setTick] = useState(SOURCE.length + 1); // typed characters, then the rest; starts finished (what the server draws)
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timer: number | undefined;
    const run = () => {
      if (timer === undefined) timer = window.setInterval(() => setTick((t) => (t >= SOURCE.length + HOLD ? 0 : t + 1)), STEP_MS);
    };
    const stop = () => {
      window.clearInterval(timer);
      timer = undefined;
    };
    const watcher = new IntersectionObserver((entries) => (entries.some((e) => e.isIntersecting) && !document.hidden ? run() : stop()));
    watcher.observe(el);
    const onShow = () => (document.hidden ? stop() : run());
    document.addEventListener("visibilitychange", onShow);
    return () => {
      stop();
      watcher.disconnect();
      document.removeEventListener("visibilitychange", onShow);
    };
  }, []);

  const typed = Math.min(tick, SOURCE.length);
  const done = typed >= SOURCE.length;
  return (
    <div ref={root} className="locus-box locus-still px-5 py-6 sm:px-8">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <p className="font-mono text-[13px] text-muted">
          \locus <span className="text-muted">% {note ?? "what this is"}</span>
        </p>
        {onHide && (
          <button type="button" onClick={onHide} className="font-mono text-[12px] text-muted underline-offset-4 transition-colors hover:text-paper hover:underline">
            hide this
          </button>
        )}
      </div>
      <h2 className="mt-3 max-w-3xl text-[28px] leading-[1.15] text-paper sm:text-[36px]">{heading}</h2>

      <div className="mt-7 grid items-stretch gap-x-3 gap-y-5 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto_190px]">
        {/* 1: the source, typing itself */}
        <div className="flex min-w-0 flex-col">
          <p className={STEP}>1 · you write LaTeX</p>
          <pre aria-hidden="true" className="mt-2 min-h-[150px] flex-1 overflow-hidden whitespace-pre-wrap break-words border border-rule bg-panel px-4 py-3 font-mono text-[13.5px] leading-7 text-paper">
            <Typed text={SOURCE.slice(0, typed)} />
            {!done && <span className="locus-caret ml-px inline-block h-4 w-px translate-y-0.5 bg-accent" />}
          </pre>
        </div>
        <span aria-hidden="true" className="hidden self-center pt-6 font-mono text-accent lg:block">
          →
        </span>
        {/* 2: the page, typesetting as the lines arrive */}
        <div className="flex min-w-0 flex-col">
          <p className={STEP}>2 · the page typesets as you type</p>
          <div className="mt-2 min-h-[150px] flex-1 overflow-hidden bg-white px-5 py-4 font-serif text-[#111111] shadow-[0_10px_40px_rgba(0,0,0,0.45)]" style={{ WebkitTextStroke: 0 }}>
            {typed >= AFTER[0] && <p className="locus-fade-fast text-[17px] font-bold">1&nbsp;&nbsp;A result</p>}
            {typed >= AFTER[1] && <p className="locus-fade-fast mt-1.5 text-[14px] leading-6">The reciprocal squares add up to</p>}
            {typed >= AFTER[2] && <div className="locus-fade-fast text-[14px] [&_.katex-display]:my-1" dangerouslySetInnerHTML={{ __html: FORMULA }} />}
          </div>
        </div>
        <span aria-hidden="true" className="hidden self-center pt-6 font-mono text-accent lg:block">
          →
        </span>
        {/* 3: published: the flower opens */}
        <div className="flex flex-col items-center">
          <p className={`self-start lg:self-auto ${STEP}`}>3 · publish, and it joins the flower</p>
          <Bloom3D size={170} height={140} title="A flower that opens when the paper is done" petals={FIELDS.map((f) => ({ key: f, color: fieldHex(f), open: done ? 1 : 0.1 }))} />
        </div>
      </div>
      <p className="sr-only">You write LaTeX, the page typesets as you type, and a published paper joins the flower on Discover.</p>
      {actions && <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">{actions}</div>}
    </div>
  );
}
