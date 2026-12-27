"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { useMenu } from "@/lib/keyboard";
import { drawingName } from "@/lib/tex/drawingName";

// The editor's tabs (\graphs, \cover, \chemistry, \physics, \images, \references, \design) are all made of these, and
// of nothing of their own. The shape, top to bottom: what you're making in a plain line, the picture of it, the few
// boxes it needs, "more" for the rest, and one filled button held at the foot with a line on where the thing will go.
// Words are plain ("how wide"); a LaTeX command may stand beside one, smaller. Nothing is under 13px.

export const LABEL = "mb-1.5 flex items-baseline justify-between gap-3 font-mono text-[14px] lowercase text-soft";
export const INPUT = "w-full border border-rule bg-transparent min-h-10 px-3 py-2 text-[16px] pointer-coarse:min-h-11 text-paper outline-none transition-colors placeholder:text-muted focus:border-accent aria-invalid:border-error";
export const CODE = `${INPUT} font-mono text-[15px]!`;
export const HINT = "font-mono text-[14px] leading-5 text-muted";
export const ERROR = "font-mono text-[14px] leading-5 text-error";
export const QUIET =
  "text-[15px] lowercase text-soft underline-offset-4 transition-colors pointer-coarse:min-h-10 hover:text-paper hover:underline disabled:opacity-40 disabled:hover:no-underline";
const SLIDER = "w-full accent-[var(--color-accent)]";
export const chip = (on: boolean) => `flex min-h-10 items-center border pointer-coarse:min-h-11 px-2.5 py-1 text-[15px] lowercase transition-colors ${on ? "border-accent text-paper" : "border-rule text-soft hover:border-accent hover:text-paper"}`;

// ---------- the panel ----------

// onEnter: Return in a one-line box presses the button at the foot.
export function Panel({ title, cmd, foot, onEnter, children }: { title: string; cmd: string; foot?: ReactNode; onEnter?: () => void; children: ReactNode }) {
  return (
    <div
      className="flex h-full flex-col"
      onKeyDown={(e) => {
        if (!onEnter || e.key !== "Enter" || e.defaultPrevented || e.nativeEvent.isComposing) return;
        const box = e.target;
        const oneLine = box instanceof HTMLInputElement && !/range|checkbox|color|file|search/.test(box.type);
        if (!oneLine && !(box instanceof HTMLTextAreaElement && (e.metaKey || e.ctrlKey))) return;
        e.preventDefault();
        onEnter();
      }}
    >
      <div className="@container min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6" data-panel={cmd}>
        <div className="mx-auto flex max-w-[720px] flex-col gap-6">
          <h2 className="flex items-baseline justify-between gap-3 text-[19px] leading-6 text-paper">
            {title}
            <span className="font-mono text-[14px] text-muted">{cmd}</span>
          </h2>
          {children}
        </div>
      </div>
      {foot}
    </div>
  );
}

// The panel's one filled button, always in view, and a line under it: where the thing goes. children: a quiet button beside the line.
export function Foot({ action, disabled = false, onPress, note, children }: { action: string; disabled?: boolean; onPress: () => void; note: ReactNode; children?: ReactNode }) {
  return (
    <div className="shrink-0 border-t border-rule px-4 py-3 sm:px-6">
      <div className="mx-auto max-w-[720px]">
        <button type="button" disabled={disabled} onClick={onPress} className={`locus-control locus-primary w-full lowercase ${action.startsWith("\\") ? "font-mono" : ""}`}>
          {action}
        </button>
        <div className="mt-2 flex items-baseline justify-between gap-4">
          <p className={`min-w-0 ${HINT}`} data-goes>
            {note}
          </p>
          {children}
        </div>
      </div>
    </div>
  );
}

// The foot of a tab that makes a thing and puts it in: \insert, or, for one that's in the paper, \update and "take it out".
type InPaper = { at: number | null; line: number; same: (latex: string) => boolean; update: (latex: string) => void; remove: () => void }; // (usePlaced)
export function InsertFoot({ placed, latex, goes, onInsert }: { placed: InPaper; latex: string | null; goes: string; onInsert: (latex: string) => void }) {
  const inPaper = placed.at !== null;
  const same = latex !== null && placed.same(latex);
  return (
    <Foot
      action={inPaper ? "\\update" : "\\insert"}
      disabled={latex === null || same}
      onPress={() => latex !== null && !same && (inPaper ? placed.update(latex) : onInsert(latex))}
      note={inPaper ? `% ${same ? "is" : "stays"} at line ${placed.line}` : goes}
    >
      {inPaper && <Remove key={placed.at} what="take it out" onRemove={placed.remove} />}
    </Foot>
  );
}

