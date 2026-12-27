"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import katex from "katex";
import "katex/dist/katex.min.css";
import CleanGraph from "@/components/CleanGraph";
import { PosterCanvas } from "@/components/CoverPanel";
import { SmallPage } from "@/components/DesignPanel";
import { FbdPreview } from "@/components/PhysicsPanel";
import { NEW_COVER, posterSpec } from "@/lib/cover/cover";
import { POSTER_LAYOUTS, type Faces } from "@/lib/cover/poster";
import { loadPosterFonts } from "@/lib/cover/posterFonts";
import { DEFAULT_DESIGN } from "@/lib/documents/defaults";
import { CLEAN_COLORS } from "@/lib/graphs/clean";
import { PRESETS } from "@/lib/physics/fbd";
import { CIRCUITS, rangeOf, type Made } from "@/components/about/Prompt";
import { drawingName } from "@/lib/tex/drawingName";

// Everything locus makes, on one wall that never ends: pages, covers, graphs, molecules, circuits, math, all of it made
// by the tools themselves. It drifts, and goes faster as you scroll. Press a command and the wall is only what it makes;
// press a piece and it opens.
type Kind = "\\graphs" | "\\cover" | "\\chemistry" | "\\physics" | "\\templates" | "\\design" | "math";
type Piece = { id: string; kind: Kind; name: string; show: ReactNode };
const KINDS: Kind[] = ["\\graphs", "\\cover", "\\chemistry", "\\physics", "\\templates", "\\design", "math"];

