import type { Metadata } from "next";
import { Suspense } from "react";
import LocusPage from "./LocusPage";
import SiteHeader from "@/components/SiteHeader";
import Waiting from "@/components/Waiting";

export const metadata: Metadata = {
  title: "my locus",
  description: "Your locus: everything you've written, drawn. Every subject is a curve made of dots, and every paper draws one more line of it.",
};

export default function Page() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-ink text-paper">
          <SiteHeader active="locus" />
          <Waiting className="px-6 py-10 lg:px-12">% reading it…</Waiting>
        </main>
      }
    >
      <LocusPage />
    </Suspense>
  );
}
