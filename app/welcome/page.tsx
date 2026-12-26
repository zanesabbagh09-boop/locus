import type { Metadata } from "next";
import { Suspense } from "react";
import SiteHeader from "@/components/SiteHeader";
import Rose from "@/components/Rose";
import Welcome from "./Welcome";

// (yours alone, once: not for search engines)
export const metadata: Metadata = { title: "welcome", description: "Pick your fields, follow a few writers, start a first paper.", robots: { index: false, follow: false } };

export default function Page() {
  return (
    <>
      <SiteHeader />
      <main className="calm-page min-h-dvh flex-1 bg-ink text-paper">
        {/* (which step it is is in the address) */}
        <Suspense fallback={<Rose size="page" className="mt-24" />}>
          <Welcome />
        </Suspense>
      </main>
    </>
  );
}
