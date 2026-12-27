"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import katex from "katex";
import "katex/dist/katex.min.css";
import CleanGraph from "@/components/CleanGraph";
import { PosterCanvas } from "@/components/CoverPanel";
import { Drawing, chip } from "@/components/panel";
import { NEW_COVER, posterSpec } from "@/lib/cover/cover";
import { POSTER_LAYOUTS, type Faces } from "@/lib/cover/poster";
import { loadPosterFonts } from "@/lib/cover/posterFonts";
import { CLEAN_COLORS, curveError } from "@/lib/graphs/clean";
import { evaluate, parse } from "@/lib/graphs/expr";
import { drawingName } from "@/lib/tex/drawingName";

// One line to type on, and what it makes under it, by the site's own code: a graph of any formula, a cover with any
// title, any math, the ready-made molecules and circuits, the templates. It types by itself until someone else does.
const MOLECULES = ["glycine", "benzene", "naphthalene", "phenol", "pyridine", "toluene", "cyclohexane", "acetone", "ethene", "ethyne", "methane", "water", "carbon dioxide"];
export const CIRCUITS = ["inverting op-amp", "series rlc (ac)", "rc with a switch", "voltage divider", "parallel resistors", "led resistor", "series rc"];
const TEMPLATES = ["lecture notes", "problem set", "lab report", "article", "proof", "cv", "essay", "letter", "proposal"];
const KINDS = [
  { name: "\\graph", line: "\\graph sin(3x) / x" },
  { name: "\\cover", line: "\\cover the shape of a wave" },
  { name: "\\chemistry", line: "\\chemistry glycine" },
  { name: "\\[ math \\]", line: "\\[ \\int_0^\\infty e^{-x^2} dx" },
  { name: "\\physics", line: "\\physics inverting op-amp" },
  { name: "\\template", line: "\\template lecture notes" },
];
const COLORS = [
  { page: "#0B1F4B", text: "#FFFFFF" },
  { page: "#F4EFE4", text: "#111111" },
  { page: "#7A1020", text: "#FFFFFF" },
  { page: "#FFFFFF", text: "#111111" },
];

export type Made = { kind: "graph" | "cover" | "math" | "drawing" | "template"; of: string };
type Read = { made: Made } | { hint: string } | null; // null: still being typed

const pick = (list: string[], typed: string) => list.find((x) => x === typed) ?? null;
function read(line: string): Read {
  const text = line.trim();
  if (text.startsWith("\\[")) {
    const tex = text.slice(2).replace(/\\\]$/, "").trim();
    if (!tex) return null;
    try {
      katex.renderToString(tex, { throwOnError: true, displayMode: true, maxExpand: 500 });
      return { made: { kind: "math", of: tex } };
    } catch {
      return null;
    }
  }
  const [, cmd = "", rest = ""] = /^\\?([a-z]+)\s+(.*)$/i.exec(text) ?? [];
  const of = rest.trim();
  if (!of) return null;
  const word = of.toLowerCase();
  const among = (list: string[], kind: Made["kind"]): Read => {
    const found = pick(list, word);
    if (found) return { made: { kind, of: found } };
    return list.some((x) => x.startsWith(word)) ? null : { hint: `try ${list.slice(0, 5).join(", ")}` };
  };
  switch (cmd.toLowerCase()) {
    case "graph":
    case "graphs":
      return curveError(of) ? { hint: "" } : { made: { kind: "graph", of } };
    case "cover":
      return { made: { kind: "cover", of } };
    case "chemistry":
      return among(MOLECULES, "drawing");
    case "physics":
      return among(CIRCUITS, "drawing");
    case "template":
    case "templates":
      return among(TEMPLATES, "template");
    default:
      return { hint: "that one isn't here. press a command below." };
  }
}

// From -10 to 10, or from 0 where there's nothing to the left of it (a root, a log).
export function rangeOf(expr: string): [number, number] {
  const node = parse(expr.replace(/^\s*(?:y|f\s*\(\s*x\s*\))\s*=/i, ""));
  return [-7, -4.3, -2.1, -0.6].some((x) => Number.isFinite(evaluate(node, x))) ? [-10, 10] : [0, 10];
}

function Cover({ title, layout, faces }: { title: string; layout: number; faces: Faces }) {
  const spec = useMemo(() => posterSpec({ ...NEW_COVER, layout: POSTER_LAYOUTS[layout] }, { title, author: "Your Name", colors: COLORS[layout] }), [title, layout]);
  return spec && <PosterCanvas spec={spec} picture={null} faces={faces} aspect={8.5 / 11} label={`a cover: ${title}`} />;
}

