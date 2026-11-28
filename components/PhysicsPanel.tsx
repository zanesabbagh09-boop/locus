"use client";

import { useState, type ReactNode } from "react";
import MathText from "@/components/MathText";
import { FBD_LIMITS, PRESETS, fbdProblem, fbdShapes, fbdToLatex, findFbdsInSource, type FoundFbd, type FreeBody, type Force } from "@/lib/physics/fbd";

const LABEL = "mb-1.5 block text-xs uppercase text-paper/50";
const INPUT = "w-full border border-paper/20 bg-transparent px-3 py-2 font-mono text-sm text-paper outline-none focus:border-paper/60";
const CHOICE = "border px-2.5 py-1.5 text-xs uppercase transition-colors";
const ON = "border-accent bg-accent text-ink";
const OFF = "border-accent/50 text-accent hover:bg-accent hover:text-ink";
const PRIMARY =
  "border border-accent bg-accent px-3 py-2 text-xs uppercase text-ink transition-colors hover:bg-transparent hover:text-accent disabled:opacity-40 disabled:hover:bg-accent disabled:hover:text-ink";
const SMALL = "text-xs uppercase text-paper/50 underline underline-offset-4 hover:text-paper";
const ACTION = "border border-accent/50 bg-ink px-2 py-1 text-[10px] uppercase text-accent transition-colors hover:bg-accent hover:text-ink";
const PAPER = "rgba(238, 235, 221, 0.85)";
const ACCENT = "#F9F21F";

// A label rendered with KaTeX, the same LaTeX the PDF uses. Anchored like TikZ:
// "start" = its left edge at x, "end" = its right edge at x, "middle" = centered on x.
function Label({ x, y, text, align, color }: { x: number; y: number; text: string; align: "start" | "middle" | "end"; color: string }) {
  const W = 160;
  const H = 36;
  const left = align === "start" ? x : align === "end" ? x - W : x - W / 2;
  const justify = align === "start" ? "flex-start" : align === "end" ? "flex-end" : "center";
  return (
    <foreignObject x={left} y={y - H / 2} width={W} height={H} style={{ overflow: "visible" }}>
      <div style={{ display: "flex", height: "100%", alignItems: "center", justifyContent: justify, color, fontSize: 15, lineHeight: 1 }}>
        <MathText text={text} />
      </div>
    </foreignObject>
  );
}

// The same shapes the PDF draws, as SVG. y is flipped: math has y up, the screen has y down.
function FbdPreview({ body, unit = 60 }: { body: FreeBody; unit?: number }) {
  const shapes = fbdShapes(body);
  const pts: [number, number][] = [];
  for (const s of shapes) {
    if (s.t === "poly") pts.push(...s.pts);
    else if (s.t === "arrow") pts.push(s.from, s.to);
    else if (s.t === "arc") pts.push(s.center, s.labelAt);
    else pts.push(s.at);
  }
  const padX = 80 / unit; // room for labels past the arrow tips: fixed in pixels, whatever the scale
  const padY = 40 / unit;
  const minX = Math.min(...pts.map((p) => p[0])) - padX;
  const maxX = Math.max(...pts.map((p) => p[0])) + padX;
  const minY = Math.min(...pts.map((p) => p[1])) - padY;
  const maxY = Math.max(...pts.map((p) => p[1])) + padY;
  const X = (x: number) => (x - minX) * unit;
  const Y = (y: number) => (maxY - y) * unit;
  const w = (maxX - minX) * unit;
  const h = (maxY - minY) * unit;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} style={{ maxWidth: "100%", overflow: "visible" }} role="img" aria-label="Free-body diagram preview">
      {shapes.map((s, i) => {
        if (s.t === "poly")
          return <polygon key={i} points={s.pts.map(([x, y]) => `${X(x)},${Y(y)}`).join(" ")} fill={s.fill ? "rgba(238, 235, 221, 0.08)" : "none"} stroke={PAPER} strokeWidth={1.5} />;
        if (s.t === "dot") return <circle key={i} cx={X(s.at[0])} cy={Y(s.at[1])} r={5} fill={PAPER} />;
        if (s.t === "text") {
          if (s.angle === undefined) return <Label key={i} x={X(s.at[0])} y={Y(s.at[1])} text={s.text} align="middle" color={PAPER} />;
          const c = Math.cos((s.angle * Math.PI) / 180);
          const sn = Math.sin((s.angle * Math.PI) / 180);
          return <Label key={i} x={X(s.at[0]) + c * 6} y={Y(s.at[1]) - sn * 12} text={s.text} align={c > 0.3 ? "start" : c < -0.3 ? "end" : "middle"} color={PAPER} />;
        }
        if (s.t === "arc") {
          const a = (d: number) => (d * Math.PI) / 180;
          const [cx, cy] = s.center;
          const p1 = [X(cx + s.r * Math.cos(a(s.from))), Y(cy + s.r * Math.sin(a(s.from)))];
          const p2 = [X(cx + s.r * Math.cos(a(s.to))), Y(cy + s.r * Math.sin(a(s.to)))];
          return (
            <g key={i}>
              <path d={`M ${p1[0]} ${p1[1]} A ${s.r * unit} ${s.r * unit} 0 0 0 ${p2[0]} ${p2[1]}`} fill="none" stroke={PAPER} strokeWidth={1.2} />
              <Label x={X(s.labelAt[0])} y={Y(s.labelAt[1])} text={s.label} align="middle" color={PAPER} />
            </g>
          );
        }
        // arrow: a line, a filled head, and its label just past the tip
        const x1 = X(s.from[0]);
        const y1 = Y(s.from[1]);
        const x2 = X(s.to[0]);
        const y2 = Y(s.to[1]);
        const len = Math.hypot(x2 - x1, y2 - y1) || 1;
        const ux = (x2 - x1) / len;
        const uy = (y2 - y1) / len;
        const hd = 11; // head length
        const bx = x2 - ux * hd;
        const by = y2 - uy * hd;
        const c = Math.cos((s.angle * Math.PI) / 180);
        return (
          <g key={i}>
            <line x1={x1} y1={y1} x2={bx} y2={by} stroke={ACCENT} strokeWidth={2.5} strokeLinecap="round" />
            <polygon points={`${x2},${y2} ${bx - uy * 5},${by + ux * 5} ${bx + uy * 5},${by - ux * 5}`} fill={ACCENT} />
            <Label x={x2 + ux * 10} y={y2 + uy * 18} text={s.label} align={c > 0.3 ? "start" : c < -0.3 ? "end" : "middle"} color={ACCENT} />
          </g>
        );
      })}
    </svg>
  );
}

