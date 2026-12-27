"use client";

import { useRef, type ReactNode } from "react";
import LocusMark from "@/components/LocusMark";
import { Demo, usePlayer, useToday, type Beat } from "@/components/about/Player";
import Rose from "@/components/Rose";
import { countWords } from "@/lib/tex/words";

// The about page's first demo: the editor and its pdf, side by side, playing a short script.
// Someone types; a second after they stop, the page is typeset. A typo leaves the last good pdf up,
// with the editor's real error message; fixing it compiles again. Everything is worked out from the
// player's time t, so it can be paused and stepped through.

// KaTeX for the page, rendered on the server (so this page ships no KaTeX code).
export type CompileMath = { basel: string; sGt1: string; zeta: string };

const START = String.raw`\documentclass{article}
\usepackage{amsmath, amssymb, amsthm}
\newtheorem{theorem}{Theorem}

\title{}
\author{you}

\begin{document}
\maketitle


\end{document}`;

const PAUSE_MS = 1000; // the editor compiles once typing has paused this long
// Compile times below are what the real editor shows for a short paper once the engine is warm (about 0.5–0.6 s).
const SELECT_MS = 450; // how long a selection shows before it's typed over

type Edit = { at: number; pos: number; del: number; text: string; times: number[]; before: string };
type Compile = { start: number; end: number; ok: boolean; level: number };

// The script: what gets typed when, and what each compile shows. Worked out once, the same on every visit.
function script() {
  const edits: Edit[] = [];
  const compiles: Compile[] = [];
  const ends: number[] = []; // when each beat ends
  const marks: Record<string, number> = {}; // moments the log mentions
  let doc = START;
  let clock = 0;
  let level = 0;

  const type = (lead: number, find: string, text: string, ms: number, opts: { offset?: number; replace?: number } = {}) => {
    const at = clock + lead;
    const pos = doc.indexOf(find) + (opts.offset ?? find.length);
    const del = opts.replace ?? 0;
    const times: number[] = [];
    let k = at + (del ? SELECT_MS : 0);
    for (let i = 0; i < text.length; i++) {
      const jitter = 0.75 + ((i * 7919) % 11) / 20; // uneven, like real typing
      k += ms * jitter * (text[i - 1] === "\n" ? 3.4 : text[i - 1] === " " ? 1.3 : 1);
      times.push(Math.round(k));
    }
    edits.push({ at, pos, del, text, times, before: doc });
    doc = doc.slice(0, pos) + text + doc.slice(pos + del);
    clock = times.length ? times[times.length - 1] : at;
  };
  const jump = (lead: number, find: string, offset: number) => {
    const at = clock + lead;
    edits.push({ at, pos: doc.indexOf(find) + offset, del: 0, text: "", times: [], before: doc });
    clock = at;
  };
  const compile = (ms: number, ok: boolean) => {
    const start = clock + PAUSE_MS;
    if (ok) level++;
    compiles.push({ start, end: start + ms, ok, level });
    clock = start + ms;
  };
  const hold = (ms: number) => {
    clock += ms;
    ends.push(clock);
  };

  type(500, "\\title{", "On the Basel problem", 72);
  marks.typed1 = clock;
  compile(600, true);
  hold(1700);

  type(300, "\\maketitle\n\n", String.raw`\section{The sum}
Euler showed that
\[ \sum_{n=1}^{\infty} \frac{1}{n^2} = \frac{\pi^2}{6}. \]`, 42);
  marks.typed2 = clock;
  compile(500, true);
  hold(2600);

  type(300, String.raw`\frac{\pi^2}{6}. \]`, String.raw`

\begin{theorem}
For $s > 1$, $\zeat(s) = \prod_p (1 - p^{-s})^{-1}$.
\end{theorem}
`, 40);
  marks.typed3 = clock;
  compile(400, false);
  hold(3600);

  marks.jump = clock + 500;
  jump(500, "\\zeat", 1);
  type(400, "\\zeat", "zeta", 115, { offset: 1, replace: 4 });
  compile(600, true);
  hold(3300);

  return { edits, compiles, ends, marks, final: doc };
}
const SCRIPT = script();

