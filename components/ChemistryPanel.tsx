"use client";

import katex from "katex";
import "katex/contrib/mhchem"; // adds \ce{…} (chemistry) to KaTeX
import "katex/dist/katex.min.css";
import { Choice, Drawing, Gallery, HINT, InsertFoot, More, Panel, Placed, Preview, Row, Sheet, TextBox } from "@/components/panel";
import TexDrawing from "@/components/TexDrawing";
import { EXAMPLE_FORMULA, EXAMPLE_LINE, findReactionsInSource, isReactionCe, lineFrom, lineProblem, lineToCe, lineToLatex, readLine, type ChemLine, type ReactionLayout } from "@/lib/chem/reaction";
import { EXAMPLE_STRUCTURE, GALLERY, findStructuresInSource, structureProblem, structureToLatex, type Structure } from "@/lib/chem/structure";
import { usePlaced } from "@/lib/editor/usePlaced";
import { whereNote } from "@/lib/latex/insertSpot";
import { previewStructure } from "@/lib/tex/preview";

// \chemistry: a formula, a reaction, or a molecule drawn out. The page keeps what's in the boxes.
type Kind = "formula" | "reaction" | "structure";
export type ChemDraft = { kind: Kind; formula: ChemLine; reaction: ChemLine; structure: Structure };
export const CHEM_START: ChemDraft = { kind: "reaction", formula: EXAMPLE_FORMULA, reaction: EXAMPLE_LINE, structure: EXAMPLE_STRUCTURE };

const KINDS: { value: Kind; label: string }[] = [
  { value: "formula", label: "formula" },
  { value: "reaction", label: "reaction" },
  { value: "structure", label: "structure" },
];
const TITLES: Record<Kind, string> = { formula: "add a formula", reaction: "add a reaction", structure: "draw a molecule" };
const PLACES: { value: ReactionLayout; label: string; title: string }[] = [
  { value: "inline", label: "in a sentence", title: "Inside the text, where your cursor is" },
  { value: "unnumbered", label: "own line", title: "On its own line, no number" },
  { value: "numbered", label: "own line, numbered", title: "On its own line, with a number to refer to" },
];
const ARROWS = [
  { value: "->", label: "→", title: "goes to" },
  { value: "<=>", label: "⇌", title: "equilibrium" },
  { value: "<=>>", label: "⇌ right", title: "favors products" },
  { value: "<<=>", label: "⇌ left", title: "favors reactants" },
  { value: "<->", label: "↔", title: "resonance" },
  { value: "<-", label: "←", title: "reverse" },
] as const;

const WRITING: [string, string][] = [
  ["Fe^3+", "charge"],
  ["SO4^2-", "ion"],
  ["H2O(l)", "state"],
  ["NaCl(aq)", "dissolved"],
  ["CO2 ^", "gas given off"],
  ["AgCl v", "solid formed"],
  ["CuSO4*5H2O", "hydrate"],
  ["^{14}_{6}C", "isotope"],
];
const DRAWING: [string, string][] = [
  ["-   =   ~", "single, double, triple bond"],
  ["-[2]   -[6]   -[1]", "which way a bond goes, in steps of 45°: 2 up, 6 down, 1 up and right"],
  ["C(-H)(-H)-H", "branches go in ( )"],
  ["*6(-=-=-=)", "a ring of 6; *5( … ) for 5"],
  ["*6(-=-=(-OH)-=)", "a group on a ring's corner"],
  ["H_3C", "small numbers with _"],
];

// KaTeX output is safe to show: its default (trust: false) allows no links or HTML.
const set = (tex: string, display: boolean) => ({ __html: katex.renderToString(tex, { displayMode: display, throwOnError: false }) });

type Shared = {
  title: string;
  kinds: (before?: () => void) => React.ReactNode; // the three to choose from; before: what to do when another is picked
  source: string;
  cursor: number | null; // where in the LaTeX you were writing
  onChangeSource: (update: (source: string) => string) => void;
  onInsert: (latex: string, inline: boolean) => void;
};

