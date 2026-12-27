"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { DesignSettings } from "@/lib/design/buildCompileInput";
import { firstPage, type Piece } from "@/lib/design/firstPage";
import { withSource, type InSource } from "@/lib/design/inSource";
import { DEFAULT_DESIGN } from "@/lib/documents/defaults";
import { contrast } from "@/lib/fieldColors";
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
import { CODE, Choice, ERROR, Foot, HINT, More, Panel, Pick, QUIET, Remove, Row, Section, Swatches } from "@/components/panel";

// \design: how the whole PDF looks (the toolbar's ⋯ opens it). A ready-made look to start from, then the few things
// people change; paper, alignment and page numbers are under "more". Every pick shows in the PDF at once.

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

type Paper = { title: string; author: string; abstract: string; pieces: Piece[] };

// This paper's first page, small: its own words, laid out at the page's real size and scaled to the room there is.
export function SmallPage({ d, paper }: { d: DesignSettings; paper: Paper }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!box.current) return;
    const size = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    size.observe(box.current);
    return () => size.disconnect();
  }, []);
  const [w, h] = d.paperSize === "a4paper" ? [794, 1123] : [816, 1056]; // css px: 96 to the inch
  const [W, H] = d.pageOrientation === "landscape" ? [h, w] : [w, h];
  const indent = d.textAlignment === "justify" ? "1.5em" : 0; // (LaTeX indents a new paragraph only in justified text)
  const side = d.pageNumberPosition;
  return (
    <div ref={box} aria-hidden="true" className="relative w-full overflow-hidden shadow-[0_0_0_1px_var(--color-rule)]" style={{ aspectRatio: `${W} / ${H}`, background: d.backgroundColor }}>
      <div
        className="absolute left-0 top-0 origin-top-left overflow-hidden"
        style={{
          width: W,
          height: H,
          transform: `scale(${width / W})`,
          padding: d.pageMargin,
          color: d.textColor,
          fontFamily: FONT_STACK[d.fontFamily] ?? "serif",
          fontSize: d.fontSize,
          lineHeight: 1.2 * (parseFloat(d.lineSpacing) || 1),
          textAlign: d.textAlignment as CSSProperties["textAlign"],
        }}
      >
        <div className="h-full overflow-hidden">
          <div className="text-center">
            <p style={{ fontSize: "1.73em", marginTop: "1.5em" }}>{paper.title}</p>
            <p style={{ fontSize: "1.2em", margin: "0.8em 0 1.6em" }}>{paper.author}</p>
          </div>
          {paper.abstract && <p style={{ fontSize: "0.9em", padding: "0 2.5em", marginBottom: "1.5em" }}>{paper.abstract}</p>}
          {paper.pieces.map((p, i) =>
            p.kind === "head" ? (
              <p key={i} className="whitespace-pre-wrap" style={{ fontSize: "1.44em", fontWeight: 700, margin: "1em 0 0.6em" }}>{p.text}</p>
            ) : p.kind === "math" ? (
              <p key={i} className="text-center" style={{ margin: "0.8em 0" }}>{p.text}</p>
            ) : (
              <p key={i} style={{ marginBottom: d.paragraphSpacing, textIndent: paper.pieces[i - 1]?.kind === "text" ? indent : 0 }}>{p.text}</p>
            ),
          )}
        </div>
        {d.showPageNumbers && (
          <p className="absolute" style={{ bottom: `calc(${d.pageMargin} / 2)`, left: d.pageMargin, right: d.pageMargin, textAlign: side === "left" ? "left" : side === "right" ? "right" : "center" }}>
            {d.startingPageNumber || "1"}
          </p>
        )}
      </div>
    </div>
  );
}

const same = (a: unknown, b: unknown) => String(a ?? "").toLowerCase() === String(b ?? "").toLowerCase();
const DEFAULTS: DesignSettings = { ...DEFAULT_DESIGN, graphInk: "black" };

