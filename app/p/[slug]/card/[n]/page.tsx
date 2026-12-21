import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import SiteHeader from "@/components/SiteHeader";
import { plainSummary, texToPlain } from "@/lib/tex/plain";
import { SITE_NAME } from "@/lib/site";
import CardActions from "./CardActions";
import TheoremCard from "@/components/TheoremCard";
import { loadCard } from "./load";

// A card for one statement from inside a paper: the theorem by itself, set like the paper sets it, sealed with
// its author's crest. It has its own link and its own picture (opengraph-image.tsx), so a result can be passed
// around without the whole paper. The Book and Discover link here.

type Params = { params: Promise<{ slug: string; n: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug, n } = await params;
  const card = await loadCard(slug, n).catch(() => null);
  if (!card) notFound();
  const { paper, fragment } = card;
  const statement = plainSummary(fragment.kind === "theorem" ? fragment.tex : `$${fragment.tex}$`, 200);
  const title = `${card.label || "An equation"}, ${paper.authorName}`;
  const path = `/p/${paper.slug}/card/${card.n}`;
  return {
    title,
    description: statement,
    alternates: { canonical: path },
    openGraph: { type: "article", url: path, siteName: SITE_NAME, title, description: statement, authors: [paper.authorName], section: paper.field },
    twitter: { card: "summary_large_image", title, description: statement },
  };
}

export default function Page({ params }: Params) {
  return (
    <Suspense
      fallback={
        <>
          <SiteHeader />
          <main className="min-h-dvh flex-1 bg-ink text-paper" />
        </>
      }
    >
      <Card params={params} />
    </Suspense>
  );
}

async function Card({ params }: Params) {
  const { slug, n } = await params;
  const card = await loadCard(slug, n).catch(() => null);
  if (!card) notFound();
  const { paper, fragment } = card;
  return (
    <>
      <SiteHeader />
      <main className="flex-1 bg-ink text-paper">
        <section className="locus-wrap max-w-[960px]! pb-[72px] pt-8 lg:pb-[136px] lg:pt-12">
          <p className="locus-eyebrow">
            <span className="normal-case tracking-normal">{"\\card"}</span> · {card.n} of {card.total} from this paper
          </p>
          <h1 className="locus-title mt-4">{(card.label || "an equation").toLowerCase()}.</h1>
          <p className="locus-meta mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-muted">
            <span className="min-w-0 [overflow-wrap:anywhere]">
              % from <span className="text-soft">{texToPlain(paper.title) || "Untitled"}</span>, by {paper.authorName}
            </span>
          </p>

          {/* the card, on the desk: paper-colored whatever the theme, like a page */}
          <div className="locus-desk mt-8 px-3 py-9 sm:px-10 sm:py-14">
            <TheoremCard card={card} />
          </div>

          <CardActions slug={paper.slug} n={card.n} fileName={`${paper.slug}-${card.n}`} />

          <div className="locus-hair mt-[72px] pt-8">
            <h2 className="locus-eyebrow">{card.total > 1 ? `the ${card.total} from this paper` : "one statement, with a link and a picture of its own"}</h2>
            <p className="locus-meta mt-3 max-w-2xl text-muted">% a card is one statement from inside a paper, with a link and a picture of its own. the proof is in the paper.</p>
            {card.total > 1 && (
              <nav aria-label="The statements in this paper" className="locus-filter mt-4">
                {Array.from({ length: card.total }, (_, i) => i + 1).map((k) => (
                  <Link key={k} href={`/p/${paper.slug}/card/${k}`} aria-current={k === card.n ? "page" : undefined} aria-label={`statement ${k} of ${card.total}`}>
                    {k}
                  </Link>
                ))}
              </nav>
            )}
            <p className="mt-6">
              <Link href="/book" className="locus-arrow locus-meta text-paper">
                {"\\thebook"} <span className="locus-arr">→</span>
              </Link>
            </p>
          </div>
          <p className="sr-only">{texToPlain(fragment.tex)}</p>
        </section>
      </main>
    </>
  );
}
