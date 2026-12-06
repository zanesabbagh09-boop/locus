"use client";

import { useRef, useState, type ReactNode } from "react";
import MathText from "@/components/MathText";
import { FBD_LIMITS, PRESETS, fbdProblem, fbdShapes, fbdToLatex, findFbdsInSource, type FoundFbd, type FreeBody, type Force } from "@/lib/physics/fbd";
import { BUTTON, CODE, Choice, Figure, HINT, Heading, InPaper, InPaperList, LABEL, NOTICE, PRIMARY, Problem, SLIDER, SMALL, chip } from "@/components/panelUi";

// The preview follows the theme (gold on Solarized, white at night); the PDF itself is always black on white.
const PAPER = "var(--color-paper)"; // the object, its name, the angles
const ACCENT = "var(--color-accent)"; // the forces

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
// Colors go in style (not attributes) so the theme's CSS variables work in every browser.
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
          return (
            <polygon
              key={i}
              points={s.pts.map(([x, y]) => `${X(x)},${Y(y)}`).join(" ")}
              strokeWidth={1.5}
              style={{ fill: s.fill ? `color-mix(in srgb, ${PAPER} 10%, transparent)` : "none", stroke: PAPER }}
            />
          );
        if (s.t === "dot") return <circle key={i} cx={X(s.at[0])} cy={Y(s.at[1])} r={5} style={{ fill: PAPER }} />;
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
              <path d={`M ${p1[0]} ${p1[1]} A ${s.r * unit} ${s.r * unit} 0 0 0 ${p2[0]} ${p2[1]}`} fill="none" strokeWidth={1.2} style={{ stroke: PAPER }} />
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
            <line x1={x1} y1={y1} x2={bx} y2={by} strokeWidth={2.5} strokeLinecap="round" style={{ stroke: ACCENT }} />
            <polygon points={`${x2},${y2} ${bx - uy * 5},${by + ux * 5} ${bx + uy * 5},${by - ux * 5}`} style={{ fill: ACCENT }} />
            <Label x={x2 + ux * 10} y={y2 + uy * 18} text={s.label} align={c > 0.3 ? "start" : c < -0.3 ? "end" : "middle"} color={ACCENT} />
          </g>
        );
      })}
    </svg>
  );
}

const QUICK: { value: string; label: string; title: string }[] = [
  { value: "0", label: "→", title: "0° (right)" },
  { value: "90", label: "↑", title: "90° (up)" },
  { value: "180", label: "←", title: "180° (left)" },
  { value: "270", label: "↓", title: "270° (down)" },
];

// One force: its label on top (like a line on a graph), then which way it points and how long it is.
function ForceRow({ force, onChange, onRemove }: { force: Force; onChange: (f: Force) => void; onRemove: () => void }) {
  const angle = ((Math.round(force.angle) % 360) + 360) % 360;
  return (
    <div className="border-l-2 border-accent pl-4">
      <div className="mb-2.5 flex items-center gap-3 font-mono text-[12.5px]">
        <span className="shrink-0 text-soft">\force</span>
        <input
          aria-label="Label"
          value={force.label}
          maxLength={FBD_LIMITS.label}
          placeholder="its label, like $\vec{F}$"
          onChange={(e) => onChange({ ...force, label: e.target.value })}
          className="min-w-0 flex-1 border-b border-transparent bg-transparent py-0.5 text-paper outline-none transition-colors placeholder:text-faint focus:border-rule"
        />
        <button type="button" aria-label="Remove" title="Remove" className="shrink-0 px-1 text-faint transition-colors hover:text-[#dc322f]" onClick={onRemove}>
          ✕
        </button>
      </div>
      <div className="grid gap-4 @md:grid-cols-[1fr_9rem] @md:items-end">
        <div>
          <span className={`${LABEL} flex justify-between`}>
            direction
            <span className="text-faint">{angle}°</span>
          </span>
          <div className="flex items-center gap-3">
            <input aria-label="Direction" type="range" min={0} max={355} step={5} value={angle} onChange={(e) => onChange({ ...force, angle: Number(e.target.value) })} className={SLIDER} />
            <Choice options={QUICK} value={QUICK.some((q) => Number(q.value) === angle) ? String(angle) : null} onPick={(v) => onChange({ ...force, angle: Number(v) })} />
          </div>
        </div>
        <label className="block">
          <span className={`${LABEL} flex justify-between`}>
            length
            <span className="text-faint">{force.length.toFixed(1)}</span>
          </span>
          <input type="range" min={0.4} max={2.5} step={0.1} value={force.length} onChange={(e) => onChange({ ...force, length: Number(e.target.value) })} className={SLIDER} />
        </label>
      </div>
    </div>
  );
}

