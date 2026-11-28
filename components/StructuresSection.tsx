"use client";

import { useEffect, useRef, useState } from "react";
import PdfPicture from "@/components/PdfPicture";
import { previewStructure } from "@/lib/tex/preview";
import katex from "katex";
import "katex/contrib/mhchem"; // formulas on the gallery buttons
import { GALLERY, findStructuresInSource, structureProblem, structureToLatex, type FoundStructure, type Structure, type StructureLayout } from "@/lib/chem/structure";

const LABEL = "mb-1.5 block text-xs uppercase text-paper/50";
const INPUT = "w-full border border-paper/20 bg-transparent px-3 py-2 font-mono text-sm text-paper outline-none focus:border-paper/60";
const CHOICE = "border px-2.5 py-1.5 text-xs uppercase transition-colors";
const ON = "border-accent bg-accent text-ink";
const OFF = "border-accent/50 text-accent hover:bg-accent hover:text-ink";
const PRIMARY =
  "border border-accent bg-accent px-3 py-2 text-xs uppercase text-ink transition-colors hover:bg-transparent hover:text-accent disabled:opacity-40 disabled:hover:bg-accent disabled:hover:text-ink";
const SMALL = "text-xs uppercase text-paper/50 underline underline-offset-4 hover:text-paper";
const ACTION = "border border-accent/50 bg-ink px-2 py-1 text-[10px] uppercase text-accent transition-colors hover:bg-accent hover:text-ink";

const LAYOUTS: { value: StructureLayout; label: string }[] = [
  { value: "figure", label: "Figure (with caption)" },
  { value: "inline", label: "In a sentence" },
];
const CHEAT_SHEET: [string, string][] = [
  ["-   =   ~", "single, double, triple bond"],
  ["-[2]   -[6]   -[1]", "bond direction in steps of 45°: 2 = up, 6 = down, 1 = up-right"],
  ["C(-H)(-H)-H", "branches go in ( )"],
  ["*6(-=-=-=)", "a 6-ring; *5( … ) for a 5-ring"],
  ["*6(-=-=(-OH)-=)", "a group on a ring corner"],
  ["H_3C", "subscripts with _"],
];

// KaTeX output is safe to show: its default (trust: false) allows no links or HTML.
const formula = (f: string) => katex.renderToString(`\\ce{${f}}`, { throwOnError: false });

function withoutBlock(source: string, f: FoundStructure) {
  let end = f.blockEnd;
  if (f.layout !== "inline" && source[f.blockStart - 1] === "\n" && source[end] === "\n") end++;
  return source.slice(0, f.blockStart) + source.slice(end);
}

