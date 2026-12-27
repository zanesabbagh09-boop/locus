"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { PosterCanvas } from "@/components/CoverPanel";
import { SmallPage } from "@/components/DesignPanel";
import { Drawing, chip } from "@/components/panel";
import { FbdPreview } from "@/components/PhysicsPanel";
import { NEW_COVER, posterSpec } from "@/lib/cover/cover";
import { LOOK, POSTER_LAYOUTS, type Faces } from "@/lib/cover/poster";
import { loadPosterFonts } from "@/lib/cover/posterFonts";
import { DEFAULT_DESIGN } from "@/lib/documents/defaults";
import { PRESETS } from "@/lib/physics/fbd";

// What's in locus, a row each: the command, a few things to press, and what it makes. Each picture is the one the tool
// itself draws (the editor's own poster, page, drawings and templates), not a picture of the tool. A row goes through
// its choices by itself while it's on screen, until one is pressed.
type Pick = { name: string; show: ReactNode };
const TURN = 2800;

function Thing({ cmd, picks }: { cmd: string; picks: Pick[] }) {
  const root = useRef<HTMLElement>(null);
  const [at, setAt] = useState(0);
  const [mine, setMine] = useState(false); // someone has picked: it stops turning
  const count = picks.length;
  useEffect(() => {
    const el = root.current;
    if (!el || mine || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timer = 0;
    const seen = new IntersectionObserver(
      ([entry]) => {
        window.clearInterval(timer);
        if (entry.isIntersecting) timer = window.setInterval(() => setAt((i) => (i + 1) % count), TURN);
      },
      { threshold: 0.6 },
    );
    seen.observe(el);
    return () => {
      window.clearInterval(timer);
      seen.disconnect();
    };
  }, [mine, count]);
  return (
    <section ref={root} aria-label={cmd} className="locus-hair grid gap-x-12 gap-y-8 py-10 lg:min-h-[560px] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:py-14">
      <div>
        <h3 className="font-mono text-[clamp(30px,8vw,40px)] leading-none tracking-[-0.03em] text-head lg:text-[clamp(40px,4vw,60px)]">{cmd}</h3>
        <div className="mt-7 flex flex-wrap gap-2">
          {picks.map((p, i) => (
            <button
              key={p.name}
              type="button"
              aria-pressed={i === at}
              onClick={() => {
                setMine(true);
                setAt(i);
              }}
              className={`${chip(i === at)} min-h-11`}
            >
              {p.name}
            </button>
          ))}
        </div>
      </div>
      <div className="grid min-h-[300px] min-w-0 place-items-center">
        {picks.map((p, i) => (
          <div key={p.name} inert={i !== at} className={`col-start-1 row-start-1 flex w-full justify-center transition-opacity duration-300 ${i === at ? "" : "opacity-0"}`}>
            {p.show}
          </div>
        ))}
      </div>
    </section>
  );
}

const TITLE = "On the Basel problem";
const COVER_COLORS = { stack: { page: "#0B1F4B", text: "#FFFFFF" }, plate: { page: "#F4EFE4", text: "#111111" }, banner: { page: "#7A1020", text: "#FFFFFF" }, split: { page: "#FFFFFF", text: "#111111" } };
// (drawn once its fonts are here, in the browser: it carries today's date)
function Poster({ layout, faces }: { layout: (typeof POSTER_LAYOUTS)[number]; faces: Faces }) {
  const [spec] = useState(() => posterSpec({ ...NEW_COVER, layout }, { title: TITLE, author: "Your Name", colors: COVER_COLORS[layout] }));
  return <div>{spec && <PosterCanvas spec={spec} picture={null} faces={faces} aspect={8.5 / 11} label={`${TITLE}, as a ${LOOK[layout].name} cover`} />}</div>;
}

const PAGE = {
  title: TITLE,
  author: "Your Name",
  abstract: "The reciprocals of the squares add up to π²/6. We follow Euler’s first proof: write the sine as a product over its zeros, then compare a single coefficient.",
  pieces: [
    { kind: "head" as const, text: "1   The sum" },
    { kind: "text" as const, text: "Add up the reciprocals of the squares and the total creeps past 1.6 and all but stops. In 1734 Euler found where it was going:" },
    { kind: "math" as const, text: "1 + 1/4 + 1/9 + 1/16 + ⋯ = π²/6." },
    { kind: "text" as const, text: "Nothing in the sum looks like a circle, so the surprise is the π. It comes from the sine." },
    { kind: "head" as const, text: "2   The sine as a product" },
    { kind: "text" as const, text: "The function sin x / x is 1 at zero, and it vanishes at every other multiple of π. A polynomial with that value and those zeros would have to be a product, with one factor for each pair of zeros. Euler wrote the sine the same way." },
    { kind: "text" as const, text: "Multiply the product out. Each factor gives one piece of the term in x², and the series for the sine gives that same term directly. The two have to agree." },
  ],
};
const DESIGNS = [
  { name: "computer modern", d: {} },
  { name: "times, justified", d: { fontFamily: "Times", textAlignment: "justify", pageMargin: "1.5in" } },
  { name: "helvetica, 14 pt", d: { fontFamily: "Helvetica", fontSize: "14pt", lineSpacing: "1.15" } },
  { name: "white on navy", d: { backgroundColor: "#03061C", textColor: "#FFFFFF", lineSpacing: "1.5" } },
];

const drawn = (name: string) => (
  <div role="img" aria-label={name} className="flex w-full justify-center [&>span]:h-[300px] [&>span]:w-full [&>span]:max-w-[460px]">
    <Drawing of={name} big />
  </div>
);

const SOURCES = [
  { name: "a doi", typed: "10.1038/171737a0", made: ["J. D. Watson and F. H. C. Crick. Molecular structure of nucleic acids: a structure for deoxyribose nucleic acid. ", "Nature", ", 171:737–738, 1953."] },
  { name: "an arxiv number", typed: "1706.03762", made: ["A. Vaswani, N. Shazeer, N. Parmar, J. Uszkoreit, L. Jones, A. N. Gomez, Ł. Kaiser, and I. Polosukhin. Attention is all you need. ", "arXiv:1706.03762", ", 2017."] },
];

const TEMPLATES = [
  ["research article", "article"],
  ["problem set", "problem-set"],
  ["lab report", "lab-report"],
  ["lecture notes", "lecture-notes"],
  ["cv", "cv"],
];

export default function Things() {
  const [faces, setFaces] = useState<Faces | null>(null);
  useEffect(() => {
    let live = true;
    loadPosterFonts().then((f) => live && setFaces(f), () => {});
    return () => {
      live = false;
    };
  }, []);
  const incline = PRESETS.find((p) => p.name === "Block on an incline") ?? PRESETS[0];
  return (
    <div>
      <Thing cmd="\cover" picks={POSTER_LAYOUTS.map((layout) => ({ name: LOOK[layout].name.toLowerCase(), show: <div className="aspect-[8.5/11] w-full max-w-[380px] shadow-[0_0_0_1px_var(--color-rule)]">{faces && <Poster layout={layout} faces={faces} />}</div> }))} />
      <Thing cmd="\design" picks={DESIGNS.map(({ name, d }) => ({ name, show: <div role="img" aria-label={`the paper in ${name}`} className="w-full max-w-[380px]"><SmallPage d={{ ...DEFAULT_DESIGN, ...d }} paper={PAGE} /></div> }))} />
      <Thing cmd="\chemistry" picks={["Benzene", "Glycine", "Naphthalene", "Phenol"].map((name) => ({ name: name.toLowerCase(), show: drawn(name) }))} />
      <Thing
        cmd="\physics"
        picks={[
          { name: "an op-amp", show: drawn("Inverting op-amp") },
          { name: "forces on a slope", show: <div role="img" aria-label="a block on a slope, with the forces on it" className="w-full max-w-[420px]"><FbdPreview body={incline.body} unit={90} /></div> },
          { name: "an rlc circuit", show: drawn("Series RLC (AC)") },
        ]}
      />
      <Thing
        cmd="\references"
        picks={SOURCES.map((s) => ({
          name: s.name,
          show: (
            <div className="w-full max-w-[34rem]">
              <p className="border-b border-paper pb-3 font-mono text-[20px] lg:text-[26px]">{s.typed}</p>
              <p className="mt-6 flex gap-4 font-serif text-[20px] leading-[1.45] lg:text-[24px]">
                <span>[1]</span>
                <span>
                  {s.made[0]}
                  <em>{s.made[1]}</em>
                  {s.made[2]}
                </span>
              </p>
            </div>
          ),
        }))}
      />
      <Thing
        cmd="\templates"
        picks={TEMPLATES.map(([name, id]) => ({ name, show: <Image src={`/templates/${id}.png`} alt={`the ${name} template`} width={680} height={880} sizes="380px" className="h-auto w-full max-w-[380px] shadow-[0_0_0_1px_var(--color-rule)]" /> }))}
      />
    </div>
  );
}
