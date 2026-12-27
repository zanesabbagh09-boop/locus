import Link from "next/link";
import { notFound } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import DotFilm from "@/components/about/DotFilm";
import Ending from "@/components/about/Ending";
import Prompt from "@/components/about/Prompt";
import Wall from "@/components/about/Wall";

// /dev/about/1, 2 and 3, in development only: three kinds of /about to pick from. The two he doesn't pick are deleted.
const WAYS = { 1: DotFilm, 2: Prompt, 3: Wall };

export default function Ways({ v }: { v: keyof typeof WAYS }) {
  const Way = WAYS[v];
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <>
      <SiteHeader active="about" />
      <main className="relative flex-1 bg-ink text-paper">
        <Way />
        <div className="pt-[88px]">
          <Ending />
        </div>
      </main>
      <nav aria-label="The three" className="fixed right-4 top-[calc(var(--bar-h)+4px)] z-30 flex bg-ink font-mono">
        {Object.keys(WAYS).map((k) => (
          <Link key={k} href={`/dev/about/${k}`} aria-current={k === String(v) ? "page" : undefined} className="locus-control min-w-11">
            {k}
          </Link>
        ))}
      </nav>
    </>
  );
}
