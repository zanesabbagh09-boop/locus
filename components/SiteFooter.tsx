import Link from "next/link";
import { Rubik_Glitch } from "next/font/google";

const rubikGlitch = Rubik_Glitch({ weight: "400", subsets: ["latin"] });

// Same classes as the original homepage footer.
export default function SiteFooter() {
  return (
    <footer className="border-t border-white">
      <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-4 px-6 py-7 lg:px-12">
        <span className={`${rubikGlitch.className} text-xl font-normal tracking-wide`}>theorem</span>

        <span className="text-sm text-white/75">Research. Ideas. Discovery.</span>

        <div className="flex gap-6">
          <Link href="/privacy" className="text-xs text-white/65 underline underline-offset-4 hover:text-white">
            Privacy
          </Link>
          <Link href="/about" className="text-xs text-white/65 underline underline-offset-4 hover:text-white">
            About Theorem
          </Link>
        </div>
      </div>
    </footer>
  );
}