function LinePanel({ kind, line, onLine, title, kinds, source, cursor, onChangeSource, onInsert }: Shared & { kind: "formula" | "reaction"; line: ChemLine; onLine: (l: ChemLine, kind?: Kind) => void }) {
  const found = findReactionsInSource(source); // formulas and reactions: both are a \ce{…};
  const placed = usePlaced(found, source, onChangeSource, (f) => onLine(lineFrom(f, source.slice(f.blockStart, f.blockEnd)), isReactionCe(f.ce) ? "reaction" : "formula"));
  const change = (patch: Partial<ChemLine>) => onLine({ ...line, ...patch });
  const problem = lineProblem(line);
  const wrong = (box: string) => (problem?.box === box ? problem.text : null);
  const arrow = readLine(line.text)?.arrow;
  const insert = () => onInsert(lineToLatex(line), line.layout === "inline");
  return (
    <Panel
      title={title}
      cmd="\chemistry"
      onEnter={() => {
        if (problem) return;
        if (placed.at === null) insert();
        else placed.update(lineToLatex(line));
      }}
      foot={<InsertFoot placed={placed} latex={problem ? null : lineToLatex(line)} goes={whereNote(source, cursor, line.layout === "inline")} onInsert={insert} />}
    >
      {kinds(placed.close)}
      <Placed names={found.map((f) => f.ce.slice(4, -1).slice(0, 28))} at={placed.at} onOpen={placed.open} onNew={() => { placed.close(); onLine(kind === "formula" ? EXAMPLE_FORMULA : EXAMPLE_LINE); }} />
      <TextBox
        label={kind}
        cmd="\ce"
        code
        max={260}
        value={line.text}
        placeholder={kind === "formula" ? "H2O" : "2H2 + O2 -> 2H2O"}
        hint={kind === "formula" ? "small numbers are set for you" : "type -> for the arrow"}
        error={wrong("text")}
        onChange={(text) => change({ text })}
      />
      <Preview>{problem ? <p className={HINT}>% nothing to show yet</p> : <div className="text-[22px]" dangerouslySetInnerHTML={set(lineToCe(line), true)} />}</Preview>
      <Row label="where it goes">
        <Choice options={PLACES} value={line.layout} onPick={(layout) => change({ layout })} />
      </Row>
      <More>
        {arrow && (
          <>
            <Row label="arrow">
              <Choice
                options={ARROWS.map((a) => ({ ...a }))}
                value={arrow}
                onPick={(next) => {
                  const r = readLine(line.text)!;
                  change({ text: `${r.reactants} ${next} ${r.products}`.trim() });
                }}
              />
            </Row>
            <TextBox label="over the arrow" code max={120} value={line.above} placeholder="\Delta" hint="\Delta is the sign for heat" error={wrong("above")} onChange={(above) => change({ above })} />
            <TextBox label="under the arrow" code max={120} value={line.below} placeholder="Pt" error={wrong("below")} onChange={(below) => change({ below })} />
          </>
        )}
        <Row label="how to write it">
          <Sheet rows={WRITING} show={(code) => <span className="ml-auto text-paper" dangerouslySetInnerHTML={set(`\\ce{${code}}`, false)} />} />
        </Row>
      </More>
    </Panel>
  );
}

function StructurePanel({ s, onStructure, title, kinds, source, cursor, onChangeSource, onInsert }: Shared & { s: Structure; onStructure: (s: Structure) => void }) {
  const found = findStructuresInSource(source);
  const placed = usePlaced(found, source, onChangeSource, (f) => onStructure({ code: f.code, caption: f.caption, layout: f.layout }));
  const change = (patch: Partial<Structure>) => onStructure({ ...s, ...patch });
  const code = s.code.trim();
  const inCode = structureProblem({ ...s, caption: "" });
  const problem = structureProblem(s);
  const ready = GALLERY.findIndex((g) => g.code === code);
  const insert = () => onInsert(structureToLatex(s), s.layout === "inline");
  const names = found.map((f, i) => f.caption.trim().slice(0, 24) || `structure ${i + 1}`);
  return (
    <Panel
      title={title}
      cmd="\chemistry"
      onEnter={() => {
        if (problem) return;
        if (placed.at === null) insert();
        else placed.update(structureToLatex(s));
      }}
      foot={<InsertFoot placed={placed} latex={problem ? null : structureToLatex(s)} goes={whereNote(source, cursor, s.layout === "inline")} onInsert={insert} />}
    >
      {kinds()}
      <Placed names={names} at={placed.at} onOpen={placed.open} onNew={() => { placed.close(); onStructure(EXAMPLE_STRUCTURE); }} />
      <Gallery
        label="molecule"
        items={GALLERY.map((g) => ({ name: g.name, also: g.formula, picture: <Drawing of={g.name} /> }))}
        at={ready < 0 ? null : ready}
        onPick={(i) => change({ code: GALLERY[i].code, caption: GALLERY[i].name })}
      />
      <TexDrawing code={code} ready={ready < 0 ? null : GALLERY[ready].name} wrong={inCode !== null} draw={previewStructure} caption={s.layout === "figure" ? s.caption : ""} />
      {s.layout === "figure" && <TextBox label="caption" max={200} value={s.caption} placeholder="what it is" error={inCode ? null : problem} onChange={(caption) => change({ caption })} />}
      <TextBox label="or write your own" cmd="\chemfig" code max={500} value={s.code} placeholder="*6(-=-=-=)" error={inCode} onChange={(c) => change({ code: c })} />
      <More>
        <Row label="where it goes">
          <Choice
            options={[
              { value: "figure", label: "own figure", title: "On its own, with a caption under it" },
              { value: "inline", label: "in a sentence", title: "Inside the text, where your cursor is" },
            ]}
            value={s.layout}
            onPick={(layout) => change({ layout })}
          />
        </Row>
        <Row label="how to write it">
          <Sheet rows={DRAWING} />
        </Row>
      </More>
    </Panel>
  );
}

export default function ChemistryPanel({ draft, onDraft, ...rest }: { draft: ChemDraft; onDraft: (d: ChemDraft) => void } & Omit<Shared, "title" | "kinds">) {
  const { kind } = draft;
  const shared = {
    ...rest,
    title: TITLES[kind],
    kinds: (before?: () => void) => (
      <Row label="what do you want to add?">
        <Choice options={KINDS} value={kind} onPick={(next) => {
            if (next === kind) return;
            before?.();
            onDraft({ ...draft, kind: next });
          }} />
      </Row>
    ),
  };
  if (kind === "structure") return <StructurePanel {...shared} s={draft.structure} onStructure={(structure) => onDraft({ ...draft, structure })} />;
  return <LinePanel {...shared} kind={kind} line={draft[kind]} onLine={(line, as = kind) => onDraft({ ...draft, kind: as, [as]: line })} />;
}
