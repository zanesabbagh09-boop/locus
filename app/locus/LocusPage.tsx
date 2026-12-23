"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import LoadError from "@/components/LoadError";
import Waiting from "@/components/Waiting";
import PaperList from "@/components/locus/PaperList";
import { createClient } from "@/lib/supabase/client";
import { visible, type Writing } from "@/lib/locus/sources";
import { nameOf, readSample, readWriting } from "@/lib/locus/writing";

// \locus: everything you've written, by month.
//
// Yours has your drafts in it, seen by nobody else. ?who=<id> is anyone's as everyone sees it, yours too: published
// papers and ideas only. Signed out it's a sample, made from the newest public papers.
// In development, ?demo=<n>|gaps|one-field is a made-up person's writing, made in memory, never saved.
type Loaded = { writing: Writing; own: boolean; sample: boolean; name: string };

export default function LocusPage() {
  const asked = useSearchParams().get("who");
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let gone = false;
    const demo = process.env.NODE_ENV !== "production" ? new URLSearchParams(window.location.search).get("demo") : null;
    (async (): Promise<Loaded> => {
      if (process.env.NODE_ENV !== "production" && demo !== null) {
        const { demoWriting } = await import("@/lib/locus/fixtures");
        const writing = demoWriting(demo);
        if (writing) return { writing, own: !asked, sample: false, name: "a made-up writer" };
      }
      const { data } = await createClient().auth.getSession();
      const who = asked ?? data.session?.user.id ?? null;
      if (!who) return { writing: await readSample(), own: false, sample: true, name: "a sample" };
      // (asked for by name it's what everyone sees, your own too: your drafts aren't even read)
      const own = !asked;
      const [writing, name] = await Promise.all([readWriting(who, own), nameOf(who).catch(() => "")]);
      return { writing, own, sample: false, name };
    })()
      .then((got) => !gone && (setLoaded(got), setFailed(false)))
      .catch(() => !gone && setFailed(true));
    return () => {
      gone = true;
    };
  }, [asked, attempt]);

  const sources = useMemo(() => (loaded ? visible(loaded.writing, loaded.own ? "own" : "public") : []), [loaded]);
  return (
    <>
      <SiteHeader active="locus" />
      <main className="locus-night">
        <section className="locus-wrap min-h-[calc(100dvh-var(--bar-h))] py-12 font-mono text-[12px] text-soft">
          {failed ? (
            <LoadError what={asked ? "their locus" : "your locus"} onRetry={() => (setFailed(false), setAttempt((n) => n + 1))} />
          ) : !loaded ? (
            <Waiting>% reading it…</Waiting>
          ) : (
            <>
              <h1 className="mb-6 lowercase text-paper">{loaded.name || (loaded.own ? "you" : "them")}</h1>
              {loaded.sample && (
                <p className="mb-6">
                  <Link href="/sign-in" className="locus-link text-paper">
                    \signin
                  </Link>{" "}
                  to grow yours.
                </p>
              )}
              {sources.length ? <PaperList sources={sources} /> : <p>% nothing yet.</p>}
            </>
          )}
        </section>
      </main>
    </>
  );
}
