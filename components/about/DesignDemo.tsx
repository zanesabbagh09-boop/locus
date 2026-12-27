"use client";

import { memo, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { FONT_STACK } from "@/components/DesignPanel";
import { Choice, Swatches } from "@/components/panel";
import type { DesignSettings } from "@/lib/design/buildCompileInput";
import { contrast } from "@/lib/cover/poster";
import { DEFAULT_DESIGN } from "@/lib/documents/defaults";
import { ALIGNMENTS, FONTS, LINE_SPACINGS, PAGE_SWATCHES, PAPERS, SIZES, TEXT_SWATCHES } from "@/lib/design/options";
import { Demo, usePlayer, useToday, type Beat } from "@/components/about/Player";
import type { CompileMath } from "@/components/about/CompileDemo";

// Under the about page's first demo: one paper, restyled from the \design panel a setting at a time.
// The panel is the real one's parts, and it works: pause, pick anything, and the page follows.

// EB Garamond and Fira Sans are loaded on this page only (app/about/typefaces.ts), so the page can show them.
const FACE: Record<string, string> = {
  ...FONT_STACK,
  "EB Garamond": `var(--font-eb-garamond), ${FONT_STACK["EB Garamond"]}`,
  "Fira Sans": `var(--font-fira-sans), ${FONT_STACK["Fira Sans"]}`,
};

const MARGINS = [
  { value: "0.5in", label: "narrow" },
  { value: "1in", label: "standard" },
  { value: "1.5in", label: "wide" },
];
const NUMBERS = [
  { value: "left", label: "left" },
  { value: "center", label: "center" },
  { value: "right", label: "right" },
];

type Change = { title: string; patch: Partial<DesignSettings>; rows: string[] };
const CHANGES: Change[] = [
  { title: "font: EB Garamond", patch: { fontFamily: "EB Garamond" }, rows: ["font"] },
  { title: "14 pt, and room to breathe", patch: { fontSize: "14pt", lineSpacing: "1.5" }, rows: ["size", "line spacing"] },
  { title: "wide margins, justified", patch: { pageMargin: "1.5in", textAlignment: "justify" }, rows: ["margins", "alignment"] },
  { title: "a navy page, white type", patch: { backgroundColor: "#03061C", textColor: "#FFFFFF" }, rows: ["page", "text"] },
  { title: "Fira Sans, on a4", patch: { fontFamily: "Fira Sans", paperSize: "a4paper", fontSize: "12pt" }, rows: ["font", "paper", "size"] },
  { title: "page numbers on the right", patch: { pageNumberPosition: "right", pageMargin: "1in", lineSpacing: "1.15" }, rows: ["page numbers", "margins", "line spacing"] },
  { title: "any color at all", patch: { backgroundColor: "#1f4e3d", textColor: "#ffffff" }, rows: ["page", "text"] },
  { title: "and back to the default", patch: { ...DEFAULT_DESIGN }, rows: [] },
];
const APPLY_AT = 450; // ms into a beat when its change lands (the row lights up first)
const BEAT_MS = 3400;
const BEATS: Beat[] = CHANGES.map((c, i) => ({
  title: c.title,
  ms: BEAT_MS,
  log:
    i === CHANGES.length - 1
      ? [[APPLY_AT, "same source, every time. only the design changed"]]
      : [[APPLY_AT, c.rows.length ? `${c.rows.join(", ")}: ${describe(c.patch)}` : ""]],
}));

function describe(patch: Partial<DesignSettings>) {
  return Object.values(patch)
    .map((v) => {
      const text = String(v);
      if (text.startsWith("#")) return text.toLowerCase(); // colors as the panel shows them
      if (/^[\d.]+in$/.test(text)) return text.replace("in", " in");
      return text.replace("paper", "");
    })
    .join(", ");
}

// The design after the first n changes.
function designAt(n: number): DesignSettings {
  let d = { ...DEFAULT_DESIGN };
  for (let i = 0; i < n; i++) d = { ...d, ...CHANGES[i].patch };
  return d;
}

function Row({ label, lit, children }: { label: string; lit: boolean; children: ReactNode }) {
  return (
    <div className={`flex flex-col gap-1 py-1 pl-3 pr-2 transition-colors duration-300 ${lit ? "bg-panel" : ""}`}>
      <span className={`font-mono text-[14px] lowercase transition-colors ${lit ? "text-accent" : "text-muted"}`}>{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function Group({ cmd, note, children }: { cmd: string; note: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-0.5">
      <h3 className="flex items-baseline gap-2 px-3 pb-1 font-mono text-[14px]">
        <span className="text-paper">{cmd}</span>
        <span className="text-[14px] text-muted">% {note}</span>
      </h3>
      {children}
    </section>
  );
}

const PAGE_TEXT = {
  intro:
    "In 1734 Euler found the exact value of a sum that had resisted Leibniz and the Bernoullis for decades. The answer was as surprising then as it is now:",
  after:
    "His idea was to treat sin x / x as a polynomial with infinitely many roots, and to compare its coefficients with those of its power series.",
  primes:
    "Every positive integer factors into primes in exactly one way, and the product formula is that fact written as an identity between a sum and a product.",
  sketch:
    "Expanding each factor as a geometric series and multiplying out produces every term exactly once. Setting s = 2 ties Euler's sum to the primes, which is where the story continues: the zeros of the same function still hold the most famous open problem in mathematics.",
};

// The page itself, laid out at its real size in inches and points, then scaled to fit.
// Memoized: the demo's clock re-renders every frame, the page only changes when a setting does.
const Page = memo(function Page({ d, math, fit }: { d: DesignSettings; math: CompileMath; fit: { w: number; h: number } }) {
  const date = useToday();
  const a4 = d.paperSize === "a4paper";
  const W = a4 ? 793.7 : 816; // css px: 96 to the inch
  const H = a4 ? 1122.5 : 1056;
  const k = fit.w > 0 ? Math.min(fit.w / W, fit.h / H) : 0.35;
  const ragged = d.textAlignment !== "justify";
  const indent = d.textAlignment === "justify" || d.textAlignment === "left" ? "1.5em" : "0";
  const p: CSSProperties = { textIndent: indent, marginTop: d.paragraphSpacing };
  const number: CSSProperties =
    d.pageNumberPosition === "left" ? { left: d.pageMargin } : d.pageNumberPosition === "right" ? { right: d.pageMargin } : { left: 0, right: 0, textAlign: "center" };
  return (
    <div className="relative shrink-0 shadow-[0_0_0_1px_var(--color-rule)] transition-[width,height] duration-700" style={{ width: W * k, height: H * k }}>
      <div
        className="absolute left-0 top-0 origin-top-left overflow-hidden transition-[transform,padding,background-color,color,font-size,line-height] duration-700"
        style={{
          width: W,
          height: H,
          transform: `scale(${k})`,
          padding: d.pageMargin,
          background: d.backgroundColor,
          color: d.textColor,
          fontFamily: FACE[d.fontFamily] ?? "serif",
          fontSize: d.fontSize,
          lineHeight: 1.2 * (parseFloat(d.lineSpacing) || 1),
          textAlign: d.textAlignment as CSSProperties["textAlign"],
          hyphens: ragged ? "manual" : "auto",
          WebkitTextStroke: 0,
        }}
      >
        <div style={{ textAlign: "center" }}>
          <p style={{ fontSize: "1.73em", lineHeight: 1.2, marginTop: "0.3in" }}>On the Basel problem</p>
          <p style={{ fontSize: "1.2em", marginTop: "1em" }}>you</p>
          <p style={{ fontSize: "1.2em", marginTop: "0.3em", minHeight: "1.2em" }}>{date}</p>
        </div>
        <p style={{ fontSize: "1.2em", fontWeight: 700, marginTop: "1.6em", textAlign: "left" }}>
          <span style={{ marginRight: "1em" }}>1</span>Introduction
        </p>
        <p style={{ marginTop: "0.6em" }}>{PAGE_TEXT.intro}</p>
        <div className="[&_.katex-display]:my-[0.6em]" dangerouslySetInnerHTML={{ __html: math.basel }} />
        <p style={{ ...p, marginTop: 0 }}>{PAGE_TEXT.after}</p>
        <p style={{ ...p, marginTop: `calc(0.6em + ${d.paragraphSpacing})` }}>
          <b>Theorem 1</b> (Euler)<b>.</b>{" "}
          <i>
            For <span dangerouslySetInnerHTML={{ __html: math.sGt1 }} />, <span dangerouslySetInnerHTML={{ __html: math.zeta }} />.
          </i>
        </p>
        <p style={{ ...p, marginTop: `calc(0.6em + ${d.paragraphSpacing})` }}>{PAGE_TEXT.primes}</p>
        <p style={{ fontSize: "1.2em", fontWeight: 700, marginTop: "1.4em", textAlign: "left" }}>
          <span style={{ marginRight: "1em" }}>2</span>A sketch
        </p>
        <p style={{ marginTop: "0.6em" }}>{PAGE_TEXT.sketch}</p>
        <p className="absolute" style={{ ...number, bottom: `calc(${d.pageMargin} * 0.5)`, fontSize: d.fontSize }}>
          1
        </p>
      </div>
    </div>
  );
});

export default function DesignDemo({ math }: { math: CompileMath }) {
  const root = useRef<HTMLElement>(null);
  const p = usePlayer(BEATS, root);
  const [mine, setMine] = useState<{ design: DesignSettings; plays: number } | null>(null); // what you picked while it was paused
  const box = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const size = new ResizeObserver(([entry]) => setFit({ w: entry.contentRect.width, h: entry.contentRect.height }));
    size.observe(el);
    return () => size.disconnect();
  }, []);

  const landed = p.settled || p.local >= APPLY_AT ? p.beat + 1 : p.beat;
  const playing = useMemo(() => designAt(landed), [landed]);
  const yours = mine !== null && mine.plays === p.plays && p.paused;
  const d = yours ? mine.design : playing;
  const lit = (row: string) => !yours && !p.settled && p.local < 1700 && CHANGES[p.beat].rows.includes(row);
  const pick = (patch: Partial<DesignSettings>) => {
    p.pause();
    const next = { ...d, ...patch };
    // (a page and type too alike to read: whichever wasn't picked gives way)
    if (contrast(next.backgroundColor, next.textColor) < 4.5) {
      const other = contrast(patch.textColor ?? next.backgroundColor, "#FFFFFF") >= 4.5 ? "#FFFFFF" : "#000000";
      if (patch.textColor) next.backgroundColor = other;
      else next.textColor = other;
    }
    setMine({ design: next, plays: p.plays });
  };

  return (
    <Demo
      p={p}
      name="design"
      rootRef={root}
      interactive
      wide
      summary="A paper restyled from the design panel, one setting at a time: EB Garamond, 14 point type with 1.5 line spacing, wide justified margins, a navy page with white type, Fira Sans on A4, page numbers on the right, any color, and back to the default. Pause it and the panel's settings can be changed by hand."
    >
      <div className="grid lg:grid-cols-[20rem_minmax(0,1fr)]">
        <div className="flex flex-col gap-3 border-rule py-4 max-lg:border-t lg:border-r">
          <Group cmd="\page" note="paper, margins, numbers">
            <Row label="paper" lit={lit("paper")}>
              <Choice options={PAPERS} value={d.paperSize} onPick={(paperSize) => pick({ paperSize })} />
            </Row>
            <Row label="margins" lit={lit("margins")}>
              <Choice options={MARGINS} value={d.pageMargin} onPick={(pageMargin) => pick({ pageMargin })} />
            </Row>
            <Row label="page numbers" lit={lit("page numbers")}>
              <Choice options={NUMBERS} value={d.pageNumberPosition} onPick={(pageNumberPosition) => pick({ pageNumberPosition })} />
            </Row>
          </Group>
          <Group cmd="\type" note="font, size, spacing">
            <Row label="font" lit={lit("font")}>
              <select
                value={d.fontFamily}
                onChange={(e) => pick({ fontFamily: e.target.value })}
                aria-label="font"
                className="w-full max-w-56 border border-rule bg-transparent px-2.5 py-1.5 font-mono text-[14px] text-paper outline-none transition-colors focus:border-accent"
              >
                {FONTS.map((f) => (
                  <option key={f.value} value={f.value} className="bg-ink">
                    {f.label}
                  </option>
                ))}
              </select>
            </Row>
            <Row label="size" lit={lit("size")}>
              <Choice options={SIZES} value={d.fontSize} onPick={(fontSize) => pick({ fontSize })} />
            </Row>
            <Row label="line spacing" lit={lit("line spacing")}>
              <Choice options={LINE_SPACINGS} value={d.lineSpacing} onPick={(lineSpacing) => pick({ lineSpacing })} />
            </Row>
            <Row label="alignment" lit={lit("alignment")}>
              <Choice options={ALIGNMENTS} value={d.textAlignment} onPick={(textAlignment) => pick({ textAlignment })} />
            </Row>
          </Group>
          <Group cmd="\color" note="the page and the text">
            <Row label="page" lit={lit("page")}>
              <Swatches label="Page color" swatches={PAGE_SWATCHES} value={d.backgroundColor} onPick={(backgroundColor) => pick({ backgroundColor })} />
            </Row>
            <Row label="text" lit={lit("text")}>
              <Swatches label="Text color" swatches={TEXT_SWATCHES} value={d.textColor} onPick={(textColor) => pick({ textColor })} />
            </Row>
          </Group>
          <p className="px-3 font-mono text-[14px] leading-5 text-muted">
            {yours ? "% yours now. press play to hand it back." : "% press anything here to take over."}
          </p>
        </div>

        <div className="locus-desk locus-desk-dots @container min-w-0 max-lg:order-first" aria-hidden="true">
          <div className="flex h-full flex-col items-center justify-center gap-5 p-5 @xl:flex-row @xl:gap-7 @xl:p-7">
          <div ref={box} className="flex h-[27rem] w-full max-w-[21rem] items-center justify-center @md:h-[40rem] @md:max-w-[31rem]">
            <Page d={d} math={math} fit={fit} />
          </div>
          {/* Up close: the same settings at a size you can read. */}
          <div className="w-full max-w-[16rem] shrink-0 max-sm:hidden">
            <p className="mb-1.5 font-mono text-[14px] text-muted">% up close</p>
            <div
              className="border border-rule px-4 py-3 text-[16px] transition-[background-color,color,line-height] duration-700"
              style={{
                background: d.backgroundColor,
                color: d.textColor,
                fontFamily: FACE[d.fontFamily] ?? "serif",
                lineHeight: 1.35 * (parseFloat(d.lineSpacing) || 1),
                textAlign: d.textAlignment as CSSProperties["textAlign"],
                WebkitTextStroke: 0,
              }}
            >
              <p>
                <b>Theorem 1</b> (Euler)<b>.</b>{" "}
                <i>
                  For <span dangerouslySetInnerHTML={{ __html: math.sGt1 }} />, <span dangerouslySetInnerHTML={{ __html: math.zeta }} />.
                </i>
              </p>
            </div>
            <p className="mt-2 font-mono text-[14px] leading-5 text-muted">
              {FONTS.find((f) => f.value === d.fontFamily)?.label.toLowerCase()}, {d.fontSize.replace("pt", " pt")}, {d.paperSize === "a4paper" ? "a4" : "us letter"}
            </p>
          </div>
          </div>
        </div>
      </div>
    </Demo>
  );
}
