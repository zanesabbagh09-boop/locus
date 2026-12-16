"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import MathText from "@/components/MathText";
import LocusMap, { type LocusHandle } from "@/components/LocusMap";
import LoadError from "@/components/LoadError";
import LevelLine from "@/components/LevelLine";
import Rose from "@/components/Rose";
import Waiting from "@/components/Waiting";
import { createClient } from "@/lib/supabase/client";
import { fieldColor, fieldHex } from "@/lib/fields";
import { texToPlain } from "@/lib/tex/plain";
import { useFieldColors } from "@/lib/fieldColors";
import type { LocusData } from "@/lib/locus/data";
import { buildGrove, DEMO_ID, demoPerson } from "@/lib/locus/grove";
import { MOODS, standingOf, type Mood } from "@/lib/locus/levels";
import { sceneOf, type Stage, type WorldExtras } from "@/lib/locus/scene";
import { loadExtras } from "@/lib/locus/extras";
import { sharePicture } from "@/lib/locus/sharePicture";
import { seedOf } from "@/lib/profile/crest";

// \locus: one locus, your own. Your plant at your level in the middle (lib/locus/grove.ts, lib/locus/levels.ts), and
// round it a world that grows as you write, publish and share (lib/locus/world.ts, drawn by lib/locus/scene.ts), with a
// readout of what grows what. ?who=<id> shows someone else's. Signed out: a sample one growing, and a line to sign in
// and plant yours. The first time you see your own after it has gone up a level, it flares. \grow plays it back from
// the first draft to today; \share makes a picture of it. Just published (?at=paper:<id>&born=<draft>, from the
// editor): sparks climb the stem to the new paper.
// In development, ?demo=<papers> (0 on) shows a made-up person at that many papers, &world=none|some|lots their world,
// and ?mood=dormant|new|streak|trending one mood. All of it is made in memory: nothing is read or written.

const clock = () => Date.now();
const SAMPLE = 40; // the signed-out sample's papers
const NO_EXTRAS: WorldExtras = { followers: 0, streak: 0, days: [] };
const STAGES: Stage[] = ["none", "some", "lots"];
const SAMPLE_AT = Date.UTC(2026, 10, 30, 12); // its "now": fixed, so it's the same plant every visit
const GROW_FOR = 24; // seconds, \grow from the first thing to today
const PANEL = "border border-rule bg-ink";
const QUIET = "text-soft underline-offset-4 hover:text-paper hover:underline";
const longDate = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }).toLowerCase();
const plain = (s: string, most = 60) => {
  const text = texToPlain(s).replace(/\s+/g, " ").trim();
  return text.length > most ? `${text.slice(0, most - 1)}…` : text;
};

