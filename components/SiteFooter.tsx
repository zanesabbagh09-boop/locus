import Link from "next/link";
import Wordmark from "@/components/Wordmark";


// Same classes as the original homepage footer.
export default function SiteFooter() {
  return (
    <footer className="border-t border-paper">
      <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-4 px-6 py-7 lg:px-12">
        <Wordmark className="text-xl" scratch={1} />

        <span className="text-sm text-paper/75">Research. Ideas. Discovery.</span>

        <div className="flex gap-6">
          <Link href="/privacy" className="text-xs text-paper/65 underline underline-offset-4 hover:text-paper">
            Privacy
          </Link>
          <Link href="/about" className="text-xs text-paper/65 underline underline-offset-4 hover:text-paper">
            About locus
          </Link>
        </div>
      </div>
    </footer>
  );
}