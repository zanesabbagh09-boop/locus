"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import LocusMap, { type LocusHandle, type LocusPose } from "@/components/LocusMap";
import Rose from "@/components/Rose";
import { colorize } from "@/lib/locus/build";
import { loadLocus, type LocusData } from "@/lib/locus/data";
import { buildGrove, DEMO_ID, demoPerson } from "@/lib/locus/grove";
import { MOODS, standingOf, streakOf, type Mood } from "@/lib/locus/levels";
import { loadActivity, dayKey, contributions } from "@/lib/profile/activity";
import { useFieldColors } from "@/lib/fieldColors";

// Someone's own plant, at their level (lib/locus/levels.ts; DESIGN.md, Levels): built by the site's plant builder
// from what they've made, drawn by the map of everything. Loaded only where it's shown (a profile, /locus?view=yours),
// never on Discover: ProfilePage and LocusPage import it with next/dynamic.
// The first time someone sees their own plant after it has gone up a level, its aura flares and settles, and a line
// says the level, with a picture to share. Which level they've seen is kept in this browser (localStorage).
// In development, ?demo=<papers> shows a made-up person's plant and ?mood=dormant|new|streak|trending one mood.

const SEEN = (who: string) => `locus-level-seen:${who}`;

// sample: the about page's timelapse (components/about/Grow.tsx): a made-up person at `demo` papers, flaring each time
// it's shown at a new level, with nothing kept in the browser and nothing to share.
export default function OwnPlant({ who, name, mine, calendar, demo = 0, mood = null, big = false, sample = false }: { who: string; name: string; mine: boolean; calendar: boolean; demo?: number; mood?: string | null; big?: boolean; sample?: boolean }) {
  const hues = useFieldColors();
  const [now] = useState(() => Date.now());
  const [fetched, setFetched] = useState<LocusData | null>(null);
  const [counted, setCounted] = useState(0);
  const [failed, setFailed] = useState(false);
  const [phone] = useState(() => typeof window !== "undefined" && window.innerWidth < 720);
  const person = demo > 0 ? DEMO_ID : who;
  const asked: Mood | "none" | null = MOODS.includes(mood as Mood) ? (mood as Mood) : demo > 0 ? "none" : null;

  const made = useMemo(() => (demo > 0 ? demoPerson(demo, now) : null), [demo, now]);
  const data = made ?? fetched;
  const streak = demo > 0 ? (asked === "streak" ? 9 : 0) : counted;
  useEffect(() => {
    let cancelled = false;
    if (demo > 0) return;
    loadLocus()
      .then((d) => !cancelled && setFetched(d))
      .catch(() => !cancelled && setFailed(true));
    // a writing streak, from the same days as their calendar (only when they show it, or it's their own)
    if (calendar)
      loadActivity(who, mine, now)
        .then((a) => !cancelled && setCounted(streakOf(new Set([...a.days].filter(([, d]) => contributions(d) > 0 || d.drafting).map(([k]) => k)), now, dayKey)))
        .catch(() => {});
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
  const colors = useMemo(() => (grove ? colorize(grove.model, "field") : new Float32Array(0)), [grove]);
  const state = useMemo(() => new Float32Array(grove?.model.count ?? 0).fill(1), [grove]);
  const map = useRef<LocusHandle>(null);
  useEffect(() => {
    if (flaring !== "pending" || !grove) return;
    try {
      if (!sample) localStorage.setItem(key, String(levelOf));
    } catch {}
    const go = window.setTimeout(() => map.current?.flare?.(), 700);
    const after = window.setTimeout(() => setSettled(true), 3400);
    return () => {
      window.clearTimeout(go);
      window.clearTimeout(after);
    };
  }, [flaring, grove, key, levelOf, sample]);

  // Frame it: from how high and deep this plant goes (a sprout is small, a plant with rings round it wide), leaving
  // out the few points furthest off.
  const level = grove?.standing.rung.level ?? 0;
  const pose = useMemo<LocusPose | null>(() => {
    if (!grove) return null;
    const { pos, count } = grove.model;
    const ys: number[] = [];
    for (let i = 0; i < count; i += 3) ys.push(pos.plant[i * 3 + 1]);
    ys.sort((a, b) => a - b);
    const low = ys[Math.floor(ys.length * 0.02)] ?? -1;
    const high = (ys[ys.length - 1 - Math.floor(ys.length * 0.0005)] ?? 1) + (grove.moods.trending ? 1.6 : 0); // (room for the plume)
    // (on a narrow screen the words above take the top: the plant stands a little lower)
    const lower = big && phone ? (high - low) * 0.12 : 0;
    return { n: level + 1, target: [0, (low + high) / 2 + 0.1 + lower, 0], dist: Math.max(4, (2.4 * (high - low)) / 2 / 0.74), pitch: 0.14 };
  }, [grove, level, big, phone]);

  const [sharing, setSharing] = useState(false);
  const share = async () => {
    const shot = map.current?.poster(1080, 1920);
    if (!shot || !grove) return;
    setSharing(true);
    const out = document.createElement("canvas");
    [out.width, out.height] = [1080, 1920];
    const pen = out.getContext("2d");
    if (!pen) return setSharing(false);
    pen.fillStyle = "#000";
    pen.fillRect(0, 0, 1080, 1920);
    pen.drawImage(shot.canvas, 0, 0, 1080, 1920);
    const root = getComputedStyle(document.body);
    const mono = "ui-monospace, SFMono-Regular, Menlo, monospace";
    pen.textAlign = "center";
    pen.fillStyle = "#fff";
    pen.font = `500 92px ${mono}`;
    pen.fillText(`${grove.standing.rung.name} · lv ${grove.standing.rung.level}`, 540, 1600);
    pen.font = `64px ${root.fontFamily}`;
    pen.fillStyle = "rgba(255,255,255,0.86)";
    pen.fillText(name, 540, 1700);
    pen.font = `40px ${mono}`;
    pen.fillStyle = "rgba(255,255,255,0.6)";
    pen.fillText("locus.pub", 540, 1840);
    out.toBlob((blob) => {
      setSharing(false);
      if (!blob) return;
      const file = new File([blob], `locus-${grove.standing.rung.key}.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) navigator.share({ files: [file], title: `${grove.standing.rung.name} on locus` }).catch(() => {});
      else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = file.name;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      }
    }, "image/png");
  };

  if (failed) return null;
  return (
    <figure className={`relative w-full overflow-hidden bg-ink ${sample ? "" : "border border-rule"} ${big || sample ? "h-full" : "h-[420px] sm:h-[480px]"}`} aria-label={grove ? `${name}'s plant: ${grove.standing.rung.name}, level ${grove.standing.rung.level}` : "a plant, growing"}>
      {!grove && <Rose size="page" label="growing the plant" pad={false} className="absolute inset-0 m-auto h-12 w-12 text-accent" />}
      {grove && <LocusMap key={grove.model.count} ref={map} model={grove.model} layout="plant" colors={colors} state={state} now={1} turning speed={0.7} labels={false} selected={null} focus={null} onPick={() => {}} pose={pose} mode="embed" />}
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
