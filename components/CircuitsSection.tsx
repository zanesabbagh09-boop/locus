"use client";

import { useEffect, useRef, useState } from "react";
import PdfPicture from "@/components/PdfPicture";
import { previewCircuit } from "@/lib/tex/preview";
import { CIRCUIT_GALLERY, circuitProblem, circuitToLatex, findCircuitsInSource, type Circuit, type FoundCircuit } from "@/lib/physics/circuit";
import { CODE, ERROR, Figure, Fold, HINT, Heading, InPaper, InPaperList, LABEL, NOTICE, PRIMARY, Problem, SMALL, Sheet, chip } from "@/components/panelUi";
import Waiting from "@/components/Waiting";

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
  const topRef = useRef<HTMLElement>(null);
  const c = draft;
  const problem = circuitProblem(c);
  const inPaper = findCircuitsInSource(source);

  // Live preview: 0.9 s after typing stops, compile just this circuit. Only the newest result is shown.
  const [preview, setPreview] = useState<{ code: string; url?: string; error?: string } | null>(null);
  const latest = useRef("");
  const code = c.code.trim();
  const codeProblem = code ? circuitProblem({ code, caption: "" }) : null; // the drawing can't be made until this is fixed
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
    if (!target || target.code !== editing.code) return setNotice("that circuit changed in the latex. click edit on it again.");
    change((src) => src.slice(0, target.blockStart) + circuitToLatex(c) + src.slice(target.blockEnd));
    setNotice("updated in your paper ✓");
  };
  const startEdit = (f: FoundCircuit, i: number) => {
    onDraft({ code: f.code, caption: f.caption });
    setEditing({ index: i, code: f.code });
    setConfirming(null);
    setNotice("");
    topRef.current?.scrollIntoView({ behavior: "smooth" });
  };
  const remove = (f: FoundCircuit) => {
    change((src) => withoutBlock(src, f));
    setConfirming(null);
    setEditing(null);
    setNotice("deleted from your paper");
  };

  return (
    <div
      className="flex flex-col gap-6"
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
      <section ref={topRef} className="flex flex-col gap-4 border-t border-rule-strong pt-6">
        <Heading cmd={editing ? `\\circuit ${editing.index + 1}` : "\\circuit"} note={editing ? "editing the one in your paper" : "drawn with circuitikz"} />
        <div>
          <span className={LABEL}>start from the gallery</span>
          <div className="flex flex-wrap gap-1.5">
            {CIRCUIT_GALLERY.map((g) => (
              <button key={g.name} type="button" onClick={() => onDraft({ code: g.code, caption: g.name })} className={chip(c.code === g.code)}>
                {g.name}
              </button>
            ))}
          </div>
        </div>
        <label className="block">
          <span className={`${LABEL} flex justify-between gap-3`}>
            circuitikz code
            <span className="text-muted">⌘↵ inserts from here</span>
          </span>
          <textarea
            className={`${CODE} resize-y leading-6`}
            rows={7}
            spellCheck={false}
            value={c.code}
            maxLength={3000}
            placeholder={"\\draw (0,0) to[battery1, l=$V$] (0,3) to[R, l=$R$] (3,3) -- (3,0) -- (0,0);"}
            onChange={(e) => onDraft({ ...c, code: e.target.value })}
          />
        </label>
        <Figure caption={c.caption} onCaption={(caption) => onDraft({ ...c, caption })} placeholder="what it is (optional)" height="min-h-40">
          {!code ? (
            <p className={HINT}>% nothing to draw yet</p>
          ) : preview?.url ? (
            <div className={`max-w-full ${current ? "" : "opacity-40"}`}>
              <PdfPicture url={preview.url} maxWidth={520} maxHeight={300} onDark />
            </div>
          ) : codeProblem || (current && preview?.error) ? null : (
            <Waiting>% drawing…</Waiting>
          )}
          {code && current && preview?.error && <p className={ERROR}>circuitikz can&apos;t draw this yet: {preview.error}</p>}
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

      <InPaperList count={inPaper.length} noun={["circuit", "circuits"]}>
        {inPaper.map((f, i) => (
          <InPaper
            key={`${i}-${f.blockStart}`}
            label={`circuit ${i + 1}`}
            active={editing?.index === i}
            onEdit={() => startEdit(f, i)}
            confirming={confirming === i}
            onAskDelete={() => setConfirming(i)}
            onDelete={() => remove(f)}
            onKeep={() => setConfirming(null)}
          >
            {f.caption && <p className="truncate text-[15px] text-paper">{f.caption}</p>}
            <code className="block truncate font-mono text-[12px] text-muted">{f.code.split("\n")[0]}</code>
          </InPaper>
        ))}
      </InPaperList>

      <Fold name="\circuitikz" summary="cheat sheet: parts, sources, switches, meters, wires">
        <Sheet rows={CHEAT_SHEET} codeWidth="@lg:w-60" wide />
      </Fold>
    </div>
  );
}
