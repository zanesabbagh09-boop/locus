import type { CSSProperties } from "react";
import Link from "next/link";
import MathText from "@/components/MathText";
import { PaperDrawing } from "@/components/about/Later";
import { documentPaint, fieldsOf } from "@/lib/fields";
import { newestPapers } from "@/lib/publications/server";

// The newest papers, under the opening: Discover's own stories (components/calm/Front.tsx) with only a cover (or the paper's
// drawing, when it has none), a title and a writer. Nothing at all when there are none.
const ACROSS = ["", "", "lg:grid-cols-2", "lg:grid-cols-3"];

export default async function NewPapers() {
  const papers = await newestPapers(3);
  if (papers.length === 0) return null;
  return (
    <section aria-labelledby="new-papers" className="calm locus-wrap pb-[72px] lg:pb-[104px]">
      <h2 id="new-papers" className="calm-h2 calm-h2-big mb-6">
        new on locus
      </h2>
      <div className={`grid gap-x-12 ${ACROSS[papers.length]}`}>
        {papers.map((p) => (
          <article key={p.id} data-new-paper className="front-story" style={documentPaint(p.id, fieldsOf(p)) as CSSProperties}>
            <Link href={`/p/${p.slug}`} tabIndex={-1} aria-hidden="true" className="front-picture">
              {p.coverUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- a cover, from storage, at whatever size its writer made it
                <img src={p.coverUrl} alt="" loading="lazy" className="h-full w-auto object-contain" />
              ) : (
                <PaperDrawing p={p} />
              )}
            </Link>
            <h3 className="front-title">
              <Link href={`/p/${p.slug}`} className="decoration-2 underline-offset-[6px] hover:underline">
                <MathText inline text={p.title} />
              </Link>
            </h3>
            <p className="mt-2 text-[16px] text-soft">{p.authorName}</p>
          </article>
        ))}
      </div>
      <Link href="/discover" className="calm-act text-[16px] text-paper underline underline-offset-4">
        see all
      </Link>
    </section>
  );
}
