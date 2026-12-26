import type { Metadata } from "next";
import { Suspense } from "react";
import { familySnapshot } from "@/lib/locus/server";
import TreePage from "./TreePage";
import DynamicMarker from "@/components/DynamicMarker";
import { getPaper } from "@/lib/publications/server";
import { texToPlain } from "@/lib/tex/plain";

// A paper's idea tree: what it stands on, and what grew from it.
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const paper = await getPaper(slug).catch(() => null);
  const title = paper ? texToPlain(paper.title) || "Untitled" : "a paper";
  return { title: `idea tree, ${title}`, description: `What ${title} stands on, and what has grown from it, on locus.`, ...(paper ? {} : { robots: { index: false } }), alternates: { canonical: `/p/${slug}/tree` } };
}

// The paper and its relatives are read on the server (lib/locus/server.ts), a query or two per generation. Until
// they're in, the page says they're coming.
export default function Page({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <>
      <Suspense fallback={<TreePage data={undefined} />}>
        <Family params={params} />
      </Suspense>
      <DynamicMarker />
    </>
  );
}

async function Family({ params }: { params: Promise<{ slug: string }> }) {
  return <TreePage data={await familySnapshot((await params).slug)} />;
}
