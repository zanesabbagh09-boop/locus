"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import MathText from "@/components/MathText";
import PaperPages from "@/components/PaperPages";
import type { PublicationSummary } from "@/lib/publications";
import { fieldColor } from "@/lib/fields";
import { texToPlain } from "@/lib/tex/plain";

// A paper, read without leaving the map: a panel down the right side with its pages in it. The map stays
// where it was underneath. Esc (or ✕, or pressing the map) closes it; "the full page" goes to the paper's
// own page, with its discussion and everything else.
export default function MapReader({ paper, onClose }: { paper: PublicationSummary; onClose: () => void }) {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && !document.fullscreenElement && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  return (
    <aside aria-label={`Reading: ${texToPlain(paper.title)}`} className={`locus-fade-fast fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-rule bg-ink text-paper shadow-[-24px_0_60px_-20px_#000] ${wide ? "max-w-[1100px]" : "max-w-[760px]"}`}>
      <header className="flex shrink-0 items-start gap-4 border-b border-rule px-5 py-3.5">
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[12px] text-muted">
            <span className="text-muted">{"\\paper"}</span>[<span style={{ color: fieldColor(paper.field) }}>{paper.field.toLowerCase()}</span>] · {paper.authorName}
          </p>
          <p className="mt-1 line-clamp-2 text-[21px] leading-snug">
            <MathText inline text={paper.title || "Untitled"} />
          </p>
        </div>
        <Link href={`/p/${paper.slug}`} className="shrink-0 pt-0.5 font-mono text-[12.5px] text-accent underline-offset-4 hover:underline">
          the full page →
        </Link>
        <button type="button" onClick={onClose} aria-label="Close the paper" title="Close (Esc)" className="shrink-0 px-1 font-mono text-[15px] text-muted transition-colors hover:text-paper">
          ✕
        </button>
      </header>
      {/* (the pages keep track of where you are by the window's scrolling: pass this panel's on) */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-12" onScroll={() => window.dispatchEvent(new Event("scroll"))}>
        <PaperPages url={paper.pdfUrl} title={texToPlain(paper.title)} download={`${paper.pdfUrl}&download=${paper.slug}.pdf`} wide={wide} onWide={setWide} />
      </div>
    </aside>
  );
}
