"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import LoadError from "@/components/LoadError";
import Rose from "@/components/Rose";
import Waiting from "@/components/Waiting";
import DotSpark from "@/components/dots/DotSpark";
import World, { type WorldHandle } from "@/components/locus/World";
import WorldCard from "@/components/locus/WorldCard";
import WorldList from "@/components/locus/WorldList";
import type { Box } from "@/components/locus/tags";
import { drawWorldPicture, sharePicture } from "@/components/locus/worldPicture";
import { createClient } from "@/lib/supabase/client";
import { fieldMark } from "@/lib/fields";
import { buildWorld, type Writing } from "@/lib/locus/map";
import { ARRANGEMENTS, type Arrangement } from "@/lib/locus/map/world";
import { nameOf, readSample, readWriting } from "@/lib/locus/writing";
import { abstractFrom, excerptFrom } from "@/lib/tex/abstract";

// \locus: the world of what you've written. You're the core; every subject you write about is a sculpture made of dots,
// shaped like that subject, and your papers are lights in it (components/locus/World.tsx draws it and is what you move
// through). It's a display: a slim panel sets how it's laid out, a list in the corner counts what's in it, and that's all.
//
// Yours has your drafts in it, dim and ringed, seen by nobody else. ?who=<id> is anyone's as everyone sees it, yours too:
// published papers and ideas only. Signed out it's a sample, made from the newest public papers. ?at=paper:<id> goes to
// that paper. A subject that wasn't there last time comes in out of the dust and is said to be new.
// In development, ?demo=psychometrics|mixed|<n> is a made-up person's writing, made in memory, never saved.

type Loaded = { writing: Writing; own: boolean; sample: boolean; demo: string | null; who: string | null; name: string };
type Met = { fresh: string[]; intro: boolean };
const QUIET = "inline-flex min-h-6 items-center text-soft underline-offset-4 hover:text-paper hover:underline"; // (a line tall enough to tap)
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
const count = (n: number) => n.toLocaleString("en-US");
// The parts of the frame the list and the panel lie over (px): the whole world is first seen clear of them.
const EDGES = { left: 268, right: 178, top: 34, bottom: 34 };
const EDGES_PHONE = { left: 10, right: 10, top: 88, bottom: 54 };

// The shape of what they leave, near enough: a world is set out for a tall frame, a square one or a wide one, not again
// for every pixel.
type Shape = { small: boolean; wide: number };
const shapeNow = (): Shape => {
  const small = window.innerWidth < 640;
  const e = small ? EDGES_PHONE : EDGES;
  const wide = (window.innerWidth - e.left - e.right) / (Math.max(480, window.innerHeight - 64) - e.top - e.bottom);
  return { small, wide: wide < 0.75 ? 0.6 : wide < 1.08 ? 0.92 : wide < 1.42 ? 1.25 : wide < 1.85 ? 1.6 : 2.1 };
};
const kept = {
  get: (key: string) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key: string, value: string) => {
    try {
      localStorage.setItem(key, value);
    } catch {}
  },
};

// What's different from last time: subjects that weren't there (yours alone), and whether you've ever been.
function meet({ writing, own, who }: Loaded, wide: number, at: string | null): Met {
  const first = kept.get("locus-world-met") === null;
  kept.set("locus-world-met", "1");
  if (!own || !who) return { fresh: [], intro: first && !at };
  const keys = buildWorld(writing, "own", { wide }).subjects.map((s) => s.key);
  const before = kept.get(`locus-world-had:${who}`);
  kept.set(`locus-world-had:${who}`, JSON.stringify(keys));
  try {
    const had = JSON.parse(before ?? "null");
    return { fresh: Array.isArray(had) ? keys.filter((k) => !had.includes(k)) : [], intro: first && !at };
  } catch {
    return { fresh: [], intro: first && !at };
  }
}