function Shows({ made, faces, layout }: { made: Made; faces: Faces | null; layout: number }): ReactNode {
  switch (made.kind) {
    case "graph": {
      const [xMin, xMax] = rangeOf(made.of);
      return (
        <div className="w-full max-w-[min(860px,95svh)]">
          <CleanGraph graph={{ id: "typed", style: "clean", title: "", xLabel: "$x$", yLabel: "$y$", xMin, xMax, series: [{ kind: "function", expr: made.of, label: "", color: CLEAN_COLORS[1] }] }} line={460} />
        </div>
      );
    }
    case "cover":
      return <div className="aspect-[8.5/11] h-full max-w-full shadow-[0_0_0_1px_var(--color-rule)]">{faces && <Cover title={made.of} layout={layout} faces={faces} />}</div>;
    case "math":
      return <div className="max-w-full overflow-x-auto overflow-y-hidden py-4 text-[clamp(26px,5vw,72px)] [&_.katex-display]:my-0" dangerouslySetInnerHTML={{ __html: katex.renderToString(made.of, { displayMode: true, throwOnError: false, trust: false, maxExpand: 500 }) }} />;
    case "drawing":
      return (
        <div role="img" aria-label={made.of} className="h-full w-full [&>span]:mx-auto [&>span]:h-full [&>span]:w-full [&>span]:max-w-[820px]">
          <Drawing of={made.of} big />
        </div>
      );
    case "template":
      return <Image src={`/templates/${drawingName(made.of)}.png`} alt={`the ${made.of} template`} width={680} height={880} sizes="600px" className="h-full w-auto max-w-full object-contain shadow-[0_0_0_1px_var(--color-rule)]" />;
  }
}

const TYPE = 62;
const STAY = 2600;

// go: it may start typing by itself. onMade: told of each thing someone else makes, once they stop typing.
export default function Prompt({ go, onMade }: { go: boolean; onMade: (made: Made, layout: number) => void }) {
  const [line, setLine] = useState(KINDS[0].line);
  const [mine, setMine] = useState(false);
  const [layout, setLayout] = useState(COLORS.length - 1); // (the next one is the first)
  const [faces, setFaces] = useState<Faces | null>(null);
  const box = useRef<HTMLInputElement>(null);
  const now = useMemo(() => read(line), [line]);
  const [made, setMade] = useState<Made>({ kind: "graph", of: "sin(3x) / x" }); // the last thing that could be made: it stays while the next is typed
  if (now && "made" in now && (now.made.kind !== made.kind || now.made.of !== made.of)) setMade(now.made);

  useEffect(() => {
    let live = true;
    loadPosterFonts().then((f) => live && setFaces(f), () => {});
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!go || mine || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let [i, n, timer] = [0, KINDS[0].line.length, 0];
    const step = () => {
      if (document.hidden) return void (timer = window.setTimeout(step, 500));
      const whole = KINDS[i].line;
      if (n < whole.length) {
        n++;
        // (a command goes in at once, as if picked from the list; what comes after it is typed)
        if (n === 1) n = whole.indexOf(" ") + 1;
        setLine(whole.slice(0, n));
        timer = window.setTimeout(step, n === whole.length ? STAY : TYPE);
      } else {
        i = (i + 1) % KINDS.length;
        n = 0;
        if (i === 1) setLayout((l) => (l + 1) % COLORS.length);
        setLine("");
        timer = window.setTimeout(step, 260);
      }
    };
    timer = window.setTimeout(step, STAY);
    return () => window.clearTimeout(timer);
  }, [go, mine]);
  useEffect(() => {
    if (!mine || !now || !("made" in now)) return;
    const timer = window.setTimeout(() => onMade(now.made, layout), 500);
    return () => window.clearTimeout(timer);
  }, [mine, now, layout, onMade]);

  const take = (to: string, focus = true) => {
    setMine(true);
    setLine(to);
    if (focus && window.matchMedia("(pointer: fine)").matches)
      requestAnimationFrame(() => {
        box.current?.focus();
        box.current?.setSelectionRange(to.indexOf(" ") + 1, to.length);
      });
  };
  const on = (name: string) => line.startsWith(name.slice(0, name.startsWith("\\[") ? 2 : undefined));

  return (
    <section aria-label="Type a command, see what it makes" className="locus-wrap flex h-full flex-col pb-[4svh] pt-[3svh]">
      <h2 className="locus-hero text-[clamp(40px,11vw,72px)] lg:text-[clamp(56px,5.6vw,92px)]">type it, and it&rsquo;s made.</h2>
      <label className="mt-[3svh] flex items-baseline border-b border-paper pb-2 font-mono text-[clamp(21px,3.6vw,54px)] tracking-[-0.03em]">
        <input
          ref={box}
          value={line}
          onChange={(e) => {
            setMine(true);
            setLine(e.target.value);
          }}
          onPointerDown={() => setMine(true)}
          maxLength={90}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          aria-label="A command"
          className="min-w-0 flex-1 bg-transparent leading-[1.3] text-head outline-none"
        />
      </label>
      <div className="grid min-h-0 flex-1 place-items-center py-[4svh]">
        <div className="flex h-full min-h-0 w-full items-center justify-center">
          <Shows made={made} faces={faces} layout={layout} />
        </div>
      </div>
      <p role="status" className="min-h-6 text-center text-[16px]">
        {mine && now && "hint" in now ? now.hint : ""}
      </p>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex flex-wrap gap-2">
          {KINDS.map((k) => (
            <button key={k.name} type="button" aria-pressed={on(k.name)} onClick={() => { take(k.line); if (k.name === "\\cover") setLayout((l) => (l + 1) % COLORS.length); }} className={`${chip(on(k.name))} min-h-11 font-mono`}>
              {k.name}
            </button>
          ))}
        </div>
        <Link href="/create" className="locus-control locus-primary min-h-11">
          start a paper
        </Link>
      </div>
    </section>
  );
}
