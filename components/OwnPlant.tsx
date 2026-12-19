"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import LocusMap, { type LocusHandle } from "@/components/LocusMap";
import Rose from "@/components/Rose";
import { loadLocus, type LocusData } from "@/lib/locus/data";
import { buildGrove, DEMO_ID, demoPerson } from "@/lib/locus/grove";
import { MOODS, standingOf, type Mood } from "@/lib/locus/levels";
import { sceneOf, type WorldExtras } from "@/lib/locus/scene";
import { loadExtras } from "@/lib/locus/extras";
import { seedOf } from "@/lib/profile/crest";
import { useFieldColors } from "@/lib/fieldColors";
import { sharePicture } from "@/lib/locus/sharePicture";

// Someone's own locus, smaller: their plant at their level (lib/locus/levels.ts; DESIGN.md, Levels) and the world
// grown round it (lib/locus/scene.ts), the same scene \locus draws full size (app/locus/LocusPage.tsx), drawn by
// components/LocusMap.tsx. Loaded only where it's shown (a profile, the about page), never on Discover: ProfilePage
// and the about page import it with next/dynamic. What the world holds is listed as text for a screen reader.
// The first time someone sees their own plant after it has gone up a level, its aura flares and settles, and a line
// says the level, with a picture to share. Which level they've seen is kept in this browser (localStorage).
// In development, ?demo=<papers> shows a made-up person's plant and ?mood=dormant|new|streak|trending one mood.

const SEEN = (who: string) => `locus-level-seen:${who}`;

