import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import TheoremCard from "@/components/TheoremCard";
import { loadCard } from "@/app/p/[slug]/card/[n]/load";
import { SITE_URL } from "@/lib/site";
import Rose from "@/components/Rose";

// A theorem's card, for other sites: just the card, to sit inside an <iframe> (the card's page hands out the snippet).
export const metadata: Metadata = { robots: { index: false } };
type Params = { params: Promise<{ slug: string; n: string }> };

export default function Page({ params }: Params) {
  return (
    <Suspense fallback={<Rose size="page" className="text-paper" />}>
      <Embed params={params} />
    </Suspense>
  );
}

async function Embed({ params }: Params) {
  const { slug, n } = await params;
  const card = await loadCard(slug, n).catch(() => null);
  if (!card) notFound();
  return (
    <main className="flex min-h-screen flex-col justify-center bg-transparent p-3">
      <h1 className="sr-only">{card.label || "An equation"}, by {card.paper.authorName}</h1>
      <TheoremCard card={card} outside />
      <p className="mx-auto mt-2 w-full max-w-[720px] text-right font-mono text-[13px] text-soft">
        <a href={`${SITE_URL}/p/${card.paper.slug}/card/${card.n}`} target="_blank" rel="noopener" className="underline-offset-2 hover:underline">
          on locus
        </a>
      </p>
    </main>
  );
}
