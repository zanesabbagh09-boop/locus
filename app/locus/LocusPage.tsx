"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import MathText from "@/components/MathText";
import LocusMap, { type LocusHandle, type WorldView } from "@/components/LocusMap";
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
import { sceneOf, type SceneAnchor, type Stage, type WorldExtras } from "@/lib/locus/scene";
import { loadExtras } from "@/lib/locus/extras";
import { openedSince, type ElementKey } from "@/lib/locus/world";
import { sharePicture } from "@/lib/locus/sharePicture";
import { seedOf } from "@/lib/profile/crest";

// \locus: one locus, your own. Your plant at your level in the middle (lib/locus/grove.ts, lib/locus/levels.ts), and
// round it a world that grows as you write, publish and share (lib/locus/world.ts, drawn in points by
// lib/locus/scene.ts), black in both themes, moved through in 3D (components/LocusMap.tsx, its world mode). At the
// edge, a hairline readout of everything grown, its count and what's next: a line flies the view there. ?who=<id>
// shows someone else's. Signed out: a sample one growing, and a line to sign in and plant yours. Coming back after
// something has opened (a fence at 5 papers, a meadow at 50 followers), the view flies to it and its points stream in;
// the first time you see your own after it has gone up a level, it flares. \grow plays it back from the first draft
// to today; \share makes a picture of it. Just published (?at=paper:<id>&born=<draft>, from the editor): sparks climb
// the stem to the new paper.
// In development, ?demo=<papers> (0 on) shows a made-up person at that many papers, &world=none|some|lots their world,
// and ?mood=dormant|new|streak|trending one mood. All of it is made in memory: nothing is read or written.

