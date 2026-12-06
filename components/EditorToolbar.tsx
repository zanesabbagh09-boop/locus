"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { seriesError } from "@/components/GraphsPanel";
import type { GraphSpec } from "@/lib/graphs/types";

// Every toolbar button: a quiet square that lights up gold on hover, and fills in while its menu is open.
const BTN = "flex h-8 min-w-8 items-center justify-center gap-1.5 border px-2 font-mono text-xs lowercase transition-colors";
const OFF = "border-rule text-muted hover:border-accent hover:text-accent";
const ON = "border-accent bg-accent text-ink";
const MENU_ITEM = "flex w-full items-center justify-between gap-4 px-3 py-2 text-left font-mono text-xs lowercase text-soft hover:bg-panel hover:text-paper";

type Option = { value: string; label: string };

// The exact values the document's design settings already use.
const FONTS: Option[] = [
  { value: "Computer Modern", label: "Computer Modern" },
  { value: "Latin Modern", label: "Latin Modern" },
  { value: "Times", label: "Times-style" },
  { value: "Kp-Fonts", label: "Kp-Fonts" },
  { value: "Libertinus", label: "Libertinus" },
  { value: "EB Garamond", label: "EB Garamond" },
  { value: "Charter", label: "Charter" },
  { value: "Helvetica", label: "Helvetica-style" },
  { value: "Fira Sans", label: "Fira Sans" },
];
const SIZES: Option[] = [
  { value: "10pt", label: "10 pt" },
  { value: "11pt", label: "11 pt" },
  { value: "12pt", label: "12 pt" },
  { value: "14pt", label: "14 pt" },
];
const LINE_SPACINGS: Option[] = [
  { value: "1.0", label: "Single" },
  { value: "1.15", label: "1.15" },
  { value: "1.5", label: "1.5" },
  { value: "2.0", label: "Double" },
];
const MARGINS: Option[] = [
  { value: "0.5in", label: "Narrow (0.5 in)" },
  { value: "1in", label: "Standard (1 in)" },
  { value: "1.5in", label: "Wide (1.5 in)" },
];
const PAPERS: Option[] = [
  { value: "letterpaper", label: "US Letter" },
  { value: "a4paper", label: "A4" },
];
const ORIENTATIONS: Option[] = [
  { value: "portrait", label: "Portrait" },
  { value: "landscape", label: "Landscape" },
];
const NUMBER_POSITIONS: Option[] = [
  { value: "center", label: "Bottom center" },
  { value: "left", label: "Bottom left" },
  { value: "right", label: "Bottom right" },
];
type Swatch = { value: string; name: string };
const TEXT_SWATCHES: Swatch[] = [
  { value: "#111111", name: "Black" },
  { value: "#444444", name: "Grey" },
  { value: "#03061C", name: "Ink" },
  { value: "#111184", name: "Blue" },
  { value: "#7A1F1F", name: "Red" },
  { value: "#2F5D3A", name: "Green" },
  { value: "#FFFFFF", name: "White" },
];
const PAGE_SWATCHES: Swatch[] = [
  { value: "#FFFFFF", name: "White" },
  { value: "#FAF7F0", name: "Cream" },
  { value: "#EDEDED", name: "Grey" },
  { value: "#FFF6D6", name: "Ivory" },
  { value: "#E6EEFF", name: "Ice" },
  { value: "#03061C", name: "Navy" },
];

