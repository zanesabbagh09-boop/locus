import type { Metadata } from "next";
import { Suspense } from "react";
import LocusPage from "./LocusPage";
import SiteHeader from "@/components/SiteHeader";

export const metadata: Metadata = {
  title: "the locus of everything",
  description: "Everything on locus as one map: every paper, theorem, idea and person, drawn as points of light in the shape of a single plant.",
};

export default function Page() {
  // (which view is in the address, so it's read in the browser, inside Suspense: the frame is sent at once)
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-ink text-paper">
          <SiteHeader active="locus" />
        </main>
      }
    >
      <LocusPage />
    </Suspense>
  );
}
