import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import Sheet from "./Sheet";

// /dev/sculptures, in development only: every sculpture in the dictionary (lib/locus/map/sculptures.ts), alone, on
// black, from three sides, with the subjects it stands for. What a new one is judged by.
export const metadata: Metadata = { title: "sculptures", robots: { index: false } };

export default function Sculptures() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <main className="flex-1 bg-ink text-paper">
      <SiteHeader />
      <div className="locus-wrap pb-24 pt-10">
        <h1 className="locus-title">sculptures</h1>
        <p className="locus-copy mt-3 text-muted">each from three sides. it has to look like what it is from all of them.</p>
        <Sheet />
      </div>
    </main>
  );
}