// A toolbar button that opens a small menu. Closes on outside click or Escape.
function ToolButton({
  title,
  children,
  menu,
}: {
  title: string;
  children: ReactNode;
  menu: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        title={title}
        aria-label={title}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`${BTN} ${open ? ON : OFF}`}
      >
        {children}
      </button>
      {open && (
        <div className="absolute left-0 top-full z-30 mt-1 min-w-[210px] border border-rule bg-ink p-1.5 shadow-[0_12px_40px_rgba(0,0,0,0.4)]">
          <p className="px-3 pb-1.5 pt-1 font-mono text-xs lowercase text-faint">% {title.toLowerCase()}</p>
          {menu(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

function OptionList({ options, value, onPick }: { options: Option[]; value: string; onPick: (v: string) => void }) {
  return (
    <>
      {options.map((o) => (
        <button key={o.value} type="button" className={MENU_ITEM} onClick={() => onPick(o.value)}>
          {o.label}
          {o.value === value && <span className="text-accent">✓</span>}
        </button>
      ))}
    </>
  );
}

function ColorMenu({ swatches, value, onPick }: { swatches: Swatch[]; value: string; onPick: (v: string) => void }) {
  return (
    <div className="px-3 pb-2">
      <div className="grid grid-cols-4 gap-2 py-1">
        {swatches.map((s) => (
          <button key={s.value} type="button" onClick={() => onPick(s.value)} className="flex flex-col items-center gap-1">
            <span
              className={`h-8 w-full border ${s.value.toLowerCase() === value.toLowerCase() ? "border-2 border-accent" : "border-rule-strong"}`}
              style={{ background: s.value }}
            />
            <span className="text-[10px] lowercase text-muted">{s.name}</span>
          </button>
        ))}
      </div>
      <label className="mt-2 flex items-center justify-between text-xs lowercase text-muted">
        Custom
        <span className="flex items-center gap-2">
          <span className="font-mono normal-case text-muted">{value}</span>
          <span className="relative h-8 w-12 border border-rule-strong" style={{ background: value }}>
            <input type="color" value={value} onChange={(e) => onPick(e.target.value)} aria-label="Custom color" className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
          </span>
        </span>
      </label>
    </div>
  );
}

function Svg({ children }: { children: ReactNode }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      {children}
    </svg>
  );
}

// A graph can be inserted when it has something to draw and every formula is valid.
// Same checks as the GRAPHS tab, for every kind of series.
function graphIsReady(g: GraphSpec) {
  if (g.series.length === 0 || !(g.xMax > g.xMin)) return false;
  if (g.xLog && !(g.xMin > 0)) return false;
  return g.series.every((s) => seriesError(s) === null);
}

export type EditorToolbarProps = {
  fontFamily: string;
  setFontFamily: (v: string) => void;
  fontSize: string;
  setFontSize: (v: string) => void;
  textColor: string;
  setTextColor: (v: string) => void;
  backgroundColor: string;
  setBackgroundColor: (v: string) => void;
  lineSpacing: string;
  setLineSpacing: (v: string) => void;
  pageMargin: string;
  setPageMargin: (v: string) => void;
  paperSize: string;
  setPaperSize: (v: string) => void;
  pageOrientation: string;
  setPageOrientation: (v: string) => void;
  showPageNumbers: boolean;
  setShowPageNumbers: (v: boolean) => void;
  pageNumberPosition: string;
  setPageNumberPosition: (v: string) => void;
  graphs: GraphSpec[];
  inPaper: string[]; // ids of graphs already in the paper
  onInsertGraph: (g: GraphSpec) => void;
  onOpenGraphs: () => void;
  onAllSettings: () => void;
};

// The row of square buttons above the LaTeX editor: document design + insert a graph at the cursor.
export default function EditorToolbar(p: EditorToolbarProps) {
  const sizeLabel = p.fontSize.replace("pt", "");
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-rule px-3 py-2">
      <ToolButton title="Font" menu={(close) => <OptionList options={FONTS} value={p.fontFamily} onPick={(v) => { p.setFontFamily(v); close(); }} />}>
        <span className="text-sm normal-case">Aa</span>
      </ToolButton>

      <ToolButton title="Font size" menu={(close) => <OptionList options={SIZES} value={p.fontSize} onPick={(v) => { p.setFontSize(v); close(); }} />}>
        <span className="font-mono">{sizeLabel}</span>
      </ToolButton>

      <ToolButton title="Text color" menu={() => <ColorMenu swatches={TEXT_SWATCHES} value={p.textColor} onPick={p.setTextColor} />}>
        <span className="flex flex-col items-center leading-none">
          <span className="text-sm">A</span>
          <span className="mt-0.5 h-1 w-4" style={{ background: p.textColor }} />
        </span>
      </ToolButton>

      <ToolButton title="Page color" menu={() => <ColorMenu swatches={PAGE_SWATCHES} value={p.backgroundColor} onPick={p.setBackgroundColor} />}>
        <span className="h-4 w-3.5 border border-current" style={{ background: p.backgroundColor }} />
      </ToolButton>

      <span className="mx-1 h-6 w-px bg-rule" aria-hidden="true" />

      <ToolButton title="Line spacing" menu={(close) => <OptionList options={LINE_SPACINGS} value={p.lineSpacing} onPick={(v) => { p.setLineSpacing(v); close(); }} />}>
        <Svg><path d="M10 6h10M10 12h10M10 18h10M5 4v16M3 6l2-2 2 2M3 18l2 2 2-2" /></Svg>
      </ToolButton>

      <ToolButton title="Margins" menu={(close) => <OptionList options={MARGINS} value={p.pageMargin} onPick={(v) => { p.setPageMargin(v); close(); }} />}>
        <Svg><rect x="5" y="3" width="14" height="18" /><rect x="8.5" y="6.5" width="7" height="11" strokeDasharray="2 2" /></Svg>
      </ToolButton>

      <ToolButton title="Paper size" menu={(close) => <OptionList options={PAPERS} value={p.paperSize} onPick={(v) => { p.setPaperSize(v); close(); }} />}>
        <span className="font-mono">{p.paperSize === "a4paper" ? "A4" : "LTR"}</span>
      </ToolButton>

      <ToolButton title="Orientation" menu={(close) => <OptionList options={ORIENTATIONS} value={p.pageOrientation} onPick={(v) => { p.setPageOrientation(v); close(); }} />}>
        <Svg>{p.pageOrientation === "landscape" ? <rect x="3" y="6" width="18" height="12" /> : <rect x="6" y="3" width="12" height="18" />}</Svg>
      </ToolButton>

      <ToolButton
        title="Page numbers"
        menu={(close) => (
          <>
            <button type="button" className={MENU_ITEM} onClick={() => p.setShowPageNumbers(!p.showPageNumbers)}>
              Show page numbers
              <span className="text-accent">{p.showPageNumbers ? "✓" : ""}</span>
            </button>
            {p.showPageNumbers && (
              <OptionList options={NUMBER_POSITIONS} value={p.pageNumberPosition} onPick={(v) => { p.setPageNumberPosition(v); close(); }} />
            )}
          </>
        )}
      >
        <span className="font-mono text-sm">#</span>
      </ToolButton>

      <span className="mx-1 h-6 w-px bg-rule" aria-hidden="true" />

      <ToolButton
        title="Insert graph at cursor"
        menu={(close) =>
          p.graphs.length === 0 ? (
            <button type="button" className={MENU_ITEM} onClick={() => { p.onOpenGraphs(); close(); }}>
              No graphs yet: make one →
            </button>
          ) : (
            <>
              {p.graphs.map((g, i) => {
                const ready = graphIsReady(g) && !p.inPaper.includes(g.id);
                return (
                  <button
                    key={g.id}
                    type="button"
                    disabled={!ready}
                    className={`${MENU_ITEM} disabled:cursor-not-allowed disabled:opacity-40`}
                    onClick={() => { p.onInsertGraph(g); close(); }}
                  >
                    {g.title.trim() || `Graph ${i + 1}`}
                    {p.inPaper.includes(g.id) ? <span className="text-muted">in paper ✓</span> : !ready && <span className="text-[#dc322f]">fix it first</span>}
                  </button>
                );
              })}
              <button type="button" className={`${MENU_ITEM} text-muted`} onClick={() => { p.onOpenGraphs(); close(); }}>
                Edit graphs →
              </button>
            </>
          )
        }
      >
        <Svg><path d="M4 20V4M4 20h16M7 15l4-5 3 3 5-7" /></Svg>
        graph
      </ToolButton>

      <button type="button" title="All settings" aria-label="All settings" onClick={p.onAllSettings} className={`${BTN} ${OFF} ml-auto`}>
        ⋯
      </button>
    </div>
  );
}
