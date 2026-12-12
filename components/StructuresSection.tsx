"use client";

import { useEffect, useRef, useState } from "react";
import PdfPicture from "@/components/PdfPicture";
import { previewStructure } from "@/lib/tex/preview";
import katex from "katex";
import "katex/contrib/mhchem"; // formulas on the gallery buttons
import { GALLERY, findStructuresInSource, structureProblem, structureToLatex, type FoundStructure, type Structure, type StructureLayout } from "@/lib/chem/structure";
import { CODE, Choice, ERROR, Figure, Fold, HINT, Heading, InPaper, InPaperList, LABEL, NOTICE, PRIMARY, Problem, SMALL, Sheet, chip } from "@/components/panelUi";
import Waiting from "@/components/Waiting";

const LAYOUTS: { value: StructureLayout; label: string; title: string }[] = [
  { value: "figure", label: "figure (with caption)", title: "On its own, with a caption under it" },
  { value: "inline", label: "in a sentence", title: "Inside the text, where your cursor is" },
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
  const topRef = useRef<HTMLElement>(null);
  const s = draft;
  const problem = structureProblem(s);
  const inPaper = findStructuresInSource(source);

  // Live preview: 0.7 s after typing stops, compile just this molecule. Only the newest result is shown.
  const [preview, setPreview] = useState<{ code: string; url?: string; error?: string } | null>(null);
  const latest = useRef("");
  const code = s.code.trim();
  const codeProblem = code ? structureProblem({ ...s, caption: "" }) : null; // the drawing can't be made until this is fixed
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
    if (!target || target.code !== editing.code) return setNotice("that structure changed in the latex. click edit on it again.");
    change((src) => src.slice(0, target.blockStart) + structureToLatex(s) + src.slice(target.blockEnd));
    setNotice("updated in your paper ✓");
  };
  const startEdit = (f: FoundStructure, i: number) => {
    onDraft({ code: f.code, caption: f.caption, layout: f.layout });
    setEditing({ index: i, code: f.code });
    setConfirming(null);
    setNotice("");
    topRef.current?.scrollIntoView({ behavior: "smooth" });
  };
  const remove = (f: FoundStructure) => {
    change((src) => withoutBlock(src, f));
    setConfirming(null);
    setEditing(null);
    setNotice("deleted from your paper");
  };

  return (
    <div
      className="flex flex-col gap-6"
      onKeyDown={(e) => {
        if (e.key !== "Enter" || !(e.target instanceof HTMLInputElement)) return;
        e.preventDefault();
        e.stopPropagation(); // Return here inserts the structure, not the reaction above
        submit();
      }}
    >
      <section ref={topRef} className="flex flex-col gap-4 border-t border-rule-strong pt-6">
        <Heading cmd={editing ? `\\structure ${editing.index + 1}` : "\\structure"} note={editing ? "editing the one in your paper" : "a molecule, drawn with chemfig"} />
        <div>
          <span className={LABEL}>start from the gallery</span>
          <div className="flex flex-wrap gap-1.5">
            {GALLERY.map((g) => (
              <button key={g.name} type="button" onClick={() => onDraft({ ...s, code: g.code, caption: g.name })} className={chip(s.code === g.code)}>
                <span>{g.name}</span>
                <span className="text-[11px] normal-case" dangerouslySetInnerHTML={{ __html: formula(g.formula) }} />
              </button>
            ))}
          </div>
        </div>
        <label className="block">
          <span className={LABEL}>chemfig code</span>
          <input className={CODE} value={s.code} maxLength={500} placeholder="*6(-=-=-=)" onChange={(e) => set({ code: e.target.value })} />
        </label>
        <div>
          <span className={LABEL}>layout</span>
          <Choice options={LAYOUTS} value={s.layout} onPick={(layout) => set({ layout })} />
        </div>
        <Figure caption={s.caption} onCaption={s.layout === "figure" ? (caption) => set({ caption }) : undefined} placeholder="what it is (optional)">
          {!code ? (
            <p className={HINT}>% nothing to draw yet</p>
          ) : preview?.url ? (
            <div className={`max-w-full ${current ? "" : "opacity-40"}`}>
              <PdfPicture url={preview.url} onDark />
            </div>
          ) : codeProblem || (current && preview?.error) ? null : (
            <Waiting>% drawing…</Waiting>
          )}
          {code && current && preview?.error && <p className={ERROR}>chemfig can&apos;t draw this yet: {preview.error}</p>}
        </Figure>
        {problem ? <Problem text={problem} /> : current && preview?.error ? null : <p className={HINT}>drawn by the same latex as your pdf.</p>}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={!!problem} onClick={submit} className={PRIMARY}>
            {editing ? "update in paper ↻" : "insert at cursor ↵"}
          </button>
          {editing && (
            <button type="button" className={SMALL} onClick={() => setEditing(null)}>
              cancel
            </button>
          )}
          {notice && <span className={NOTICE}>{notice}</span>}
        </div>
      </section>

      <InPaperList count={inPaper.length} noun={["structure", "structures"]}>
        {inPaper.map((f, i) => (
          <InPaper
            key={`${i}-${f.code}`}
            label={f.layout === "figure" ? "figure" : "in a sentence"}
            active={editing?.index === i}
            onEdit={() => startEdit(f, i)}
            confirming={confirming === i}
            onAskDelete={() => setConfirming(i)}
            onDelete={() => remove(f)}
            onKeep={() => setConfirming(null)}
          >
            {f.caption && <p className="truncate text-[15px] text-paper">{f.caption}</p>}
            <code className="block truncate font-mono text-[12px] text-muted">{f.code}</code>
          </InPaper>
        ))}
      </InPaperList>

      <Fold name="\chemfig" summary="cheat sheet: bonds, directions, branches, rings">
        <Sheet rows={CHEAT_SHEET} codeWidth="@md:w-44" wide />
      </Fold>
    </div>
  );
}
