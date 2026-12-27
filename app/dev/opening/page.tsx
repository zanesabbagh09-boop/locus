import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import Opening from "@/components/about/Opening";

// /dev/opening, in development only: a proof of a new opening for /about, to be said yes or no to before anything
// is built on it. Nothing else on the site uses it.
export const metadata: Metadata = { title: "an opening for about", robots: { index: false } };

export default function OpeningProof() {
  if (process.env.NODE_ENV === "production" && process.env.LOCUS_PROOF !== "1") notFound();
  return (
    <>
      <SiteHeader active="about" />
      <main className="flex-1 bg-ink text-paper">
        <Opening />
      </main>
    </>
  );
}
