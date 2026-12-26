"use client";

import type { CSSProperties, ReactNode } from "react";
import type { DesignSettings } from "@/lib/design/buildCompileInput";
import { withSource, type InSource } from "@/lib/design/inSource";
import {
  ALIGNMENTS,
  FONTS,
  LINE_SPACINGS,
  MARGINS,
  ORIENTATIONS,
  PAGE_SWATCHES,
  PAPERS,
  PARAGRAPH_SPACINGS,
  SIZES,
  TEXT_SWATCHES,
  type Swatch,
} from "@/lib/design/options";
import { CODE, Choice, Heading, SMALL } from "@/components/panelUi";

// \design: everything about how the whole PDF looks, in one place (the toolbar's ⋯ opens it).
// Settings on the left; on the right a sketch of a page that follows them as you change them.

// Graphs drawn as points: their unpicked series in black, or in the paper's field color.
const GRAPH_INKS: { value: "black" | "field"; label: string }[] = [
  { value: "black", label: "black" },
  { value: "field", label: "field color" },
];

const NUMBER =
  "w-24 border border-rule bg-transparent px-3 py-2 font-mono text-sm text-paper outline-none transition-colors placeholder:text-muted focus:border-accent";

// One setting: its name on the left (above it on a narrow panel), the choice on the right. own: what the paper's LaTeX
// says itself, which wins, so there's nothing to choose here.
function Row({ label, own, children }: { label: string; own?: string; children: ReactNode }) {
  return (
    <div className="grid items-center gap-x-4 gap-y-1.5 @md:grid-cols-[8.5rem_minmax(0,1fr)]">
      <span className="font-mono text-[12px] lowercase text-muted">{label}</span>
      {own ? <p className="font-mono text-[13px] text-soft">{own}, set in your LaTeX</p> : <div className="min-w-0">{children}</div>}
    </div>
  );
}

function Group({ cmd, note, children }: { cmd: string; note: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 border-t border-rule pt-5">
      <h3 className="flex flex-wrap items-baseline gap-x-3 font-mono text-[13px]">
        <span className="text-paper">{cmd}</span>
        <span className="text-[12px] text-muted">% {note}</span>
      </h3>
      {children}
    </section>
  );
}

// Ready-made colors as squares, then "any color" (the system picker) showing the current hex.
export function Swatches({ label, swatches, value, onPick }: { label: string; swatches: Swatch[]; value: string; onPick: (v: string) => void }) {
  const isSwatch = swatches.some((s) => s.value.toLowerCase() === value.toLowerCase());
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {swatches.map((s) => {
        const on = s.value.toLowerCase() === value.toLowerCase();
        return (
          <button
            key={s.value}
            type="button"
            title={s.name}
            aria-label={`${label}: ${s.name}`}
            aria-pressed={on}
            onClick={() => onPick(s.value)}
            className={`h-7 w-7 border transition-colors ${on ? "border-accent outline outline-1 outline-offset-2 outline-accent" : "border-rule-strong hover:border-accent"}`}
            style={{ background: s.value }}
          />
        );
      })}
      <label
        title="Any color"
        className={`relative ml-1 flex h-7 cursor-pointer items-center gap-2 border px-2 font-mono text-[12px] transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${isSwatch ? "border-rule text-muted hover:border-accent" : "border-accent text-paper"}`}
      >
        <span className="h-3.5 w-3.5 border border-rule-strong" style={{ background: value }} />
        {value.toLowerCase()}
        <input type="color" value={value} onChange={(e) => onPick(e.target.value)} aria-label={`${label}: any color`} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
      </label>
    </div>
  );
}

// The fonts can't all be shown on screen (they're the PDF's), so the sample uses the nearest web font.
export const FONT_STACK: Record<string, string> = {
  "Computer Modern": "var(--font-cm-serif), serif",
  "Latin Modern": "var(--font-cm-serif), serif",
  Times: '"Times New Roman", Times, serif',
  "Kp-Fonts": 'Palatino, "Palatino Linotype", "Book Antiqua", serif',
  Libertinus: '"Linux Libertine", "Libertinus Serif", Georgia, serif',
  "EB Garamond": '"EB Garamond", Garamond, "Times New Roman", serif',
  Charter: 'Charter, "Bitstream Charter", Georgia, serif',
  Helvetica: "Helvetica, Arial, sans-serif",
  "Fira Sans": '"Fira Sans", Helvetica, Arial, sans-serif',
};

const MM_PER_PT = 0.3528;

