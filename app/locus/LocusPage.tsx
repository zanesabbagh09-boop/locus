"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import LoadError from "@/components/LoadError";
import Rose from "@/components/Rose";
import Waiting from "@/components/Waiting";
import MapCanvas, { type MapCanvasHandle } from "@/components/locus/MapCanvas";
import { drawMapPicture, sharePicture } from "@/components/locus/mapPicture";
import { createClient } from "@/lib/supabase/client";
import { fieldColor } from "@/lib/fields";
import { texToPlain } from "@/lib/tex/plain";
import { buildMap, type MapResult, type Writing } from "@/lib/locus/map";
import { dayOf } from "@/lib/locus/map/build";
import { nameOf, readSample, readWriting } from "@/lib/locus/mapData";

// \locus: a map of what you write. Your topics, found in your papers, ideas and drafts (lib/locus/map/), each drawn in
// dots as its field draws things, set out as islands in one space you move through (components/locus/MapCanvas.tsx).
// At the top, one line of counts; at the edge, the topics ranked by how much you've written in each (a line flies
// there). ?who=<id> is someone else's: their published papers and ideas only. Signed out: a sample made from the
// newest public papers on locus, and a line to sign in. After you publish, a topic that wasn't there before is said
// ("% new: reliability") and flown to. \share makes a picture of it from your public writing only.
// In development, ?demo=psychometrics|mixed|<n> is a made-up person's writing, made in memory, never saved.

type Loaded = { writing: Writing; own: boolean; sample: boolean; demo: string | null; who: string | null; name: string };
const QUIET = "inline-flex min-h-6 items-center text-soft underline-offset-4 hover:text-paper hover:underline"; // (a line tall enough to tap)
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

