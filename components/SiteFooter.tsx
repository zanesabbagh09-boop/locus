import Link from "next/link";
import Wordmark from "@/components/Wordmark";
import { CONTACT_EMAIL } from "@/lib/site";
import { FEATURES } from "@/lib/features";

const LINK = "font-mono text-sm text-muted underline underline-offset-4 hover:text-paper";

// Same classes as the original homepage footer. Under it, a row for the fine print.
export default function SiteFooter() {
  return (
    <footer className="border-t border-rule">
      <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-4 px-6 py-7 lg:px-12">
        <Wordmark className="text-xl" scratch={1} />

        <span className="text-sm text-soft">research. ideas. discovery.</span>

        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {FEATURES.gazette && (
            <Link href="/gazette" title="This week on locus" className={LINK}>
              \gazette
            </Link>
          )}
          <Link href="/lists" title="Reading lists" className={LINK}>
            \lists
          </Link>
          <a href="/feed.xml" title="Every new paper, for a feed reader" className={LINK}>
            \feed
          </a>
          <Link href="/about" className={LINK}>
            \about
          </Link>
        </div>

        {/* the fine print, in the order people look for it; contact is the one address (NEXT_PUBLIC_CONTACT_EMAIL) */}
        <nav aria-label="Legal" className="flex w-full flex-wrap gap-x-6 gap-y-2 border-t border-rule pt-4">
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