const QUICK: [string, number][] = [["→", 0], ["↑", 90], ["←", 180], ["↓", 270]];

function ForceRow({ force, onChange, onRemove }: { force: Force; onChange: (f: Force) => void; onRemove: () => void }) {
  const angle = ((Math.round(force.angle) % 360) + 360) % 360;
  return (
    <div className="grid gap-3 border border-paper/10 p-3 sm:grid-cols-[8rem_1fr_9rem_auto] sm:items-end">
      <label className="block">
        <span className={LABEL}>Label</span>
        <input className={INPUT} value={force.label} maxLength={FBD_LIMITS.label} placeholder="$\vec{F}$" onChange={(e) => onChange({ ...force, label: e.target.value })} />
      </label>
      <div>
        <span className={`${LABEL} flex justify-between`}>
          Angle <span className="font-mono text-paper/70">{angle}°</span>
        </span>
        <div className="flex items-center gap-2">
          <input type="range" min={0} max={355} step={5} value={angle} onChange={(e) => onChange({ ...force, angle: Number(e.target.value) })} className="w-full accent-[#F9F21F]" />
          {QUICK.map(([arrow, a]) => (
            <button key={a} type="button" title={`${a}°`} onClick={() => onChange({ ...force, angle: a })} className={`${CHOICE} px-2 ${angle === a ? ON : OFF}`}>
              {arrow}
            </button>
          ))}
        </div>
      </div>
      <label className="block">
        <span className={`${LABEL} flex justify-between`}>
          Length <span className="font-mono text-paper/70">{force.length.toFixed(1)}</span>
        </span>
        <input type="range" min={0.4} max={2.5} step={0.1} value={force.length} onChange={(e) => onChange({ ...force, length: Number(e.target.value) })} className="w-full accent-[#F9F21F]" />
      </label>
      <button type="button" className={`${SMALL} self-center`} onClick={onRemove}>
        Remove
      </button>
    </div>
  );
}

// Take a diagram out of the paper: its whole figure, plus one of the line breaks around it.
function withoutBlock(source: string, f: FoundFbd) {
  let end = f.blockEnd;
  if (source[f.blockStart - 1] === "\n" && source[end] === "\n") end++;
  return source.slice(0, f.blockStart) + source.slice(end);
}

