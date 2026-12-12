"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import LevelLine from "@/components/LevelLine";
import Waiting from "@/components/Waiting";
import { loadLocus } from "@/lib/locus/data";
import { createClient } from "@/lib/supabase/client";
import ViewSwitch from "./ViewSwitch";

// \locus, your plant (/locus?view=yours): the plant your own work grows, at your level (lib/locus/levels.ts), the
// whole screen high. ?who=<id> shows someone else's. In development ?demo=<papers> shows a made-up person's at any
// level and ?mood=dormant|new|streak|trending one mood. The plant loads only here and on profiles.
const OwnPlant = dynamic(() => import("@/components/OwnPlant"), { ssr: false });

export default function YoursView() {
  const query = useSearchParams();
  const dev = process.env.NODE_ENV !== "production";
  const demo = dev ? Math.max(0, Math.min(400, Number(query.get("demo")) || 0)) : 0;
  const mood = dev ? query.get("mood") : null;
  const asked = query.get("who");
  const [me, setMe] = useState<string | null | undefined>(undefined);
  const [person, setPerson] = useState<{ name: string; papers: string[] } | null>(null);
  useEffect(() => {
    createClient()
      .auth.getSession()
      .then(({ data }) => setMe(data.session?.user.id ?? null))
      .catch(() => setMe(null));
  }, []);
  const who = asked ?? me ?? null;
  useEffect(() => {
    if (!who || demo) return;
    let cancelled = false;
    loadLocus()
      .then((d) => {
        const papers = d.papers.filter((p) => p.authorId === who);
        if (!cancelled) setPerson({ name: papers[0]?.authorName ?? "", papers: papers.map((p) => p.field) });
      })
      .catch(() => !cancelled && setPerson({ name: "", papers: [] }));
    return () => {
      cancelled = true;
    };
  }, [who, demo]);

  const ready = demo > 0 || (who && person && person.papers.length > 0);
  return (
    <main className="bg-ink text-paper">
      <SiteHeader active="locus" />
      <section aria-label="A plant of one's own" className="relative h-[calc(100dvh-4.1rem)] min-h-[520px] overflow-hidden lg:h-[100dvh]">
        {ready ? (
          <OwnPlant who={who ?? ""} name={demo ? "a demo" : (person?.name ?? "")} mine={!!who && who === me} calendar={who === me} demo={demo} mood={mood} big />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center px-6 text-center">
            {me === undefined || (who && !person) ? (
              <Waiting>% finding your plant…</Waiting>
            ) : !who ? (
              <p className="font-mono text-[13px] text-soft">
                % sign in to see the plant your work grows. <Link href="/locus?view=garden" className="text-accent underline-offset-4 hover:underline">\garden</Link> has everyone&apos;s.
              </p>
            ) : (
              <p className="font-mono text-[13px] text-soft">% nothing published yet: your first paper plants the seed.</p>
            )}
          </div>
        )}
        <div className="pointer-events-none absolute left-4 top-4 max-w-[min(310px,calc(100%-2rem))] sm:left-6 sm:top-5">
          <h1 className="text-[24px] leading-[1.05] text-accent sm:text-[30px]">{who && who !== me && !demo ? `${person?.name || "Their"}'s plant.` : "Your plant."}</h1>
          <p className="mt-2 hidden font-mono text-[11px] leading-5 text-muted sm:block">% grown by what you&apos;ve made: papers are petals, builds on your work branches, ideas roots, a writing streak the stem, referee reports thorns.</p>
          {(demo > 0 || (person && person.papers.length > 0)) && <LevelLine papers={demo || person?.papers.length || 0} fields={demo ? [] : (person?.papers ?? [])} className="pointer-events-auto mt-3" />}
          <ViewSwitch view="yours" className="pointer-events-auto mt-3" />
        </div>
      </section>
    </main>
  );
}
