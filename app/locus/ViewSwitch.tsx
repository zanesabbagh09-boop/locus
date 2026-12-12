"use client";

import Link from "next/link";

// \locus shows one of four things: the plant (everything on locus as one plant), the garden (everyone's own plant,
// planted in rows), the river (every paper along time, joined to what it built on) or yours (your own plant, at your
// level). Four words, the one you're on in full color; the address says which (/locus?view=garden, river, yours).
export type LocusView = "plant" | "garden" | "river" | "yours";

const WORD = "underline-offset-4 transition-colors hover:underline";

export default function ViewSwitch({ view, className = "" }: { view: LocusView; className?: string }) {
  return (
    <nav aria-label="What \locus shows" className={`flex gap-4 font-mono text-[13px] ${className}`}>
      <Link href="/locus" aria-current={view === "plant" ? "page" : undefined} className={`${WORD} ${view === "plant" ? "text-paper" : "text-muted hover:text-paper"}`}>
        the plant
      </Link>
      <Link href="/locus?view=garden" aria-current={view === "garden" ? "page" : undefined} className={`${WORD} ${view === "garden" ? "text-paper" : "text-muted hover:text-paper"}`}>
        the garden
      </Link>
      <Link href="/locus?view=river" aria-current={view === "river" ? "page" : undefined} className={`${WORD} ${view === "river" ? "text-paper" : "text-muted hover:text-paper"}`}>
        the river
      </Link>
      <Link href="/locus?view=yours" aria-current={view === "yours" ? "page" : undefined} className={`${WORD} ${view === "yours" ? "text-paper" : "text-muted hover:text-paper"}`}>
        yours
      </Link>
    </nav>
  );
}