export default function LocusPage() {
  const address = useSearchParams();
  const asked = address.get("who");
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [phone, setPhone] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [news, setNews] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const canvas = useRef<MapCanvasHandle>(null);

  useEffect(() => {
    let gone = false;
    const small = window.innerWidth < 720; // (a phone draws half the points)
    const demo = process.env.NODE_ENV !== "production" ? new URLSearchParams(window.location.search).get("demo") : null;
    (async (): Promise<Loaded> => {
      if (process.env.NODE_ENV !== "production" && demo !== null) {
        const { demoWriting } = await import("@/lib/locus/map/fixtures");
        const writing = demoWriting(demo);
        if (writing) return { writing, own: true, sample: false, demo, who: `demo-${demo}`, name: "" };
      }
      const { data } = await createClient().auth.getSession();
      const me = data.session?.user.id ?? null;
      const who = asked ?? me;
      if (!who) return { writing: await readSample(), own: false, sample: true, demo: null, who: null, name: "" };
      const own = who === me;
      const [writing, name] = await Promise.all([readWriting(who, own), own ? Promise.resolve("") : nameOf(who).catch(() => "")]);
      return { writing, own, sample: false, demo: null, who, name };
    })()
      .then((got) => {
        if (gone) return;
        setPhone(small);
        setLoaded(got);
        setFailed(false);
      })
      .catch(() => !gone && setFailed(true));
    return () => {
      gone = true;
    };
  }, [asked, attempt]);

  // the map: yours with your drafts; anyone else's (and the sample) from what's public alone
  const map: MapResult | null = useMemo(() => (loaded ? buildMap(loaded.writing, loaded.own ? "own" : "public", { phone }) : null), [loaded, phone]);
  const ranked = useMemo(() => (map ? [...map.topics].sort((a, b) => b.weight - a.weight || a.index - b.index) : []), [map]);

  // a topic that wasn't there the last time you looked, after you've published: said, and flown to
  useEffect(() => {
    if (!map || !loaded?.own || !loaded.who) return;
    const key = `locus-map-seen:${loaded.who}`;
    let was: { papers: number; topics: string[] } | null = null;
    try {
      was = JSON.parse(localStorage.getItem(key) ?? "null");
    } catch {}
    const now = { papers: map.counts.papers, topics: map.topics.map((t) => t.name) };
    try {
      localStorage.setItem(key, JSON.stringify(now));
    } catch {}
    if (!was || now.papers <= was.papers) return;
    const before = was.topics;
    const opened = map.topics.find((t) => !before.includes(t.name));
    if (!opened) return;
    const go = window.setTimeout(() => {
      setNews(`% new: ${opened.name}`);
      canvas.current?.flyTo(opened.at, opened.r);
    }, 900);
    return () => window.clearTimeout(go);
  }, [map, loaded]);

  const heading = !loaded ? "my locus." : loaded.sample ? "a locus, sampled." : loaded.own ? "my locus." : loaded.name ? `${loaded.name}'s locus.` : "their locus.";
  useEffect(() => {
    if (!loaded || loaded.own || loaded.sample) return;
    const was = document.title;
    document.title = `${heading.replace(/\.$/, "")} | locus`;
    return () => {
      document.title = was;
    };
  }, [loaded, heading]);

  const share = useCallback(async () => {
    if (!loaded || sharing) return;
    setSharing(true);
    // a picture made from your public writing only: never a draft
    const shown = buildMap(loaded.writing, "public", { phone: false });
    const picture = document.createElement("canvas");
    drawMapPicture(picture, shown, { width: 1080, height: 1350, header: { title: "my locus", line: `% ${plural(shown.counts.topics, "topic")}, ${plural(shown.counts.papers, "paper")}, ${plural(shown.counts.ideas, "idea")}` } });
    await sharePicture(picture, "my-locus.png", "my locus");
    setSharing(false);
  }, [loaded, sharing]);

  const counts = map ? [plural(map.counts.topics, "topic"), plural(map.counts.papers, "paper"), plural(map.counts.ideas, "idea"), ...(map.counts.drafts ? [plural(map.counts.drafts, "draft")] : [])].join(", ") : "";
  const label = map ? `${heading.replace(/\.$/, "")}: a map of ${counts}. ${ranked.map((t) => `${t.name} (${t.field.toLowerCase()}, drawn as ${t.diagram.replace("-", " ")}; ${plural(t.papers, "paper")})`).join("; ")}.` : heading;
  const empty = !!map && map.topics.length === 0;
  const fly = (t: { at: [number, number, number]; r: number }) => {
    canvas.current?.flyTo(t.at, t.r);
    setListOpen(false);
  };
  const papers = useMemo(() => (loaded ? [...loaded.writing.papers].sort((a, b) => b.date - a.date) : []), [loaded]);
  const topicOf = useMemo(() => new Map((map?.things ?? []).map((t) => [t.id, map?.topics[t.topic]?.name ?? ""])), [map]);

  return (
    <>
      <SiteHeader active="locus" />
      <main className="locus-night">
        <section aria-label={heading.replace(/\.$/, "")} className="relative h-[calc(100dvh-var(--bar-h))] min-h-[520px] overflow-hidden">
          {map && !empty && (
            <div className="absolute inset-0 sm:right-[330px]">
              <MapCanvas ref={canvas} map={map} label={label} onMoved={() => setNews(null)} />
            </div>
          )}
          {(!map || empty) && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center px-6 text-center">
              {failed ? (
                <LoadError what="the map" onRetry={() => (setFailed(false), setAttempt((n) => n + 1))} className="pointer-events-auto max-w-md" />
              ) : !map ? (
                <Waiting>% reading it…</Waiting>
              ) : loaded?.own ? (
                <p className="locus-meta pointer-events-auto text-muted">
                  % nothing to map yet.{" "}
                  <Link href="/library" className="text-paper underline-offset-4 hover:underline">
                    \write
                  </Link>{" "}
                  your first paper.
                </p>
              ) : (
                <p className="locus-meta text-muted">% nothing to map yet: {loaded?.sample ? "no papers on locus" : "they haven't published"}.</p>
              )}
            </div>
          )}

          {/* what this is, and its one line of counts */}
          <div className="pointer-events-none absolute left-4 top-4 max-w-[min(340px,calc(100%-2rem))] sm:left-6 sm:top-5">
            <p className="locus-eyebrow">
              <span className="normal-case tracking-normal">{"\\locus"}</span>
              {loaded?.demo != null && " (sample)"}
            </p>
            <h1 className="locus-title mt-2 max-sm:max-w-[240px]">{heading}</h1>
            {map && !empty && <p className="locus-meta mt-3 text-soft">% {counts}</p>}
            {news && <p className="locus-meta locus-fade-fast mt-1 text-paper">{news}</p>}
            {loaded?.sample && (
              <p className="locus-meta pointer-events-auto mt-3 text-soft">
                % made from the newest papers on locus.{" "}
                <Link href="/sign-in" className="locus-arrow text-paper">
                  \signin to map yours. <span className="locus-arr">→</span>
                </Link>
              </p>
            )}
            {loaded?.demo != null && <p className="locus-meta mt-2 text-muted max-sm:hidden">% made-up writing ({loaded.demo}), in memory, never saved.</p>}
          </div>

          {/* the topics, ranked by how much is written in each: a line flies there. One line on a phone. */}
          {map && !empty && (
            <nav aria-labelledby="topics" className={`absolute right-0 font-mono sm:right-5 sm:top-5 sm:w-[300px] max-sm:left-0 ${listOpen ? "max-sm:bottom-12 max-sm:top-1/3 max-sm:bg-black/85" : "max-sm:bottom-12"}`}>
              <h2 id="topics" className="max-sm:px-3">
                <button type="button" onClick={() => setListOpen(!listOpen)} aria-expanded={listOpen} className="locus-eyebrow flex w-full items-center justify-between gap-3 border-b border-rule py-1.5 text-left sm:pointer-events-none">
                  <span>{plural(map.counts.topics, "topic")}, most written first</span>
                  <span aria-hidden="true" className="sm:hidden">
                    {listOpen ? "▾" : "▴"}
                  </span>
                </button>
              </h2>
              <ol className={`max-h-[calc(100dvh-var(--bar-h)-9rem)] overflow-y-auto overscroll-contain pb-2 max-sm:px-3 ${listOpen ? "max-sm:h-[calc(100%-2rem)]" : "max-sm:hidden"}`}>
                {ranked.map((t) => (
                  <li key={t.index} className="border-b border-rule">
                    <button type="button" onClick={() => fly(t)} className="group flex w-full items-baseline gap-2.5 py-1.5 text-left text-[11.5px] leading-[1.45]">
                      <span className="h-1.5 w-1.5 shrink-0 -translate-y-px rounded-full" style={{ background: fieldColor(t.field) }} aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="text-paper [overflow-wrap:anywhere] group-hover:underline group-focus-visible:underline">{t.name}</span>
                        <span className="block text-[10.5px] text-muted">
                          {[plural(t.papers, "paper"), ...(t.ideas ? [plural(t.ideas, "idea")] : []), ...(t.drafts ? [plural(t.drafts, "draft")] : [])].join(" · ")} · {t.field.toLowerCase()}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </nav>
          )}

          {/* \home, \share; and how to move */}
          {map && !empty && (
            <div className="absolute bottom-2 left-3 right-3 flex flex-wrap items-center gap-x-5 gap-y-1 font-mono text-[12px] sm:bottom-5 sm:left-6 sm:right-auto">
              <button type="button" onClick={() => canvas.current?.home()} className={QUIET}>
                \home
              </button>
              {loaded?.own && (
                <button type="button" onClick={share} disabled={sharing} className={QUIET} title="A picture of your map, from your published papers and ideas (never your drafts)">
                  {sharing ? <Rose label="making the picture" /> : "\\share"}
                </button>
              )}
              <span className="text-muted max-lg:hidden">% drag to turn · scroll to zoom · double-click to fly there · click a paper to open it</span>
            </div>
          )}
        </section>

        {/* every paper on the map, as plain links */}
        {papers.length > 0 && map && (
          <section aria-labelledby="on-it" className="locus-wrap border-t border-rule py-10">
            <h2 id="on-it" className="locus-eyebrow">
              the papers on this map
            </h2>
            <ul className="mt-4 flex flex-col">
              {papers.slice(0, 400).map((p) => (
                <li key={p.id} className="border-b border-rule">
                  <Link href={p.href ?? "#"} className="flex min-h-10 items-center gap-3 font-mono text-[12.5px] text-soft transition-colors hover:text-paper">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: fieldColor(p.field ?? "Other") }} aria-hidden="true" />
                    <span className="truncate">{texToPlain(p.title || "Untitled")}</span>
                    <span className="ml-auto shrink-0 text-muted max-sm:hidden">{topicOf.get(p.id) ?? ""}</span>
                    <span className="shrink-0 text-muted">{dayOf(p.date)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </>
  );
}
