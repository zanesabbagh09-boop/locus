"use client";

import { useEffect, useRef, useState } from "react";
import MathText from "@/components/MathText";
import { AddButton, Choice, Cross, Drawing, ERROR, Gallery, InsertFoot, More, Panel, Pick, Placed, Preview, Range, Row, Section, Sheet, TextBox } from "@/components/panel";
import TexDrawing from "@/components/TexDrawing";
import { usePlaced } from "@/lib/editor/usePlaced";
import { whereNote } from "@/lib/latex/insertSpot";
import { CIRCUIT_GALLERY, EXAMPLE_CIRCUIT, circuitProblem, circuitToLatex, findCircuitsInSource, type Circuit } from "@/lib/physics/circuit";
import { EXAMPLE_FBD, FBD_LIMITS, PRESETS, fbdProblem, fbdShapes, fbdToLatex, findFbdsInSource, labelProblem, type Force, type FreeBody } from "@/lib/physics/fbd";
import { LOOP_LIMIT, PARTS, changePart, findParts, readLoop, readValue, writeLoop, writeValue } from "@/lib/physics/parts";
import { previewCircuit } from "@/lib/tex/preview";

// \physics: the forces on a thing, or a circuit. The page keeps what's in the boxes.
type Kind = "forces" | "circuit";
export type PhysicsDraft = { kind: Kind; forces: FreeBody; circuit: Circuit };
export const PHYSICS_START: PhysicsDraft = { kind: "forces", forces: EXAMPLE_FBD, circuit: EXAMPLE_CIRCUIT };
type Shared = {
  kinds: React.ReactNode;
  source: string;
  cursor: number | null; // where in the LaTeX you were writing
  onChangeSource: (update: (source: string) => string) => void;
  onInsert: (latex: string) => void;
};

