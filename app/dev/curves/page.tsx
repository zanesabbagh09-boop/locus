import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import Sheet from "./Sheet";

// /dev/curves, in development only: every curve in lib/locus/map/curves.ts, alone, on black, at 1, 3, 6, 12 and 24
// papers, with the subjects it stands for. What a new one is judged by.
export const metadata: Metadata = { title: "curves", robots: { index: false } };

export default function Curves() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <main className="flex-1 bg-ink text-paper">
      <SiteHeader />
      <div className="locus-wrap pb-24 pt-10">
        <h1 className="locus-title">curves</h1>
        <p className="locus-copy mt-3 text-muted">each at 1, 3, 6, 12 and 24 papers, then at 24 from the side.</p>
        <Sheet />
      </div>
    </main>
  );
}
