"use client";

import type { ReactNode } from "react";

// The look shared by the editor's tool tabs (images, chemistry, physics), matching \graphs:
// typewriter labels, thin borders that light up gold, one filled button for the main action,
// headings written like LaTeX, and the lesser things (cheat sheets) folded away until wanted.

export const LABEL = "mb-1.5 block font-mono text-[12px] lowercase text-muted";
export const INPUT =
  "w-full border border-rule bg-transparent px-3 py-2 text-sm text-paper outline-none transition-colors placeholder:text-faint focus:border-accent";
export const CODE = `${INPUT} font-mono`;
export const BUTTON =
  "border border-rule px-3 py-1.5 font-mono text-[12.5px] lowercase text-soft transition-colors hover:border-accent hover:text-accent disabled:opacity-40 disabled:hover:border-rule disabled:hover:text-soft";
export const PRIMARY =
  "border border-accent bg-accent px-3 py-1.5 font-mono text-[12.5px] lowercase text-ink transition-colors hover:bg-transparent hover:text-accent disabled:opacity-40 disabled:hover:bg-accent disabled:hover:text-ink";
export const SMALL =
  "font-mono text-[12px] lowercase text-faint underline-offset-4 transition-colors hover:text-paper hover:underline disabled:opacity-40 disabled:hover:text-faint disabled:hover:no-underline";
export const ERROR = "font-mono text-[12px] leading-5 text-[#dc322f]";
export const HINT = "font-mono text-[11.5px] leading-5 text-faint";
export const NOTICE = "font-mono text-[12px] text-muted";
export const SLIDER = "w-full accent-[var(--color-accent)]";

const lowerFirst = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

// A starting point you can pick: quiet until used, lit while it's the one in the boxes.
export const chip = (on: boolean) =>
  `flex items-center gap-2 border px-2.5 py-1 font-mono text-[12px] lowercase transition-colors ${
    on ? "border-accent text-paper" : "border-rule text-muted hover:border-accent hover:text-accent"
  }`;

// A tool's title, written like LaTeX: \reaction % what it makes.
export function Heading({ cmd, note }: { cmd: string; note?: ReactNode }) {
  return (
    <h2 className="flex flex-wrap items-baseline gap-x-3 font-mono text-[13px]">
      <span className="text-paper">{cmd}</span>
      {note && <span className="text-[12px] text-faint">% {note}</span>}
    </h2>
  );
}

