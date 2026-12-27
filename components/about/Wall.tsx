"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import { PosterCanvas } from "@/components/CoverPanel";
import { SmallPage } from "@/components/DesignPanel";
import { NEW_COVER, posterSpec } from "@/lib/cover/cover";
import { POSTER_LAYOUTS, type Faces } from "@/lib/cover/poster";
import { loadPosterFonts } from "@/lib/cover/posterFonts";
import { DEFAULT_DESIGN } from "@/lib/documents/defaults";

// Papers, in three columns that drift up and down beside /about's headline, a little faster as the page is scrolled.
// Every one is locus's own: its templates as they compile, covers and pages drawn by \cover's and \design's code.
// The pointer over them holds them still; pressing one opens it.
type Paper = { id: string; name: string; show: ReactNode };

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
  { name: "a paper in white on navy", d: { backgroundColor: "#03061C", textColor: "#FFFFFF", lineSpacing: "1.3" } },
  { name: "a paper in helvetica", d: { fontFamily: "Helvetica", fontSize: "14pt", lineSpacing: "1.15" } },
];
const PAGES = ["article", "lecture-notes", "graph-essay", "proof", "lab-report", "essay", "problem-set", "proposal", "note", "case-report"];
const EDGE = "shadow-[0_0_0_1px_var(--color-rule)]";

function papersOf(faces: Faces | null): Paper[] {
  const pages = PAGES.map((id): Paper => ({ id, name: id.replace("-", " "), show: <Image src={`/templates/${id}.png`} alt="" width={680} height={880} sizes="(min-width: 1024px) 280px, 50vw" className={`h-auto w-full ${EDGE}`} /> }));
  const colored: Paper[] = [
    ...COVERS.map((c) => ({ id: c.title, name: c.title.toLowerCase(), show: <div className={`aspect-[8.5/11] w-full ${EDGE}`}>{faces && <Poster {...c} faces={faces} />}</div> })),
    ...LOOKS.map((l) => ({ id: l.name, name: l.name, show: <SmallPage d={{ ...DEFAULT_DESIGN, ...l.d }} paper={TEXT} /> })),
  ];
  // a page, then something with color, and so on: in three columns no two covers sit side by side
  return Array.from({ length: pages.length }, (_, i) => [pages[i], colored[i]]).flat().filter(Boolean);
}

const SPEED = [16, -12, 20]; // px a second, a column each: up, down, up
const PUSH = [0.4, -0.3, 0.6]; // of what the page is scrolled by

export default function Wall({ className = "" }: { className?: string }) {
  const [faces, setFaces] = useState<Faces | null>(null);
  const [open, setOpen] = useState<Paper | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const held = useRef(false);
  const papers = useMemo(() => papersOf(faces), [faces]);
  useEffect(() => {
    let live = true;
    loadPosterFonts().then((f) => live && setFaces(f), () => {});
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    const el = root.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const strips = [...el.querySelectorAll<HTMLElement>("[data-strip]")];
    const at = strips.map(() => 0);
    let [raf, last, y, push] = [0, performance.now(), window.scrollY, 0];
    const draw = (t: number) => {
      raf = requestAnimationFrame(draw);
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      push += (window.scrollY - y - push) * 0.2;
      y = window.scrollY;
      strips.forEach((strip, i) => {
        const half = strip.scrollHeight / 2;
        if (!half) return;
        at[i] += (held.current ? 0 : SPEED[i] * dt) + push * PUSH[i];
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
    <div ref={root} role="group" aria-label="Papers made in locus (samples)" className={`grid grid-cols-2 gap-3 overflow-hidden lg:grid-cols-3 lg:gap-4 ${className}`} onPointerEnter={(e) => { held.current = e.pointerType === "mouse"; }} onPointerLeave={() => { held.current = false; }}>
      {[0, 1, 2].map((c) => (
        <div key={c} className={`min-w-0 ${c === 2 ? "hidden lg:block" : ""}`}>
          <div data-strip className="will-change-transform">
            {[0, 1].map((copy) => (
              <div key={copy} inert={copy === 1}>
                {papers.filter((_, i) => i % 3 === c).map((p) => (
                  <button key={p.id} type="button" aria-label={`open ${p.name}`} onClick={() => setOpen(p)} className="mb-3 block w-full cursor-pointer p-px text-left lg:mb-4">
                    {p.show}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      ))}
      <dialog ref={dialog} onClose={() => setOpen(null)} onClick={(e) => e.target === e.currentTarget && dialog.current?.close()} aria-label={open?.name} className="m-auto w-[min(92vw,62svh)] bg-ink p-0 text-paper backdrop:bg-black/85">
        {open && (
          <div className="p-4">
            {open.show}
            <div className="mt-4 flex items-center justify-between gap-4">
              <p className="text-[18px]">{open.name}</p>
              <button type="button" onClick={() => dialog.current?.close()} className="locus-control min-h-11">
                close
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
