"use client";

import { useEffect, useRef, useState } from "react";
import PdfPicture from "@/components/PdfPicture";
import { previewCircuit } from "@/lib/tex/preview";
import { CIRCUIT_GALLERY, circuitProblem, circuitToLatex, findCircuitsInSource, type Circuit, type FoundCircuit } from "@/lib/physics/circuit";

const LABEL = "mb-1.5 block text-xs uppercase text-paper/50";
const INPUT = "w-full border border-paper/20 bg-transparent px-3 py-2 font-mono text-sm text-paper outline-none focus:border-paper/60";
const CHOICE = "border px-2.5 py-1.5 text-xs uppercase transition-colors";
const ON = "border-accent bg-accent text-ink";
const OFF = "border-accent/50 text-accent hover:bg-accent hover:text-ink";
const PRIMARY =
  "border border-accent bg-accent px-3 py-2 text-xs uppercase text-ink transition-colors hover:bg-transparent hover:text-accent disabled:opacity-40 disabled:hover:bg-accent disabled:hover:text-ink";
const SMALL = "text-xs uppercase text-paper/50 underline underline-offset-4 hover:text-paper";
const ACTION = "border border-accent/50 bg-ink px-2 py-1 text-[10px] uppercase text-accent transition-colors hover:bg-accent hover:text-ink";

const CHEAT_SHEET: [string, string][] = [
  ["to[R, l=$R$]", "resistor, with a label"],
  ["to[C]   to[L]", "capacitor, inductor"],
  ["to[battery1]   to[V]   to[sV]", "battery, DC source, AC source"],
  ["to[nos]   to[D]   to[leD]", "switch, diode, LED"],
  ["to[ammeter]   to[voltmeter]", "meters"],
  ["(0,0) -- (3,0)", "a plain wire"],
  ["node[ground] {}", "ground symbol"],
  ["to[R, -*]   to[short, -o]", "end in a dot (junction) / open terminal"],
  ["++(2,0)", "2 units right of the last point"],
];

function withoutBlock(source: string, f: FoundCircuit) {
  let end = f.blockEnd;
  if (source[f.blockStart - 1] === "\n" && source[end] === "\n") end++;
  return source.slice(0, f.blockStart) + source.slice(end);
}

