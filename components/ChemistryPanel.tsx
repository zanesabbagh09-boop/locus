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
import { CODE, Choice, Fold, HINT, Heading, InPaper, InPaperList, LABEL, NOTICE, PRIMARY, Problem, SMALL, Sheet } from "@/components/panelUi";

const LAYOUTS: { value: ReactionLayout; label: string; title: string }[] = [
  { value: "numbered", label: "numbered (1)", title: "On its own line, with a number to refer to" },
  { value: "unnumbered", label: "display", title: "On its own line, no number" },
  { value: "inline", label: "in a sentence", title: "Inside the text, where your cursor is" },
];
const LAYOUT_NAMES: Record<ReactionLayout, string> = { numbered: "numbered", unnumbered: "display", inline: "in a sentence" };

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
    if (!target || target.ce !== editing.ce) return setNotice("that reaction changed in the latex. click edit on it again.");
    change((src) => src.slice(0, target.blockStart) + reactionToLatex(r) + src.slice(target.blockEnd));
    setNotice("updated in your paper ✓");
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
    setNotice("deleted from your paper");
  };
  const box = (label: string, key: "reactants" | "products" | "above" | "below", placeholder: string) => (
    <label className="block">
      <span className={LABEL}>{label}</span>
      <input className={CODE} value={r[key]} placeholder={placeholder} maxLength={120} onChange={(e) => set({ [key]: e.target.value } as Partial<Reaction>)} />
    </label>
  );

  return (
    <div
      className="@container h-full overflow-y-auto px-6 py-5"
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target instanceof HTMLInputElement) {
          e.preventDefault();
          submit(); // Return in any box inserts (or updates)
        }
      }}
    >
      <div ref={topRef} className="mx-auto flex max-w-3xl flex-col gap-6">
        <section className="flex flex-col gap-4">
          <Heading cmd={editing ? `\\reaction ${editing.index + 1}` : "\\reaction"} note={editing ? "editing the one in your paper" : "an equation, written with mhchem"} />
          <div className="grid gap-3 @md:grid-cols-[1fr_auto_1fr] @md:items-end">
            {box("reactants", "reactants", "2H2 + O2")}
            <label className="block">
              <span className={LABEL}>arrow</span>
              <select className={CODE} value={r.arrow} onChange={(e) => set({ arrow: e.target.value as ArrowKind })}>
                {ARROWS.map((a) => (
                  <option key={a.value} value={a.value} className="bg-ink">
                    {a.label}
                  </option>
                ))}
              </select>
            </label>
            {box("products", "products", "2H2O")}
          </div>
          <div className="grid gap-3 @sm:grid-cols-2">
            {box("over the arrow (optional)", "above", "\\Delta")}
            {box("under the arrow (optional)", "below", "Pt")}
          </div>
          <div>
            <span className={LABEL}>layout</span>
            <Choice options={LAYOUTS} value={r.layout} onPick={(layout) => set({ layout })} />
          </div>
          {/* the reaction as it will look */}
          <div className="flex min-h-24 items-center justify-center overflow-x-auto border border-rule bg-ink px-4 text-lg text-paper">
            {problem ? <Problem text={problem} /> : <div dangerouslySetInnerHTML={{ __html: render(reactionToCe(r), true) }} />}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" disabled={!!problem} onClick={submit} className={PRIMARY}>
              {editing ? "update in paper ↻" : "insert at cursor ↵"}
            </button>
            {editing ? (
              <button type="button" className={SMALL} onClick={() => setEditing(null)}>
                cancel
              </button>
            ) : (
              <span className={HINT}>goes where your cursor was in the latex, then takes you there.</span>
            )}
            {notice && <span className={NOTICE}>{notice}</span>}
          </div>
        </section>

        <InPaperList count={inPaper.length} noun={["reaction", "reactions"]}>
          {inPaper.map((f, i) => {
            const editable = parseCe(f.ce) !== null;
            return (
              <InPaper
                key={`${i}-${f.ce}`}
                label={LAYOUT_NAMES[f.layout]}
                active={editing?.index === i}
                editable={editable}
                editTitle={editable ? "Edit it in the boxes above" : "Written by hand: edit it in the LaTeX"}
                onEdit={() => startEdit(f, i)}
                confirming={confirming === i}
                onAskDelete={() => setConfirming(i)}
                onDelete={() => remove(f)}
                onKeep={() => setConfirming(null)}
              >
                <div className="overflow-x-auto text-[14px] text-paper [&_.katex-display]:my-1.5 [&_.katex-display>.katex]:text-left" dangerouslySetInnerHTML={{ __html: render(f.ce, true) }} />
              </InPaper>
            );
          })}
        </InPaperList>

        <Fold name="\mhchem" summary="cheat sheet: charges, states, gases, hydrates, isotopes">
          <Sheet rows={CHEAT_SHEET} codeWidth="w-24" show={(code) => <span className="text-paper" dangerouslySetInnerHTML={{ __html: render(`\\ce{${code}}`, false) }} />} />
          <p className={`mt-3 ${HINT}`}>greek letters work over and under the arrow: \Delta for heat, \alpha, \beta, …</p>
        </Fold>

        {children}
      </div>
    </div>
  );
}
