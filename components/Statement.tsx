import Link from "next/link";
import type { ReactNode } from "react";
import Reveal from "@/components/Reveal";

// A statement: one sentence in enormous type, one word of it in the field colors (wrap that word in
// <span className="locus-gradient">: one a page, at most). Under it a hairline row: a tiny label on the left, a
// large arrow link on the right.
export default function Statement({ children, label, href, action }: { children: ReactNode; label: string; href: string; action: string }) {
  return (
    <Reveal as="section" className="locus-section">
      <div className="locus-wrap">
        <h2 className="locus-statement max-w-[12ch] py-[6vh]">{children}</h2>
        <div className="locus-hair flex items-center justify-between gap-6 py-4">
          <span className="locus-eyebrow">{label}</span>
          <Link href={href} className={`locus-arrow locus-title ${action.startsWith("\\") ? "locus-command" : ""}`}>
            {action} <span className="locus-arr">→</span>
          </Link>
        </div>
      </div>
    </Reveal>
  );
}
