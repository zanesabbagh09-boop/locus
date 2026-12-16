import type { Metadata } from "next";
import { Suspense } from "react";
import LocusPage from "./LocusPage";
import SiteHeader from "@/components/SiteHeader";
import { locusSnapshot } from "@/lib/locus/server";
import Waiting from "@/components/Waiting";

export const metadata: Metadata = {
  title: "my locus",
  description: "Your locus: a plant drawn in points of light that grows as you write, publish and share.",
};

export default function Page() {
  // The frame and a line saying what's coming are sent at once; the plant (whose, from the address and the session, is
  // worked out in the browser) comes with the server's snapshot of the site, kept and read again only when something changes.
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-ink text-paper">
          <SiteHeader active="locus" />
          <Waiting className="px-6 py-10 lg:px-12">% growing it…</Waiting>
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