// "take it out", then sure or not. (With the editor's tab closed there's no undo.)
export function Remove({ what, label, sure = "yes, take it out", onRemove }: { what: string; label?: string; sure?: string; onRemove: () => void }) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <button type="button" aria-label={label} onClick={() => setAsking(true)} className={`shrink-0 ${QUIET}`}>
        {what}
      </button>
    );
  return (
    <span className="flex shrink-0 gap-3">
      <button
        type="button"
        autoFocus
        onClick={() => {
          setAsking(false);
          onRemove();
        }}
        className={`${QUIET} text-error!`}
      >
        {sure}
      </button>
      <button type="button" onClick={() => setAsking(false)} className={QUIET}>
        keep
      </button>
    </span>
  );
}

// What this tab already put in the paper, and "+ new". Nothing at all until there is something.
export function Placed({ names, at, onOpen, onNew, full = false }: { names: string[]; at: number | null; onOpen: (i: number) => void; onNew: () => void; full?: boolean }) {
  const [all, setAll] = useState(false);
  if (names.length === 0) return null;
  return (
    <nav aria-label="In this paper" className="flex flex-wrap gap-1.5">
      {names.map((name, i) =>
        all || names.length <= 7 || i < 6 || i === at ? (
          <button key={`${i}${name}`} type="button" aria-pressed={at === i} onClick={() => onOpen(i)} className={`${chip(at === i)} normal-case!`}>
            {name}
          </button>
        ) : null,
      )}
      {!all && names.length > 7 && (
        <button type="button" onClick={() => setAll(true)} className={chip(false)}>
          all {names.length}
        </button>
      )}
      {!full && (
        <button type="button" aria-pressed={at === null} onClick={onNew} className={chip(at === null)}>
          + new
        </button>
      )}
    </nav>
  );
}

// ---------- groups ----------

export function Section({ name, aside, children }: { name: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={name}>
      <h3 className={LABEL}>
        {name}
        {aside}
      </h3>
      {children}
    </section>
  );
}

