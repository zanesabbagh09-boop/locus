"use client";

import Link from "next/link";

// \locus has two tabs, and they are the same view of different work: the garden (everyone's: /locus) and my locus
// (only yours: /locus?view=mine). Two words, the one you're on in full color.
export type LocusTab = "garden" | "mine";

const WORD = "underline-offset-4 transition-colors hover:underline";

export default function ViewSwitch({ tab, className = "" }: { tab: LocusTab; className?: string }) {
  return (
    <nav aria-label="Whose work \\locus shows" className={`flex gap-4 whitespace-nowrap font-mono text-[13px] ${className}`}>
      <Link href="/locus" aria-current={tab === "garden" ? "page" : undefined} className={`${WORD} ${tab === "garden" ? "text-paper" : "text-muted hover:text-paper"}`}>
        the garden
      </Link>
      <Link href="/locus?view=mine" aria-current={tab === "mine" ? "page" : undefined} className={`${WORD} ${tab === "mine" ? "text-paper" : "text-muted hover:text-paper"}`}>
        my locus
      </Link>
    </nav>
  );
}
