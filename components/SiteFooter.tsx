import Link from "next/link";
import Wordmark from "@/components/Wordmark";


// Same classes as the original homepage footer.
export default function SiteFooter() {
  return (
    <footer className="border-t border-paper">
      <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-4 px-6 py-7 lg:px-12">
        <Wordmark className="text-xl" scratch={1} />

        <span className="text-sm text-soft">research. ideas. discovery.</span>

        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <Link href="/gazette" title="This week on locus" className="font-mono text-sm text-muted underline underline-offset-4 hover:text-paper">
            \gazette
          </Link>
          <Link href="/lists" title="Reading lists" className="font-mono text-sm text-muted underline underline-offset-4 hover:text-paper">
            \lists
          </Link>
          <Link href="/seminars" title="Talks on papers" className="font-mono text-sm text-muted underline underline-offset-4 hover:text-paper">
            \seminars
          </Link>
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