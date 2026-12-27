import { Suspense } from "react";
import type { Metadata } from "next";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import DotGraph from "@/components/DotGraph";

// \graph: type a formula, scroll, and its dots become its graph (components/DotGraph.tsx). /graph?z=x^2-y^2 opens on
// that one, so a graph can be sent to someone.
export const metadata: Metadata = { title: "graph", description: "Type a formula and see it in 3D.", alternates: { canonical: "/graph" } };

type Query = { searchParams: Promise<{ z?: string | string[] }> };

async function Asked({ searchParams }: Query) {
  const { z } = await searchParams;
  return <DotGraph first={typeof z === "string" ? z.slice(0, 60) : undefined} />;
}

export default function GraphPage({ searchParams }: Query) {
  return (
    <>
      <SiteHeader />
      <main className="flex-1 bg-ink text-paper">
        <Suspense fallback={<div className="h-[280svh]" />}>
          <Asked searchParams={searchParams} />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}