// Put away until wanted.
export function More({ name = "more", open = false, children }: { name?: string; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="group/more border-t border-rule">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 text-[15px] lowercase text-soft transition-colors hover:text-paper [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="w-3 shrink-0 text-muted transition-transform group-open/more:rotate-90">▸</span>
        {name}
      </summary>
      <div className="flex flex-col gap-5 pb-2 pt-2">{children}</div>
    </details>
  );
}

// The picture of what you're making.
export function Preview({ children, tall = false }: { children: ReactNode; tall?: boolean }) {
  return (
    <figure className={`flex ${tall ? "min-h-44" : "min-h-24"} flex-col items-center justify-center gap-2 overflow-x-auto border border-rule bg-ink px-4 py-5 text-paper`} data-preview="">
      {children}
    </figure>
  );
}

// ---------- boxes ----------

// A setting: its name, then what you set it with. cmd: its LaTeX name, small, beside it. own: decided by the paper's LaTeX.
export function Row({ label, cmd, aside, own, children }: { label: string; cmd?: string; aside?: ReactNode; own?: string | false; children: ReactNode }) {
  return (
    <div role="group" aria-label={label}>
      <p className={LABEL}>
        <span>
          {label}
          {cmd && <span className="ml-2 normal-case text-muted">{cmd}</span>}
        </span>
        {aside}
      </p>
      {own ? <p className="font-mono text-[15px] text-soft">{own}, set in your LaTeX</p> : children}
    </div>
  );
}

export function TextBox({
  label,
  cmd,
  value,
  onChange,
  placeholder,
  hint,
  error,
  code = false,
  rows,
  max,
  hideLabel = false,
  onFocus,
}: {
  label: string;
  cmd?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  hint?: ReactNode;
  error?: string | null; // under the box that caused it, in one plain line
  code?: boolean;
  rows?: number; // a box of several lines
  max?: number;
  hideLabel?: boolean;
  onFocus?: (box: HTMLInputElement | HTMLTextAreaElement) => void;
}) {
  const id = useId();
  const box = {
    "aria-label": label,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error || hint ? id : undefined,
    value,
    placeholder,
    maxLength: max,
    onFocus: onFocus && ((e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => onFocus(e.currentTarget)),
    className: `${code ? CODE : INPUT} ${rows ? "field-sizing-content resize-none leading-6" : ""}`,
    ...(code ? { autoComplete: "off", autoCapitalize: "off", autoCorrect: "off", spellCheck: false } : {}),
  };
  return (
    <div>
      {!hideLabel && (
        <p className={LABEL} aria-hidden="true">
          <span>
            {label}
            {cmd && <span className="ml-2 normal-case text-muted">{cmd}</span>}
          </span>
        </p>
      )}
      {rows ? <textarea {...box} rows={rows} style={{ minHeight: `${rows * 1.5 + 1.1}rem` }} onChange={(e) => onChange(e.target.value)} /> : <input {...box} onChange={(e) => onChange(e.target.value)} />}
      {(error || hint) && (
        <p id={id} className={`mt-1.5 ${error ? ERROR : HINT}`}>
          {error || hint}
        </p>
      )}
    </div>
  );
}

// Pick one: a strip of buttons.
export function Choice<T extends string>({ options, value, onPick }: { options: { value: T; label: ReactNode; title?: string }[]; value: T | null; onPick: (v: T) => void }) {
  return (
    <div className="inline-flex max-w-full flex-wrap border border-rule">
      {options.map((o, k) => (
        <button
          key={o.value}
          type="button"
          title={o.title}
          aria-label={o.title && typeof o.label === "string" && o.label.length < 3 ? o.title : undefined}
          aria-pressed={o.value === value}
          onClick={() => onPick(o.value)}
          className={`min-h-10 min-w-10 px-3 text-[15px] lowercase transition-colors pointer-coarse:min-h-11 ${k > 0 ? "border-l border-rule" : ""} ${o.value === value ? "bg-accent text-ink" : "text-soft hover:text-paper"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Pick({ label, value, options, onPick }: { label: string; value: string; options: { value: string; label: string }[]; onPick: (v: string) => void }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onPick(e.target.value)} className={CODE}>
      {options.map((o) => (
        <option key={o.value} value={o.value} className="bg-ink">
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Range({ label, value, min, max, step, onChange, show }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; show: string }) {
  return (
    <label className="block">
      <span className={LABEL}>
        <span>{label}</span>
        <span className="text-muted">{show}</span>
      </span>
      <input type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className={SLIDER} />
    </label>
  );
}

export function Check({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex min-h-10 items-center gap-2.5 text-[15px] lowercase text-soft">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="accent-[var(--color-accent)]" />
      {label}
    </label>
  );
}

// "+ add a line", as wide as the list it adds to.
export function AddButton({ children, disabled, onClick }: { children: ReactNode; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className="locus-control mt-2 w-full lowercase">
      {children}
    </button>
  );
}

export function Cross({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="h-10 w-7 shrink-0 font-mono text-[16px] text-muted transition-colors hover:text-paper">
      ×
    </button>
  );
}

// ---------- colors ----------

const sameColor = (a: string | null, b: string) => a?.toLowerCase() === b.toLowerCase();

// A color as squares, then any color at all. none: the button for "nothing picked" (own: what it is then).
export function Swatches({ label, swatches, value, onPick, none, own }: { label: string; swatches: { value: string; name: string }[]; value: string | null; onPick: (v: string) => void; none?: { label: string; onPick: () => void }; own?: string }) {
  const shown = value ?? own ?? "#888888";
  const listed = value === null || swatches.some((s) => sameColor(value, s.value));
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {none && (
        <button type="button" onClick={none.onPick} aria-pressed={value === null} className={chip(value === null)}>
          {none.label}
        </button>
      )}
      {swatches.map((s) => {
        const on = sameColor(value, s.value);
        return (
          <button
            key={s.value + s.name}
            type="button"
            title={s.name}
            aria-label={`${label}: ${s.name}`}
            aria-pressed={on}
            onClick={() => onPick(s.value)}
            className={`h-10 w-10 border transition-colors pointer-coarse:h-11 pointer-coarse:w-11 ${on ? "border-accent outline outline-1 outline-offset-2 outline-accent" : "border-rule-strong hover:border-accent"}`}
            style={{ background: s.value }}
          />
        );
      })}
      <label
        title="Any color"
        className={`relative ml-1 flex h-10 pointer-coarse:h-11 cursor-pointer items-center gap-2 border px-2 font-mono text-[14px] transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${listed ? "border-rule text-soft hover:border-accent" : "border-accent text-paper"}`}
      >
        <span className="h-4 w-4 border border-rule-strong" style={{ background: shown }} />
        {shown.toLowerCase()}
        <input type="color" value={shown} onChange={(e) => onPick(e.target.value)} aria-label={`${label}: any color`} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
      </label>
    </div>
  );
}

// One small square in a row of a list; pressed, it offers the others.
export function Swatch({ color, colors, name, onPick }: { color: string; colors: string[]; name: string; onPick: (c: string) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useMenu(ref, open, () => setOpen(false));
  return (
    <div ref={ref} className="relative shrink-0">
      <button type="button" aria-label={`Color of ${name}`} aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex h-10 w-8 items-center justify-center">
        <span className="h-4 w-4" style={{ background: color }} />
      </button>
      {open && (
        <div data-menu className="absolute left-0 top-full z-20 flex border border-rule bg-panel px-1 @md:left-auto @md:right-0">
          {colors.map((c, i) => (
            <button
              key={c}
              type="button"
              aria-label={`Color ${i + 1}`}
              aria-pressed={c === color}
              onClick={() => {
                onPick(c);
                setOpen(false);
              }}
              className="flex h-9 w-7 items-center justify-center"
            >
              <span className={`h-4 w-4 ${c === color ? "outline outline-1 outline-offset-2 outline-paper" : ""}`} style={{ background: c }} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------- things to start from ----------

export type Ready = { name: string; also?: string; picture: ReactNode }; // also: other words that find it

// Ready-made ones, as small pictures: the first few, all of them when asked, and a search box when there are many.
export function Gallery({ label, items, at, onPick, first = 4 }: { label: string; items: Ready[]; at: number | null; onPick: (i: number) => void; first?: number }) {
  const [query, setQuery] = useState("");
  const [all, setAll] = useState(false);
  const q = query.trim().toLowerCase();
  const found = items.map((item, i) => ({ item, i })).filter(({ item }) => !q || `${item.name} ${item.also ?? ""}`.toLowerCase().includes(q));
  const few = q || all || items.length <= first ? found : found.slice(0, first);
  return (
    <Section
      name={label}
      aside={
        !q && items.length > first ? (
          <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className={QUIET}>
            {all ? "fewer" : `all ${items.length}`}
          </button>
        ) : null
      }
    >
      {items.length > 6 && (
        <input type="search" aria-label={`Search: ${label}`} value={query} placeholder="search by name" onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === "Enter" && q && found[0] && onPick(found[0].i)} className={`${INPUT} mb-2`} />
      )}
      <div className="grid grid-cols-2 gap-2 @md:grid-cols-4">
        {few.map(({ item, i }) => (
          <button key={item.name} type="button" aria-pressed={at === i} onClick={() => onPick(i)} className={`group/ready flex flex-col border text-left transition-colors ${at === i ? "border-accent" : "border-rule hover:border-rule-strong"}`}>
            <span className="flex h-20 w-full items-center justify-center overflow-hidden px-2 text-paper">{item.picture}</span>
            <span className={`w-full border-t px-2 py-1.5 text-[14px] lowercase leading-4 ${at === i ? "border-accent text-paper" : "border-rule text-soft group-hover/ready:text-paper"}`}>{item.name}</span>
          </button>
        ))}
      </div>
      {found.length === 0 && <p className={HINT}>% nothing called that.</p>}
    </Section>
  );
}

export function Search({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return <input type="search" aria-label={label} value={value} placeholder="search" onChange={(e) => onChange(e.target.value)} className={INPUT} />;
}

// A drawing made ahead of time (scripts/draw-gallery.ts), in the text's color on either theme.
export function Drawing({ of, big = false }: { of: string; big?: boolean }) {
  const src = `url(/drawings/${drawingName(of)}.png)`;
  return <span aria-hidden="true" className={`block bg-current ${big ? "h-32 w-64 max-w-full" : "h-16 w-full"}`} style={{ mask: `${src} center / contain no-repeat`, WebkitMask: `${src} center / contain no-repeat` }} />;
}

// What you type, what you get, what it means.
export function Sheet({ rows, show }: { rows: [string, string][]; show?: (code: string) => ReactNode }) {
  return (
    <div>
      {rows.map(([code, meaning]) => (
        <div key={code} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 border-b border-rule py-2 text-[14px] leading-5">
          <code className="whitespace-pre-wrap font-mono text-soft">{code}</code>
          {show?.(code)}
          <span className="text-muted">{meaning}</span>
        </div>
      ))}
    </div>
  );
}
