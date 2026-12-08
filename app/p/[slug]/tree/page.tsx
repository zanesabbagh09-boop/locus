import type { Metadata } from "next";
import TreePage from "./TreePage";
import DynamicMarker from "@/components/DynamicMarker";
import { getPaper } from "@/lib/publications/server";
import { texToPlain } from "@/lib/tex/plain";

// A paper's family tree: what it stands on, and what grew from it.
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const paper = await getPaper(slug).catch(() => null);
  const title = paper ? texToPlain(paper.title) || "Untitled" : "a paper";
  return { title: `family tree · ${title}`, description: `What ${title} stands on, and what has grown from it, on locus.`, alternates: { canonical: `/p/${slug}/tree` } };
}

export default function Page() {
  return (
    <>
      <TreePage />
      <DynamicMarker />
    </>
  );
}