export default function LocusPage() {
  const address = useSearchParams();
  const [asked, at] = [address.get("who"), address.get("at")];
  const [loaded, setLoaded] = useState<(Loaded & Met) | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [{ small, wide }, setShape] = useState<Shape>({ small: false, wide: 1.25 });
  const [arrangement, setArrangement] = useState<Arrangement>("constellation");
  const [flat, setFlat] = useState(false);
  const [links, setLinks] = useState(true);
  const [open, setOpen] = useState(-1); // the paper whose card is out
  const [lit, setLit] = useState(-1); // the subject pointed at in the list
  const [listed, setListed] = useState(false); // (a phone: the list is shut until asked for)
  const [moved, setMoved] = useState(false);
  const [sharing, setSharing] = useState(false);
  const canvas = useRef<WorldHandle>(null);
  const frame = useRef<HTMLElement>(null);

  useEffect(() => {
    let gone = false;
    const demo = process.env.NODE_ENV !== "production" ? new URLSearchParams(window.location.search).get("demo") : null;
    (async (): Promise<Loaded> => {
      if (process.env.NODE_ENV !== "production" && demo !== null) {
        const { demoWriting } = await import("@/lib/locus/map/fixtures");
        const writing = demoWriting(demo);
        if (writing) return { writing, own: !asked, sample: false, demo, who: `demo-${demo}`, name: "a made-up writer" };
      }
      const { data } = await createClient().auth.getSession();
      const me = data.session?.user.id ?? null;
      const who = asked ?? me;
      if (!who) return { writing: await readSample(), own: false, sample: true, demo: null, who: null, name: "locus" };
      // (asked for by name it's what everyone sees, your own too: your drafts aren't even read)
      const own = !asked;
      const [writing, name] = await Promise.all([readWriting(who, own), nameOf(who).catch(() => "")]);
      return { writing, own, sample: false, demo: null, who, name };
    })()
      .then((got) => {
        if (gone) return;
        const shape = shapeNow();
        setShape(shape);
        setLoaded({ ...got, ...meet(got, shape.wide, at) });
        setFailed(false);
        setOpen(-1);
      })
      .catch(() => !gone && setFailed(true));
    return () => {
      gone = true;
    };
  }, [asked, at, attempt]);

  // a phone turned round, a window made narrow: set out again for that shape
  useEffect(() => {
    const turned = () => setShape((was) => {
      const now = shapeNow();
      return now.small === was.small && now.wide === was.wide ? was : now;
    });
    window.addEventListener("resize", turned);
    return () => window.removeEventListener("resize", turned);
  }, []);

  const world = useMemo(() => (loaded ? buildWorld(loaded.writing, loaded.own ? "own" : "public", { wide }) : null), [loaded, wide]);
  const empty = !!world && world.subjects.length === 0;

  // ?at=: straight to that paper, its card out
  useEffect(() => {
    if (!world || !at) return;
    const i = world.things.findIndex((t) => t.id === at || t.id === `paper:${at}`);
    if (i < 0) return;
    const go = window.setTimeout(() => {
      canvas.current?.toThing(i);
      setOpen(i);
    }, 500);
    return () => window.clearTimeout(go);
  }, [world, at]);

  useEffect(() => {
    const shut = (e: KeyboardEvent) => e.key === "Escape" && (setOpen(-1), setListed(false));
    window.addEventListener("keydown", shut);
    return () => window.removeEventListener("keydown", shut);
  }, []);

  const whose = !loaded ? "" : loaded.sample ? "a sample world" : loaded.own ? "my locus" : loaded.name ? `${loaded.name}'s locus` : "their locus";
  useEffect(() => {
    if (!loaded || loaded.own || loaded.sample) return;
    const was = document.title;
    document.title = `${whose} | locus`;
    return () => {
      document.title = was;
    };
  }, [loaded, whose]);

  // where the page's own words lie over the world: no name goes there
  const words = useRef<{ at: number; boxes: Box[] }>({ at: 0, boxes: [] });
  const keepOut = useCallback(() => {
    const now = performance.now();
    if (now - words.current.at > 300 && frame.current) {
      const o = frame.current.getBoundingClientRect();
      words.current = {
        at: now,
        boxes: [...frame.current.querySelectorAll("[data-over]")].map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0).map((r): Box => [r.left - o.left, r.top - o.top, r.right - o.left, r.bottom - o.top]),
      };
    }
    return words.current.boxes;
  }, []);

  const share = async () => {
    if (!loaded || sharing) return;
    setSharing(true);
    try {
      // made from what's published alone: never a draft
      const shown = buildWorld(loaded.writing, "public", { wide: 1 });
      const picture = document.createElement("canvas");
      const { subjects, papers, ideas } = shown.counts;
      const drawn = await drawWorldPicture(picture, shown, { width: 1600, height: 1600, name: loaded.name || "me", px: 19, heading: { title: loaded.name ? `${loaded.name}'s locus` : "my locus", line: `% ${plural(subjects, "subject")}, ${plural(papers, "paper")}, ${plural(ideas, "idea")}` } });
      if (drawn) await sharePicture(picture, "my-locus.png", "my locus");
    } finally {
      setSharing(false);
    }
  };

  // how much was written when: a dot each, two dozen from the first thing to the last
  const spark = useMemo(() => {
    if (!world || world.activity.dates.length < 2) return null;
    const { from, to, dates } = world.activity;
    const bins = new Array<number>(24).fill(0);
    for (const d of dates) bins[Math.min(23, Math.floor(((d - from) / Math.max(1, to - from)) * 24))]++;
    const [a, b] = [from, to].map((t) => new Date(t).getUTCFullYear());
    return { bins, years: a === b ? String(a) : `${a} to ${b}` };
  }, [world]);

  const totals = world ? [plural(world.counts.papers, "paper"), plural(world.counts.ideas, "idea"), ...(world.counts.drafts ? [plural(world.counts.drafts, "draft")] : [])].join(", ") : "";
  const label = world ? `${whose}: ${plural(world.counts.subjects, "subject")}, ${totals}. ${world.subjects.map((s) => `${s.name} (${plural(s.papers, "paper")})`).join(", ")}.` : whose;
  const thing = open >= 0 ? (world?.things[open] ?? null) : null;
  // (a paper with no abstract of its own stored has it read from its source, or, with none there either, how it begins)
  const about = useMemo(() => {
    if (!thing || !loaded || thing.about) return thing?.about ?? "";
    const { latex = "" } = [...loaded.writing.papers, ...loaded.writing.drafts].find((s) => s.id === thing.id) ?? {};
    return abstractFrom(latex) || excerptFrom(latex);
  }, [thing, loaded]);
  const row = "flex min-h-7 items-center text-left transition-colors hover:text-paper";
  const dot = (on: boolean) => <span aria-hidden="true" className={`block h-1.5 w-1.5 shrink-0 rounded-full ${on ? "bg-white" : "border border-rule-strong"}`} />;

  return (
    <>
      <SiteHeader active="locus" />
      <main className="locus-night">
        <section ref={frame} aria-label={whose || "\\locus"} className="relative h-[calc(100dvh-var(--bar-h))] min-h-[480px] overflow-hidden bg-black">
          {world && loaded && (
            <World
              ref={canvas}
              world={world}
              name={loaded.name || (loaded.own ? "you" : "them")}
              label={label}
              arrangement={arrangement}
              flat={flat}
              links={links}
              intro={loaded.intro && !empty}
              fresh={loaded.fresh}
              lit={lit}
              open={open}
              edges={small ? EDGES_PHONE : EDGES}
              keepOut={keepOut}
              onPick={(t) => setOpen(t)}
              onTouch={() => setMoved(true)}
            />
          )}
          {(!world || empty) && (
            <div className={`pointer-events-none absolute inset-0 grid justify-items-center px-6 text-center ${empty ? "items-end pb-[18vh]" : "items-center"}`}>
              {failed ? (
                <LoadError what={asked ? "their world" : "your world"} onRetry={() => (setFailed(false), setAttempt((n) => n + 1))} className="pointer-events-auto max-w-md" />
              ) : !world ? (
                <Waiting>% reading it…</Waiting>
              ) : loaded?.own ? (
                <p className="locus-meta pointer-events-auto text-soft">
                  % nothing written yet.{" "}
                  <Link href="/library" className="text-paper underline underline-offset-4">
                    \write
                  </Link>{" "}
                  your first paper.
                </p>
              ) : (
                <p className="locus-meta text-soft">% nothing {loaded?.sample ? "on locus" : "published"} yet.</p>
              )}
            </div>
          )}

          {/* whose it is */}
          <div data-over="" className={`locus-over pointer-events-none absolute left-4 top-3 max-w-[calc(100%-2rem)] font-mono text-[12px] sm:left-6 sm:top-5 ${arrangement === "shelves" ? "sm:max-w-[232px]" : "sm:max-w-[450px]"}`}>
            <h1 className="text-[13px] text-paper">{whose || "\\locus"}</h1>
            {loaded?.sample && (
              <p className="mt-1 text-muted">
                <span className="max-sm:hidden">% made from the newest papers here. </span>
                <Link href="/sign-in" className="pointer-events-auto text-paper underline-offset-4 hover:underline">
                  \signin to see yours.
                </Link>
              </p>
            )}
            {loaded?.demo != null && <p className="mt-1 text-muted">% made up ({loaded.demo}), never saved.</p>}
            <p className="sr-only" aria-live="polite">
              {loaded?.fresh.length ? `new: ${world?.subjects.filter((s) => loaded.fresh.includes(s.key)).map((s) => s.name).join(", ")}` : ""}
            </p>
          </div>

          {world && !empty && (
            <>
              {/* the panel: how it's laid out */}
              <div data-over="" role="group" aria-label="how it's laid out" className="absolute left-2 right-2 top-14 flex items-center gap-x-2 bg-black/80 px-2 font-mono text-[10px] text-muted min-[370px]:gap-x-3 min-[370px]:text-[11.5px] sm:left-auto sm:right-5 sm:top-5 sm:block sm:w-[148px] sm:border sm:border-rule sm:px-3 sm:py-1.5">
                {ARRANGEMENTS.map((a) => (
                  <button key={a} type="button" aria-pressed={arrangement === a} onClick={() => setArrangement(a)} className={`${row} sm:w-full sm:justify-between ${arrangement === a ? "text-paper max-sm:underline max-sm:underline-offset-4" : ""}`}>
                    \{a}
                    <span className="max-sm:hidden">{dot(arrangement === a)}</span>
                  </button>
                ))}
                <span aria-hidden="true" className="my-1.5 block border-t border-rule max-sm:hidden" />
                <button type="button" aria-pressed={flat} aria-label="flat, in 2d" onClick={() => setFlat(!flat)} className={`${row} gap-1 max-sm:ml-auto sm:w-full`}>
                  <span className={flat ? "text-paper" : ""}>2d</span>/<span className={flat ? "" : "text-paper"}>3d</span>
                </button>
                <button type="button" aria-pressed={links} onClick={() => setLinks(!links)} className={`${row} sm:w-full sm:justify-between ${links ? "text-paper" : ""}`}>
                  links
                  <span className="max-sm:hidden">{dot(links)}</span>
                </button>
              </div>

              {/* what's in it: a line flies there */}
              <nav data-over="" aria-labelledby="subjects" className={`absolute bottom-3 left-2 bg-black/80 px-2 font-mono text-[11px] text-muted sm:left-4 sm:w-[252px] sm:p-2 ${listed ? "max-sm:right-2" : ""}`}>
                <h2 id="subjects" className="sm:flex sm:justify-between sm:border-b sm:border-rule sm:pb-1">
                  <button type="button" onClick={() => setListed(!listed)} aria-expanded={listed} className={`${row} gap-2 text-soft sm:hidden`}>
                    {plural(world.counts.subjects, "subject")} <span aria-hidden="true">{listed ? "▾" : "▴"}</span>
                  </button>
                  <span className="max-sm:hidden">{plural(world.counts.subjects, "subject")}</span>
                  <span className="max-sm:hidden">papers · words</span>
                </h2>
                <ol className={`overflow-y-auto overscroll-contain sm:max-h-[36vh] ${listed ? "max-sm:max-h-[44vh] max-sm:border-t max-sm:border-rule max-sm:pb-1" : "max-sm:hidden"}`}>
                  {world.subjects.map((s, i) => (
                    <li key={s.key}>
                      <button
                        type="button"
                        onClick={() => (canvas.current?.toSubject(i), setListed(false))}
                        onPointerEnter={() => setLit(i)}
                        onPointerLeave={() => setLit(-1)}
                        onFocus={() => setLit(i)}
                        onBlur={() => setLit(-1)}
                        className="flex min-h-6 w-full items-center gap-2 text-left text-soft hover:text-paper max-sm:min-h-9"
                      >
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: fieldMark(s.field) }} aria-hidden="true" />
                        <span className="min-w-0 flex-1 truncate">{s.name}</span>
                        <span className="shrink-0 tabular-nums text-muted">
                          {s.papers || (s.drafts ? plural(s.drafts, "draft") : plural(s.ideas, "idea"))} · {count(s.words)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ol>
              </nav>

              {/* when it was written; home; a picture of it */}
              <div data-over="" className={`absolute bottom-3 right-2 flex flex-col items-end bg-black/80 px-2 font-mono text-[12px] sm:right-3 sm:p-2 ${listed ? "max-sm:hidden" : ""}`}>
                {spark && (
                  <div className="flex flex-col items-end max-sm:hidden">
                    <DotSpark values={spark.bins} label={`when it was written: ${totals}, ${spark.years}`} width={148} height={26} />
                    <p className="mt-0.5 text-[10.5px] text-muted">{spark.years}</p>
                  </div>
                )}
                <div className="flex gap-5 sm:mt-1">
                  <button type="button" onClick={() => (canvas.current?.home(), setOpen(-1))} className={QUIET}>
                    \home
                  </button>
                  {loaded?.own && loaded.writing.papers.length + loaded.writing.ideas.length > 0 && (
                    <button type="button" onClick={share} disabled={sharing} className={QUIET} title="A picture of it, from what you've published (never your drafts)">
                      {sharing ? <Rose label="making the picture" /> : "\\share"}
                    </button>
                  )}
                </div>
              </div>

              {loaded?.intro && !moved && (
                <p data-over="" className="locus-fade pointer-events-none absolute bottom-6 left-1/2 w-max max-w-[calc(100%-2rem)] -translate-x-1/2 bg-black/80 px-2.5 py-1 text-center font-mono text-[11.5px] text-soft max-sm:bottom-14">
                  % drag to turn · <span className="max-sm:hidden">scroll to zoom · double-click to fly there</span>
                  <span className="sm:hidden">pinch to zoom · double-tap to fly there</span>
                </p>
              )}

              {thing && <WorldCard key={thing.id} world={world} thing={thing} about={about} onClose={() => setOpen(-1)} onFly={() => canvas.current?.toThing(open)} className="absolute inset-x-3 bottom-12 sm:inset-x-auto sm:bottom-auto sm:right-5 sm:top-[214px] sm:w-[300px]" />}
            </>
          )}
        </section>

        {world && !empty && <WorldList world={world} heading={loaded?.own ? "everything you've written" : loaded?.sample ? "the papers it's made from" : `everything ${loaded?.name || "they"} published`} />}
      </main>
    </>
  );
}