const clock = () => Date.now();
const SAMPLE = 40; // the signed-out sample's papers
const NO_EXTRAS: WorldExtras = { followers: 0, streak: 0, days: [] };
const STAGES: Stage[] = ["none", "some", "lots"];
const SAMPLE_AT = Date.UTC(2026, 10, 30, 12); // its "now": fixed, so it's the same plant every visit
const GROW_FOR = 24; // seconds, \grow from the first thing to today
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
  // development: one thing of the world alone (?solo=cottage), and where it's seen from (?cam=yaw,pitch,distance×)
  const soloAsked = process.env.NODE_ENV !== "production" ? address.get("solo") : null;
  const camAsked = process.env.NODE_ENV !== "production" ? address.get("cam") : null;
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
  const pace = useRef(GROW_FOR); // seconds from nothing to today, as it plays
  const hues = useFieldColors(); // someone's own field colors: the plant is built again in them
  const [readout, setReadout] = useState(false); // a phone: the readout opened out from its one line
  const [news, setNews] = useState<string | null>(null); // "new: a fence and a gate · 5 papers"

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
  // What has opened since they last looked (kept in this browser): it streams in, and the view flies to it.
  const seenWorld = `locus-world-seen:${person ?? ""}`; // (a demo is one made-up person: ?demo=4, then ?demo=5, opens the fence)
  const followers = stage ? (stage === "lots" ? 5000 : stage === "some" ? 12 + papers.length : 0) : (extras?.followers ?? 0); // (as stageFacts sets them)
  const openedNow = useMemo(() => {
    if (!ready || !own || sample) return [];
    try {
      const was = JSON.parse(localStorage.getItem(seenWorld) ?? "null") as { papers: number; followers: number } | null;
      return was ? openedSince(was, { papers: papers.length, followers }) : [];
    } catch {
      return [];
    }
  }, [ready, own, sample, seenWorld, papers.length, followers]);
  const fresh = useMemo(() => [...new Set(openedNow.map((u) => u.key))] as ElementKey[], [openedNow]);
  const scene = useMemo(
    () => (data && who && ready ? sceneOf({ data, who, grove, extras: extras ?? NO_EXTRAS, now: at, seed: seedOf(who), phone, theirs, stage, fresh, solo: soloAsked }) : null),
    [data, who, ready, grove, extras, at, phone, theirs, stage, fresh, soloAsked],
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

  // The world as the map takes it: where it's first seen from, how far you may go, what's on it, what's next.
  const view: WorldView | null = useMemo(() => {
    if (!scene) return null;
    const [yaw, pitch, far] = (camAsked ?? "").split(",").map(Number);
    const home = camAsked ? { ...scene.home, yaw: scene.home.yaw + (yaw || 0), pitch: Number.isFinite(pitch) ? pitch : scene.home.pitch, dist: scene.home.dist * (far || 1) } : scene.home;
    return { home, bounds: scene.bounds, spots: scene.spots, ghosts: scene.ghosts };
  }, [scene, camAsked]);
  const flyTo = (anchor: SceneAnchor | undefined) => anchor && map.current?.flyTo?.(anchor.at, anchor.r);
  // What's new: say so, fly there, and let it stream in from the dust. Then remember what they've seen.
  useEffect(() => {
    if (!scene || !own || sample) return;
    const store = () => {
      try {
        localStorage.setItem(seenWorld, JSON.stringify({ papers: papers.length, followers }));
      } catch {}
    };
    if (!openedNow.length) return store();
    const newest = openedNow[openedNow.length - 1];
    const go = window.setTimeout(() => {
      setNews(`new: ${newest.what} · ${newest.at} ${newest.unit === "papers" ? (newest.at === 1 ? "paper" : "papers") : "followers"}`);
      flyTo(scene.anchors[newest.key]);
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        pace.current = 5 / 0.015; // (the last 1.5% of the way, over five seconds)
        setNow(0.985);
        setPlaying(true);
      }
      store();
    }, 900);
    return () => window.clearTimeout(go);
  }, [scene]); // eslint-disable-line react-hooks/exhaustive-deps -- (once for each scene: what opened is worked out with it)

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
    const start = requestAnimationFrame(() => ((pace.current = GROW_FOR), setNow(0), setPlaying(true)));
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
        const next = Math.min(1, t + dt / pace.current);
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

  // the readout: everything grown, its count, what's next; the plant first
  const lines = world
    ? [
        ...(grove ? [{ key: "plant" as const, name: "\\plant", text: `${grove.standing.rung.name} · lv ${grove.standing.rung.level}`, next: grove.standing.next ? `${grove.standing.next.rung.name} at ${grove.standing.next.need} papers` : null, has: true }] : []),
        ...world.elements.map((e) => {
          const [cmd, ...rest] = e.line.split(" ");
          return { key: e.key, name: cmd, text: rest.join(" "), next: e.next, has: e.count > 0 };
        }),
      ]
    : [];
  const grown = lines.filter((l) => l.has).length;

  return (
    <>
      <SiteHeader active="locus" />
      <main className="locus-night">
        <section aria-label={heading.replace(/\.$/, "")} className="relative h-[calc(100dvh-var(--bar-h))] min-h-[520px] overflow-hidden">
          {model && view && <LocusMap ref={map} mode="world" world={view} model={model} layout="plant" colors={model.base} state={state} now={now} turning={false} speed={0.7} labels={false} selected={selected} focus={focus} onPick={(i) => pick(i)} label={picture} />}
          {(!model || !grove) && (
            <div className={`pointer-events-none absolute inset-x-0 flex justify-center px-6 text-center ${model ? "bottom-[30%]" : "inset-y-0 items-center"}`}>
              {failed ? (
                <LoadError what="the locus" onRetry={() => (setFailed(false), router.refresh())} className="pointer-events-auto mx-6 max-w-md" />
              ) : waiting || !ready ? (
                <Waiting>% growing it…</Waiting>
              ) : (
                <p className="locus-meta text-muted">% nothing published yet: {theirs ? "their" : "your"} first paper plants the seed.</p>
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
            {news && <p className="locus-meta locus-fade-fast mt-2 text-paper">{news}</p>}
          </div>

          {/* just published */}
          {born && (
            <p className="locus-meta absolute left-1/2 flex w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 flex-wrap items-center gap-x-4 gap-y-1 bg-black/70 px-2 text-soft max-sm:bottom-[5.5rem] sm:top-5">
              <span>
                <span className="text-paper">∎ published.</span> {bornAt ? "that new light is your paper." : <><Rose label={null} /> finding it…</>}
              </span>
              {bornAt?.href && (
                <Link href={bornAt.href} className="text-paper underline-offset-4 hover:underline">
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
            <p className="locus-meta absolute left-1/2 flex -translate-x-1/2 items-center gap-x-3 whitespace-nowrap px-2 text-paper max-sm:bottom-[5.5rem] sm:top-5">
              {grove.standing.rung.name} · lv {grove.standing.rung.level}
              <button type="button" onClick={() => setSharing("done")} aria-label="Dismiss" className="px-1 text-muted hover:text-paper">
                ✕
              </button>
            </p>
          )}

          {/* what's picked: a paper on the plant */}
          {picked && (
            <aside aria-label="What's picked" className="absolute bottom-[6.5rem] left-3 right-3 max-h-[40vh] overflow-y-auto border-l border-rule-strong bg-black/80 py-1 pl-4 pr-2 sm:bottom-auto sm:left-auto sm:right-[340px] sm:top-5 sm:w-[300px]">
              <p className="flex items-center justify-between gap-3 font-mono text-[11px]">
                <span className="text-muted">
                  {picked.kind}
                  {picked.field && <span style={{ color: fieldColor(picked.field) }}>, {picked.field.toLowerCase()}</span>}
                </span>
                <button type="button" onClick={() => pick(null)} aria-label="Let go of it" className="-my-2 grid h-9 w-9 shrink-0 place-items-center font-mono text-[13px] text-muted hover:text-paper">
                  ✕
                </button>
              </p>
              <p className="mt-1 line-clamp-5 text-[17px] font-bold leading-[1.2] tracking-[-0.02em] text-paper [overflow-wrap:anywhere]">
                <MathText inline text={picked.title} />
              </p>
              <p className="mt-1.5 font-mono text-[11.5px] text-soft">
                {picked.sub}, {longDate(picked.date)}
              </p>
              {picked.href && !sample && (
                <p className="mt-2 font-mono text-[12px]">
                  <Link href={picked.href} className="locus-arrow text-paper">
                    open it <span className="locus-arr">→</span>
                  </Link>
                </p>
              )}
            </aside>
          )}

          {/* the readout: everything grown, as plain text; a line flies the view there. One line on a phone. */}
          {world && (
            <nav aria-labelledby="grows" className={`absolute right-0 font-mono sm:bottom-14 sm:right-5 sm:top-5 sm:w-[300px] max-sm:left-0 ${readout ? "max-sm:bottom-12 max-sm:top-1/3 max-sm:bg-black/85" : "max-sm:bottom-12"}`}>
              <h2 id="grows" className="max-sm:px-3">
                <button type="button" onClick={() => setReadout(!readout)} aria-expanded={readout} className="locus-eyebrow flex w-full items-center justify-between gap-3 border-b border-rule py-1.5 text-left sm:pointer-events-none">
                  <span>
                    what grows {theirs ? "their" : sample ? "this" : "your"} locus · {grown} of {lines.length}
                  </span>
                  <span aria-hidden="true" className="sm:hidden">
                    {readout ? "▾" : "▴"}
                  </span>
                </button>
              </h2>
              <ol className={`max-h-full overflow-y-auto overscroll-contain pb-2 max-sm:px-3 ${readout ? "max-sm:h-[calc(100%-2rem)]" : "max-sm:hidden"} sm:h-[calc(100%-2rem)]`}>
                {lines.map((l) => (
                  <li key={l.key} className="border-b border-rule">
                    <button type="button" onClick={() => (flyTo(l.key === "plant" ? scene?.anchors.plant : scene?.anchors[l.key]), setReadout(false))} disabled={!l.has} className="group block w-full py-1.5 text-left text-[11.5px] leading-[1.45] disabled:cursor-default">
                      <span className={l.has ? "text-paper group-hover:underline group-focus-visible:underline" : "text-muted"}>{l.name}</span> <span className={l.has ? "text-soft" : "text-muted"}>{l.text}</span>
                      {l.next && <span className="block text-[10.5px] text-muted">→ {l.next}</span>}
                    </button>
                  </li>
                ))}
              </ol>
            </nav>
          )}

          {/* \grow, \home, \share; and how to move, the first time */}
          {model && (
            <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center gap-x-5 gap-y-1 font-mono text-[12px] sm:bottom-5 sm:left-6 sm:right-auto">
              <button type="button" onClick={() => (now >= 1 ? ((pace.current = GROW_FOR), setNow(0), setPlaying(true)) : setPlaying(!playing))} className="text-paper underline-offset-4 hover:underline">
                {playing ? "❚❚ pause" : now >= 1 ? "▶ \\grow" : "▶ go on"}
              </button>
              <span className="tabular-nums text-muted">{now >= 1 ? "today" : longDate(dayShown)}</span>
              <button type="button" onClick={() => map.current?.home?.()} className={QUIET}>
                \home
              </button>
              {own && !sample && (
                <button type="button" onClick={share} disabled={sharing === "busy"} className={QUIET}>
                  {sharing === "busy" ? <Rose label="making the picture" /> : "\\share"}
                </button>
              )}
              <span className="text-muted max-lg:hidden">% drag to look round · scroll to zoom · double-click to fly there · wasd to walk</span>
            </div>
          )}
        </section>

        {/* every point is also a link: what's on this plant, as plain text */}
        {papers.length > 0 && (
          <section aria-labelledby="on-it" className="locus-wrap border-t border-rule py-10">
            <h2 id="on-it" className="locus-eyebrow">
              {papers.length > 100 ? "on this locus: the plant and its great trees" : "on this plant"}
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
