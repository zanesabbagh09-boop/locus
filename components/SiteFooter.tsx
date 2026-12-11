import Link from "next/link";
import LocusMark from "@/components/LocusMark";
import { CONTACT_EMAIL } from "@/lib/site";

// One row under a thin rule: the mark and name on the left (as in the sidebar), the links on the right.
// On phones the mark takes its own line and the links wrap under it, each a full 44px tall to tap.
const FOCUS = "outline-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-accent";
const LINK = `inline-flex items-center font-mono text-sm text-muted transition-colors hover:text-paper max-md:min-h-11 ${FOCUS}`;

export default function SiteFooter() {
  return (
    <footer className="border-t border-rule">
      <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-x-12 gap-y-4 px-6 py-10 lg:px-12">
        <Link href="/" className={`flex items-center gap-2.5 max-md:w-full ${FOCUS}`}>
          <LocusMark size={26} className="text-accent" />
          <span className="font-serif text-[21px] leading-none text-accent">locus</span>
        </Link>

        {/* contact is the one address (NEXT_PUBLIC_CONTACT_EMAIL) */}
        <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-7">
          <a href="/feed.xml" title="Every new paper, for a feed reader" className={LINK}>
            \feed
          </a>
          <Link href="/lists" title="Reading lists" className={LINK}>
            \lists
          </Link>
          <Link href="/about" className={LINK}>
            \about
          </Link>
          <Link href="/privacy" className={LINK}>
            \privacy
          </Link>
          <Link href="/terms" className={LINK}>
            \terms
          </Link>
          <Link href="/copyright" className={LINK}>
            \copyright
          </Link>
          <a href={`mailto:${CONTACT_EMAIL}`} title={CONTACT_EMAIL} className={LINK}>
            \contact
          </a>
        </nav>
      </div>
    </footer>
  );
}
