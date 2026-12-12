"use client";
// The toolbar that floats by a selection (in the LaTeX source, or in the PDF preview): bold, italic, underline,
// size, text color, highlight and font for just that text. lib/latex/formatSelection.ts writes the LaTeX.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { SIZES, SIZE_LABELS, activeFormats, unavailable, type Analysis, type Format, type FormatKind } from "@/lib/latex/formatSelection";
import { FRAGMENT_FONTS } from "@/lib/latex/fragmentFonts";
import { FIELDS, FIELD_COLORS_DAY } from "@/lib/fields";

const BTN = "flex h-8 min-w-8 items-center justify-center gap-1 border px-1.5 font-mono text-xs lowercase transition-colors disabled:cursor-not-allowed disabled:opacity-35";
const OFF = "border-transparent text-soft hover:border-accent hover:text-accent";
const ON = "border-accent bg-accent text-ink";
const OPEN = "border-accent text-accent";
const ITEM = "flex w-full items-center justify-between gap-4 px-3 py-1.5 text-left font-mono text-xs text-soft hover:bg-panel hover:text-paper";

// Text colors: black and grey, then the eight field colors (the print ones, which read on white paper).
const TEXT_COLORS = [{ name: "Black", value: "#111111" }, { name: "Grey", value: "#555555" }, ...FIELDS.map((f) => ({ name: f, value: FIELD_COLORS_DAY[f].toUpperCase() }))];
const HIGHLIGHTS = [
  { name: "Yellow", value: "#FFF59D" },
  { name: "Green", value: "#C8E6C9" },
  { name: "Blue", value: "#BBDEFB" },
  { name: "Pink", value: "#F8BBD0" },
  { name: "Orange", value: "#FFE0B2" },
  { name: "Grey", value: "#E0E0E0" },
];

export type Anchor = { left: number; top: number; bottom: number }; // the selection's box, in window coordinates

function Swatches({ colors, value, onPick, label }: { colors: { name: string; value: string }[]; value: string | null; onPick: (v: string | null) => void; label: string }) {
  return (
    <div className="w-[214px] px-2 pb-2">
      <div className="grid grid-cols-5 gap-1.5 py-1">
        {colors.map((c) => (
          <button
            key={c.name}
            type="button"
            title={c.name}
            aria-label={c.name}
            onClick={() => onPick(c.value)}
            className={`h-7 border ${value?.toLowerCase() === c.value.toLowerCase() ? "border-2 border-accent" : "border-rule-strong"}`}
            style={{ background: c.value }}
          />
        ))}
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-2">
        <label className="flex items-center gap-2 font-mono text-[11px] lowercase text-muted">
          <span className="relative h-7 w-9 border border-rule-strong" style={{ background: value ?? "transparent" }}>
            <input type="color" value={value ?? "#888888"} onChange={(e) => onPick(e.target.value.toUpperCase())} aria-label={`${label}: any color`} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
          </span>
          any
        </label>
        {value && (
          <button type="button" onClick={() => onPick(null)} className="font-mono text-[11px] lowercase text-muted hover:text-accent">
            none
          </button>
        )}
      </div>
    </div>
  );
}

function SizeMenu({ value, onPick }: { value: string | null; onPick: (v: string | null) => void }) {
  const [pt, setPt] = useState(value && /pt$/.test(value) ? value.replace("pt", "") : "");
  return (
    <div className="w-[176px] pb-1">
      {SIZES.map((s) => (
        <button key={s} type="button" onClick={() => onPick(s === "normalsize" && !value ? null : s)} className={ITEM}>
          {SIZE_LABELS[s]}
          {value === s && <span className="text-accent">✓</span>}
        </button>
      ))}
      <form
        className="mt-1 flex items-center gap-2 border-t border-rule px-3 pt-2"
        onSubmit={(e) => {
          e.preventDefault();
          const n = Number(pt);
          if (n >= 4 && n <= 120) onPick(`${n}pt`);
        }}
      >
        <input
          inputMode="decimal"
          value={pt}
          onChange={(e) => setPt(e.target.value.replace(/[^\d.]/g, ""))}
          placeholder="custom"
          aria-label="Custom size in points"
          className="h-7 w-full border border-rule bg-transparent px-2 font-mono text-xs text-paper outline-none placeholder:text-muted focus:border-accent"
        />
        <span className="font-mono text-xs text-muted">pt</span>
      </form>
    </div>
  );
}

// A menu that would run past the window's edge moves back inside it (a phone is narrower than a menu or two).
function keepInWindow(el: HTMLDivElement | null) {
  if (!el) return;
  el.style.translate = "";
  const box = el.getBoundingClientRect();
  const over = box.right - (window.innerWidth - 8);
  const under = 8 - box.left;
  if (over > 0) el.style.translate = `${-Math.min(over, box.left - 8)}px 0`;
  else if (under > 0) el.style.translate = `${under}px 0`;
}

