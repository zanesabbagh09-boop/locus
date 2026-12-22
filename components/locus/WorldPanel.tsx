"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import LoadError from "@/components/LoadError";
import Waiting from "@/components/Waiting";
import World from "@/components/locus/World";
import type { Box } from "@/components/locus/tags";
import { clamp } from "@/lib/locus/map/space";
import { buildWorld, type Writing } from "@/lib/locus/map";
import { readShown } from "@/lib/locus/shown";
import { readWriting } from "@/lib/locus/writing";

// Someone's world, small, on their profile: it turns slowly by itself and is only looked at (a scroll over it scrolls the
// page), and pressing it opens the whole of it, \locus?who=. It's what they've published and nothing else, on your own
// profile too: that's the page other people see. demo (development): a made-up person's n papers.
export default function WorldPanel({ who, name, demo }: { who: string; name: string; demo: number }) {
  const [loaded, setLoaded] = useState<{ writing: Writing; wide: number; labels: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let gone = false;
    const load = demo > 0 && process.env.NODE_ENV !== "production" ? import("@/lib/locus/map/fixtures").then(({ demoWriting }) => demoWriting(String(demo))!) : readWriting(who, false);
    load
      .then((writing) => {
        const at = frame.current;
        if (!gone && at) setLoaded({ writing, wide: clamp(at.clientWidth / Math.max(1, at.clientHeight), 0.6, 2.1), labels: readShown().labels });
      })
      .catch(() => !gone && setFailed(true));
    return () => {
      gone = true;
    };
  }, [who, demo, attempt]);
  const world = useMemo(() => (loaded ? buildWorld(loaded.writing, "public", { wide: loaded.wide }) : null), [loaded]);
  const shown = world && world.subjects.length > 0 ? world : null;
  const whose = name ? `${name}'s` : "their";
  const most = shown ? [...shown.subjects].sort((a, b) => b.words - a.words).slice(0, 4) : [];
  // (no name goes over the word in the corner)
  const corner = useCallback((): Box[] => {
    const at = frame.current;
    return at ? [[at.clientWidth - 92, at.clientHeight - 40, at.clientWidth, at.clientHeight]] : [];
  }, []);

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h2 className="locus-eyebrow">{whose} locus</h2>
        {shown && (
          <p className="locus-meta text-soft">
            % {shown.counts.subjects} subject{shown.counts.subjects === 1 ? "" : "s"}: {most.map((s) => s.name).join(", ")}
            {shown.subjects.length > most.length ? ", …" : ""}
          </p>
        )}
      </div>
      {/* (dots on black in both themes, as every world is: its words in the night's colors) */}
      <div ref={frame} className="locus-night relative mt-4 h-[clamp(350px,52vw,520px)] overflow-hidden border border-rule bg-black transition-colors has-[a:hover]:border-rule-strong">
        {shown ? (
          <>
            <World world={shown} name={name || "them"} quiet labels={loaded?.labels} keepOut={corner} label={`${whose} locus: ${shown.subjects.map((s) => s.name).join(", ")}`} />
            <Link href={`/locus?who=${encodeURIComponent(who)}`} prefetch={false} aria-label={`open ${whose} locus`} className="locus-link-row absolute inset-0 flex items-end justify-end font-mono text-[12px] text-soft outline-none hover:text-paper focus-visible:outline-1 focus-visible:-outline-offset-2 focus-visible:outline-white/60">
              <span aria-hidden="true" className="bg-black/80 px-3 py-2">
                \open
              </span>
            </Link>
          </>
        ) : (
          <div className="absolute inset-0 grid place-items-center px-6 text-center">
            {failed ? (
              <LoadError what="their world" onRetry={() => (setFailed(false), setAttempt((n) => n + 1))} className="max-w-md" />
            ) : !world ? (
              <Waiting>% reading it…</Waiting>
            ) : (
              <p className="locus-meta text-muted">% nothing published yet.</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