const [C1, C2, C3, C4] = SCRIPT.compiles;
const starts = [0, ...SCRIPT.ends.slice(0, -1)];
const into = (beat: number, at: number) => at - starts[beat];
const secs = (c: Compile) => ((c.end - c.start) / 1000).toFixed(1);

const BEATS: Beat[] = [
  {
    title: "type a title",
    ms: SCRIPT.ends[0],
    log: [
      [200, "the paper's open. \\title{} is empty"],
      [into(0, SCRIPT.marks.typed1), "you stop typing"],
      [into(0, C1.start), "a second later: compiling"],
      [into(0, C1.end), `1 page, compiled in ${secs(C1)}s`],
    ],
  },
  {
    title: "keep writing",
    ms: SCRIPT.ends[1] - SCRIPT.ends[0],
    log: [
      [300, "a section, a sentence, an equation"],
      [1800, "nothing recompiles while you type"],
      [into(1, SCRIPT.marks.typed2), "a pause"],
      [into(1, C2.end), `typeset. compiled in ${secs(C2)}s`],
    ],
  },
  {
    title: "make a typo",
    ms: SCRIPT.ends[2] - SCRIPT.ends[1],
    log: [
      [300, "a theorem, with \\zeat for \\zeta"],
      [into(2, C3.end), "it doesn't compile"],
      [into(2, C3.end) + 500, "the last good pdf stays up"],
      [into(2, C3.end) + 1100, "and the error names the line, and the fix"],
    ],
  },
  {
    title: "fix it",
    ms: SCRIPT.ends[3] - SCRIPT.ends[2],
    log: [
      [into(3, SCRIPT.marks.jump) - 200, "go to line"],
      [into(3, SCRIPT.marks.jump) + 500, "\\zeat becomes \\zeta"],
      [into(3, C4.end), `compiled in ${secs(C4)}s. that's the whole loop`],
    ],
  },
];

// ---------- what's on screen at time t ----------

function stateAt(t: number) {
  let doc = START;
  let cursor = START.indexOf("\\title{") + 7;
  let selection: [number, number] | null = null;
  let lastKey = -Infinity;
  for (const e of SCRIPT.edits) {
    if (t < e.at) break;
    const typed = e.times.filter((k) => k <= t).length;
    if (typed) lastKey = e.times[typed - 1];
    if (e.del && typed === 0) {
      doc = e.before;
      selection = [e.pos, e.pos + e.del];
      cursor = e.pos + e.del;
    } else {
      doc = e.before.slice(0, e.pos) + e.text.slice(0, typed) + e.before.slice(e.pos + e.del);
      cursor = e.pos + typed;
      selection = null;
    }
  }
  const compiling = SCRIPT.compiles.find((c) => c.start <= t && t < c.end) ?? null;
  const done = SCRIPT.compiles.filter((c) => c.end <= t);
  const last = done[done.length - 1] ?? null;
  const good = done.filter((c) => c.ok);
  const lastGood = good[good.length - 1] ?? null;
  const next = SCRIPT.compiles.find((c) => c.start > t);
  const waiting = next && t >= next.start - PAUSE_MS ? next.start - t : null; // typing paused: ms until it compiles
  return {
    doc,
    cursor,
    selection,
    typing: t - lastKey < 260,
    compiling,
    level: lastGood?.level ?? 0,
    lastGood,
    error: last && !last.ok ? last : null,
    waiting,
    pressing: t >= SCRIPT.marks.jump - 260 && t < SCRIPT.marks.jump + 60, // the error's "go to line" being clicked
  };
}
type State = ReturnType<typeof stateAt>;

// ---------- the editor ----------

// The editor's colors (lib/editor/latex.ts): \commands blue, \begin \end green, environment names violet,
// section titles bold gold, math cyan with orange delimiters, numbers magenta, braces gray.
const C = {
  plain: "text-paper",
  cmd: "text-hue-blue",
  control: "text-hue-green",
  env: "text-hue-violet",
  headingCmd: "font-bold text-hue-blue",
  heading: "font-bold text-accent",
  math: "text-hue-cyan",
  mathDelim: "text-hue-orange",
  num: "text-hue-magenta",
  brace: "text-muted",
  comment: "italic text-muted",
};
type Seg = { from: number; to: number; cls: string };

