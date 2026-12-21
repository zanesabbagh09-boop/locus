"use client";

import SiteHeader from "@/components/SiteHeader";

// \locus: a map of what you write (lib/locus/map/). Being drawn: until it is, the page says so.
export default function LocusPage() {
  return (
    <>
      <SiteHeader active="locus" />
      <main className="locus-night">
        <section aria-label="my locus" className="relative grid h-[calc(100dvh-var(--bar-h))] min-h-[520px] place-items-center overflow-hidden">
          <p className="locus-meta text-muted">% the map of your writing is being drawn.</p>
        </section>
      </main>
    </>
  );
}
