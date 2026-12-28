import type { CSSProperties } from "react";
import Link from "next/link";
import LocusMark from "@/components/LocusMark";
import { CONTACT_EMAIL } from "@/lib/site";
import { FIELDS, fieldColor, fieldMark, fieldSlug } from "@/lib/fields";

// One row under a hairline: the eight fields as small squares on the left (each opens its field; named where nothing can be pointed at), the rose
// and "locus" in the middle, the links on the right. On a phone the three stack, and each link is 44px tall to tap.
// Each link has a color of its own, in the line under it when it's pointed at, like the bar's.
const LINKS: [name: string, href: string, title?: string][] = [
  ["feed", "/feed.xml", "Every new paper, for a feed reader"],
  ["about", "/about"],
  ["privacy", "/privacy"],
  ["terms", "/terms"],
  ["copyright", "/copyright"],
  ["licenses", "/licenses"],
  ["contact", `mailto:${CONTACT_EMAIL}`, CONTACT_EMAIL],
];

export default function SiteFooter() {
  return (
    <footer className="border-t border-rule">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-5 px-5 py-9 max-lg:flex-col max-lg:items-start lg:px-8">
        <ul aria-label="Fields" className="flex gap-x-5 max-lg:flex-wrap lg:-ml-1.5 lg:gap-x-0">
          {FIELDS.map((field) => (
            <li key={field}>
              <Link href={`/f/${fieldSlug(field)}`} title={field.toLowerCase()} aria-label={field} className="inline-flex min-h-10 items-center gap-2 text-[16px] text-soft transition-colors hover:text-paper max-md:min-h-11 lg:h-10 lg:w-7 lg:justify-center">
                <span aria-hidden="true" className="block h-4 w-4" style={{ background: fieldMark(field) }} />
                <span className="lg:hidden">{field.toLowerCase()}</span>
              </Link>
            </li>
          ))}
        </ul>

        <Link href="/" aria-label="locus: home" className="flex min-h-10 items-center gap-2 pointer-coarse:min-h-11 text-paper">
          <LocusMark size={22} />
          <span className="text-[20px] font-bold leading-none tracking-[-0.04em]">locus</span>
        </Link>

        {/* contact is the one address (NEXT_PUBLIC_CONTACT_EMAIL) */}
        <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-5">
          {LINKS.map(([name, href, title], i) => {
            const look = { href, title, className: "locus-foot-link", style: { "--tone": fieldColor(FIELDS[i]) } as CSSProperties };
            return href.startsWith("/") && !href.endsWith(".xml") ? (
              <Link key={name} {...look}>
                \{name}
              </Link>
            ) : (
              <a key={name} {...look}>
                \{name}
              </a>
            );
          })}
        </nav>
      </div>
    </footer>
  );
}