export default function SelectionToolbar({ anchor, analysis, onApply, onClose }: { anchor: Anchor; analysis: Analysis; onApply: (f: Format) => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<FormatKind | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  // Escape closes the open menu, then the toolbar; a press outside closes it (the editor or preview handles the rest).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (menu) setMenu(null);
      else onClose();
    };
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [menu, onClose]);
  useEffect(() => {
    const el = ref.current;
    if (el) setSize({ w: el.offsetWidth, h: el.offsetHeight });
  }, [analysis.ok]);

  // Above the selection, or below it when there's no room above; never off the side of the window.
  const gap = 8;
  const above = anchor.top - size.h - gap > 8;
  const top = above ? anchor.top - size.h - gap : anchor.bottom + gap;
  const left = Math.max(8, Math.min(anchor.left, (typeof window === "undefined" ? 1440 : window.innerWidth) - size.w - 8));

  const box = "fixed z-40 border border-rule bg-ink p-1 shadow-[0_12px_40px_rgba(0,0,0,0.4)]";
  if (!analysis.ok) {
    return (
      <div ref={ref} role="status" className={box} style={{ top, left }}>
        <p className="px-2 py-1.5 font-mono text-xs lowercase text-muted">% {analysis.reason}</p>
      </div>
    );
  }
  const sel = analysis.sel;
  const active = activeFormats(sel);
  const value = (k: FormatKind) => (typeof active[k] === "string" ? (active[k] as string) : null);
  const pick = (f: Format) => {
    setMenu(null);
    onApply(f);
  };
  const toggle = (kind: FormatKind, label: string, shortcut: string, face: ReactNode) => {
    const why = unavailable(sel, kind);
    return (
      <button type="button" title={why ?? `${label} (${shortcut})`} aria-label={label} aria-pressed={!!active[kind]} disabled={!!why} onClick={() => pick({ kind })} className={`${BTN} ${active[kind] ? ON : OFF}`}>
        {face}
      </button>
    );
  };
  const opener = (kind: FormatKind, label: string, face: ReactNode, body: ReactNode) => {
    const why = unavailable(sel, kind);
    return (
      <div className="relative">
        <button type="button" title={why ?? label} aria-label={label} aria-expanded={menu === kind} disabled={!!why} onClick={() => setMenu(menu === kind ? null : kind)} className={`${BTN} ${menu === kind ? OPEN : active[kind] ? "border-rule-strong text-paper" : OFF}`}>
          {face}
          <span className="text-[9px] text-muted">▾</span>
        </button>
        {menu === kind && (
          <div ref={keepInWindow} className={`absolute left-0 z-10 border border-rule bg-ink p-1 shadow-[0_12px_40px_rgba(0,0,0,0.4)] ${above ? "bottom-full mb-1.5" : "top-full mt-1.5"}`}>
            <p className="px-3 pb-1 pt-1 font-mono text-xs lowercase text-muted">% {label.toLowerCase()}</p>
            {body}
          </div>
        )}
      </div>
    );
  };
  const color = value("color");
  const highlight = value("highlight");

  return (
    <div ref={ref} role="toolbar" aria-label="Format the selection" className={`${box} flex items-center gap-0.5`} style={{ top, left }} onMouseDown={(e) => e.target instanceof HTMLInputElement || e.preventDefault()}>
      {toggle("bold", "Bold", "⌘B", <span className="font-serif text-[15px] font-bold normal-case">B</span>)}
      {toggle("italic", "Italic", "⌘I", <span className="font-serif text-[15px] italic normal-case">I</span>)}
      {toggle("underline", "Underline", "⌘U", <span className="font-serif text-[15px] normal-case underline underline-offset-2">U</span>)}
      <span className="mx-1 h-5 w-px bg-rule" aria-hidden="true" />
      {opener("size", "Size", <span>{value("size") ? (SIZE_LABELS[value("size")!] ?? value("size")) : "size"}</span>, <SizeMenu value={value("size")} onPick={(v) => pick({ kind: "size", value: v ?? value("size") })} />)}
      {opener(
        "color",
        "Text color",
        <span className="flex flex-col items-center leading-none">
          <span className="font-serif text-[14px] normal-case">A</span>
          <span className="mt-0.5 h-[3px] w-3.5" style={{ background: color ?? "currentColor" }} />
        </span>,
        <Swatches label="Text color" colors={TEXT_COLORS} value={color} onPick={(v) => pick({ kind: "color", value: v })} />,
      )}
      {opener(
        "highlight",
        "Highlight",
        <span className="px-0.5 font-serif text-[14px] normal-case text-[#111]" style={{ background: highlight ?? "#FFF59D" }}>
          ab
        </span>,
        <Swatches label="Highlight" colors={HIGHLIGHTS} value={highlight} onPick={(v) => pick({ kind: "highlight", value: v })} />,
      )}
      {opener(
        "font",
        "Font",
        <span className="max-w-[88px] truncate normal-case">{value("font") ?? "font"}</span>,
        <div className="w-[190px] pb-1">
          {FRAGMENT_FONTS.map((f) => (
            <button key={f.name} type="button" onClick={() => pick({ kind: "font", value: f.name })} className={ITEM}>
              {f.name}
              {value("font") === f.name && <span className="text-accent">✓</span>}
            </button>
          ))}
          {value("font") && (
            <button type="button" onClick={() => pick({ kind: "font", value: null })} className={`${ITEM} border-t border-rule text-muted`}>
              the paper&rsquo;s
            </button>
          )}
        </div>,
      )}
    </div>
  );
}
