"use client";

import { useRef, useState, type ReactNode } from "react";
import katex from "katex";
import "katex/contrib/mhchem"; // adds \ce{…} (chemistry) to KaTeX
import "katex/dist/katex.min.css";
import {
  ARROWS,
  findReactionsInSource,
  parseCe,
  reactionProblem,
  reactionToCe,
  reactionToLatex,
  type ArrowKind,
  type FoundReaction,
  type Reaction,
  type ReactionLayout,
} from "@/lib/chem/reaction";

const LABEL = "mb-1.5 block text-xs uppercase text-paper/50";
const INPUT = "w-full border border-paper/20 bg-transparent px-3 py-2 font-mono text-sm text-paper outline-none focus:border-paper/60";
const CHOICE = "border px-2.5 py-1.5 text-xs uppercase transition-colors";
const PRIMARY =
  "border border-accent bg-accent px-3 py-2 text-xs uppercase text-ink transition-colors hover:bg-transparent hover:text-accent disabled:opacity-40 disabled:hover:bg-accent disabled:hover:text-ink";
const SMALL = "text-xs uppercase text-paper/50 underline underline-offset-4 hover:text-paper";
const ACTION = "border border-accent/50 bg-ink px-2 py-1 text-[10px] uppercase text-accent transition-colors hover:bg-accent hover:text-ink disabled:opacity-40 disabled:hover:bg-ink disabled:hover:text-accent";

const LAYOUTS: { value: ReactionLayout; label: string }[] = [
  { value: "numbered", label: "Numbered (1)" },
  { value: "unnumbered", label: "Display" },
  { value: "inline", label: "In a sentence" },
];
const LAYOUT_NAMES: Record<ReactionLayout, string> = { numbered: "Numbered", unnumbered: "Display", inline: "In a sentence" };

// What you type → what you get.
const CHEAT_SHEET: [string, string][] = [
  ["Fe^3+", "charge"],
  ["SO4^2-", "ion"],
  ["H2O(l)", "state"],
  ["NaCl(aq)", "dissolved"],
  ["CO2 ^", "gas given off"],
  ["AgCl v", "solid formed"],
  ["CuSO4*5H2O", "hydrate"],
  ["^{14}_{6}C", "isotope"],
];

// KaTeX output is safe to show: its default (trust: false) allows no links or HTML.
const render = (tex: string, display: boolean) => katex.renderToString(tex, { displayMode: display, throwOnError: false });

// Take a reaction out of the paper: its whole block, plus one of the line breaks around it.
function withoutBlock(source: string, f: FoundReaction) {
  let end = f.blockEnd;
  if (f.layout !== "inline" && source[f.blockStart - 1] === "\n" && source[end] === "\n") end++;
  return source.slice(0, f.blockStart) + source.slice(end);
}