export default function LocusPage({ snapshot }: { snapshot: LocusData | null }) {
  const router = useRouter();
  const address = useSearchParams();
  const asked = address.get("who");
  const moodAsked = process.env.NODE_ENV !== "production" ? address.get("mood") : null;
  const worldAsked = process.env.NODE_ENV !== "production" ? (address.get("world") as Stage | null) : null;
  const [loaded, setLoaded] = useState<{ data: LocusData; at: number; phone: boolean; demo?: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [me, setMe] = useState<string | null | undefined>(undefined); // (undefined: not known yet)
  const [extras, setExtras] = useState<WorldExtras | null>(null); // (null: not read yet)
  const [settled, setSettled] = useState(false); // the flare of a new level is over
  const [sharing, setSharing] = useState<"busy" | "done" | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [focus, setFocus] = useState<{ i: number; n: number } | null>(null);
  const [now, setNow] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [born, setBorn] = useState<{ id: string; doc: string } | null>(null);
  const map = useRef<LocusHandle>(null);
  const hues = useFieldColors(); // someone's own field colors: the plant is built again in them

  useEffect(() => {
    let cancelled = false;
    createClient()
      .auth.getSession()
      .then(({ data }) => !cancelled && setMe(data.session?.user.id ?? null))
      .catch(() => !cancelled && setMe(null));
    const phone = window.innerWidth < 720; // a phone draws half the points
    // ?demo=<papers>, in development only: a made-up person, made in memory, never read from or written to the
    // database. (In a production build NODE_ENV is fixed at "production", so this branch is left out.)
    const raw = process.env.NODE_ENV !== "production" ? new URLSearchParams(window.location.search).get("demo") : null;
    const wanted = raw === null || raw === "" ? NaN : Number(raw);
    const frame = requestAnimationFrame(() => {
      if (cancelled) return;
      if (process.env.NODE_ENV !== "production" && wanted >= 0) {
        const at = clock();
        const papers = Math.min(400, Math.round(wanted));
        const made = demoPerson(Math.max(1, papers), at);
        // (0: the same made-up person before their first paper)
        return setLoaded({ data: papers > 0 ? made : { ...made, papers: made.papers.filter((p) => p.authorId !== DEMO_ID) }, at, phone, demo: papers });
      }
      // the site as the server keeps it (lib/locus/server.ts); a fresh one (router.refresh()) replaces it
      if (!snapshot) return setFailed(true);
      setFailed(false);
      setLoaded({ data: snapshot, at: clock(), phone });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [snapshot]);
  const demo = process.env.NODE_ENV !== "production" ? (loaded?.demo ?? null) : null;
  const isDemo = demo !== null;

  // Whose it is: a demo's, someone asked for, or mine. Nobody (signed out, nobody asked): the sample.
  const person = isDemo ? DEMO_ID : (asked ?? me ?? null);
  const sample = !isDemo && !asked && me === null;
  const own = isDemo ? true : !!person && person === me;
  const theirs = !!person && !own && !sample;
  const sampleData = useMemo(() => (sample ? demoPerson(SAMPLE, SAMPLE_AT) : null), [sample]);
  const data = sample ? sampleData : (loaded?.data ?? null);
  const at = sample ? SAMPLE_AT : (loaded?.at ?? 0);
  const who = sample ? DEMO_ID : person;
  const papers = useMemo(() => (data && who ? data.papers.filter((p) => p.authorId === who).sort((a, b) => b.publishedAt - a.publishedAt) : []), [data, who]);
  const name = sample ? "a sample" : (papers[0]?.authorName ?? "");

  // The world's counts that aren't in the snapshot (lib/locus/extras.ts: read only). The plant waits for them (its
  // stem thickens with a streak), but not for long.
  const stage: Stage | null = sample ? "some" : isDemo ? (STAGES.includes(worldAsked as Stage) ? (worldAsked as Stage) : "some") : null;
  useEffect(() => {
    if (!person || stage || me === undefined) return;
    let cancelled = false;
    const late = window.setTimeout(() => !cancelled && setExtras((was) => was ?? NO_EXTRAS), 2500);
    loadExtras(person, person === me, clock())
      .then((x) => !cancelled && setExtras(x))
      .catch(() => !cancelled && setExtras(NO_EXTRAS));
    return () => {
      cancelled = true;
      window.clearTimeout(late);
    };
  }, [person, me, stage]);
  const ready = !!stage || extras !== null;
  const streak = stage ? (stage === "lots" ? 30 : stage === "some" ? 5 : 0) : (extras?.streak ?? 0);

  // A new level since they last looked (kept in this browser, under the key their profile's plant uses too).
  const levelOf = papers.length ? standingOf(papers.length).rung.level : 0;
  const seenKey = `locus-level-seen:${person ?? ""}${demo ? `:${demo}` : ""}`;
  const levelUp = useMemo(() => {
    if (!levelOf || !own || sample) return false;
    try {
      return levelOf > Number(localStorage.getItem(seenKey) ?? 0);
    } catch {
      return false;
    }
  }, [levelOf, own, sample, seenKey]);
  const flaring = !levelUp ? null : settled ? "done" : "pending";
  const mood: Mood | "none" | null = MOODS.includes(moodAsked as Mood) ? (moodAsked as Mood) : isDemo || sample ? "none" : null;
  const phone = loaded?.phone ?? false;
  const grove = useMemo(
    () => (data && who && ready ? buildGrove({ data, who, now: at, streak: isDemo && mood === "streak" ? 9 : streak, mood, phone, burst: levelUp }) : null),
    [data, who, ready, at, isDemo, streak, mood, phone, levelUp, hues], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const scene = useMemo(
    () => (data && who && ready ? sceneOf({ data, who, grove, extras: extras ?? NO_EXTRAS, now: at, seed: seedOf(who), phone, theirs, stage }) : null),
    [data, who, ready, grove, extras, at, phone, theirs, stage],
  );
  const model = scene?.model ?? null;
  const world = scene?.world ?? null;
  const state = useMemo(() => new Float32Array(model?.count ?? 0).fill(1), [model]);
  useEffect(() => {
    if (flaring !== "pending" || !grove) return;
    try {
      localStorage.setItem(seenKey, String(levelOf));
    } catch {}
    const go = window.setTimeout(() => map.current?.flare?.(), 700);
    const after = window.setTimeout(() => setSettled(true), 3400);
    return () => {
      window.clearTimeout(go);
      window.clearTimeout(after);
    };
  }, [flaring, grove, seenKey, levelOf]);

  // Where it's seen from (lib/locus/scene.ts: the plant in the middle, room round it); on a narrow screen a little
  // lower, as the words above take the top.
  const home = useMemo(() => (scene ? { ...scene.home, target: [scene.home.target[0], scene.home.target[1] + (phone ? 0.25 : 0), scene.home.target[2]] as [number, number, number] } : null), [scene, phone]);

  const heading = sample ? "a locus, growing." : theirs ? (name ? `${name}'s locus.` : "their locus.") : "my locus.";
  useEffect(() => {
    if (!theirs) return;
    const was = document.title;
    document.title = `${heading.replace(/\.$/, "")} | locus`;
    return () => {
      document.title = was;
    };
  }, [theirs, heading]);

  // The sample grows once by itself, from nothing, unless motion is turned down.
  const grew = useRef(false);
  useEffect(() => {
    if (!sample || !model || grew.current) return;
    grew.current = true;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = requestAnimationFrame(() => (setNow(0), setPlaying(true)));
    return () => cancelAnimationFrame(start);
  }, [sample, model]);
  // \grow: from the first thing made to today.
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let before = performance.now();
    const step = (time: number) => {
      const dt = (time - before) / 1000;
      before = time;
      setNow((t) => {
        const next = Math.min(1, t + dt / GROW_FOR);
        if (next >= 1) setPlaying(false);
        return next;
      });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  const pick = (i: number | null, fly = false) => {
    setSelected(i);
    if (i !== null && fly) setFocus((f) => ({ i, n: (f?.n ?? 0) + 1 }));
  };
  // ?at=paper:<id>: open on it.
  const opened = useRef(false);
  useEffect(() => {
    if (!model || opened.current) return;
    const id = new URLSearchParams(window.location.search).get("at");
    const found = id ? model.entities.find((e) => e.id === id) : undefined;
    const frame = requestAnimationFrame(() => {
      opened.current = true;
      if (found) pick(found.i, true);
    });
    return () => cancelAnimationFrame(frame);
  }, [model]);

  // Just published (the editor sends you here with ?at=paper:<id>&born=<draft>): sparks climb the stem to the new
  // paper. If the server's copy was read a moment too soon to have it, read it again (up to three times).
  useEffect(() => {
    const link = new URLSearchParams(window.location.search);
    const [id, doc] = [link.get("at"), link.get("born")];
    if (!id || !doc) return;
    const frame = requestAnimationFrame(() => setBorn({ id, doc }));
    return () => cancelAnimationFrame(frame);
  }, []);
  const bornAt = born && model ? model.entities.find((e) => e.id === born.id) : undefined;
  const bornI = bornAt?.i;
  const bornColor = bornAt?.field ? fieldHex(bornAt.field) : "#ffc53d";
  const bornTries = useRef(0);
  useEffect(() => {
    if (!born || !model) return;
    if (bornI === undefined) {
      if (bornTries.current++ >= 3) return;
      const again = window.setTimeout(() => router.refresh(), 1500);
      return () => window.clearTimeout(again);
    }
    const first = requestAnimationFrame(() => pick(bornI, true));
    const sparks = [700, 1900, 3100].map((wait) => window.setTimeout(() => map.current?.spark(bornI, bornColor), wait));
    return () => {
      cancelAnimationFrame(first);
      sparks.forEach((t) => window.clearTimeout(t));
    };
  }, [born, model, bornI, bornColor, router]);

  const share = async () => {
    const shot = map.current?.poster(1080, 1920);
    if (!shot || !grove || sharing === "busy") return;
    setSharing("busy");
    await sharePicture(shot.canvas, { level: `${grove.standing.rung.name} · lv ${grove.standing.rung.level}`, name, file: `locus-${grove.standing.rung.key}.png`, title: `${grove.standing.rung.name} on locus` });
    setSharing(null);
  };

  const picked = model && selected !== null ? model.entities[selected] : null;
  const picture = `${heading.replace(/\.$/, "")}${grove ? `: ${grove.standing.rung.name.slice(1)}, level ${grove.standing.rung.level}` : ""}${world ? `. ${world.elements.filter((e) => e.count > 0).map((e) => e.line.slice(1)).join("; ")}` : ""}`;
  const span: [number, number] = model ? model.span : [0, 1];
  const dayShown = span[0] + (span[1] - span[0]) * now;
  const waiting = !sample && (me === undefined || (!loaded && !failed));

  return (
    <>
      <SiteHeader active="locus" />
      <main className="bg-ink text-paper">
        <div className="relative">
        <section aria-label={heading.replace(/\.$/, "")} className="relative h-[calc(100dvh-var(--bar-h))] min-h-[520px] overflow-hidden">
          {model && home && (
            // (it doesn't turn by itself: the sun stays over the horizon. Drag to look round.)
            <LocusMap ref={map} model={model} layout="plant" home={home} colors={model.base} state={state} now={now} turning={false} speed={0.7} labels={false} selected={selected} focus={focus} onPick={(i) => pick(i)} label={picture} />
          )}
          {(!model || !grove) && (
            <div className={`absolute inset-x-0 flex justify-center px-6 text-center ${model ? "bottom-[38%]" : "inset-y-0 items-center"}`}>
              {failed ? (
                <LoadError what="the locus" onRetry={() => (setFailed(false), router.refresh())} className="mx-6 max-w-md" />
              ) : waiting || !ready ? (
                <Waiting>% growing it…</Waiting>
              ) : (
                <p className="locus-meta text-soft">% nothing published yet: {theirs ? "their" : "your"} first paper plants the seed.</p>
              )}
            </div>
          )}

          {/* what this is */}
          <div className="pointer-events-none absolute left-4 top-4 max-w-[min(320px,calc(100%-2rem))] sm:left-6 sm:top-5">
            <p className="locus-eyebrow">
              <span className="normal-case tracking-normal">{"\\locus"}</span>
              {isDemo && " (sample)"}
            </p>
            <h1 className="locus-title mt-2 max-sm:max-w-[240px]">{heading}</h1>
            {papers.length > 0 && <LevelLine papers={papers.length} fields={isDemo || sample ? [] : papers.map((p) => p.field)} className="pointer-events-auto mt-3" />}
            {sample && (
              <p className="locus-meta pointer-events-auto mt-3 text-soft">
                % a sample, {SAMPLE} papers.{" "}
                <Link href="/sign-in" className="locus-arrow text-paper">
                  \signin to plant yours <span className="locus-arr">→</span>
                </Link>
              </p>
            )}
            {isDemo && <p className="locus-meta mt-2 text-muted max-sm:hidden">% {demo} made-up papers, a world of {stage}, kept in memory and never saved.</p>}
            {world?.dormant && <p className="locus-meta mt-2 text-muted">% dormant: overcast and still until {theirs ? "they write" : "you write"} again. nothing is lost.</p>}
          </div>

          {/* just published */}
          {born && (
            <p className={`${PANEL} locus-pop absolute left-1/2 top-3 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 font-mono text-[12.5px] text-soft sm:top-5`}>
              <span>
                <span className="text-accent">∎ published.</span> {bornAt ? "that new light is your paper." : <><Rose label={null} /> finding it…</>}
              </span>
              {bornAt?.href && (
                <Link href={bornAt.href} className="text-accent underline-offset-4 hover:underline">
                  read it
                </Link>
              )}
              <Link href={`/documents/${born.doc}`} className={QUIET}>
                back to the editor
              </Link>
              <button type="button" onClick={() => setBorn(null)} aria-label="Dismiss" className="px-1 text-muted hover:text-paper">
                ✕
              </button>
            </p>
          )}
          {/* a new level, once its flare has settled */}
          {grove && flaring === "done" && sharing !== "done" && !born && (
            <p className={`${PANEL} locus-pop absolute bottom-[6.6rem] left-1/2 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-x-4 whitespace-nowrap px-4 py-2 font-mono text-[12.5px] text-soft sm:bottom-auto sm:top-5`}>
              <span className="text-accent">
                {grove.standing.rung.name} · lv {grove.standing.rung.level}
              </span>
              <button type="button" onClick={() => setSharing("done")} aria-label="Dismiss" className="px-1 text-muted hover:text-paper">
                ✕
              </button>
            </p>
          )}

          {/* what's picked */}
          {picked && (
            <aside aria-label="What's picked" className={`${PANEL} absolute bottom-[5.6rem] left-3 right-3 max-h-[42vh] overflow-y-auto px-4 py-3.5 sm:bottom-auto sm:left-auto sm:right-5 sm:top-5 sm:w-[300px]`}>
              <p className="flex items-center justify-between gap-3 font-mono text-[11px]">
                <span className="text-muted">
                  {picked.kind}
                  {picked.field && <span style={{ color: fieldColor(picked.field) }}>, {picked.field.toLowerCase()}</span>}
                </span>
                <button type="button" onClick={() => pick(null)} aria-label="Let go of it" className="-my-2 -mr-2 grid h-9 w-9 shrink-0 place-items-center font-mono text-[13px] text-muted hover:text-paper">
                  ✕
                </button>
              </p>
              <p className="mt-2 line-clamp-5 text-[18px] font-bold leading-[1.2] tracking-[-0.02em] text-paper [overflow-wrap:anywhere]">
                <MathText inline text={picked.title} />
              </p>
              <p className="mt-1.5 font-mono text-[11.5px] text-soft">
                {picked.sub}, {longDate(picked.date)}
              </p>
              {picked.href && !sample && (
                <p className="mt-3 font-mono text-[12px]">
                  <Link href={picked.href} className="locus-arrow text-paper">
                    open it <span className="locus-arr">→</span>
                  </Link>
                </p>
              )}
            </aside>
          )}

          {/* \grow and \share */}
          {model && (
            <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center gap-x-5 gap-y-1 font-mono text-[12px] sm:bottom-5 sm:left-6 sm:right-auto">
              <button type="button" onClick={() => (now >= 1 ? (setNow(0), setPlaying(true)) : setPlaying(!playing))} className="text-accent underline-offset-4 hover:underline">
                {playing ? "❚❚ pause" : now >= 1 ? "▶ \\grow" : "▶ go on"}
              </button>
              <span className="tabular-nums text-soft">{now >= 1 ? "today" : longDate(dayShown)}</span>
              {own && !sample && (
                <button type="button" onClick={share} disabled={sharing === "busy"} className={QUIET}>
                  {sharing === "busy" ? <Rose label="making the picture" /> : "\\share"}
                </button>
              )}
            </div>
          )}
        </section>

        {/* what grows what: everything earned, as plain text, and how to grow more. Over the scene on a big screen,
            under it on a small one. */}
        {world && (
          <section aria-labelledby="grows" className="border-t border-rule px-4 py-6 sm:px-6 lg:absolute lg:bottom-5 lg:right-5 lg:w-[380px] lg:border lg:bg-ink lg:px-4 lg:py-3">
            <h2 id="grows" className="locus-eyebrow">
              what grows {theirs ? "their" : sample ? "a" : "your"} locus
            </h2>
            <ul className="mt-2">
              {world.elements.map((e) => {
                const [cmd, ...rest] = e.line.split(" ");
                return (
                  <li key={e.key} className="font-mono text-[11.5px] leading-[1.7] text-soft">
                    <span className={e.count > 0 ? "text-paper" : "text-muted"}>{cmd}</span> {rest.join(" ")}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        </div>

        {/* every point is also a link: what's on this plant, as plain text */}
        {papers.length > 0 && (
          <section aria-labelledby="on-it" className="locus-wrap border-t border-rule py-10">
            <h2 id="on-it" className="locus-eyebrow">
              {papers.length > 100 ? "on this locus: the plant and its trees" : "on this plant"}
            </h2>
            <ul className="mt-4 flex flex-col">
              {papers.slice(0, 400).map((p) => (
                <li key={p.id} className="border-b border-rule">
                  {sample ? (
                    <span className="flex min-h-10 items-center gap-3 font-mono text-[12.5px] text-soft">
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: fieldColor(p.field) }} aria-hidden="true" />
                      <span className="truncate">{plain(p.title || "Untitled", 90)}</span>
                    </span>
                  ) : (
                    <Link href={`/p/${p.slug}`} className="flex min-h-10 items-center gap-3 font-mono text-[12.5px] text-soft transition-colors hover:text-paper">
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: fieldColor(p.field) }} aria-hidden="true" />
                      <span className="truncate">{plain(p.title || "Untitled", 90)}</span>
                      <span className="ml-auto shrink-0 text-muted">{longDate(p.publishedAt)}</span>
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </>
  );
}
