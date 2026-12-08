import Link from "next/link";
import Wordmark from "@/components/Wordmark";


// Same classes as the original homepage footer.
export default function SiteFooter() {
  return (
    <footer className="border-t border-paper">
      <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-4 px-6 py-7 lg:px-12">
        <Wordmark className="text-xl" scratch={1} />

        <span className="text-sm text-soft">research. ideas. discovery.</span>

        <div className="flex gap-6">
          <a href="/feed.xml" title="Every new paper, for a feed reader" className="font-mono text-sm text-muted underline underline-offset-4 hover:text-paper">
            \feed
          </a>
          <Link href="/privacy" className="font-mono text-sm text-muted underline underline-offset-4 hover:text-paper">
            \privacy
          </Link>
          <Link href="/about" className="font-mono text-sm text-muted underline underline-offset-4 hover:text-paper">
            \about
          </Link>
        </div>
      </div>
    </footer>
  );
}