import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { plainSummary, texToPlain } from "@/lib/tex/plain";
import { SITE_NAME } from "@/lib/site";
import CardActions from "./CardActions";
import TheoremCard from "@/components/TheoremCard";
import { loadCard } from "./load";

// A card for one statement from inside a paper: the theorem by itself, set like the paper sets it, sealed with
// its author's crest. It has its own link and its own picture (opengraph-image.tsx), so a result can be passed
// around without the whole paper. The Book and Discover link here.

type Params = { params: Promise<{ slug: string; n: string }> };
const HINT = "font-mono text-[11.5px] leading-5 text-muted"; // (panelUi's is for the browser's side)

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug, n } = await params;
  const card = await loadCard(slug, n).catch(() => null);
  if (!card) notFound();
  const { paper, fragment } = card;
  const statement = plainSummary(fragment.kind === "theorem" ? fragment.tex : `$${fragment.tex}$`, 200);
  const title = `${card.label || "An equation"} · ${paper.authorName}`;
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
        <main className="min-h-screen bg-ink text-paper">
          <SiteHeader />
        </main>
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
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader />
      <section className="mx-auto max-w-[980px] px-6 pb-24 pt-10 lg:px-12 lg:pt-14">
        <p className="font-mono text-[13px] text-muted">
          {"\\card"}
          <span className="text-muted">
            {" "}
            · {card.n} of {card.total} from this paper
          </span>
        </p>

        {/* the card, on the desk: paper-colored whatever the theme, like a page */}
        <div className="locus-desk mt-5 px-3 py-9 sm:px-10 sm:py-14">
          <TheoremCard card={card} />
        </div>

        <CardActions slug={paper.slug} n={card.n} fileName={`${paper.slug}-${card.n}`} />

        <p className={`mt-6 max-w-2xl ${HINT}`}>
          % a card is one statement from inside a paper, with a link and a picture of its own. the proof is in the paper.
          {card.total > 1 && " the others from this one:"}
        </p>
        {card.total > 1 && (
          <p className="mt-1.5 flex flex-wrap gap-2 font-mono text-[13px]">
            {Array.from({ length: card.total }, (_, i) => i + 1).map((k) =>
              k === card.n ? (
                <span key={k} className="border border-accent px-2.5 py-1 text-accent">
                  {k}
                </span>
              ) : (
                <Link key={k} href={`/p/${paper.slug}/card/${k}`} className="border border-rule px-2.5 py-1 text-soft transition-colors hover:border-accent hover:text-accent">
                  {k}
                </Link>
              ),
            )}
            <Link href="/book" className="ml-2 self-center text-muted underline-offset-4 transition-colors hover:text-accent hover:underline">
              {"\\thebook"} →
            </Link>
          </p>
        )}
        <p className="sr-only">{texToPlain(fragment.tex)}</p>
      </section>
      <SiteFooter />
    </main>
  );
}