// The preview follows the theme (white at night, black by day); the PDF itself is always black on white.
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
export function FbdPreview({ body, unit = 60, fit = false }: { body: FreeBody; unit?: number; fit?: boolean }) { // fit: as big as its box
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
    <svg viewBox={`0 0 ${w} ${h}`} width={fit ? "100%" : w} height={fit ? "100%" : undefined} style={{ maxWidth: "100%", overflow: "visible" }} role="img" aria-label="Free-body diagram preview">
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

const WAYS: { value: string; label: string; title: string }[] = [
  { value: "0", label: "→", title: "right" },
  { value: "90", label: "↑", title: "up" },
  { value: "180", label: "←", title: "left" },
  { value: "270", label: "↓", title: "down" },
];
const turn = (angle: number) => ((Math.round(angle) % 360) + 360) % 360;
const same = (a: FreeBody, b: FreeBody) => JSON.stringify(a) === JSON.stringify(b);

function ForcesPanel({ body: b, onBody, kinds, source, cursor, onChangeSource, onInsert }: Shared & { body: FreeBody; onBody: (b: FreeBody) => void }) {
  const found = findFbdsInSource(source);
  const placed = usePlaced(found, source, onChangeSource, (f) => onBody(f.body));
  const set = (patch: Partial<FreeBody>) => onBody({ ...b, ...patch });
  const setForce = (j: number, patch: Partial<Force>) => set({ forces: b.forces.map((f, k) => (k === j ? { ...f, ...patch } : f)) });
  const problem = fbdProblem(b);
  const name = labelProblem(b.name);
  const latex = problem ? null : fbdToLatex(b);
  const preset = PRESETS.findIndex((p) => same({ ...p.body, caption: "" }, { ...b, caption: "" }));
  const rows = useRef<HTMLDivElement>(null);
  const added = useRef(false); // the new force's box gets the cursor
  useEffect(() => {
    if (!added.current) return;
    added.current = false;
    const boxes = rows.current?.querySelectorAll("input");
    boxes?.[boxes.length - 1]?.select();
  });
  return (
    <Panel
      title="draw a force diagram"
      cmd="\physics"
      onEnter={() => latex && (placed.at === null ? onInsert(latex) : placed.update(latex))}
      foot={<InsertFoot placed={placed} latex={latex} goes={whereNote(source, cursor)} onInsert={onInsert} />}
    >
      {kinds}
      <Placed names={found.map((f, i) => f.body.caption.slice(0, 24) || `diagram ${i + 1}`)} at={placed.at} onOpen={placed.open} onNew={() => { placed.close(); onBody(EXAMPLE_FBD); }} />
      <Gallery label="start from" first={4} items={PRESETS.map((p) => ({ name: p.name, picture: <FbdPreview body={p.body} fit /> }))} at={preset < 0 ? null : preset} onPick={(i) => onBody({ ...PRESETS[i].body, caption: b.caption })} />
      <Preview tall>
        <FbdPreview body={b} unit={48} />
        {b.caption.trim() && (
          <figcaption className="text-center text-[16px] text-soft">
            <MathText text={b.caption} />
          </figcaption>
        )}
      </Preview>
      <Section name="forces">
        <div ref={rows} className="flex flex-col gap-2">
          {b.forces.map((f, j) => {
            const angle = turn(f.angle);
            return (
              <div key={j} className="flex flex-wrap items-start gap-2 @sm:flex-nowrap">
                <div className="min-w-0 flex-1 basis-full @sm:basis-0">
                  <TextBox hideLabel code label={`Force ${j + 1}`} max={FBD_LIMITS.label} value={f.label} placeholder="its name, like $\vec{F}$" error={labelProblem(f.label)} onChange={(label) => setForce(j, { label })} />
                </div>
                <Choice options={WAYS} value={WAYS.some((w) => Number(w.value) === angle) ? String(angle) : null} onPick={(v) => setForce(j, { angle: Number(v) })} />
                <Cross label={`Remove force ${j + 1}`} onClick={() => set({ forces: b.forces.filter((_, k) => k !== j) })} />
              </div>
            );
          })}
        </div>
        <AddButton
          disabled={b.forces.length >= FBD_LIMITS.forces}
          onClick={() => {
            added.current = true;
            set({ forces: [...b.forces, { label: "$\\vec{F}$", angle: 0, length: 1.2 }] });
          }}
        >
          {b.forces.length >= FBD_LIMITS.forces ? `% max ${FBD_LIMITS.forces} forces` : "+ add a force"}
        </AddButton>
        {b.forces.length === 0 && <p className={`mt-2 ${ERROR}`}>a diagram needs at least one force.</p>}
      </Section>
      <TextBox label="caption" max={200} value={b.caption} placeholder="what it shows" error={labelProblem(b.caption)} onChange={(caption) => set({ caption })} />
      <More name="more: angles, lengths, the object" open={name !== null}>
        <Row label="object">
          <Choice
            options={[
              { value: "box" as const, label: "box" },
              { value: "dot" as const, label: "point" },
            ]}
            value={b.shape}
            onPick={(shape) => set({ shape })}
          />
        </Row>
        <TextBox label="its name" code max={FBD_LIMITS.label} value={b.name} placeholder="$m$" error={name} onChange={(v) => set({ name: v })} />
        <Range label="slope it stands on" min={0} max={60} step={5} value={b.incline} show={`${b.incline}°`} onChange={(incline) => set({ incline })} />
        {b.forces.map((f, j) => (
          <Section key={j} name={`force ${j + 1}`} aside={<span className="normal-case text-paper"><MathText text={f.label} inline /></span>}>
            <div className="grid gap-4 @sm:grid-cols-2">
              <Range label="direction" min={0} max={355} step={5} value={turn(f.angle)} show={`${turn(f.angle)}°`} onChange={(angle) => setForce(j, { angle })} />
              <Range label="length" min={0.4} max={2.5} step={0.1} value={f.length} show={f.length.toFixed(1)} onChange={(length) => setForce(j, { length })} />
            </div>
          </Section>
        ))}
      </More>
    </Panel>
  );
}

const WRITING: [string, string][] = [
  ["to[R, l=$R$]", "resistor, with a label"],
  ["to[C]   to[L]", "capacitor, inductor"],
  ["to[battery1]   to[V]   to[sV]", "battery, dc source, ac source"],
  ["to[nos]   to[D]   to[leD]", "switch, diode, led"],
  ["to[ammeter]   to[voltmeter]", "meters"],
  ["(0,0) -- (3,0)", "a plain wire"],
  ["node[ground] {}", "ground"],
  ["to[R, -*]   to[short, -o]", "ends in a dot (junction), or an open end"],
  ["++(2,0)", "2 to the right of the last point"],
];

// Shows "10 kΩ", writes $10\,\mathrm{k\Omega}$. What you typed stays as you typed it until the circuit changes elsewhere.
function ValueBox({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [box, setBox] = useState({ text: readValue(value), written: value });
  if (box.written !== value) setBox({ text: readValue(value), written: value });
  return (
    <TextBox
      hideLabel
      code
      label={label}
      max={60}
      value={box.text}
      placeholder="10 kΩ"
      onChange={(text) => {
        const written = writeValue(text).trim();
        setBox({ text, written });
        onChange(written);
      }}
    />
  );
}

function CircuitPanel({ c, onCircuit, kinds, source, cursor, onChangeSource, onInsert }: Shared & { c: Circuit; onCircuit: (c: Circuit) => void }) {
  const found = findCircuitsInSource(source);
  const placed = usePlaced(found, source, onChangeSource, (f) => onCircuit({ code: f.code, caption: f.caption }));
  const code = c.code.trim();
  const setCode = (next: string) => onCircuit({ ...c, code: next });
  const inCode = circuitProblem({ code, caption: "" });
  const problem = circuitProblem(c);
  const latex = problem ? null : circuitToLatex(c);
  const ready = CIRCUIT_GALLERY.findIndex((g) => g.code === code);
  const parts = findParts(c.code);
  const loop = readLoop(c.code);
  const full = loop !== null && loop.length >= LOOP_LIMIT;
  return (
    <Panel
      title="draw a circuit"
      cmd="\physics"
      onEnter={() => latex && (placed.at === null ? onInsert(latex) : placed.update(latex))}
      foot={<InsertFoot placed={placed} latex={latex} goes={whereNote(source, cursor)} onInsert={onInsert} />}
    >
      {kinds}
      <Placed names={found.map((f, i) => f.caption.slice(0, 24) || `circuit ${i + 1}`)} at={placed.at} onOpen={placed.open} onNew={() => { placed.close(); onCircuit(EXAMPLE_CIRCUIT); }} />
      <Gallery label="start from" items={CIRCUIT_GALLERY.map((g) => ({ name: g.name, picture: <Drawing of={g.name} /> }))} at={ready < 0 ? null : ready} onPick={(i) => onCircuit({ code: CIRCUIT_GALLERY[i].code, caption: CIRCUIT_GALLERY[i].name })} />
      <TexDrawing code={code} ready={ready < 0 ? null : CIRCUIT_GALLERY[ready].name} wrong={inCode !== null} draw={previewCircuit} caption={c.caption} />
      {parts.length > 0 && (
        <Section name="parts, and what each is worth">
          <div className="flex flex-col gap-2">
            {parts.map((part, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="w-16 shrink-0 text-paper [&>span]:h-9">
                  <Drawing of={`part ${part.kind}`} />
                </span>
                <div className="min-w-0 flex-[3]">
                  <Pick label={`Part ${i + 1}`} value={part.kind} options={PARTS.map((p) => ({ value: p.kind, label: p.name }))} onPick={(kind) => setCode(changePart(c.code, part, { kind }))} />
                </div>
                <div className="min-w-0 flex-[2]">
                  <ValueBox label={`Value of part ${i + 1}`} value={part.value} onChange={(value) => setCode(changePart(c.code, part, { value }))} />
                </div>
                {loop && loop.length > 2 && <Cross label={`Remove part ${i + 1}`} onClick={() => setCode(writeLoop(loop.filter((_, k) => k !== i)))} />}
              </div>
            ))}
          </div>
          {loop && (
            <AddButton disabled={full} onClick={() => setCode(writeLoop([...loop.slice(0, -1), "R, l=$R$", loop.at(-1)!]))}>
              {full ? `% max ${LOOP_LIMIT} parts` : "+ add a part"}
            </AddButton>
          )}
        </Section>
      )}
      <TextBox label="caption" max={200} value={c.caption} placeholder="what it is" error={inCode ? null : problem} onChange={(caption) => onCircuit({ ...c, caption })} />
      <More name="more: write it yourself" open={inCode !== null}>
        <TextBox label="the drawing" cmd="circuitikz" code rows={5} max={3000} value={c.code} placeholder={CIRCUIT_GALLERY[0].code} error={inCode} onChange={setCode} />
        <Row label="how to write it">
          <Sheet rows={WRITING} />
        </Row>
      </More>
    </Panel>
  );
}

export default function PhysicsPanel({ draft, onDraft, ...rest }: { draft: PhysicsDraft; onDraft: (d: PhysicsDraft) => void } & Omit<Shared, "kinds">) {
  const { kind } = draft;
  const kinds = (
    <Row label="what do you want to add?">
      <Choice
        options={[
          { value: "forces" as const, label: "force diagram" },
          { value: "circuit" as const, label: "circuit" },
        ]}
        value={kind}
        onPick={(next) => onDraft({ ...draft, kind: next })}
      />
    </Row>
  );
  if (kind === "circuit") return <CircuitPanel {...rest} kinds={kinds} c={draft.circuit} onCircuit={(circuit) => onDraft({ ...draft, circuit })} />;
  return <ForcesPanel {...rest} kinds={kinds} body={draft.forces} onBody={(forces) => onDraft({ ...draft, forces })} />;
}
