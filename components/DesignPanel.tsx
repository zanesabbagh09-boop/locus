"use client";

import type { CSSProperties } from "react";
import type { DesignSettings } from "@/lib/design/buildCompileInput";
import { withSource, type InSource } from "@/lib/design/inSource";
import {
  ALIGNMENTS,
  FONTS,
  LINE_SPACINGS,
  MARGINS,
  NUMBER_POSITIONS,
  ORIENTATIONS,
  PAGE_SWATCHES,
  PAPERS,
  PARAGRAPH_SPACINGS,
  SIZES,
  PRESETS,
  TEXT_SWATCHES,
} from "@/lib/design/options";
import { CODE, Choice, Foot, More, Panel, Pick, Preview, Row, Section, Swatches } from "@/components/panel";

// \design: how the whole PDF looks (the toolbar's ⋯ opens it). A ready-made look to start from, then the few things
// people change; paper, spacing and page numbers are under "more". Every pick shows in the PDF at once.

// Graphs drawn as points: their unpicked series in black, or in the paper's field color.
const GRAPH_INKS: { value: "black" | "field"; label: string }[] = [
  { value: "black", label: "black" },
  { value: "field", label: "field color" },
];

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
function PageSketch({ d, small = false }: { d: DesignSettings; small?: boolean }) {
  const landscape = d.pageOrientation === "landscape";
  const [pw, ph] = d.paperSize === "a4paper" ? [210, 297] : [215.9, 279.4]; // mm
  const pageW = landscape ? ph : pw;
  const pageH = landscape ? pw : ph;
  const W = (landscape ? 1.35 : 1) * (small ? 76 : 116); // px on screen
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
    <div aria-hidden="true" className="relative shrink-0 shadow-[0_0_0_1px_var(--color-rule)]" style={{ width: W, height: H, background: d.backgroundColor }}>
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
  );
}

// A line or two in the chosen type and colors.
function Sample({ d }: { d: DesignSettings }) {
  return (
    <div
      className="min-w-0 flex-1 border border-rule px-4 py-3"
      style={{
        background: d.backgroundColor,
        color: d.textColor,
        fontFamily: FONT_STACK[d.fontFamily] ?? "serif",
        textAlign: d.textAlignment as CSSProperties["textAlign"],
        lineHeight: 1.35 * (parseFloat(d.lineSpacing) || 1),
      }}
    >
      <p className="text-[16px] font-bold">Theorem 1.1</p>
      <p className="text-[15px]">Let A be an invertible matrix. Then its determinant is nonzero.</p>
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
  const seen = withSource(d, own);
  return (
    <Panel title="choose how the paper looks" cmd="\design" foot={<Foot action="\done" onPress={onBack} note="% the whole pdf, as you pick" />}>
      <Section name="start from a look">
        <div className="grid grid-cols-2 gap-2 @md:grid-cols-4">
          {PRESETS.map((look) => {
            const on = Object.entries(look.design).every(([key, value]) => String(d[key as keyof DesignSettings]).toLowerCase() === String(value).toLowerCase());
            const its = { ...d, ...look.design };
            return (
              <button key={look.name} type="button" aria-pressed={on} onClick={() => onChange(look.design)} className={`group/look flex flex-col border text-left transition-colors ${on ? "border-accent" : "border-rule hover:border-rule-strong"}`}>
                <span className="flex w-full items-center justify-center px-2 py-3">
                  <PageSketch d={withSource(its, own)} small />
                </span>
                <span className={`flex w-full items-baseline justify-between gap-2 border-t px-2 py-1.5 text-[13px] lowercase leading-4 ${on ? "border-accent text-paper" : "border-rule text-soft group-hover/look:text-paper"}`}>
                  {look.name}
                  <span aria-hidden="true" className="text-[15px] normal-case" style={{ fontFamily: FONT_STACK[its.fontFamily] }}>
                    Aa
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </Section>
      <Preview>
        <div className="flex w-full items-center gap-4">
          <PageSketch d={seen} />
          <Sample d={seen} />
        </div>
      </Preview>
      <Row label="font">
        <Pick label="Font" value={d.fontFamily} options={FONTS} onPick={(fontFamily) => onChange({ fontFamily })} />
      </Row>
      <Row label="text size" own={own.size?.replace("pt", " pt")}>
        <Choice options={SIZES} value={d.fontSize} onPick={(fontSize) => onChange({ fontSize })} />
      </Row>
      <Row label="page color">
        <Swatches label="Page color" swatches={PAGE_SWATCHES} value={d.backgroundColor} onPick={(backgroundColor) => onChange({ backgroundColor })} />
      </Row>
      <Row label="text color">
        <Swatches label="Text color" swatches={TEXT_SWATCHES} value={d.textColor} onPick={(textColor) => onChange({ textColor })} />
      </Row>
      <Row label="margins" own={own.margins}>
        <Choice options={MARGINS} value={d.pageMargin} onPick={(pageMargin) => onChange({ pageMargin })} />
      </Row>
      <More name="more: spacing, paper, page numbers">
        <Row label="space between lines">
          <Choice options={LINE_SPACINGS} value={d.lineSpacing} onPick={(lineSpacing) => onChange({ lineSpacing })} />
        </Row>
        <Row label="space between paragraphs">
          <Choice options={PARAGRAPH_SPACINGS} value={d.paragraphSpacing} onPick={(paragraphSpacing) => onChange({ paragraphSpacing })} />
        </Row>
        <Row label="text lines up">
          <Choice options={ALIGNMENTS} value={d.textAlignment} onPick={(textAlignment) => onChange({ textAlignment })} />
        </Row>
        <Row label="paper" own={own.paper?.replace(/paper$/, "")}>
          <Choice options={PAPERS} value={d.paperSize} onPick={(paperSize) => onChange({ paperSize })} />
        </Row>
        <Row label="orientation" own={own.landscape && "landscape"}>
          <Choice options={ORIENTATIONS} value={d.pageOrientation} onPick={(pageOrientation) => onChange({ pageOrientation })} />
        </Row>
        <Row label="page numbers">
          <Choice
            options={[{ value: "off", label: "off" }, ...NUMBER_POSITIONS]}
            value={d.showPageNumbers ? d.pageNumberPosition : "off"}
            onPick={(v) => onChange(v === "off" ? { showPageNumbers: false } : { showPageNumbers: true, pageNumberPosition: v })}
          />
        </Row>
        {d.showPageNumbers && (
          <Row label="first page number">
            <input type="number" aria-label="First page number" min={1} value={d.startingPageNumber} onChange={(e) => onChange({ startingPageNumber: e.target.value })} className={`${CODE} w-24!`} />
          </Row>
        )}
        {points && (
          <Row label="graphs drawn as points">
            <Choice options={GRAPH_INKS} value={d.graphInk ?? "black"} onPick={(graphInk) => onChange({ graphInk })} />
          </Row>
        )}
      </More>
    </Panel>
  );
}