export default function ChemistryPanel({
  draft,
  onDraft,
  onInsert,
  source,
  onChangeSource,
  children,
}: {
  draft: Reaction; // the boxes (kept by the page, so switching tabs doesn't clear them)
  onDraft: (r: Reaction) => void;
  onInsert: (latex: string, inline: boolean) => void;
  source: string; // the paper's LaTeX
  onChangeSource: (update: (source: string) => string) => void;
  children?: ReactNode; // more chemistry tools, shown below (structures)
}) {
  const [editing, setEditing] = useState<{ index: number; ce: string } | null>(null);
  const [confirming, setConfirming] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const topRef = useRef<HTMLDivElement>(null);
  const r = draft;
  const problem = reactionProblem(r);
  const inPaper = findReactionsInSource(source);
  const set = (patch: Partial<Reaction>) => onDraft({ ...r, ...patch });
  // Only change the paper if it's still the version we're looking at.
  const change = (f: (src: string) => string) => onChangeSource((src) => (src === source ? f(src) : src));

  const submit = () => {
    if (problem) return;
    if (!editing) return onInsert(reactionToLatex(r), r.layout === "inline");
    const target = inPaper[editing.index];
    setEditing(null);
    if (!target || target.ce !== editing.ce) return setNotice("That reaction changed in the LaTeX. Click Edit on it again.");
    change((src) => src.slice(0, target.blockStart) + reactionToLatex(r) + src.slice(target.blockEnd));
    setNotice("Updated in your paper ✓");
  };
  const startEdit = (f: FoundReaction, i: number) => {
    const parsed = parseCe(f.ce);
    if (!parsed) return;
    onDraft({ ...parsed, layout: f.layout });
    setEditing({ index: i, ce: f.ce });
    setConfirming(null);
    setNotice("");
    topRef.current?.scrollIntoView({ behavior: "smooth" });
  };
  const remove = (f: FoundReaction) => {
    change((src) => withoutBlock(src, f));
    setConfirming(null);
    setEditing(null);
    setNotice("Deleted from your paper");
  };
  const box = (label: string, key: "reactants" | "products" | "above" | "below", placeholder: string) => (
    <label className="block">
      <span className={LABEL}>{label}</span>
      <input className={INPUT} value={r[key]} placeholder={placeholder} maxLength={120} onChange={(e) => set({ [key]: e.target.value } as Partial<Reaction>)} />
    </label>
  );

  return (
    <div
      className="h-full overflow-y-auto p-6"
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target instanceof HTMLInputElement) {
          e.preventDefault();
          submit(); // Return in any box inserts (or updates)
        }
      }}
    >
      <div ref={topRef} className="mx-auto flex max-w-3xl flex-col gap-8">
        <section className="flex flex-col gap-4">
          <h2 className="text-xs uppercase text-accent">{editing ? `Editing reaction ${editing.index + 1}` : "Reaction"}</h2>
          <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
            {box("Reactants", "reactants", "2H2 + O2")}
            <label className="block">
              <span className={LABEL}>Arrow</span>
              <select className={INPUT} value={r.arrow} onChange={(e) => set({ arrow: e.target.value as ArrowKind })}>
                {ARROWS.map((a) => (
                  <option key={a.value} value={a.value} className="bg-ink">
                    {a.label}
                  </option>
                ))}
              </select>
            </label>
            {box("Products", "products", "2H2O")}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {box("Above the arrow (optional)", "above", "\\Delta")}
            {box("Below the arrow (optional)", "below", "Pt")}
          </div>
          <div>
            <span className={LABEL}>Layout</span>
            <div className="flex flex-wrap gap-1.5">
              {LAYOUTS.map((l) => (
                <button
                  key={l.value}
                  type="button"
                  aria-pressed={r.layout === l.value}
                  onClick={() => set({ layout: l.value })}
                  className={`${CHOICE} ${r.layout === l.value ? "border-accent bg-accent text-ink" : "border-accent/50 text-accent hover:bg-accent hover:text-ink"}`}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex min-h-24 items-center justify-center border border-dashed border-paper/25 px-4 text-lg text-paper">
            {problem ? <p className="text-xs text-[#F687B3]">{problem}</p> : <div dangerouslySetInnerHTML={{ __html: render(reactionToCe(r), true) }} />}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" disabled={!!problem} onClick={submit} className={PRIMARY}>
              {editing ? "Update in paper ↻" : "Insert at cursor ↵"}
            </button>
            {editing ? (
              <button type="button" className={SMALL} onClick={() => setEditing(null)}>
                Cancel
              </button>
            ) : (
              <span className="text-xs text-paper/40">Goes where your cursor was in the LaTeX, then takes you there.</span>
            )}
            {notice && <span className="text-xs text-paper/70">{notice}</span>}
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-xs uppercase text-accent">Cheat sheet</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {CHEAT_SHEET.map(([code, meaning]) => (
              <div key={code} className="flex items-center justify-between gap-3 border border-paper/10 px-3 py-2">
                <code className="font-mono text-sm text-paper/80">{code}</code>
                <span className="text-paper" dangerouslySetInnerHTML={{ __html: render(`\\ce{${code}}`, false) }} />
                <span className="text-[10px] uppercase text-paper/40">{meaning}</span>
              </div>
            ))}
          </div>
          <p className="text-xs text-paper/40">Greek letters work above and below the arrow: \Delta for heat, \alpha, \beta, …</p>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-xs uppercase text-accent">In your paper ({inPaper.length})</h2>
          {inPaper.length === 0 && <p className="text-xs text-paper/40">No reactions yet.</p>}
          {inPaper.map((f, i) => {
            const editable = parseCe(f.ce) !== null;
            return (
              <div
                key={`${i}-${f.ce}`}
                className={`group relative border px-3 pb-1 pt-6 text-paper transition-colors ${editing?.index === i ? "border-accent" : "border-paper/10 hover:border-paper/30"}`}
              >
                <span className="absolute left-3 top-2 text-[10px] uppercase text-paper/35">{LAYOUT_NAMES[f.layout]}</span>
                <div className="overflow-x-auto" dangerouslySetInnerHTML={{ __html: render(f.ce, true) }} />
                {/* hover (or keyboard focus) shows the actions; a pending delete stays visible */}
                <div className={`absolute right-2 top-2 flex gap-1.5 transition-opacity ${confirming === i ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"}`}>
                  {confirming === i ? (
                    <>
                      <button type="button" className={ACTION} onClick={() => remove(f)}>
                        Delete it
                      </button>
                      <button type="button" className={ACTION} onClick={() => setConfirming(null)}>
                        Keep
                      </button>
                    </>
                  ) : (
                    <>
                      <button type="button" className={ACTION} disabled={!editable} title={editable ? "Edit" : "Written by hand: edit it in the LaTeX"} onClick={() => startEdit(f, i)}>
                        Edit
                      </button>
                      <button type="button" className={ACTION} onClick={() => setConfirming(i)}>
                        Delete
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </section>

        {children}
      </div>
    </div>
  );
}
