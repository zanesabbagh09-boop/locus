import Link from "next/link";
import LocusMark from "@/components/LocusMark";
import { CONTACT_EMAIL } from "@/lib/site";
import { FIELDS, fieldMark, fieldSlug } from "@/lib/fields";

// One quiet row under a hairline: the eight fields as small squares on the left (each opens its field; named where nothing can be pointed at), the rose
// and "locus" in the middle, the links on the right. On a phone the three stack, and each link is 44px tall to tap.
const LINK = "inline-flex min-h-10 items-center font-mono text-[14px] text-muted transition-colors hover:text-paper max-md:min-h-11";

export default function SiteFooter() {
  return (
    <footer className="border-t border-rule">
      <div className="grid items-center gap-x-8 gap-y-5 px-5 py-9 lg:grid-cols-[1fr_auto_1fr] lg:px-8">
        <ul aria-label="Fields" className="flex gap-x-5 max-lg:flex-wrap lg:-ml-1.5 lg:gap-x-0">
          {FIELDS.map((field) => (
            <li key={field}>
              <Link href={`/f/${fieldSlug(field)}`} title={field.toLowerCase()} aria-label={field} className={`${LINK} gap-2 font-sans! text-[15px]! lg:h-10 lg:w-6 lg:justify-center`}>
                <span aria-hidden="true" className="block h-2.5 w-2.5" style={{ background: fieldMark(field) }} />
                <span className="lg:hidden">{field.toLowerCase()}</span>
              </Link>
            </li>
          ))}
        </ul>

        <Link href="/" aria-label="locus: home" className="flex min-h-10 items-center gap-2 pointer-coarse:min-h-11 text-paper lg:justify-self-center">
          <LocusMark size={22} />
          <span className="text-[20px] font-bold leading-none tracking-[-0.04em]">locus</span>
        </Link>

        {/* contact is the one address (NEXT_PUBLIC_CONTACT_EMAIL) */}
        <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-6 lg:justify-self-end">
          <a href="/feed.xml" title="Every new paper, for a feed reader" className={LINK}>
            \feed
          </a>
          <Link href="/graph" className={LINK}>
            \graph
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
          <Link href="/licenses" className={LINK}>
            \licenses
          </Link>
          <a href={`mailto:${CONTACT_EMAIL}`} title={CONTACT_EMAIL} className={LINK}>
            \contact
          </a>
        </nav>
      </div>
    </footer>
  );
}