// A sketch of page 1, to scale: the paper's shape, its margins, lines of text drawn as bars
// (spaced, aligned and colored like the real ones), and the page number where it will go.
function PageSketch({ d }: { d: DesignSettings }) {
  const landscape = d.pageOrientation === "landscape";
  const [pw, ph] = d.paperSize === "a4paper" ? [210, 297] : [215.9, 279.4]; // mm
  const pageW = landscape ? ph : pw;
  const pageH = landscape ? pw : ph;
  const W = landscape ? 232 : 172; // px on screen
  const s = W / pageW; // px per mm
  const H = pageH * s;
  const margin = (parseFloat(d.pageMargin) || 1) * 25.4 * s;
  const type = (parseFloat(d.fontSize) || 12) * MM_PER_PT * s; // the type size, in px
  const lead = type * 1.25 * (parseFloat(d.lineSpacing) || 1); // one line to the next
  const gap = (parseFloat(d.paragraphSpacing) || 0) * MM_PER_PT * s;
  const thick = Math.max(1, type * 0.55);
  const textW = W - 2 * margin;
  const bottom = H - margin;

  const bars: { x: number; y: number; w: number; h: number; o: number }[] = [];
  const place = (w: number, y: number, align: string, h = thick, o = 0.75, indent = 0) => {
    const x = align === "center" ? (textW - w) / 2 : align === "right" ? textW - w : indent;
    bars.push({ x: margin + x, y, w, h, o });
  };
  let y = margin;
  place(textW * 0.55, y, "center", thick * 1.6, 0.9); // \maketitle: title
  y += lead * 1.8;
  place(textW * 0.25, y, "center"); // author
  y += lead * 2.2;
  place(textW * 0.32, y, "left", thick * 1.3, 0.9); // \section
  y += lead * 1.5;
  const ragged = [1, 0.94, 0.98, 0.9, 0.96];
  const lengths = [5, 4, 6, 3, 5, 4, 6];
  const justify = d.textAlignment === "justify";
  const flushLeft = justify || d.textAlignment === "left";
  outer: for (let p = 0; ; p++) {
    const n = lengths[p % lengths.length];
    for (let i = 0; i < n; i++) {
      if (y + thick > bottom) break outer;
      const last = i === n - 1;
      const indent = i === 0 && p > 0 && flushLeft ? type * 1.5 : 0; // LaTeX indents a new paragraph's first line
      const w = (last ? textW * 0.55 : justify ? textW : textW * ragged[(p + i) % ragged.length]) - indent;
      place(w, y, last && justify ? "left" : d.textAlignment, thick, 0.75, indent);
      y += lead;
    }
    y += gap;
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <div aria-hidden="true" className="relative shadow-[0_0_0_1px_var(--color-rule)]" style={{ width: W, height: H, background: d.backgroundColor }}>
        {bars.map((b, i) => (
          <span key={i} className="absolute" style={{ left: b.x, top: b.y, width: b.w, height: b.h, background: d.textColor, opacity: b.o }} />
        ))}
        {d.showPageNumbers && (
          <span
            className="absolute font-serif leading-none"
            style={{
              top: bottom + (margin - type) / 2,
              left: d.pageNumberPosition === "left" ? margin : d.pageNumberPosition === "right" ? undefined : 0,
              right: d.pageNumberPosition === "right" ? margin : d.pageNumberPosition === "left" ? undefined : 0,
              textAlign: d.pageNumberPosition === "left" || d.pageNumberPosition === "right" ? undefined : "center",
              fontSize: Math.max(6, type * 1.1),
              color: d.textColor,
            }}
          >
            {d.startingPageNumber || "1"}
          </span>
        )}
      </div>
      <div
        className="w-full max-w-[240px] border border-rule px-4 py-3"
        style={{
          background: d.backgroundColor,
          color: d.textColor,
          fontFamily: FONT_STACK[d.fontFamily] ?? "serif",
          textAlign: d.textAlignment as CSSProperties["textAlign"],
          lineHeight: 1.35 * (parseFloat(d.lineSpacing) || 1),
        }}
      >
        <p className="text-[15px] font-bold">Theorem 1.1</p>
        <p className="text-[14px]">Let A be an invertible matrix. Then its determinant is nonzero.</p>
      </div>
    </div>
  );
}

