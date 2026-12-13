import Link from "next/link";
import Reveal from "@/components/Reveal";

// A contents index: large link titles in two columns, each with one line under it and a → at the far right,
// between hairlines. Where a page ends, and what the library and \write are made of. A title that is a \command
// is set in the mono face, like every command.
export type ContentsItem = { title: string; line: string; href: string };

export default function ContentsIndex({ items, label = "contents" }: { items: ContentsItem[]; label?: string }) {
  return (
    <Reveal as="nav" id="contents" tabIndex={-1} aria-label={label} className="locus-section outline-none">
      <div className="locus-wrap">
        <p className="locus-eyebrow">{label}</p>
        <ul className="mt-5 grid gap-x-6 border-b border-rule md:grid-cols-2">
          {items.map((item) => (
            <li key={item.href} className="border-t border-rule">
              <Link href={item.href} className="locus-arrow-host flex items-start justify-between gap-6 py-7 text-paper">
                <span className="min-w-0">
                  <span className={`locus-title block ${item.title.startsWith("\\") ? "locus-command" : ""}`}>{item.title}</span>
                  <span className="locus-copy mt-2 block">{item.line}</span>
                </span>
                <span aria-hidden="true" className="locus-arr shrink-0 text-[clamp(28px,1.1rem+1.8vw,44px)] leading-none">
                  →
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </Reveal>
  );
}