// Take a diagram out of the paper: its whole figure, plus one of the line breaks around it.
function withoutBlock(source: string, f: FoundFbd) {
  let end = f.blockEnd;
  if (source[f.blockStart - 1] === "\n" && source[end] === "\n") end++;
  return source.slice(0, f.blockStart) + source.slice(end);
}

const same = (a: FreeBody, b: FreeBody) => JSON.stringify(a) === JSON.stringify(b);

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
  const topRef = useRef<HTMLDivElement>(null);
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
    if (!target || JSON.stringify(target.body) !== editing.json) return setNotice("that diagram changed in the latex. click edit on it again.");
    change((src) => src.slice(0, target.blockStart) + fbdToLatex(b) + src.slice(target.blockEnd));
    setNotice("updated in your paper ✓");
  };
  const startEdit = (f: FoundFbd, i: number) => {
    onDraft(f.body);
    setEditing({ index: i, json: JSON.stringify(f.body) });
    setConfirming(null);
    setNotice("");
    topRef.current?.scrollIntoView({ behavior: "smooth" });
  };
  const remove = (f: FoundFbd) => {
    change((src) => withoutBlock(src, f));
    setConfirming(null);
    setEditing(null);
    setNotice("deleted from your paper");
  };

  return (
    <div
      className="@container h-full overflow-y-auto px-6 py-5"
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target instanceof HTMLInputElement && e.target.type !== "range") {
          e.preventDefault();
          submit(); // Return in any box inserts (or updates)
        }
      }}
    >
      <div ref={topRef} className="mx-auto flex max-w-3xl flex-col gap-6">
        <section className="flex flex-col gap-4">
          <Heading cmd={editing ? `\\freebody ${editing.index + 1}` : "\\freebody"} note={editing ? "editing the one in your paper" : "a free-body diagram, drawn with tikz"} />
          <div>
            <span className={LABEL}>start from</span>
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((p) => (
                <button key={p.name} type="button" onClick={() => onDraft(p.body)} className={chip(same(p.body, b))}>
                  {p.name}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-4 @lg:grid-cols-[auto_9rem_1fr] @lg:items-end">
            <div>
              <span className={LABEL}>object</span>
              <Choice
                options={[
                  { value: "box" as const, label: "box" },
                  { value: "dot" as const, label: "point" },
                ]}
                value={b.shape}
                onPick={(shape) => set({ shape })}
              />
            </div>
            <label className="block">
              <span className={LABEL}>name</span>
              <input className={CODE} value={b.name} maxLength={FBD_LIMITS.label} placeholder="$m$" onChange={(e) => set({ name: e.target.value })} />
            </label>
            <label className="block">
              <span className={`${LABEL} flex justify-between`}>
                incline θ<span className="text-faint">{b.incline}°</span>
              </span>
              <input type="range" min={0} max={60} step={5} value={b.incline} onChange={(e) => set({ incline: Number(e.target.value) })} className={SLIDER} />
            </label>
          </div>
          <div className="flex flex-col gap-4">
            <span className={`${LABEL} !mb-0`}>
              forces <span className="text-faint">· 0° points right, 90° up</span>
            </span>
            {b.forces.map((f, j) => (
              <ForceRow key={j} force={f} onChange={(next) => setForce(j, next)} onRemove={() => set({ forces: b.forces.filter((_, k) => k !== j) })} />
            ))}
            <button
              type="button"
              disabled={b.forces.length >= FBD_LIMITS.forces}
              onClick={() => set({ forces: [...b.forces, { label: "$\\vec{F}$", angle: 0, length: 1.2 }] })}
              className={`${BUTTON} self-start`}
            >
              + force
            </button>
          </div>
          <Figure caption={b.caption} onCaption={(caption) => set({ caption })} placeholder="what it shows (optional)">
            <FbdPreview body={b} />
          </Figure>
          {problem ? <Problem text={problem} /> : <p className={HINT}>labels take latex: $\vec{"{F}"}$, $m\vec{"{g}"}$, $\mu N$.</p>}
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

        <InPaperList count={inPaper.length} noun={["diagram", "diagrams"]}>
          {inPaper.map((f, i) => (
            <InPaper
              key={`${i}-${f.blockStart}`}
              label={`diagram ${i + 1}`}
              active={editing?.index === i}
              onEdit={() => startEdit(f, i)}
              confirming={confirming === i}
              onAskDelete={() => setConfirming(i)}
              onDelete={() => remove(f)}
              onKeep={() => setConfirming(null)}
            >
              <div className="flex items-center gap-4 pt-1">
                <span className="shrink-0">
                  <FbdPreview body={f.body} unit={26} />
                </span>
                {f.body.caption && <span className="min-w-0 truncate text-[15px] text-soft">{f.body.caption}</span>}
              </div>
            </InPaper>
          ))}
        </InPaperList>

        {children}
      </div>
    </div>
  );
}