export default function DesignPanel({
  own,
  design: d,
  onChange,
  onBack,
  points,
}: {
  own: InSource;
  design: DesignSettings;
  onChange: (patch: Partial<DesignSettings>) => void;
  onBack: () => void;
  points: boolean; // the paper has a graph drawn in points (made before graphs had one style): only those have an ink
}) {
  return (
    <div className="@container h-full overflow-y-auto px-6 py-5">
      <div className="mx-auto flex max-w-4xl flex-col gap-5">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <Heading cmd="\design" note="how the whole pdf looks" />
          <button type="button" onClick={onBack} className={SMALL}>
            back to {"\\latex"}
          </button>
        </div>

        <div className="grid gap-8 @2xl:grid-cols-[minmax(0,1fr)_15rem]">
          <aside className="order-first @2xl:order-none @2xl:col-start-2 @2xl:row-start-1">
            <div className="@2xl:sticky @2xl:top-0">
              <PageSketch d={withSource(d, own)} />
            </div>
          </aside>

          <div className="flex min-w-0 flex-col gap-7 @2xl:col-start-1 @2xl:row-start-1">
            <Group cmd="\page" note="paper, margins and numbers">
              <Row label="paper" own={own.paper?.replace(/paper$/, "")}>
                <Choice options={PAPERS} value={d.paperSize} onPick={(paperSize) => onChange({ paperSize })} />
              </Row>
              <Row label="orientation" own={own.landscape && "landscape"}>
                <Choice options={ORIENTATIONS} value={d.pageOrientation} onPick={(pageOrientation) => onChange({ pageOrientation })} />
              </Row>
              <Row label="margins" own={own.margins}>
                <Choice options={MARGINS} value={d.pageMargin} onPick={(pageMargin) => onChange({ pageMargin })} />
              </Row>
              <Row label="page numbers">
                <Choice
                  options={[
                    { value: "on", label: "on" },
                    { value: "off", label: "off" },
                  ]}
                  value={d.showPageNumbers ? "on" : "off"}
                  onPick={(v) => onChange({ showPageNumbers: v === "on" })}
                />
              </Row>
              {d.showPageNumbers && (
                <>
                  <Row label="where">
                    <Choice
                      options={[
                        { value: "left", label: "left" },
                        { value: "center", label: "center" },
                        { value: "right", label: "right" },
                      ]}
                      value={d.pageNumberPosition}
                      onPick={(pageNumberPosition) => onChange({ pageNumberPosition })}
                    />
                  </Row>
                  <Row label="first number">
                    <input
                      type="number"
                      min={1}
                      value={d.startingPageNumber}
                      onChange={(e) => onChange({ startingPageNumber: e.target.value })}
                      className={NUMBER}
                    />
                  </Row>
                </>
              )}
            </Group>

            <Group cmd="\type" note="font, size and spacing">
              <Row label="font">
                <select value={d.fontFamily} onChange={(e) => onChange({ fontFamily: e.target.value })} className={`${CODE} @md:max-w-72`}>
                  {FONTS.map((f) => (
                    <option key={f.value} value={f.value} className="bg-ink">
                      {f.label}
                    </option>
                  ))}
                </select>
              </Row>
              <Row label="size" own={own.size?.replace("pt", " pt")}>
                <Choice options={SIZES} value={d.fontSize} onPick={(fontSize) => onChange({ fontSize })} />
              </Row>
              <Row label="line spacing">
                <Choice options={LINE_SPACINGS} value={d.lineSpacing} onPick={(lineSpacing) => onChange({ lineSpacing })} />
              </Row>
              <Row label="between paragraphs">
                <Choice options={PARAGRAPH_SPACINGS} value={d.paragraphSpacing} onPick={(paragraphSpacing) => onChange({ paragraphSpacing })} />
              </Row>
              <Row label="alignment">
                <Choice options={ALIGNMENTS} value={d.textAlignment} onPick={(textAlignment) => onChange({ textAlignment })} />
              </Row>
            </Group>

            <Group cmd="\color" note="the page and the text">
              <Row label="page">
                <Swatches label="Page color" swatches={PAGE_SWATCHES} value={d.backgroundColor} onPick={(backgroundColor) => onChange({ backgroundColor })} />
              </Row>
              <Row label="text">
                <Swatches label="Text color" swatches={TEXT_SWATCHES} value={d.textColor} onPick={(textColor) => onChange({ textColor })} />
              </Row>
            </Group>

            {points && (
              <Group cmd="\graphs" note="graphs drawn as points">
                <Row label="points">
                  <Choice options={GRAPH_INKS} value={d.graphInk ?? "black"} onPick={(graphInk) => onChange({ graphInk })} />
                </Row>
              </Group>
            )}

          </div>
        </div>
      </div>
    </div>
  );
}