export default function PhysicsPanel({
  draft,
  onDraft,
  onInsert,
  source,
  onChangeSource,
  children,
}: {
  draft: FreeBody; // kept by the page, so switching tabs doesn't clear it
  onDraft: (b: FreeBody) => void;
  onInsert: (latex: string) => void;
  source: string;
  onChangeSource: (update: (source: string) => string) => void;
  children?: ReactNode; // more physics tools, shown below (circuits)
}) {
  const [editing, setEditing] = useState<{ index: number; json: string } | null>(null);
  const [confirming, setConfirming] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const b = draft;
  const problem = fbdProblem(b);
  const inPaper = findFbdsInSource(source);
  const set = (patch: Partial<FreeBody>) => onDraft({ ...b, ...patch });
  const setForce = (j: number, f: Force) => set({ forces: b.forces.map((old, k) => (k === j ? f : old)) });
  // Only change the paper if it's still the version we're looking at.
  const change = (f: (src: string) => string) => onChangeSource((src) => (src === source ? f(src) : src));

  const submit = () => {
    if (problem) return;
    if (!editing) return onInsert(fbdToLatex(b));
    const target = inPaper[editing.index];
    setEditing(null);
    if (!target || JSON.stringify(target.body) !== editing.json) return setNotice("That diagram changed in the LaTeX. Click Edit on it again.");
    change((src) => src.slice(0, target.blockStart) + fbdToLatex(b) + src.slice(target.blockEnd));
    setNotice("Updated in your paper ✓");
  };
  const startEdit = (f: FoundFbd, i: number) => {
    onDraft(f.body);
    setEditing({ index: i, json: JSON.stringify(f.body) });
    setConfirming(null);
    setNotice("");
  };
  const remove = (f: FoundFbd) => {
    change((src) => withoutBlock(src, f));
    setConfirming(null);
    setEditing(null);
    setNotice("Deleted from your paper");
  };

  return (
    <div
      className="h-full overflow-y-auto p-6"
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target instanceof HTMLInputElement && e.target.type !== "range") {
          e.preventDefault();
          submit(); // Return in any box inserts (or updates)
        }
      }}
    >
      <div className="mx-auto flex max-w-3xl flex-col gap-8">
        <section className="flex flex-col gap-4">
          <h2 className="text-xs uppercase text-accent">{editing ? `Editing diagram ${editing.index + 1}` : "Free-body diagram"}</h2>
          <div>
            <span className={LABEL}>Start from</span>
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((p) => (
                <button key={p.name} type="button" onClick={() => onDraft(p.body)} className={`${CHOICE} ${OFF}`}>
                  {p.name}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-[auto_8rem_1fr] sm:items-end">
            <div>
              <span className={LABEL}>Object</span>
              <div className="flex gap-1.5">
                {(["box", "dot"] as const).map((shape) => (
                  <button key={shape} type="button" onClick={() => set({ shape })} className={`${CHOICE} ${b.shape === shape ? ON : OFF}`}>
                    {shape === "box" ? "Box" : "Point"}
                  </button>
                ))}
              </div>
            </div>
            <label className="block">
              <span className={LABEL}>Name</span>
              <input className={INPUT} value={b.name} maxLength={FBD_LIMITS.label} placeholder="$m$" onChange={(e) => set({ name: e.target.value })} />
            </label>
            <label className="block">
              <span className={`${LABEL} flex justify-between`}>
                Incline θ <span className="font-mono text-paper/70">{b.incline}°</span>
              </span>
              <input type="range" min={0} max={60} step={5} value={b.incline} onChange={(e) => set({ incline: Number(e.target.value) })} className="w-full accent-[#F9F21F]" />
            </label>
          </div>
          <div className="flex flex-col gap-2">
            <span className={LABEL}>Forces (0° = right, 90° = up)</span>
            {b.forces.map((f, j) => (
              <ForceRow key={j} force={f} onChange={(next) => setForce(j, next)} onRemove={() => set({ forces: b.forces.filter((_, k) => k !== j) })} />
            ))}
            <button
              type="button"
              disabled={b.forces.length >= FBD_LIMITS.forces}
              onClick={() => set({ forces: [...b.forces, { label: "$\\vec{F}$", angle: 0, length: 1.2 }] })}
              className={`${CHOICE} ${OFF} self-start disabled:opacity-40`}
            >
              + Force
            </button>
          </div>
          <div className="flex justify-center border border-dashed border-paper/25 p-4">
            <FbdPreview body={b} />
          </div>
          <label className="block">
            <span className={LABEL}>Caption (optional)</span>
            <input className={`${INPUT} font-sans`} value={b.caption} maxLength={200} placeholder="Forces on a block on a 30° incline" onChange={(e) => set({ caption: e.target.value })} />
          </label>
          {problem ? <p className="text-xs text-[#F687B3]">{problem}</p> : <p className="text-xs text-paper/40">Labels use LaTeX: $\vec{"{F}"}$, $m\vec{"{g}"}$, $\mu N$.</p>}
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
          <h2 className="text-xs uppercase text-accent">Diagrams in your paper ({inPaper.length})</h2>
          {inPaper.length === 0 && <p className="text-xs text-paper/40">No diagrams yet.</p>}
          {inPaper.map((f, i) => (
            <div key={`${i}-${f.blockStart}`} className={`group relative flex items-center gap-4 border px-3 py-2 transition-colors ${editing?.index === i ? "border-accent" : "border-paper/10 hover:border-paper/30"}`}>
              <FbdPreview body={f.body} unit={26} />
              <span className="text-sm text-paper/80">{f.body.caption || `Diagram ${i + 1}`}</span>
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

        {children}
      </div>
    </div>
  );
}