const Page = ({ id }: { id: string }) => <Image src={`/templates/${id}.png`} alt="" width={id === "formula-sheet" ? 880 : 680} height={id === "formula-sheet" ? 680 : 880} sizes="(min-width: 1024px) 420px, 60vw" className="h-auto w-full shadow-[0_0_0_1px_var(--color-rule)]" />;
const Line = ({ of, ratio }: { of: string; ratio: number }) => {
  const src = `url(/drawings/${drawingName(of)}.png)`;
  return <span className="block w-full bg-current" style={{ aspectRatio: ratio, mask: `${src} center / contain no-repeat`, WebkitMask: `${src} center / contain no-repeat` }} />;
};
const GraphPiece = ({ id, exprs, from, to }: { id: string; exprs: string[]; from: number; to: number }) => (
  <div className="bg-white px-[4%] py-[5%] text-black">
    <CleanGraph graph={{ id, style: "clean", title: "", xLabel: "$x$", yLabel: "$y$", xMin: from, xMax: to, series: exprs.map((expr, i) => ({ kind: "function", expr, label: "", color: CLEAN_COLORS[i] })) }} line={330} />
  </div>
);
const MathPiece = ({ tex }: { tex: string }) => (
  <div className="@container overflow-hidden py-[12%]">
    <div className="flex justify-center text-[8.4cqw]" dangerouslySetInnerHTML={{ __html: katex.renderToString(`\\displaystyle ${tex}`, { throwOnError: false, trust: false, maxExpand: 500 }) }} />
  </div>
);
function Poster({ title, layout, colors, faces }: { title: string; layout: number; colors: { page: string; text: string }; faces: Faces }) {
  const [spec] = useState(() => posterSpec({ ...NEW_COVER, layout: POSTER_LAYOUTS[layout] }, { title, author: "Your Name", colors }));
  return spec && <PosterCanvas spec={spec} picture={null} faces={faces} aspect={8.5 / 11} label="" />;
}
const COVERS = [
  { title: "The shape of a wave", layout: 0, colors: { page: "#0B1F4B", text: "#FFFFFF" } },
  { title: "On the Basel problem", layout: 1, colors: { page: "#F4EFE4", text: "#111111" } },
  { title: "Why bridges sing", layout: 2, colors: { page: "#7A1020", text: "#FFFFFF" } },
  { title: "Counting to infinity", layout: 3, colors: { page: "#FFFFFF", text: "#111111" } },
  { title: "A field guide to primes", layout: 0, colors: { page: "#14532D", text: "#FFFFFF" } },
];
const GRAPHS = [
  { name: "sin(3x) / x", exprs: ["sin(3x)/x"], from: -10, to: 10 },
  { name: "two waves", exprs: ["sin(x)", "sin(x) + sin(3x)/3"], from: 0, to: 12 },
  { name: "a bell curve", exprs: ["exp(-x^2/2)", "exp(-x^2/6)"], from: -5, to: 5 },
  { name: "a damped spring", exprs: ["exp(-x/5) * cos(2x)"], from: 0, to: 15 },
];
const DRAWN: [Kind, string, number][] = [
  ["\\chemistry", "benzene", 226 / 256],
  ["\\physics", "inverting op-amp", 430 / 256],
  ["\\chemistry", "glycine", 502 / 229],
  ["\\physics", "series rlc (ac)", 512 / 244],
  ["\\chemistry", "naphthalene", 421 / 256],
  ["\\physics", "voltage divider", 372 / 256],
  ["\\chemistry", "acetone", 386 / 185],
  ["\\physics", "rc with a switch", 2],
];
const MATH = [
  ["Euler's identity", "e^{i\\pi}+1=0"],
  ["the Basel problem", "\\sum_{n=1}^{\\infty}\\frac{1}{n^2}=\\frac{\\pi^2}{6}"],
  ["the Gaussian integral", "\\int_{-\\infty}^{\\infty}e^{-x^2}dx=\\sqrt{\\pi}"],
  ["Gauss's law", "\\oint \\vec{E}\\cdot d\\vec{A}=\\frac{Q}{\\varepsilon_0}"],
];
const TEXT = {
  title: "The shape of a wave",
  author: "Your Name",
  abstract: "",
  pieces: [
    { kind: "head" as const, text: "1   One string" },
    { kind: "text" as const, text: "Pluck a string and it moves in many ways at once. Each way has its own pitch, a whole number times the lowest, and the sound you hear is all of them added up." },
    { kind: "math" as const, text: "f(x) = sin x + ⅓ sin 3x + ⅕ sin 5x + ⋯" },
    { kind: "text" as const, text: "Add enough of them and the curve squares off. Stop early and it overshoots at each corner, by about nine percent, however many terms you take." },
    { kind: "head" as const, text: "2   Two strings" },
    { kind: "text" as const, text: "Tune a second string close to the first and the two drift in and out of step. The sound swells and fades, and the rate of it is the difference between their pitches." },
    { kind: "text" as const, text: "That is how a piano is tuned by ear: turn the pin until the swelling slows, and stops." },
  ],
};
const LOOKS = [
  { name: "white on navy", d: { backgroundColor: "#03061C", textColor: "#FFFFFF", lineSpacing: "1.3" } },
  { name: "helvetica", d: { fontFamily: "Helvetica", fontSize: "14pt", lineSpacing: "1.15" } },
];
const PAGES = [["lecture-notes", "lecture notes"], ["cv", "cv"], ["problem-set", "problem set"], ["formula-sheet", "formula sheet"], ["lab-report", "lab report"], ["graph-essay", "graph essay"], ["proof", "proof"]];

function piecesOf(faces: Faces | null): Piece[] {
  const slope = PRESETS.find((p) => p.name === "Block on an incline") ?? PRESETS[0];
  const by: Piece[][] = [
    PAGES.map(([id, name]) => ({ id, kind: "\\templates", name, show: <Page id={id} /> })),
    GRAPHS.map((g) => ({
      id: g.name,
      kind: "\\graphs",
      name: g.name,
      show: <GraphPiece id={drawingName(g.name)} exprs={g.exprs} from={g.from} to={g.to} />,
    })),
    DRAWN.map(([kind, name, ratio]) => ({ id: name, kind, name, show: <div className="px-[6%] py-[9%]"><Line of={name} ratio={ratio} /></div> })),
    COVERS.map((c) => ({ id: c.title, kind: "\\cover", name: c.title.toLowerCase(), show: <div className="aspect-[8.5/11] w-full shadow-[0_0_0_1px_var(--color-rule)]">{faces && <Poster {...c} faces={faces} />}</div> })),
    [
      ...MATH.map(([name, tex]): Piece => ({ id: name, kind: "math", name, show: <MathPiece tex={tex} /> })),
      { id: "slope", kind: "\\physics", name: "forces on a slope", show: <div className="py-[4%]"><FbdPreview body={slope.body} unit={70} /></div> },
    ],
    LOOKS.map((l) => ({ id: l.name, kind: "\\design", name: l.name, show: <SmallPage d={{ ...DEFAULT_DESIGN, ...l.d }} paper={TEXT} /> })),
  ];
  // one of each kind in turn, so that no two alike sit together
  const out: Piece[] = [];
  for (let i = 0; by.some((list) => i < list.length); i++) for (const list of by) if (list[i]) out.push(list[i]);
  return out;
}