// Pick one: a single segmented strip. The chosen part fills gold.
export function Choice<T extends string>({
  options,
  value,
  onPick,
}: {
  options: { value: T; label: ReactNode; title?: string }[];
  value: T | null; // null: none of them (e.g. an angle that isn't one of the quick ones)
  onPick: (v: T) => void;
}) {
  return (
    <div className="inline-flex shrink-0 flex-wrap border border-rule">
      {options.map((o, k) => (
        <button
          key={o.value}
          type="button"
          title={o.title}
          aria-pressed={o.value === value}
          onClick={() => onPick(o.value)}
          className={`min-w-9 px-2.5 py-1 font-mono text-[12px] lowercase transition-colors ${k > 0 ? "border-l border-rule" : ""} ${
            o.value === value ? "bg-accent text-ink" : "text-muted hover:text-paper"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// What's stopping the insert. Empty boxes aren't a mistake, just the next thing to do, so those stay quiet.
export function Problem({ text }: { text: string }) {
  const next = /^(Type|Add|Pick|Choose) /.test(text);
  return (
    <p className={next ? HINT : ERROR}>
      {next ? "next: " : "fix first: "}
      {lowerFirst(text)}
    </p>
  );
}

// The drawing as it will sit in the paper, with its caption typed right under it (like \graphs).
export function Figure({
  children,
  caption,
  onCaption,
  placeholder,
  height = "min-h-32",
}: {
  children: ReactNode;
  caption?: string;
  onCaption?: (caption: string) => void; // no caption row without it (e.g. "in a sentence")
  placeholder?: string;
  height?: string;
}) {
  return (
    <figure className="border border-rule bg-ink">
      <div className={`flex ${height} items-center justify-center overflow-x-auto px-4 py-5`}>{children}</div>
      {onCaption && (
        <figcaption className="flex items-baseline gap-3 border-t border-rule px-4 py-2.5">
          <span className="shrink-0 font-mono text-[12px] text-faint">\caption</span>
          <input
            aria-label="Caption"
            maxLength={200}
            value={caption ?? ""}
            placeholder={placeholder}
            onChange={(e) => onCaption(e.target.value)}
            className="min-w-0 flex-1 bg-transparent font-serif text-[15px] text-paper outline-none placeholder:text-faint"
          />
        </figcaption>
      )}
    </figure>
  );
}

// Folded away until you want it (a cheat sheet): its name and a one-line summary; click to open.
export function Fold({ name, summary, children }: { name: string; summary?: string; children: ReactNode }) {
  return (
    <details className="group/fold border-t border-rule">
      <summary className="flex cursor-pointer list-none items-baseline gap-3 py-3 font-mono text-[13px] transition-colors hover:text-paper [&::-webkit-details-marker]:hidden">
        <span className="w-3 shrink-0 text-faint transition-transform group-open/fold:rotate-90">▸</span>
        <span className="shrink-0 text-paper">{name}</span>
        {summary && <span className="min-w-0 truncate text-[12px] text-faint">{summary}</span>}
      </summary>
      <div className="pb-5 pl-6">{children}</div>
    </details>
  );
}

// A cheat sheet's rows: what you type, (what you get,) what it means. On a narrow panel the meaning wraps under.
export function Sheet({ rows, codeWidth = "w-40", show, wide = false }: { rows: [string, string][]; codeWidth?: string; show?: (code: string) => ReactNode; wide?: boolean }) {
  return (
    <div className={`grid gap-x-8 ${wide ? "" : "@xl:grid-cols-2"}`}>
      {rows.map(([code, meaning]) => (
        <div key={code} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 border-b border-rule py-2">
          <code className={`${codeWidth} shrink-0 whitespace-pre font-mono text-[12.5px] text-soft`}>{code}</code>
          {show?.(code)}
          <span className={`font-mono text-[11.5px] leading-5 text-faint ${wide ? "" : "ml-auto text-right"}`}>{meaning}</span>
        </div>
      ))}
    </div>
  );
}

// The list of what's already in the paper.
export function InPaperList({ count, noun, children }: { count: number; noun: [string, string]; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <p className={HINT}>% {count === 0 ? `no ${noun[1]} in your paper yet` : `${count} ${count === 1 ? noun[0] : noun[1]} in your paper`}</p>
      {children}
    </div>
  );
}

// One thing already in the paper: a small label with edit / delete across from it, then the thing itself
// (full width, so a long reaction or a wide drawing isn't squeezed by the buttons).
// The actions are always showing (touch screens can't hover), but quiet.
export function InPaper({
  label,
  active,
  children,
  onEdit,
  editable = true,
  editTitle,
  confirming,
  onAskDelete,
  onDelete,
  onKeep,
}: {
  label: string;
  active: boolean; // being edited in the boxes above
  children: ReactNode;
  onEdit: () => void;
  editable?: boolean;
  editTitle?: string;
  confirming: boolean;
  onAskDelete: () => void;
  onDelete: () => void;
  onKeep: () => void;
}) {
  return (
    <div className={`border-l-2 py-2 pl-4 pr-1 transition-colors ${active ? "border-accent bg-panel" : "border-rule-strong"}`}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate font-mono text-[11px] text-faint">{label}</span>
        <div className="flex shrink-0 items-center gap-3">
          {confirming ? (
            <>
              <button type="button" className={`${SMALL} !text-[#dc322f]`} onClick={onDelete}>
                delete for good
              </button>
              <button type="button" className={SMALL} onClick={onKeep}>
                keep
              </button>
            </>
          ) : (
            <>
              <button type="button" className={SMALL} disabled={!editable} title={editTitle} onClick={onEdit}>
                {active ? "editing ↑" : "edit"}
              </button>
              <button type="button" className={SMALL} onClick={onAskDelete}>
                delete
              </button>
            </>
          )}
        </div>
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