export default function CircuitsSection({
  draft,
  onDraft,
  onInsert,
  source,
  onChangeSource,
}: {
  draft: Circuit; // kept by the page, so switching tabs doesn't clear it
  onDraft: (c: Circuit) => void;
  onInsert: (latex: string) => void;
  source: string;
  onChangeSource: (update: (source: string) => string) => void;
}) {
  const [editing, setEditing] = useState<{ index: number; code: string } | null>(null);
  const [confirming, setConfirming] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const c = draft;
  const problem = circuitProblem(c);
  const inPaper = findCircuitsInSource(source);

  // Live preview: 0.9 s after typing stops, compile just this circuit. Only the newest result is shown.
  const [preview, setPreview] = useState<{ code: string; url?: string; error?: string } | null>(null);
  const latest = useRef("");
  const code = c.code.trim();
  useEffect(() => {
    latest.current = code;
    if (!code || circuitProblem({ code, caption: "" })) return; // checked before anything is compiled
    const timer = setTimeout(() => {
      previewCircuit(code).then((r) => {
        if (latest.current !== code) return; // you've typed more since: ignore this one
        setPreview(r.ok ? { code, url: r.pdfUrl } : { code, error: r.error });
      });
    }, 900);
    return () => clearTimeout(timer);
  }, [code]);
  const current = preview?.code === code;
  const change = (f: (src: string) => string) => onChangeSource((src) => (src === source ? f(src) : src));

  const submit = () => {
    if (problem) return;
    if (!editing) return onInsert(circuitToLatex(c));
    const target = inPaper[editing.index];
    setEditing(null);
    if (!target || target.code !== editing.code) return setNotice("That circuit changed in the LaTeX. Click Edit on it again.");
    change((src) => src.slice(0, target.blockStart) + circuitToLatex(c) + src.slice(target.blockEnd));
    setNotice("Updated in your paper ✓");
  };
  const startEdit = (f: FoundCircuit, i: number) => {
    onDraft({ code: f.code, caption: f.caption });
    setEditing({ index: i, code: f.code });
    setConfirming(null);
    setNotice("");
  };
  const remove = (f: FoundCircuit) => {
    change((src) => withoutBlock(src, f));
    setConfirming(null);
    setEditing(null);
    setNotice("Deleted from your paper");
  };

  return (
    <div
      className="flex flex-col gap-8"
      onKeyDown={(e) => {
        if (e.key !== "Enter") return;
        const inCode = e.target instanceof HTMLTextAreaElement;
        if (inCode && !(e.metaKey || e.ctrlKey)) return; // a new line in the code box
        if (!inCode && !(e.target instanceof HTMLInputElement)) return;
        e.preventDefault();
        e.stopPropagation(); // Return here inserts the circuit, not the diagram above
        submit();
      }}
    >
      <section className="flex flex-col gap-4 border-t border-paper/10 pt-8">
        <h2 className="text-xs uppercase text-accent">{editing ? `Editing circuit ${editing.index + 1}` : "Circuit"}</h2>
        <div>
          <span className={LABEL}>Start from</span>
          <div className="flex flex-wrap gap-1.5">
            {CIRCUIT_GALLERY.map((g) => (
              <button key={g.name} type="button" onClick={() => onDraft({ code: g.code, caption: g.name })} className={`${CHOICE} ${c.code === g.code ? ON : OFF}`}>
                {g.name}
              </button>
            ))}
          </div>
        </div>
        <label className="block">
          <span className={LABEL}>circuitikz code</span>
          <textarea
            className={INPUT}
            rows={7}
            spellCheck={false}
            value={c.code}
            maxLength={3000}
            placeholder={"\\draw (0,0) to[battery1, l=$V$] (0,3) to[R, l=$R$] (3,3) -- (3,0) -- (0,0);"}
            onChange={(e) => onDraft({ ...c, code: e.target.value })}
          />
        </label>
        <div className="flex min-h-40 items-center justify-center border border-dashed border-paper/25 p-4">
          {preview?.url ? (
            <div className={current ? "" : "opacity-40"}>
              <PdfPicture url={preview.url} maxWidth={520} maxHeight={300} onDark />
            </div>
          ) : current && preview?.error ? null : (
            <p className="text-xs uppercase text-paper/40">Drawing…</p>
          )}
          {current && preview?.error && <p className="text-xs text-[#F687B3]">circuitikz can&apos;t draw this yet: {preview.error}</p>}
        </div>
        <label className="block">
          <span className={LABEL}>Caption (optional)</span>
          <input className={`${INPUT} font-sans`} value={c.caption} maxLength={200} placeholder="A series RC circuit" onChange={(e) => onDraft({ ...c, caption: e.target.value })} />
        </label>
        {problem ? (
          <p className="text-xs text-[#F687B3]">{problem}</p>
        ) : (
          <p className="text-xs text-paper/40">The preview is drawn by the same LaTeX as your PDF. ⌘↵ inserts from the code box.</p>
        )}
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
        <h2 className="text-xs uppercase text-accent">circuitikz cheat sheet</h2>
        <div className="grid gap-2">
          {CHEAT_SHEET.map(([code, meaning]) => (
            <div key={code} className="grid grid-cols-[15rem_1fr] items-center gap-3 border border-paper/10 px-3 py-2">
              <code className="font-mono text-sm text-paper/80">{code}</code>
              <span className="text-xs text-paper/60">{meaning}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xs uppercase text-accent">Circuits in your paper ({inPaper.length})</h2>
        {inPaper.length === 0 && <p className="text-xs text-paper/40">No circuits yet.</p>}
        {inPaper.map((f, i) => (
          <div key={`${i}-${f.blockStart}`} className={`group relative border px-3 pb-3 pt-3 transition-colors ${editing?.index === i ? "border-accent" : "border-paper/10 hover:border-paper/30"}`}>
            <p className="pr-28 text-sm text-paper">{f.caption || `Circuit ${i + 1}`}</p>
            <code className="block truncate font-mono text-xs text-paper/50">{f.code.split("\n")[0]}</code>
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