// A small LaTeX colorer: the same rules as the editor's, for the bits of LaTeX in this script.
function highlight(src: string): Seg[] {
  const segs: Seg[] = [];
  let i = 0;
  let close: string | null = null; // inside math: what ends it
  const push = (to: number, cls: string) => {
    if (to > i) segs.push({ from: i, to, cls });
    i = to;
  };
  while (i < src.length) {
    const rest = src.slice(i);
    let m: RegExpExecArray | null;
    if (close) {
      if (rest.startsWith(close)) {
        push(i + close.length, C.mathDelim);
        close = null;
      } else if ((m = /^\\[a-zA-Z@]+\*?|^\\./.exec(rest))) push(i + m[0].length, C.cmd);
      else if (/^[{}]/.test(rest)) push(i + 1, C.brace);
      else if (/^[&^_]/.test(rest)) push(i + 1, C.mathDelim);
      else if ((m = /^\d+(?:\.\d+)?/.exec(rest))) push(i + m[0].length, C.num);
      else if ((m = /^[^\\{}$&^_%\d\]]+/.exec(rest))) push(i + m[0].length, C.math);
      else push(i + 1, C.math);
      continue;
    }
    if ((m = /^%.*/.exec(rest))) push(i + m[0].length, C.comment);
    else if ((m = /^(\\(?:begin|end))(\{?)([^}\n]*)(\}?)/.exec(rest))) {
      push(i + m[1].length, C.control);
      push(i + m[2].length, C.brace);
      push(i + m[3].length, C.env);
      push(i + m[4].length, C.brace);
    } else if ((m = /^\\(?:section|subsection|title|caption)\*?/.exec(rest))) {
      push(i + m[0].length, C.headingCmd);
      if (src[i] === "{") {
        push(i + 1, C.brace);
        const end = src.slice(i).search(/[}\n]/);
        push(end === -1 ? src.length : i + end, C.heading);
        if (src[i] === "}") push(i + 1, C.brace);
      }
    } else if (rest.startsWith("\\[")) {
      push(i + 2, C.mathDelim);
      close = "\\]";
    } else if (rest.startsWith("$")) {
      push(i + 1, C.mathDelim);
      close = "$";
    } else if ((m = /^\\[a-zA-Z@]+\*?|^\\[^a-zA-Z@\s]/.exec(rest))) push(i + m[0].length, C.cmd);
    else if (/^[{}[\]]/.test(rest)) push(i + 1, C.brace);
    else if ((m = /^\d+(?:\.\d+)?/.exec(rest))) push(i + m[0].length, C.num);
    else if ((m = /^[^\\{}[\]$%\d]+/.exec(rest))) push(i + m[0].length, C.plain);
    else push(i + 1, C.plain);
  }
  return segs;
}

// The text cursor: solid while typing, blinking when idle (like the real editor's).
const Caret = ({ typing }: { typing: boolean }) => (
  <span className={`${typing ? "" : "locus-caret"} relative -mx-px inline-block h-[1.1em] w-[2px] translate-y-[0.18em] bg-accent`} />
);