export default function StructuresSection({
  draft,
  onDraft,
  onInsert,
  source,
  onChangeSource,
}: {
  draft: Structure; // kept by the page, so switching tabs doesn't clear it
  onDraft: (s: Structure) => void;
  onInsert: (latex: string, inline: boolean) => void;
  source: string;
  onChangeSource: (update: (source: string) => string) => void;
}) {
  const [editing, setEditing] = useState<{ index: number; code: string } | null>(null);
  const [confirming, setConfirming] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const s = draft;
  const problem = structureProblem(s);
  const inPaper = findStructuresInSource(source);

  // Live preview: 0.7 s after typing stops, compile just this molecule. Only the newest result is shown.
  const [preview, setPreview] = useState<{ code: string; url?: string; error?: string } | null>(null);
  const latest = useRef("");
  const code = s.code.trim();
  useEffect(() => {
    latest.current = code;
    if (!code || structureProblem({ ...s, caption: "" })) return;
    const timer = setTimeout(() => {
      previewStructure(code).then((r) => {
        if (latest.current !== code) return; // you've typed more since: ignore this one
        setPreview(r.ok ? { code, url: r.pdfUrl } : { code, error: r.error });
      });
    }, 700);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the code matters for the picture
  }, [code]);
  const current = preview?.code === code;
  const set = (patch: Partial<Structure>) => onDraft({ ...s, ...patch });
  const change = (f: (src: string) => string) => onChangeSource((src) => (src === source ? f(src) : src));

  const submit = () => {
    if (problem) return;
    if (!editing) return onInsert(structureToLatex(s), s.layout === "inline");
    const target = inPaper[editing.index];
    setEditing(null);
    if (!target || target.code !== editing.code) return setNotice("That structure changed in the LaTeX. Click Edit on it again.");
    change((src) => src.slice(0, target.blockStart) + structureToLatex(s) + src.slice(target.blockEnd));
    setNotice("Updated in your paper ✓");
  };
  const startEdit = (f: FoundStructure, i: number) => {
    onDraft({ code: f.code, caption: f.caption, layout: f.layout });
    setEditing({ index: i, code: f.code });
    setConfirming(null);
    setNotice("");
  };
  const remove = (f: FoundStructure) => {
    change((src) => withoutBlock(src, f));
    setConfirming(null);
    setEditing(null);
    setNotice("Deleted from your paper");
  };

  return (
    <div
      className="flex flex-col gap-8"
      onKeyDown={(e) => {
        if (e.key !== "Enter" || !(e.target instanceof HTMLInputElement)) return;
        e.preventDefault();
        e.stopPropagation(); // Return here inserts the structure, not the reaction above
        submit();
      }}
    >
      <section className="flex flex-col gap-4 border-t border-paper/10 pt-8">
        <h2 className="text-xs uppercase text-accent">{editing ? `Editing structure ${editing.index + 1}` : "Structure"}</h2>
        <div>
          <span className={LABEL}>Start from</span>
          <div className="flex flex-wrap gap-1.5">
            {GALLERY.map((g) => (
              <button key={g.name} type="button" onClick={() => onDraft({ ...s, code: g.code, caption: g.name })} className={`${CHOICE} ${s.code === g.code ? ON : OFF} flex items-center gap-2`}>
                <span>{g.name}</span>
                <span className="normal-case" dangerouslySetInnerHTML={{ __html: formula(g.formula) }} />
              </button>
            ))}
          </div>
        </div>
        <label className="block">
          <span className={LABEL}>chemfig code</span>
          <input className={INPUT} value={s.code} maxLength={500} placeholder="*6(-=-=-=)" onChange={(e) => set({ code: e.target.value })} />
        </label>
        <div className="flex min-h-32 items-center justify-center border border-dashed border-paper/25 p-4">
          {preview?.url ? (
            <div className={current ? "" : "opacity-40"}>
              <PdfPicture url={preview.url} onDark />
            </div>
          ) : current && preview?.error ? null : (
            <p className="text-xs uppercase text-paper/40">Drawing…</p>
          )}
          {current && preview?.error && <p className="text-xs text-[#F687B3]">chemfig can&apos;t draw this yet: {preview.error}</p>}
        </div>
        {s.layout === "figure" && (
          <label className="block">
            <span className={LABEL}>Caption (optional)</span>
            <input className={`${INPUT} font-sans`} value={s.caption} maxLength={200} placeholder="Benzene" onChange={(e) => set({ caption: e.target.value })} />
          </label>
        )}
        <div className="flex flex-wrap gap-1.5">
          {LAYOUTS.map((l) => (
            <button key={l.value} type="button" aria-pressed={s.layout === l.value} onClick={() => set({ layout: l.value })} className={`${CHOICE} ${s.layout === l.value ? ON : OFF}`}>
              {l.label}
            </button>
          ))}
        </div>
        {problem ? <p className="text-xs text-[#F687B3]">{problem}</p> : <p className="text-xs text-paper/40">The preview is drawn by the same LaTeX as your PDF.</p>}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={!!problem} onClick={submit} className={PRIMARY}>
            {editing ? "Update in paper ↻" : "Insert at cursor ↵"}
          </button>
          {editing && (
            <button type="button" className={SMALL} onClick={() => setEditing(null)}>
              Cancel
            </button>
          )}
          {notice && <span className="text-xs text-paper/70">{notice}</span>}
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xs uppercase text-accent">chemfig cheat sheet</h2>
        <div className="grid gap-2">
          {CHEAT_SHEET.map(([code, meaning]) => (
            <div key={code} className="grid grid-cols-[12rem_1fr] items-center gap-3 border border-paper/10 px-3 py-2">
              <code className="font-mono text-sm text-paper/80">{code}</code>
              <span className="text-xs text-paper/60">{meaning}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xs uppercase text-accent">Structures in your paper ({inPaper.length})</h2>
        {inPaper.length === 0 && <p className="text-xs text-paper/40">No structures yet.</p>}
        {inPaper.map((f, i) => (
          <div key={`${i}-${f.code}`} className={`group relative border px-3 pb-3 pt-6 transition-colors ${editing?.index === i ? "border-accent" : "border-paper/10 hover:border-paper/30"}`}>
            <span className="absolute left-3 top-2 text-[10px] uppercase text-paper/35">{f.layout === "figure" ? "Figure" : "In a sentence"}</span>
            {f.caption && <p className="text-sm text-paper">{f.caption}</p>}
            <code className="block overflow-x-auto font-mono text-xs text-paper/60">{f.code}</code>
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
                  <button type="button" className={ACTION} onClick={() => startEdit(f, i)}>
                    Edit
                  </button>
                  <button type="button" className={ACTION} onClick={() => setConfirming(i)}>
                    Delete
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