export default function DesignPanel({
  own,
  design: d,
  source,
  title,
  author,
  abstract,
  onChange,
  onBack,
  points,
}: {
  own: InSource;
  design: DesignSettings;
  source: string;
  title: string;
  author: string;
  abstract: string;
  onChange: (patch: Partial<DesignSettings>) => void;
  onBack: () => void;
  points: boolean; // the paper has a graph drawn in points (made before graphs had one style): only those have an ink
}) {
  const paper = useMemo(() => ({ title, author, abstract, pieces: firstPage(source) }), [title, author, abstract, source]);
  // Back to what a new paper has: one setting (nothing to press while it's there already), or all of them.
  const isDefault = (key: keyof DesignSettings) => same(d[key] ?? DEFAULTS[key], DEFAULTS[key]);
  const reset = (name: string, ...keys: (keyof DesignSettings)[]) =>
    keys.every(isDefault) ? null : (
      <button type="button" aria-label={`Reset ${name} to default`} onClick={() => onChange(Object.fromEntries(keys.map((k) => [k, DEFAULTS[k]])))} className={QUIET}>
        reset to default
      </button>
    );
  const changed = (Object.keys(DEFAULTS) as (keyof DesignSettings)[]).some((k) => !isDefault(k));
  const ratio = own.pageColor ? 21 : contrast(d.textColor, d.backgroundColor);
  return (
    <Panel
      title="choose how the paper looks"
      cmd="\design"
      foot={
        <Foot action="\done" onPress={onBack} note="% the whole pdf, as you pick">
          {changed && <Remove what="reset all to default" sure="yes, reset" onRemove={() => onChange(DEFAULTS)} />}
        </Foot>
      }
    >
      <Section name="start from a look">
        <div className="grid grid-cols-2 gap-2 @md:grid-cols-4">
          {PRESETS.map((look) => {
            const on = Object.entries(look.design).every(([key, value]) => same(d[key as keyof DesignSettings], value));
            return (
              <button key={look.name} type="button" aria-pressed={on} onClick={() => onChange(look.design)} className={`group/look flex flex-col border text-left transition-colors ${on ? "border-accent" : "border-rule hover:border-rule-strong"}`}>
                <span className="flex w-full flex-1 items-center p-2">
                  <SmallPage d={withSource({ ...d, ...look.design }, own)} paper={paper} />
                </span>
                <span className={`w-full border-t px-2 py-1.5 text-[14px] lowercase leading-4 ${on ? "border-accent text-paper" : "border-rule text-soft group-hover/look:text-paper"}`}>{look.name}</span>
              </button>
            );
          })}
        </div>
      </Section>
      <Row label="font" aside={reset("font", "fontFamily")}>
        <Pick label="Font" value={d.fontFamily} options={FONTS} onPick={(fontFamily) => onChange({ fontFamily })} />
        {own.font && d.fontFamily === "Computer Modern" && <p className={`mt-1.5 ${HINT}`}>{own.font}, set in your LaTeX. pick another font to change it</p>}
      </Row>
      <Row label="text size" own={own.size?.replace("pt", " pt")} aside={reset("text size", "fontSize")}>
        <Choice options={SIZES} value={d.fontSize} onPick={(fontSize) => onChange({ fontSize })} />
      </Row>
      <Row label="page color" own={own.pageColor} aside={reset("page color", "backgroundColor")}>
        <Swatches label="Page color" swatches={PAGE_SWATCHES} value={d.backgroundColor} onPick={(backgroundColor) => onChange({ backgroundColor })} />
      </Row>
      <Row label="text color" aside={reset("text color", "textColor")}>
        <Swatches label="Text color" swatches={TEXT_SWATCHES} value={d.textColor} onPick={(textColor) => onChange({ textColor })} />
        {ratio < 4.5 && (
          <p role="status" className={`mt-1.5 ${ERROR}`}>
            this text is hard to read on this page color
          </p>
        )}
      </Row>
      <Row label="margins" own={own.margins} aside={reset("margins", "pageMargin")}>
        <Choice options={MARGINS} value={d.pageMargin} onPick={(pageMargin) => onChange({ pageMargin })} />
      </Row>
      <Row label="space between lines" own={own.lines} aside={reset("space between lines", "lineSpacing")}>
        <Choice options={LINE_SPACINGS} value={d.lineSpacing} onPick={(lineSpacing) => onChange({ lineSpacing })} />
      </Row>
      <Row label="space between paragraphs" own={own.paragraphs} aside={reset("space between paragraphs", "paragraphSpacing")}>
        <Choice options={PARAGRAPH_SPACINGS} value={d.paragraphSpacing} onPick={(paragraphSpacing) => onChange({ paragraphSpacing })} />
      </Row>
      <More name="more: alignment, paper, page numbers">
        <Row label="text lines up" aside={reset("alignment", "textAlignment")}>
          <Choice options={ALIGNMENTS} value={d.textAlignment} onPick={(textAlignment) => onChange({ textAlignment })} />
        </Row>
        <Row label="paper" own={own.paper?.replace(/paper$/, "")} aside={reset("paper", "paperSize")}>
          <Choice options={PAPERS} value={d.paperSize} onPick={(paperSize) => onChange({ paperSize })} />
        </Row>
        <Row label="orientation" own={own.landscape && "landscape"} aside={reset("orientation", "pageOrientation")}>
          <Choice options={ORIENTATIONS} value={d.pageOrientation} onPick={(pageOrientation) => onChange({ pageOrientation })} />
        </Row>
        <Row label="page numbers" own={own.numbers} aside={reset("page numbers", "showPageNumbers", "pageNumberPosition")}>
          <Choice
            options={[{ value: "off", label: "off" }, ...NUMBER_POSITIONS]}
            value={d.showPageNumbers ? d.pageNumberPosition : "off"}
            onPick={(v) => onChange(v === "off" ? { showPageNumbers: false } : { showPageNumbers: true, pageNumberPosition: v })}
          />
        </Row>
        {(d.showPageNumbers || own.firstNumber) && (
          <Row label="first page number" own={own.firstNumber} aside={reset("first page number", "startingPageNumber")}>
            <input type="number" aria-label="First page number" min={1} value={d.startingPageNumber} onChange={(e) => onChange({ startingPageNumber: e.target.value })} className={`${CODE} w-24!`} />
          </Row>
        )}
        {points && (
          <Row label="graphs drawn as points" aside={reset("graphs drawn as points", "graphInk")}>
            <Choice options={GRAPH_INKS} value={d.graphInk ?? "black"} onPick={(graphInk) => onChange({ graphInk })} />
          </Row>
        )}
      </More>
    </Panel>
  );
}