function Editor({ s }: { s: State }) {
  const src = s.doc;
  const segs = highlight(src);
  const lines: ReactNode[][] = [[]];
  const sel = s.selection;
  for (const seg of segs) {
    let a = seg.from;
    while (a < seg.to) {
      if (a === s.cursor && !sel) lines[lines.length - 1].push(<Caret key={`c${a}`} typing={s.typing} />);
      if (src[a] === "\n") {
        lines.push([]);
        a++;
        continue;
      }
      let b = seg.to;
      const nl = src.indexOf("\n", a);
      if (nl !== -1 && nl < b) b = nl;
      for (const cut of [sel?.[0], sel?.[1], s.cursor]) if (cut !== undefined && cut > a && cut < b) b = cut;
      const picked = sel && a >= sel[0] && b <= sel[1];
      lines[lines.length - 1].push(
        <span key={a} className={`${seg.cls} ${picked ? "bg-[color-mix(in_oklab,var(--color-panel),var(--color-paper)_22%)]" : ""}`}>
          {src.slice(a, b)}
        </span>,
      );
      a = b;
    }
  }
  if (s.cursor === src.length && !sel) lines[lines.length - 1].push(<Caret key="end" typing={s.typing} />);
  const before = src.slice(0, s.cursor);
  const line = before.split("\n").length;
  const col = s.cursor - before.lastIndexOf("\n");

  return (
    <div className="flex min-w-0 flex-col border-b border-rule md:h-full md:min-h-0 md:border-b-0 md:border-r">
      <div className="flex h-9 shrink-0 items-end gap-5 border-b border-rule px-4 font-mono text-[14px]">
        <span className="border-b border-accent pb-2 text-paper">\latex</span>
        <span className="pb-2 text-muted">\graphs</span>
        <span className="hidden pb-2 text-muted sm:inline">\images</span>
        <span className="ml-auto pb-2 text-[14px] text-muted">source.tex</span>
      </div>
      <div className="relative min-h-[25rem] flex-1 py-4 font-mono text-[13px] leading-[1.5rem] sm:text-[15px] sm:leading-[1.65rem] md:min-h-0 md:overflow-hidden">
        {lines.map((parts, i) => (
          <div key={i} className={`grid grid-cols-[2.4rem_minmax(0,1fr)] ${i + 1 === line ? "bg-panel" : ""}`}>
            <span className={`select-none pr-3 text-right tabular-nums ${i + 1 === line ? "text-soft" : "text-muted"}`}>{i + 1}</span>
            <span className="whitespace-pre-wrap break-all pr-3">{parts.length ? parts : " "}</span>
          </div>
        ))}
      </div>
      <div className="flex h-8 shrink-0 items-center justify-between gap-3 border-t border-rule px-4 font-mono text-[14px] text-muted">
        <span className="truncate">
          ln {line}, col {col}
          <span className="hidden sm:inline">, {countWords(src)} words</span>
        </span>
        {s.error ? (
          <span className="flex items-center gap-1.5 text-error">
            <span className="h-1.5 w-1.5 rounded-full bg-error" />1 error, line 16
          </span>
        ) : (
          <span className="flex items-center gap-1.5">
            <span className={`h-1.5 w-1.5 rounded-full ${s.lastGood ? "bg-hue-green" : "bg-rule-strong"}`} />
            {s.lastGood ? "compiles" : "not compiled yet"}
          </span>
        )}
      </div>
    </div>
  );
}

// ---------- the pdf ----------