// sample: the about page's timelapse (components/about/Grow.tsx): a made-up person at `demo` papers in a world of
// "some" (lib/locus/scene.ts, stageFacts), flaring each time it's shown at a new level, with nothing kept in the
// browser and nothing to share.
export default function OwnPlant({ who, name, mine, calendar, demo = 0, mood = null, big = false, sample = false }: { who: string; name: string; mine: boolean; calendar: boolean; demo?: number; mood?: string | null; big?: boolean; sample?: boolean }) {
  const hues = useFieldColors();
  const [now] = useState(() => Date.now());
  const [fetched, setFetched] = useState<LocusData | null>(null);
  const [extras, setExtras] = useState<WorldExtras | null>(null);
  const [failed, setFailed] = useState(false);
  const [phone] = useState(() => typeof window !== "undefined" && window.innerWidth < 720);
  const person = demo > 0 ? DEMO_ID : who;
  const asked: Mood | "none" | null = MOODS.includes(mood as Mood) ? (mood as Mood) : demo > 0 ? "none" : null;

  const made = useMemo(() => (demo > 0 ? demoPerson(demo, now) : null), [demo, now]);
  const data = made ?? fetched;
  const streak = demo > 0 ? (asked === "streak" ? 9 : 5) : calendar ? (extras?.streak ?? 0) : 0;
  useEffect(() => {
    let cancelled = false;
    if (demo > 0) return;
    loadLocus()
      .then((d) => !cancelled && setFetched(d))
      .catch(() => !cancelled && setFailed(true));
    // what grows their world: followers, and the days they wrote (only when they show their calendar, or it's theirs)
    loadExtras(who, mine, now)
      .then((x) => !cancelled && setExtras(calendar ? x : { ...x, streak: 0, days: [] }))
      .catch(() => !cancelled && setExtras({ followers: 0, streak: 0, days: [] }));
    return () => {
      cancelled = true;
    };
  }, [who, mine, calendar, demo, now]);

  // Has it gone up a level since they last looked? (their own plant, or a demo.) Known as soon as the data is, so the
  // plant is built once, with the flare's sparks in it; what they've now seen is kept once it has been drawn.
  const levelOf = useMemo(() => (data ? standingOf(data.papers.filter((p) => p.authorId === person).length).rung.level : 0), [data, person]);
  const key = SEEN(person + (demo ? `:${demo}` : ""));
  const levelUp = useMemo(() => {
    if (!levelOf || !(mine || demo > 0)) return false;
    if (sample) return true;
    try {
      return levelOf > Number(localStorage.getItem(key) ?? 0);
    } catch {
      return false;
    }
  }, [levelOf, mine, demo, key, sample]);
  const [settled, setSettled] = useState(false); // the flare is over: say the level
  const flaring = !levelUp ? null : settled ? "done" : "pending";

  const grove = useMemo(
    () => (data ? buildGrove({ data, who: person, now, streak, mood: asked, phone, burst: levelUp }) : null),
    [data, person, now, streak, asked, phone, levelUp, hues], // eslint-disable-line react-hooks/exhaustive-deps
  );
  // the world round it: made up for a demo or the sample, read for a person (once their extras are in)
  const scene = useMemo(
    () => (data && grove && (demo > 0 || extras) ? sceneOf({ data, who: person, grove, extras: extras ?? { followers: 0, streak: 0, days: [] }, now, seed: seedOf(person), phone, theirs: !mine, stage: demo > 0 ? "some" : null }) : null),
    [data, grove, demo, extras, person, now, phone, mine],
  );
  const model = scene?.model ?? null;
  const colors = useMemo(() => model?.base ?? new Float32Array(0), [model]);
  const state = useMemo(() => new Float32Array(model?.count ?? 0).fill(1), [model]);
  const map = useRef<LocusHandle>(null);
  useEffect(() => {
    if (flaring !== "pending" || !model) return;
    try {
      if (!sample) localStorage.setItem(key, String(levelOf));
    } catch {}
    const go = window.setTimeout(() => map.current?.flare?.(), 700);
    const after = window.setTimeout(() => setSettled(true), 3400);
    return () => {
      window.clearTimeout(go);
      window.clearTimeout(after);
    };
  }, [flaring, model, key, levelOf, sample]);

  // Framed as \locus frames it (lib/locus/scene.ts: the plant in the middle, the horizon just over its foot).
  const home = scene?.home ?? null;

  const [sharing, setSharing] = useState(false);
  const share = async () => {
    const shot = map.current?.poster(1080, 1920);
    if (!shot || !grove) return;
    setSharing(true);
    await sharePicture(shot.canvas, { level: `${grove.standing.rung.name} · lv ${grove.standing.rung.level}`, name, file: `locus-${grove.standing.rung.key}.png`, title: `${grove.standing.rung.name} on locus` });
    setSharing(false);
  };

  if (failed) return null;
  const earned = scene ? scene.world.elements.filter((e) => e.count > 0).map((e) => e.line.slice(1)) : [];
  return (
    <figure className={`relative w-full overflow-hidden bg-ink ${sample ? "" : "border border-rule"} ${big || sample ? "h-full" : "h-[420px] sm:h-[480px]"}`} aria-label={grove ? `${name}'s locus: ${grove.standing.rung.name.slice(1)}, level ${grove.standing.rung.level}` : "a locus, growing"}>
      {!model && <Rose size="page" label="growing the plant" pad={false} className="absolute inset-0 m-auto h-12 w-12 text-accent" />}
      {model && home && <LocusMap key={model.count} ref={map} model={model} layout="plant" home={home} colors={colors} state={state} now={1} turning={false} speed={0.7} labels={false} selected={null} focus={null} onPick={() => {}} mode="embed" dark />}
      {earned.length > 0 && (
        <ul className="sr-only">
          {earned.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
      {grove && sample && (
        <figcaption className="pointer-events-none absolute inset-x-0 bottom-4 text-center font-mono text-[14px] text-paper">
          {grove.standing.rung.name} · lv {grove.standing.rung.level}
        </figcaption>
      )}
      {grove && !sample && flaring === "done" && (
        <figcaption className="absolute inset-x-0 bottom-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 px-4 font-mono text-[14px] text-paper">
          <span>
            {grove.standing.rung.name} · lv {grove.standing.rung.level}
          </span>
          <button type="button" onClick={share} disabled={sharing} className="locus-control">
            {sharing ? <Rose label="making the picture" /> : "\\share"}
          </button>
        </figcaption>
      )}
      {grove && !sample && (grove.evolution || asked) && flaring !== "done" && (
        <figcaption className="pointer-events-none absolute right-3 top-3 font-mono text-[11.5px] text-muted">
          {[grove.evolution && `\\${grove.evolution}`, demo > 0 && `demo · ${demo} papers`, asked && asked !== "none" && `mood: ${asked}`].filter(Boolean).join(" · ")}
        </figcaption>
      )}
    </figure>
  );
}