const INKS = COVERS.slice(0, 4).map((c) => c.colors); // (a color to each layout, as the typing line has them)
export type Yours = { made: Made; layout: number };
// What someone typed on the line above, as a piece of the wall.
function yoursOf({ made: { kind, of }, layout }: Yours, faces: Faces | null): Piece {
  const it = { id: `yours ${kind} ${of} ${layout}`, name: of };
  switch (kind) {
    case "graph": {
      const [xMin, xMax] = rangeOf(of);
      return { ...it, kind: "\\graphs", show: <GraphPiece id="yours" exprs={[of]} from={xMin} to={xMax} /> };
    }
    case "cover":
      return { ...it, kind: "\\cover", show: <div className="aspect-[8.5/11] w-full shadow-[0_0_0_1px_var(--color-rule)]">{faces && <Poster title={of} layout={layout} colors={INKS[layout]} faces={faces} />}</div> };
    case "math":
      return { ...it, kind: "math", name: "your math", show: <MathPiece tex={of} /> };
    case "template":
      return { ...it, kind: "\\templates", show: <Page id={drawingName(of)} /> };
    case "drawing":
      return { ...it, kind: CIRCUITS.includes(of) ? "\\physics" : "\\chemistry", show: <div className="px-[6%] py-[9%]"><Line of={of} ratio={1.6} /></div> };
  }
}

const SPEED = [14, -10, 18]; // px a second, a column each

