"use client";

import Link from "next/link";

// \locus has two tabs, and they are the same view of different work: the garden (everyone's: /locus) and my locus
// (only yours: /locus?view=mine). Two words on a hairline (.locus-filter), the one you're on in full color with a line under it.
export type LocusTab = "garden" | "mine";

export default function ViewSwitch({ tab, className = "" }: { tab: LocusTab; className?: string }) {
  return (
    <div className={`w-max max-w-full border-b border-rule ${className}`}>
      <nav aria-label="Whose work \\locus shows" className="locus-filter">
        <Link href="/locus" aria-current={tab === "garden" ? "page" : undefined}>
          the garden
        </Link>
        <Link href="/locus?view=mine" aria-current={tab === "mine" ? "page" : undefined}>
          my locus
        </Link>
      </nav>
    </div>
  );
}