function Pdf({ s, math }: { s: State; math: CompileMath }) {
  const date = useToday();
  const errorLine = SCRIPT.final.split("\n")[15].replace("zeta", "zeat");
  return (
    <div className="flex h-[34rem] min-w-0 flex-col md:h-full md:min-h-0">
      <div className="relative flex h-9 shrink-0 items-center justify-between border-b border-rule px-4 font-mono text-[14px]">
        <span className="text-soft">\pdf</span>
        <span className="flex items-center gap-2 text-[14px] text-muted">
          {s.compiling ? (
            <>
              <Rose label={null} />
              compiling
            </>
          ) : s.lastGood ? (
            `1 page, compiled in ${secs(s.lastGood)}s`
          ) : (
            "not compiled yet"
          )}
        </span>
        {s.compiling && <span aria-hidden="true" className="locus-progress absolute inset-x-0 -bottom-px h-px" />}
      </div>

      {s.error && (
        <div className="shrink-0 border-b border-rule bg-[color-mix(in_oklab,var(--color-ink),var(--color-error)_9%)] px-4 py-3">
          <p className="flex flex-wrap items-baseline gap-x-2 font-mono text-[14px]">
            <span className="h-1.5 w-1.5 shrink-0 -translate-y-px rounded-full bg-error" />
            <span className="text-error">\error</span>
            <span className="text-muted">your latest change didn&apos;t compile: below is the last version that did</span>
          </p>
          <p className="mt-2 text-[15px] leading-6 text-paper">\zeat isn&apos;t a command LaTeX knows. Did you mean \zeta?</p>
          <span
            className={`mt-2 flex w-full items-baseline gap-3 border border-error/60 px-3 py-1.5 font-mono text-[14px] transition-colors ${s.pressing ? "bg-panel" : "bg-ink"}`}
          >
            <span className="shrink-0 text-error">l.16</span>
            <span className="truncate text-soft">{errorLine}</span>
            <span className={`ml-auto shrink-0 ${s.pressing ? "text-accent" : "text-muted"}`}>go to line</span>
          </span>
        </div>
      )}

      <div className="locus-desk locus-desk-dots relative min-h-0 flex-1 overflow-hidden px-4 pt-6 sm:px-8 sm:pt-8">
        {s.level === 0 ? (
          <div className="mx-auto flex aspect-[8.5/11] w-full max-w-[19rem] flex-col items-center justify-center gap-4 border border-dashed border-rule-strong px-8 text-center">
            {s.compiling ? <Rose size="page" pad={false} label={null} className="text-accent" /> : <LocusMark size={30} className="text-accent opacity-60" />}
            <p className="font-mono text-[14px] text-soft">{s.compiling ? "\\compiling" : "\\pdf"}</p>
            <p className="font-mono text-[14px] leading-5 text-muted">your pdf shows up here as you write.</p>
          </div>
        ) : (
          <div className={`mx-auto aspect-[8.5/11] w-full max-w-[31rem] @container bg-white px-[9%] pt-[10%] font-serif text-[#111] shadow-[0_0_0_1px_var(--color-rule)]`} style={{ WebkitTextStroke: 0 }}>
            <div className="text-center">
              <p className="text-[clamp(19px,5cqw,24px)] leading-tight">On the Basel problem</p>
              <p className="mt-3 text-[clamp(14px,3.6cqw,17px)]">you</p>
              <p className="mt-1 min-h-[1.2em] text-[clamp(14px,3.6cqw,17px)]">{date}</p>
            </div>
            {s.level >= 2 && (
              <div key="s1" className="locus-rise mt-8 text-[clamp(14px,3.5cqw,16.5px)] leading-[1.5]">
                <p className="text-[1.2em] font-bold">
                  <span className="mr-3">1</span>The sum
                </p>
                <p className="mt-2">Euler showed that</p>
                <div className="my-3 overflow-hidden [&_.katex-display]:my-2" dangerouslySetInnerHTML={{ __html: math.basel }} />
              </div>
            )}
            {s.level >= 3 && (
              <p key="t1" className="locus-rise text-[clamp(14px,3.5cqw,16.5px)] leading-[1.5]">
                <span className="font-bold">Theorem 1.</span>{" "}
                <em>
                  For <span dangerouslySetInnerHTML={{ __html: math.sGt1 }} />, <span dangerouslySetInnerHTML={{ __html: math.zeta }} />.
                </em>
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// What it's doing, large: nobody presses anything, so this is the thing to watch. The line under it fills while the
// typing has stopped, and the page is typeset when it's full.
function Doing({ s }: { s: State }) {
  const [words, tone] = s.compiling
    ? ["compiling", "text-head"]
    : s.error
      ? ["that broke, so the last good page stays", "text-error"]
      : s.waiting !== null
        ? [`you stopped. compiling in ${(s.waiting / 1000).toFixed(1)}s`, "text-head"]
        : s.typing || !s.lastGood
          ? ["typing", "text-soft"]
          : [`compiled itself in ${secs(s.lastGood)}s`, "text-head"];
  const full = s.compiling ? 1 : s.waiting !== null ? 1 - s.waiting / PAUSE_MS : 0;
  return (
    <div className="relative border-b border-rule px-4 py-5 sm:px-6 sm:py-6">
      <p className={`flex min-h-[1.25em] items-center gap-3 text-[20px] font-bold leading-tight tracking-[-0.02em] tabular-nums sm:text-[30px] ${tone}`}>
        {words}
        {s.compiling && <Rose label={null} />}
      </p>
      <span className="absolute -bottom-px left-0 h-[3px] bg-accent" style={{ width: `${full * 100}%` }} />
    </div>
  );
}

export default function CompileDemo({ math }: { math: CompileMath }) {
  const root = useRef<HTMLElement>(null);
  const p = usePlayer(BEATS, root);
  const s = stateAt(p.t);
  return (
    <Demo
      p={p}
      name="compile"
      rootRef={root}
      wide
      summary="The locus editor and its pdf side by side. A title is typed, and a second after typing stops the page is typeset. A section and an equation follow. A theorem with a typo, \zeat, doesn't compile: the last good pdf stays up, and the error says line 16 and suggests \zeta. Fixing it compiles again."
    >
      <Doing s={s} />
      <div className="grid md:h-[44rem] md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <Editor s={s} />
        <Pdf s={s} math={math} />
      </div>
    </Demo>
  );
}