export default function Wall({ yours }: { yours: Yours | null }) {
  const [faces, setFaces] = useState<Faces | null>(null);
  const [kind, setKind] = useState<Kind | null>(null);
  const [open, setOpen] = useState<Piece | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const root = useRef<HTMLElement>(null);
  const held = useRef(false);
  useEffect(() => {
    let live = true;
    loadPosterFonts().then((f) => live && setFaces(f), () => {});
    return () => {
      live = false;
    };
  }, []);
  const pieces = useMemo(() => piecesOf(faces), [faces]);
  const own = useMemo(() => yours && yoursOf(yours, faces), [yours, faces]);
  const columns = useMemo(() => {
    const some = pieces.filter((p) => p.kind === kind);
    let out = [0, 1, 2].map((c) => pieces.filter((_, i) => i % 3 === c));
    if (some.length) {
      // one kind: every column has all of it, each starting further on, as many times as it takes to fill the screen
      const [step, most] = [Math.ceil(some.length / 3), Math.ceil(9 / some.length) * some.length];
      out = out.map((_, c) => Array.from({ length: most }, (_, i) => some[(i + c * step) % some.length]));
    }
    // what they made goes in twice, so that one of them is always near
    if (own && (!kind || kind === own.kind)) out = out.map((list, c) => (c === 2 ? list : [...list.slice(0, 1 + c * 3), own, ...list.slice(1 + c * 3)]));
    return out;
  }, [pieces, kind, own]);

  useEffect(() => {
    const el = root.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const strips = [...el.querySelectorAll<HTMLElement>("[data-strip]")];
    const at = strips.map(() => 0);
    let [raf, last, y, push] = [0, 0, window.scrollY, 0];
    const draw = (t: number) => {
      raf = requestAnimationFrame(draw);
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      push += (window.scrollY - y - push) * 0.2;
      y = window.scrollY;
      strips.forEach((strip, i) => {
        const half = strip.scrollHeight / 2;
        if (!half) return;
        at[i] += (held.current ? 0 : SPEED[i] * dt) + push * [0.5, -0.35, 0.8][i];
        at[i] = ((at[i] % half) + half) % half;
        strip.style.transform = `translate3d(0, ${-at[i]}px, 0)`;
      });
    };
    const look = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(raf);
      if (e.isIntersecting) raf = requestAnimationFrame(draw);
    });
    look.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      look.disconnect();
    };
  }, []);
  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);

  return (
    <section ref={root} aria-label="What locus makes" className="relative lg:h-[190svh]">
      <div className="lg:sticky lg:top-0 lg:grid lg:h-[100svh] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="flex flex-col justify-between px-6 pb-8 pt-24 lg:pb-[6svh] lg:pl-12 lg:pr-8">
          <div>
            <h2 className="locus-hero text-[clamp(44px,13vw,96px)] lg:text-[clamp(60px,6.2vw,112px)]">all of this was made in locus.</h2>
            {own && <p className="mt-5 text-[20px] text-paper lg:text-[24px]">yours is up there too.</p>}
            <Link href="/create" className="locus-control locus-primary mt-8 min-h-11">
              make yours
            </Link>
          </div>
          <div role="group" aria-label="Show only" className="mt-10 flex flex-wrap gap-x-5 lg:flex-col lg:items-start lg:[@media(max-height:760px)]:grid lg:[@media(max-height:760px)]:mt-5 lg:[@media(max-height:760px)]:grid-cols-3 lg:[@media(max-height:760px)]:justify-items-start">
            {KINDS.map((k) => (
              <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(kind === k ? null : k)} className={`min-h-11 font-mono text-[19px] underline-offset-[6px] transition-colors hover:text-paper hover:underline lg:min-h-10 lg:text-[22px] ${kind === k ? "text-head underline" : kind ? "text-muted" : "text-paper"}`}>
                {k}
              </button>
            ))}
          </div>
        </div>
        <div className="grid h-[78svh] grid-cols-2 gap-3 overflow-hidden px-3 lg:h-full lg:grid-cols-3 lg:gap-5 lg:px-0 lg:pr-5" onPointerEnter={(e) => { held.current = e.pointerType === "mouse"; }} onPointerLeave={() => { held.current = false; }}>
          {columns.map((list, c) => (
            <div key={c} className={`min-w-0 ${c === 2 ? "hidden lg:block" : ""}`}>
              <div data-strip className="will-change-transform">
                {[0, 1].map((copy) => (
                  <div key={copy} inert={copy === 1}>
                    {list.map((p, i) => (
                      <button key={`${p.id}-${i}`} type="button" aria-label={`${p.name}, ${p.kind}`} onClick={() => setOpen(p)} className="mb-3 block w-full cursor-pointer p-px text-left text-paper lg:mb-5">
                        {p.show}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      <dialog ref={dialog} onClose={() => setOpen(null)} onClick={(e) => e.target === e.currentTarget && dialog.current?.close()} aria-label={open?.name} className="m-auto w-[min(92vw,calc(78svh*0.9))] bg-ink p-0 text-paper backdrop:bg-black/85">
        {open && (
          <div className="p-5">
            <div className="flex max-h-[76svh] justify-center overflow-hidden [&>*]:w-full [&_img]:max-h-[74svh] [&_img]:object-contain">{open.show}</div>
            <div className="mt-4 flex items-center justify-between gap-4">
              <p className="text-[18px]">
                {open.name} <span className="ml-2 font-mono text-soft">{open.kind === "math" ? "" : open.kind}</span>
              </p>
              <button type="button" onClick={() => dialog.current?.close()} className="locus-control min-h-11">
                close
              </button>
            </div>
          </div>
        )}
      </dialog>
    </section>
  );
}
