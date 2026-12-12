import type { Metadata } from "next";
import { Suspense } from "react";
import LocusPage from "./LocusPage";
import SiteHeader from "@/components/SiteHeader";
import { locusSnapshot } from "@/lib/locus/server";

export const metadata: Metadata = {
  title: "the locus of everything",
  description: "Everything on locus as one map: every paper, theorem, idea and person, drawn as points of light in the shape of a single plant.",
};

export default function Page() {
  // The frame and a line saying what's coming are sent at once; the map (which view, from the address, is read in
  // the browser) comes with the server's snapshot of the site, which is kept and read again only when something changes.
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-ink text-paper">
          <SiteHeader active="locus" />
          <p role="status" className="px-6 py-10 font-mono text-[12px] text-muted lg:px-12">
            % gathering everything…
          </p>
        </main>
      }
    >
      <WithSnapshot />
    </Suspense>
  );
}

async function WithSnapshot() {
  return <LocusPage snapshot={await locusSnapshot()} />;
}
