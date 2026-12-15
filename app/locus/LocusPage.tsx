"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import MathText from "@/components/MathText";
import CrestMark from "@/components/Crest";
import MapReader from "@/components/MapReader";
import LocusMap, { type LocusHandle, type LocusOverlay, type LocusPose } from "@/components/LocusMap";
import { createClient } from "@/lib/supabase/client";
import { FIELDS, fieldColor, fieldFromSlug, fieldHex, fieldSlug } from "@/lib/fields";
import { shortCount } from "@/lib/count";
import { dayInk } from "@/lib/locus/dayColor";
import { useTheme } from "@/lib/useTheme";
import { crestOf } from "@/lib/profile/crest";
import { shareOf, type LocusData } from "@/lib/locus/data";
import LoadError from "@/components/LoadError";
import LevelLine from "@/components/LevelLine";
import { buildLocus, colorize, COLOR_BY, FORM, KINDS, SHOWN_KINDS, PLACES, THREAD, type ColorBy, type Entity, type Kind } from "@/lib/locus/build";
import { FORMS, isForm, type Form, type FormContext } from "@/lib/locus/forms";
import { useForms } from "@/lib/locus/useForms";
import { buildGrove, DEMO_ID, demoPerson } from "@/lib/locus/grove";
import { MOODS, standingOf, streakOf, type Mood } from "@/lib/locus/levels";
import { sharePicture } from "@/lib/locus/sharePicture";
import { contributions, dayKey, loadActivity } from "@/lib/profile/activity";
import { constellationName, constellationOf, pathBetween } from "@/lib/locus/graph";
import { tourOf, type TourStop } from "@/lib/locus/tour";
import { composePoster, saveCanvas } from "@/lib/locus/poster";
import { FEATURES } from "@/lib/features";
import { onPulse, type Pulse } from "@/lib/social/pulse";
import { texToPlain } from "@/lib/tex/plain";
import { useFieldColors } from "@/lib/fieldColors";
import { useRouter, useSearchParams } from "next/navigation";
import ViewSwitch, { type LocusTab } from "./ViewSwitch";
import Rose from "@/components/Rose";
import Waiting from "@/components/Waiting";

// \locus: the locus of everything. One map with every public thing on the site in it, as points of light.
// By default it's a single plant (lib/locus/build.ts says what each part is); the panel rearranges the same
// points into any of twelve forms (lib/locus/forms.ts), recolors them, hides kinds of thing, and the strip along
// the bottom plays the whole history back. Press any point to see what it is and what it's joined to. From there:
// its constellation (everything it's joined to, lit and lined), or the shortest path to another thing. \tour
// walks round it; \print saves the view as a poster.
// Two tabs, one view (LocusView): "the garden" is everyone's work, "my locus" (?view=mine) only yours (or, with
// ?who=<id>, someone else's), whose plant is the one their level has grown (lib/locus/grove.ts).

const clock = () => Date.now();
const PANEL = "border border-rule bg-ink"; // (the map sits on the theme's background: black at night, white by day)
const HEAD = "locus-eyebrow";
const QUIET = "text-soft underline-offset-4 hover:text-paper hover:underline";
// A choice in the panel: a word, underlined when it's the one that's on.
const chip = (on: boolean) => `inline-flex min-h-8 items-center font-mono text-[12px] underline-offset-[6px] transition-colors ${on ? "text-paper underline decoration-1" : "text-muted hover:text-paper"}`;
const PART = "border-t border-rule px-3.5 py-2.5"; // a part of the panel, under its hairline
const CLOSE = "grid h-9 w-9 shrink-0 place-items-center font-mono text-[13px] text-muted hover:text-paper";
const longDate = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }).toLowerCase();
const isoDay = (ms: number) => new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const plain = (s: string, most = 60) => {
  const text = texToPlain(s).replace(/\s+/g, " ").trim();
  return text.length > most ? `${text.slice(0, most - 1)}…` : text;
};
const STOP_FOR = 8500; // how long the tour stays at each stop

// Which thing a pulse is about, and what to say when it's heard.
const pulseId = (p: Pulse) => (!p.id ? null : p.kind === "comment" ? p.id : p.kind === "candle" ? `person:${p.id}` : p.kind === "problem" || p.kind === "settled" ? `problem:${p.id}` : p.kind === "journal" ? `journal:${p.id}` : p.kind === "list" ? `list:${p.id}` : p.kind === "idea" ? `idea:${p.id}` : `paper:${p.id}`);
function pulseLine(p: Pulse, e: Entity | undefined): string {
  const title = e ? plain(e.title, 48) : "";
  if (p.kind === "paper") return e ? `published, ${title}, ${e.authorName}` : "a paper was just published";
  if (p.kind === "idea") return e ? `${e.authorName} shared an idea` : "someone shared an idea";
  if (p.kind === "comment") return e ? `a comment on ${title}` : "someone left a comment";
  if (p.kind === "candle") return `${e ? e.title : "someone"} lit a candle`;
  if (p.kind === "problem") return `problem ${p.id ?? ""} was posed`;
  if (p.kind === "settled") return `problem ${p.id ?? ""} was settled ∎`;
  if (p.kind === "report") return e ? `a referee's report on ${title}` : "a referee's report was filed";
  if (p.kind === "note") return e ? `a note in the margin of ${title}` : "a note was left in a margin";
  if (p.kind === "journal") return e ? `${title} accepted a paper` : "a journal accepted a paper";
  if (p.kind === "list") return e ? `a reading list, ${title}` : "a reading list was started";
  return e ? `a seminar is live, ${title}` : "a seminar is live";
}

// Both tabs. In development ?demo=<papers> fills it with made-up work (the garden: a made-up site; my locus: a
// made-up person at that many papers, and ?mood=dormant|new|streak|trending one mood).
function LocusView({ tab, snapshot }: { tab: LocusTab; snapshot: LocusData | null }) {
  const router = useRouter();
  const address = useSearchParams();
  const mineTab = tab === "mine";
  const asked = mineTab ? address.get("who") : null; // my locus: someone else's
  const moodAsked = process.env.NODE_ENV !== "production" && mineTab ? address.get("mood") : null;
  const day = useTheme() === "white";
  const dot = (color: string) => (day ? dayInk(color) : color); // the legend's dots, as the map draws them
  const [loaded, setLoaded] = useState<{ data: LocusData; at: number; detail: number; demo?: number; started?: number } | null>(null); // demo: made-up, in development (?demo=<papers>)
  const [born, setBorn] = useState<{ id: string; doc: string } | null>(null); // you've just published this (the editor sent you here: ?born=<the draft>)
  const [reading, setReading] = useState<string | null>(null); // a paper open in the panel at the side, by its id on the map
  const [failed, setFailed] = useState(false);
  const [me, setMe] = useState<string | null | undefined>(undefined); // (undefined: not known yet)
  const [form, setForm] = useState<Form>("plant"); // the form asked for (the one shown: `layout`, below)
  const [streak, setStreak] = useState(0); // my locus: days in a row they've written
  const [settled, setSettled] = useState(false); // my locus: the flare of a new level is over
  const [sharing, setSharing] = useState<"busy" | "done" | null>(null);
  const [colorBy, setColorBy] = useState<ColorBy>("field");
  const [hidden, setHidden] = useState<Set<string>>(new Set()); // kinds (and "thread", "form") switched off
  const [isolate, setIsolate] = useState<string | null>(null); // one field, picked in the legend
  const [mine, setMine] = useState(false);
  const [turning, setTurning] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [words, setWords] = useState(true);
  const [panel, setPanel] = useState<boolean | null>(null); // null: open on big screens, shut on small
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const [focus, setFocus] = useState<{ i: number; n: number } | null>(null);
  const [now, setNow] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [capsule, setCapsule] = useState(false); // opened on a day in the past (a link to "the locus on …")
  const [tour, setTour] = useState<{ stops: TourStop[]; at: number } | null>(null);
  const [starsOn, setStarsOn] = useState(false); // show the picked thing's constellation
  const [chain, setChain] = useState<{ from: number; to: number | null; path: number[] | null } | null>(null); // a path: from one thing, to another
  const [ticker, setTicker] = useState<{ key: number; text: string }[]>([]);
  const [printing, setPrinting] = useState(false);
  const [copied, setCopied] = useState(false);
  const map = useRef<LocusHandle>(null);

  useEffect(() => {
    let cancelled = false;
    createClient()
      .auth.getSession()
      .then(({ data }) => !cancelled && setMe(data.session?.user.id ?? null))
      .catch(() => !cancelled && setMe(null));
    const detail = window.innerWidth < 720 ? 0.55 : 1; // a phone draws the plant's own shape with fewer points
    // /locus?demo=2000, in development only: the map filled with that many made-up papers (lib/locus/demo.ts), made
    // in memory, never read from or written to the database. In a production build NODE_ENV is fixed at
    // "production", so this branch and the demo's code are left out of it altogether. (My locus: a made-up person
    // with that many papers on a made-up site, lib/locus/grove.ts.)
    const wanted = process.env.NODE_ENV !== "production" ? Number(new URLSearchParams(window.location.search).get("demo")) : 0;
    if (process.env.NODE_ENV !== "production" && wanted > 0) {
      const started = performance.now();
      import("@/lib/locus/demo")
        .then(({ demoLocus }) => {
          if (cancelled) return;
          const at = clock();
          const data = mineTab ? demoPerson(wanted, at) : demoLocus(wanted, at);
          console.info(`[locus demo] made ${data.papers.length} papers, ${data.ideas.length} ideas in ${Math.round(performance.now() - started)} ms`);
          setLoaded({ data, at, detail, demo: mineTab ? Math.max(1, Math.min(400, Math.round(wanted))) : data.papers.length, started });
        })
        .catch(() => !cancelled && setFailed(true));
      return () => {
        cancelled = true;
      };
    }
    // The map as the server keeps it (lib/locus/server.ts): it came with the page, so it's drawn at once. A fresh
    // one (router.refresh(), after something new is published) replaces it.
    const frame = requestAnimationFrame(() => {
      if (cancelled) return;
      if (!snapshot) return setFailed(true);
      setFailed(false);
      setLoaded((was) => ({ data: snapshot, at: clock(), detail: was?.detail ?? detail }));
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [snapshot, mineTab]);
  const hues = useFieldColors(); // someone's own field colors: the plant is built again in them
  const demo = process.env.NODE_ENV !== "production" ? (loaded?.demo ?? null) : null; // (a production build: always null, and the demo's code below is dropped)

  // My locus: whose it is, their papers, and the plant their level has grown (lib/locus/grove.ts). The first time
  // someone sees their own after it has gone up a level (the level they've seen is kept in this browser, under the
  // same key their profile's plant uses), it flares, and a line offers a picture to share.
  const person = !mineTab ? null : demo ? DEMO_ID : (asked ?? me ?? null);
  const own = mineTab && (demo ? true : !!person && person === me);
  const theirs = mineTab && !!person && !own;
  const papersMine = useMemo(() => (mineTab && loaded && person ? loaded.data.papers.filter((p) => p.authorId === person) : []), [mineTab, loaded, person]);
  const name = papersMine[0]?.authorName ?? "";
  useEffect(() => {
    if (!mineTab || !person || person !== me || demo) return;
    let cancelled = false;
    loadActivity(person, true, clock())
      .then((a) => !cancelled && setStreak(streakOf(new Set([...a.days].filter(([, d]) => contributions(d) > 0 || d.drafting).map(([k]) => k)), clock(), dayKey)))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [mineTab, person, me, demo]);
  const levelOf = papersMine.length ? standingOf(papersMine.length).rung.level : 0;
  const seenKey = `locus-level-seen:${person ?? ""}${demo ? `:${demo}` : ""}`;
  const levelUp = useMemo(() => {
    if (!levelOf || !own) return false;
    try {
      return levelOf > Number(localStorage.getItem(seenKey) ?? 0);
    } catch {
      return false;
    }
  }, [levelOf, own, seenKey]);
  const flaring = !levelUp ? null : settled ? "done" : "pending";
  const mood: Mood | "none" | null = MOODS.includes(moodAsked as Mood) ? (moodAsked as Mood) : demo ? "none" : null;
  const grove = useMemo(
    () => (mineTab && loaded && person ? buildGrove({ data: loaded.data, who: person, now: loaded.at, streak: demo ? (mood === "streak" ? 9 : 0) : streak, mood, phone: loaded.detail < 1, burst: levelUp }) : null),
    [mineTab, loaded, person, demo, streak, mood, levelUp, hues], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const model = useMemo(() => (mineTab ? (grove?.model ?? null) : loaded ? buildLocus(loaded.data, loaded.at, { detail: loaded.detail }) : null), [mineTab, grove, loaded, hues]); // eslint-disable-line react-hooks/exhaustive-deps
  const colors = useMemo(() => (model ? colorize(model, colorBy) : new Float32Array(0)), [model, colorBy]);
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
  // Where their plant is seen from: from how high and deep it goes (a sprout is small, a plant with rings round it
  // wide), leaving out the few points furthest off.
  const home = useMemo(() => {
    if (!grove) return null;
    const { pos, count } = grove.model;
    const ys: number[] = [];
    for (let i = 0; i < count; i += 3) ys.push(pos.plant[i * 3 + 1]);
    ys.sort((a, b) => a - b);
    const low = ys[Math.floor(ys.length * 0.02)] ?? -1;
    const high = (ys[ys.length - 1 - Math.floor(ys.length * 0.0005)] ?? 1) + (grove.moods.trending ? 1.6 : 0); // (room for the plume)
    const lower = loaded && loaded.detail < 1 ? (high - low) * 0.12 : 0; // (on a narrow screen the words above take the top)
    return { target: [0, (low + high) / 2 + 0.1 + lower, 0] as [number, number, number], dist: Math.max(4, (2.4 * (high - low)) / 2 / 0.66), pitch: 0.14 };
  }, [grove, loaded]);

  // The form: the one asked for, loaded if it's one of the eight that are (lib/locus/forms.ts). Each tab remembers
  // the last one looked at, in this browser; a link that needs the plant gets the plant (a new paper's sparks climb
  // its stem, the tour walks round it), and so does a level's flare.
  const ctx = useMemo<FormContext | null>(() => (!loaded ? null : !mineTab ? { data: loaded.data, site: null, mine: false } : person ? { data: shareOf(loaded.data, person), site: loaded.data, mine: true } : null), [loaded, mineTab, person]);
  const { layout, shapes, pending } = useForms(model, ctx, flaring === "pending" ? "plant" : form);
  useEffect(() => {
    const link = new URLSearchParams(window.location.search);
    if (link.get("born") || link.get("tour")) return;
    let kept: string | null = null;
    try {
      kept = localStorage.getItem(`locus-form:${tab}`);
    } catch {}
    if (!isForm(kept) || kept === "plant") return;
    const frame = requestAnimationFrame(() => setForm(kept));
    return () => cancelAnimationFrame(frame);
  }, [tab]);
  const choose = (key: Form) => {
    setForm(key);
    try {
      localStorage.setItem(`locus-form:${tab}`, key);
    } catch {}
  };
  const here = mineTab ? `/locus?view=mine${asked ? `&who=${encodeURIComponent(asked)}` : ""}&` : "/locus?"; // this tab's address, ready for more
  useEffect(() => {
    if (process.env.NODE_ENV === "production" || !model || !loaded?.started) return;
    const shown = requestAnimationFrame(() => console.info(`[locus demo] ${model.entities.length} things, ${model.count} points, on screen ${Math.round(performance.now() - (loaded.started ?? 0))} ms after asking`));
    return () => cancelAnimationFrame(shown);
  }, [model, loaded]);

  const heading = !mineTab ? "the locus of everything." : theirs ? (name ? `${name}'s locus.` : "their locus.") : "my locus.";
  const whose = !mineTab ? null : theirs ? name || "they" : "you"; // (the tour's words)
  // the tab's name in the browser's own tab too (the page's metadata is the garden's: which tab this is is only known here)
  useEffect(() => {
    if (!mineTab) return;
    const was = document.title;
    document.title = `${heading.replace(/\.$/, "")} | locus`;
    return () => {
      document.title = was;
    };
  }, [mineTab, heading]);

  const pick = (i: number | null, fly = false) => {
    if (tour) return;
    if (chain && chain.to === null && model && i !== null && i !== chain.from) {
      // the other end of a path
      setChain({ from: chain.from, to: i, path: pathBetween(model, chain.from, i) });
      setQuery("");
      return;
    }
    setSelected(i);
    if (i === null) setStarsOn(false);
    if (i !== null && fly) setFocus((f) => ({ i, n: (f?.n ?? 0) + 1 }));
  };
  // A link here can name a thing (?at=paper:<id>), a person (?who=<id>), a day (?on=2026-11-20), two ends of a
  // path (?from=…&to=…), ask for the thing's constellation (&stars=1) or for the tour (?tour=1): open on it.
  const opened = useRef(false);
  useEffect(() => {
    if (!model || opened.current) return; // (once: a map that's read again doesn't open the link again)
    const asked = new URLSearchParams(window.location.search);
    const find = (id: string | null) => (id ? model.entities.find((e) => e.id === id) : undefined);
    const found = find(asked.get("at") ?? (!mineTab && asked.get("who") ? `person:${asked.get("who")}` : null));
    const [from, to] = [find(asked.get("from")), find(asked.get("to"))];
    const day = Date.parse(`${asked.get("on") ?? ""}T23:59:59`);
    const frame = requestAnimationFrame(() => {
      opened.current = true;
      if (Number.isFinite(day) && day < model.span[1]) {
        setNow(Math.min(1, Math.max(0, (day - model.span[0]) / (model.span[1] - model.span[0]))));
        setCapsule(true);
      }
      if (from && to) setChain({ from: from.i, to: to.i, path: pathBetween(model, from.i, to.i) });
      else if (found) {
        setSelected(found.i);
        setFocus({ i: found.i, n: 1 });
        if (asked.get("stars")) setStarsOn(true);
      } else if (asked.get("tour")) setTour({ stops: tourOf(model, whose), at: 0 });
      const lit = fieldFromSlug(asked.get("field") ?? "");
      if (lit) setIsolate(lit); // ?field=mathematics: only that field's light
    });
    return () => cancelAnimationFrame(frame);
  }, [model]); // eslint-disable-line react-hooks/exhaustive-deps

  // Just published (the editor sends you here with ?at=paper:<id>&born=<draft>): pick the new paper out, and
  // send a few sparks up the stem to it. If the map was read a moment too soon to have it, read it again.
  const bornAt = born && model ? model.entities.find((e) => e.id === born.id) : undefined;
  const bornTries = useRef(0);
  useEffect(() => {
    const asked = new URLSearchParams(window.location.search);
    const [at, doc] = [asked.get("at"), asked.get("born")];
    if (!at || !doc) return;
    const frame = requestAnimationFrame(() => setBorn({ id: at, doc }));
    return () => cancelAnimationFrame(frame);
  }, []);
  const bornI = bornAt?.i;
  const bornColor = bornAt?.field ? fieldHex(bornAt.field) : "#ffc53d";
  useEffect(() => {
    if (!born || !model) return;
    if (bornI === undefined) {
      if (bornTries.current++ >= 3) return;
      const again = window.setTimeout(() => router.refresh(), 1500); // (the server's copy was dropped when it was published: this reads the new one)
      return () => window.clearTimeout(again);
    }
    const first = requestAnimationFrame(() => {
      setSelected(bornI);
      setFocus((f) => ({ i: bornI, n: (f?.n ?? 0) + 1 }));
    });
    const sparks = [700, 1900, 3100].map((wait) => window.setTimeout(() => map.current?.spark(bornI, bornColor), wait));
    return () => {
      cancelAnimationFrame(first);
      sparks.forEach((t) => window.clearTimeout(t));
    };
  }, [born, model, bornI, bornColor, router]);
  const readingPaper = reading && loaded ? loaded.data.papers.find((p) => `paper:${p.id}` === reading) : undefined;

  // What the search finds.
  const q = query.trim().toLowerCase();
  const found = useMemo(() => (model && q.length >= 2 ? model.entities.filter((e) => `${e.title} ${e.sub} ${e.authorName}`.toLowerCase().includes(q)) : []), [model, q]);

  // The tour shows its own stop's thing; otherwise, what's picked.
  const shown = tour ? (tour.stops[tour.at].pick ?? null) : selected;
  const stars = useMemo(() => (model && starsOn && !tour && !chain && selected !== null && model.entities[selected] ? constellationOf(model, selected) : null), [model, starsOn, tour, chain, selected]);
  const overlay = useMemo<LocusOverlay | null>(() => {
    const path = chain?.path;
    if (path) return { lines: path.slice(1).map((b, n) => ({ a: path[n], b })), stops: path };
    if (stars) return { lines: stars.lines };
    return null;
  }, [chain, stars]);
  const pose = useMemo<LocusPose | null>(() => (tour ? { n: tour.at, ...tour.stops[tour.at].pose } : null), [tour]);

  // How lit each point is: off if its kind is switched off, dimmed if something else is being looked at.
  const state = useMemo(() => {
    if (!model) return new Float32Array(0);
    const out = new Float32Array(model.count);
    const kinds = KINDS.map((k) => !hidden.has(k.key));
    const kindAt = Object.fromEntries(KINDS.map((k, i) => [k.key, i])) as Record<Kind, number>;
    let lit: Set<number> | null = null;
    if (chain?.path) lit = new Set(chain.path);
    else if (stars) lit = new Set(stars.stars);
    else if (shown !== null && model.entities[shown]) lit = new Set([shown, ...model.entities[shown].links]);
    else if (q.length >= 2) lit = new Set(found.map((e) => e.i));
    else if (mine && me) lit = new Set(model.entities.filter((e) => e.authorId === me).map((e) => e.i));
    for (let i = 0; i < model.count; i++) {
      const kind = model.kindOf[i];
      const a = model.entities[model.owner[i]];
      const b = model.entities[model.owner2[i]];
      let on = kind === FORM ? !hidden.has("form") : kind === THREAD ? !hidden.has("thread") && !!a && !!b && kinds[kindAt[a.kind]] && kinds[kindAt[b.kind]] : kinds[kind];
      if (!on) continue;
      let level = 1;
      if (isolate && kind !== FORM && a && a.field !== isolate) level = 0.1;
      if (lit) {
        const hit = kind === THREAD ? !!a && !!b && lit.has(a.i) && lit.has(b.i) : !!a && lit.has(a.i);
        level = kind === FORM ? 0.55 : hit ? 1.25 : 0.13;
        on = true;
      }
      out[i] = level;
    }
    return out;
  }, [model, hidden, isolate, shown, stars, chain, q, found, mine, me]);

  // Play the history back: from the first thing made here to now.
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let before = performance.now();
    const step = (time: number) => {
      const dt = (time - before) / 1000;
      before = time;
      setNow((t) => {
        const next = Math.min(1, t + dt / 24);
        if (next >= 1) setPlaying(false);
        return next;
      });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  // The tour: stay a while at each stop, then go on; at the end, back to the whole view.
  const endTour = useCallback(() => {
    setTour(null);
    map.current?.reset();
  }, [setTour]);
  useEffect(() => {
    if (!tour) return;
    const next = window.setTimeout(() => (tour.at + 1 < tour.stops.length ? setTour({ ...tour, at: tour.at + 1 }) : endTour()), STOP_FOR);
    return () => window.clearTimeout(next);
  }, [tour, endTour]);
  const startTour = () => {
    if (!model) return;
    setForm("plant");
    setNow(1);
    setPlaying(false);
    setCapsule(false);
    setChain(null);
    setStarsOn(false);
    setSelected(null);
    setQuery("");
    setIsolate(null);
    setTour({ stops: tourOf(model, whose), at: 0 });
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA")) return;
      if (e.key === "Escape") {
        if (tour) endTour();
        else if (chain) setChain(null);
        else if (starsOn) setStarsOn(false);
      } else if (tour && e.key === "ArrowRight") setTour(tour.at + 1 < tour.stops.length ? { ...tour, at: tour.at + 1 } : tour);
      else if (tour && e.key === "ArrowLeft") setTour({ ...tour, at: Math.max(0, tour.at - 1) });
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [tour, chain, starsOn, endTour]);

  // Live: when someone makes something, a spark climbs the stem to it, and a line says what it was. A thing
  // made after this map was drawn isn't on it yet: the map is read again (not more than now and then).
  const hear = useRef<(pulse: Pulse) => void>(() => {});
  const waiting = useRef<Pulse[]>([]);
  const lastRead = useRef(0);
  const show = useCallback(
    (pulse: Pulse, e: Entity | undefined) => {
      map.current?.spark(e ? e.i : PLACES.heart, e?.field ? fieldHex(e.field) : "#ffc53d");
      const line = { key: clock() + Math.random(), text: pulseLine(pulse, e) };
      setTicker((lines) => [...lines.slice(-3), line]);
      window.setTimeout(() => setTicker((lines) => lines.filter((l) => l.key !== line.key)), 9000);
    },
    [setTicker],
  );
  useEffect(() => {
    hear.current = (pulse) => {
      if (!model || !loaded) return;
      const id = pulseId(pulse);
      const e = id ? model.entities.find((x) => x.id === id) : undefined;
      if (e || !id || pulse.kind === "candle" || clock() - lastRead.current < 20_000) return show(pulse, e);
      lastRead.current = clock();
      waiting.current.push(pulse);
      // the server's copy was dropped when the new thing was made (app/actions/site.ts): read the fresh one, which
      // every open map shares. (If it hasn't come in a few seconds, say what happened anyway.)
      window.setTimeout(() => router.refresh(), 1500);
      window.setTimeout(() => waiting.current.splice(0).forEach((p) => show(p, undefined)), 8000);
    };
  });
  useEffect(() => {
    if (!model || waiting.current.length === 0) return;
    const pulses = waiting.current.splice(0);
    const later = window.setTimeout(() => pulses.forEach((p) => show(p, model.entities.find((x) => x.id === pulseId(p)))), 600);
    return () => window.clearTimeout(later);
  }, [model, show]);
  const live = !!model;
  useEffect(() => (live && FEATURES.pulses && !demo && !mineTab ? onPulse((pulse) => hear.current(pulse)) : undefined), [live, demo, mineTab]); // (the garden only, and not in a demo: a pulse reads the real map again)
  // /locus?pulse=demo: what it looks like when people are making things, without waiting for anyone to.
  useEffect(() => {
    if (!model || !new URLSearchParams(window.location.search).get("pulse")) return;
    const newest = (kind: Kind) => model.entities.filter((e) => e.kind === kind).sort((a, b) => b.date - a.date)[0];
    const acts: [Pulse["kind"], Entity | undefined][] = [
      ["paper", newest("paper")],
      ["idea", newest("idea")],
      ["candle", newest("person")],
      ["comment", newest("paper")],
    ];
    const timers = acts.map(([kind, e], n) => window.setTimeout(() => show({ kind, id: e ? e.id.slice(e.id.indexOf(":") + 1) : null, at: clock() }, e), 2500 + n * 2400));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [model, show]);

  const toggle = (key: string) =>
    setHidden((before) => {
      const next = new Set(before);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const picked = model && !tour && !chain && selected !== null ? model.entities[selected] : null;
  const open = panel ?? (typeof window !== "undefined" && window.innerWidth >= 1024);
  // The months along the bottom, as columns of dots: at most 48 columns however long the site has run (months are
  // added together past that), each up to six dots tall.
  const per = model ? Math.max(1, Math.ceil(model.months.length / 48)) : 1;
  const strip: { t: number; count: number }[] = [];
  (model?.months ?? []).forEach((m, i) => (i % per === 0 ? strip.push({ t: m.t, count: m.count }) : (strip[strip.length - 1].count += m.count)));
  const tallest = Math.max(1, ...strip.map((c) => c.count));
  const things = model ? model.entities.length : 0;
  const fieldCounts = useMemo(() => Object.fromEntries(FIELDS.map((f) => [f, model ? model.entities.filter((e) => e.kind === "paper" && e.field === f).length : 0])), [model]);
  const topPeople = useMemo(
    () =>
      model
        ? model.entities
            .filter((e) => e.kind === "person")
            .sort((a, b) => b.links.length - a.links.length)
            .slice(0, 8)
        : [],
    [model],
  );
  const span: [number, number] = model ? model.span : [0, 1];
  const dayShown = span[0] + (span[1] - span[0]) * now;
  const copyDay = () => {
    const link = `${window.location.origin}${here}on=${isoDay(dayShown)}${picked ? `&at=${encodeURIComponent(picked.id)}` : ""}`;
    navigator.clipboard
      ?.writeText(link)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      })
      .catch(() => {});
  };
  const print = async () => {
    if (!model || printing) return;
    setPrinting(true);
    await new Promise((done) => window.setTimeout(done, 40)); // (let "drawing" and the rose show first)
    const tall = window.innerWidth < 720 ? 2000 : 4000;
    const shot = map.current?.poster(Math.round(tall * 0.75), tall);
    if (shot) {
      const people = model.counts.person;
      const made = model.entities.length - people;
      const poster = composePoster(shot.canvas, {
        title: heading,
        line: `${now >= 1 ? longDate(model.span[1]) : `as it was on ${longDate(dayShown)}`}, seen from az ${shot.az.toFixed(0)}°, el ${shot.el.toFixed(0)}°, ${FORMS.find((l) => l.key === layout)?.label}`,
        fields: FIELDS.map((f) => ({ name: f.toLowerCase(), color: fieldHex(f), count: fieldCounts[f] })),
        kinds: SHOWN_KINDS.filter((k) => model.counts[k.key] > 0 || k.key === "paper").map((k) => ({ label: k.label, color: k.color, count: model.counts[k.key] })),
        foot: `${made.toLocaleString()} ${made === 1 ? "thing" : "things"}${mineTab ? (name ? ` by ${name}` : "") : ` by ${people} ${people === 1 ? "person" : "people"}`}`,
      });
      await saveCanvas(poster, `locus-${isoDay(now >= 1 ? model.span[1] : dayShown)}.png`);
    }
    setPrinting(false);
  };
  const share = async () => {
    const shot = map.current?.poster(1080, 1920);
    if (!shot || !grove || sharing) return;
    setSharing("busy");
    await sharePicture(shot.canvas, { level: `${grove.standing.rung.name} · lv ${grove.standing.rung.level}`, name, file: `locus-${grove.standing.rung.key}.png`, title: `${grove.standing.rung.name} on locus` });
    setSharing(null);
  };
  const stop = tour ? tour.stops[tour.at] : null;
  const ends = model && chain ? { from: model.entities[chain.from], to: chain.to !== null ? model.entities[chain.to] : null } : null;

  return (
    <>
      <SiteHeader active="locus" />
      <main className="bg-ink text-paper">
      <section aria-label={mineTab ? "My locus" : "The locus of everything"} className="relative h-[calc(100dvh-var(--bar-h))] min-h-[520px] overflow-hidden">
        {model && <LocusMap ref={map} model={model} layout={layout} shapes={shapes} home={home} colors={colors} state={state} now={now} turning={turning} speed={speed} labels={words && !tour} selected={shown} focus={focus} onPick={(i) => pick(i)} overlay={overlay} pose={pose} />}
        {!model && (
          <div className="absolute inset-0 flex items-center justify-center gap-3 px-6 text-center">
            {mineTab && !failed && loaded && me === null && !person ? (
              <p className="font-mono text-[13px] text-soft">
                % sign in to see your locus.{" "}
                <Link href="/locus" className="text-accent underline-offset-4 hover:underline">
                  the garden
                </Link>{" "}
                has everyone&apos;s.
              </p>
            ) : mineTab && !failed && loaded && person ? (
              <p className="font-mono text-[13px] text-soft">% nothing published yet: {theirs ? "their" : "your"} first paper plants the seed.</p>
            ) : failed ? (
              <LoadError
                what="the map"
                onRetry={() => {
                  setFailed(false);
                  router.refresh();
                }}
                className="mx-6 max-w-md"
              />
            ) : (
              <Waiting>% gathering everything…</Waiting>
            )}
          </div>
        )}

        {/* what this is, and the search */}
        <div className={`pointer-events-none absolute left-4 top-4 max-w-[min(300px,calc(100%-2rem))] transition-opacity duration-500 sm:left-6 sm:top-5 ${tour ? "opacity-0" : ""}`}>
          <p className="locus-eyebrow">
            <span className="normal-case tracking-normal">{"\\locus"}</span>
            {process.env.NODE_ENV !== "production" && demo !== null && " (sample)"}
          </p>
          <h1 className="locus-title mt-2 max-sm:max-w-[240px]">{heading}</h1>
          {mineTab ? (
            <p className="locus-meta mt-3 hidden text-muted xl:block">% every point of light is something {theirs ? "they" : "you"} made.</p>
          ) : (
            <p className="locus-meta mt-3 hidden text-muted xl:block">
              % <i>locus</i>, n. the set of all points that satisfy a condition.
              <br />% here: every point of light is something someone made on this site.
            </p>
          )}
          {mineTab && papersMine.length > 0 && <LevelLine papers={papersMine.length} fields={demo ? [] : papersMine.map((p) => p.field)} className={`mt-3 ${tour ? "" : "pointer-events-auto"}`} />}
          <ViewSwitch tab={tab} className={`mt-2 ${tour ? "" : "pointer-events-auto"}`} />
          {process.env.NODE_ENV !== "production" && demo !== null && (
            <p className="locus-meta mt-2 text-muted max-sm:hidden">% {demo.toLocaleString()} made-up papers, kept in memory and never saved.</p>
          )}
          {model && (
            <div className={`mt-3 w-full max-w-[330px] ${tour ? "" : "pointer-events-auto"}`}>
              <input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (!chain) setSelected(null);
                }}
                placeholder={chain && chain.to === null ? "…or find where the path should lead" : `find one of ${things.toLocaleString()} things…`}
                aria-label="Find something on the map"
                className="h-10 w-full border-0 border-b border-rule bg-ink px-0 font-mono text-[13px] text-paper transition-colors placeholder:text-muted focus:border-paper"
              />
              {q.length >= 2 && (
                <ul className="max-h-[38vh] overflow-y-auto bg-ink">
                  {found.slice(0, 40).map((e) => (
                    <li key={e.id} className="border-b border-rule">
                      <button type="button" onClick={() => (pick(e.i, true), setQuery(""))} className="block min-h-9 w-full truncate text-left font-mono text-[12px] text-soft transition-colors hover:text-paper">
                        <span className="text-muted">{e.kind}</span>, {plain(e.title, 80)}
                      </button>
                    </li>
                  ))}
                  {found.length === 0 && <li className="border-b border-rule py-2 font-mono text-[12px] text-muted">% nothing here matches that.</li>}
                </ul>
              )}
              <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11.5px]">
                <button type="button" onClick={startTour} className="text-accent underline-offset-4 hover:underline">
                  {"▶ \\tour"}
                </button>
                {model.season.week > 0 && <span className="text-muted">% {model.season.week} made this week</span>}
              </p>
            </div>
          )}
          {model && things === 0 && !mineTab && <p className="mt-3 font-mono text-[12px] text-soft">% nothing has been made here yet. this is the form it will fill.</p>}
        </div>

        {/* a day in the past, opened from a link */}
        {model && capsule && now < 1 && !tour && (
          <p className={`${PANEL} absolute left-1/2 top-3 -translate-x-1/2 whitespace-nowrap px-3 py-1.5 font-mono text-[12px] text-soft sm:top-5`}>
            the locus on <span className="text-accent">{longDate(dayShown)}</span>
            <button type="button" onClick={() => (setNow(1), setCapsule(false))} className={`ml-3 ${QUIET}`}>
              back to now
            </button>
          </p>
        )}
        {/* you've just published: this is it */}
        {born && !capsule && !tour && (
          <p className={`${PANEL} locus-pop absolute left-1/2 top-3 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 font-mono text-[12.5px] text-soft sm:top-5`}>
            <span>
              <span className="text-accent">∎ published.</span> {bornAt ? "that new light is your paper." : <><Rose label={null} /> finding it on the map…</>}
            </span>
            {bornAt && (
              <button type="button" onClick={() => setReading(bornAt.id)} className="text-accent underline-offset-4 hover:underline">
                read it here
              </button>
            )}
            <Link href={`/documents/${born.doc}`} className={QUIET}>
              back to the editor
            </Link>
            <button type="button" onClick={() => setBorn(null)} aria-label="Dismiss" className="px-1 text-muted hover:text-paper">
              ✕
            </button>
          </p>
        )}
        {/* my locus: a new level, once its flare has settled */}
        {mineTab && grove && flaring === "done" && sharing !== "done" && !tour && !capsule && (
          <p className={`${PANEL} locus-pop absolute bottom-[6.6rem] left-1/2 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-x-4 whitespace-nowrap px-4 py-2 font-mono text-[12.5px] text-soft sm:bottom-auto sm:top-5`}>
            <span className="text-accent">
              {grove.standing.rung.name} · lv {grove.standing.rung.level}
            </span>
            <button type="button" onClick={share} disabled={sharing === "busy"} className="text-accent underline-offset-4 hover:underline">
              {sharing === "busy" ? <Rose label="making the picture" /> : "\\share"}
            </button>
            <button type="button" onClick={() => setSharing("done")} aria-label="Dismiss" className="px-1 text-muted hover:text-paper">
              ✕
            </button>
          </p>
        )}
        {/* a path being chosen */}
        {chain && chain.to === null && ends && (
          <p className={`${PANEL} absolute left-1/2 top-3 max-w-[calc(100%-1.5rem)] -translate-x-1/2 truncate px-3 py-1.5 font-mono text-[12px] text-soft sm:top-5`}>
            % a path from <span className="text-paper">{plain(ends.from.title, 30)}</span> to… press the other thing
            <button type="button" onClick={() => setChain(null)} className={`ml-3 ${QUIET}`}>
              never mind
            </button>
          </p>
        )}
        {stars && picked && (
          <p className="pointer-events-none absolute left-1/2 top-3 max-w-[calc(100%-1.5rem)] -translate-x-1/2 truncate font-mono text-[12.5px] text-accent sm:top-5">
            {constellationName(picked)}, {stars.stars.length} {stars.stars.length === 1 ? "star" : "stars"}
          </p>
        )}

        {/* the panel: arrangement, colors, what's shown, motion. Parts on hairlines; a choice is a word. */}
        {model && !tour && (
          <div className="locus-bell-below absolute right-3 top-3 sm:right-5 sm:top-5">
            {!open ? (
              <button type="button" onClick={() => setPanel(true)} className="locus-control bg-ink">
                view ›
              </button>
            ) : (
              <div className={`${PANEL} max-h-[calc(100dvh-13rem)] w-[236px] overflow-y-auto`}>
                <p className="flex items-center justify-between pl-3.5">
                  <span className={HEAD}>view</span>
                  <button type="button" onClick={() => setPanel(false)} aria-label="Put the panel away" className={CLOSE}>
                    ✕
                  </button>
                </p>
                <div className={PART}>
                  <p className={HEAD}>form</p>
                  <div className="mt-0.5 grid grid-cols-2 gap-x-3">
                    {FORMS.map((f) => (
                      <button key={f.key} type="button" title={f.what} aria-pressed={form === f.key} aria-busy={pending && form === f.key} onClick={() => choose(f.key)} className={`${chip(form === f.key)} text-left`}>
                        {f.label}
                        {pending && form === f.key && <span className="ml-1 text-muted">…</span>}
                      </button>
                    ))}
                  </div>
                </div>
                <div className={PART}>
                  <p className={HEAD}>color by</p>
                  <div className="mt-0.5 flex flex-wrap gap-x-4">
                    {COLOR_BY.map((c) => (
                      <button key={c.key} type="button" aria-pressed={colorBy === c.key} onClick={() => (setColorBy(c.key), setIsolate(null))} className={chip(colorBy === c.key)}>
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className={PART}>
                  <p className={HEAD}>show</p>
                  <ul className="mt-1 flex flex-col">
                    {[...SHOWN_KINDS.map((k) => ({ key: k.key as string, label: k.label, part: k.part, color: k.color, count: model.counts[k.key as Kind] })), { key: "thread", label: "threads", part: "what joins them", color: "#93a1a1", count: null }, { key: "form", label: "the form", part: "the faint dust", color: "#586e75", count: null }].map((k) => (
                      <li key={k.key}>
                        <button type="button" role="switch" aria-checked={!hidden.has(k.key)} onClick={() => toggle(k.key)} title={`${k.label}: ${k.part}`} className={`flex min-h-7 w-full items-center gap-2 text-left font-mono text-[11.5px] transition-opacity ${hidden.has(k.key) ? "opacity-35" : ""}`}>
                          <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: dot(k.color) }} />
                          <span className="text-paper">{k.label}</span>
                          <span className="min-w-0 flex-1 truncate text-muted">{k.part}</span>
                          {k.count !== null && <span className="tabular-nums text-soft">{shortCount(k.count)}</span>}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className={PART}>
                  <p className={HEAD}>motion</p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-4">
                    <button type="button" aria-pressed={turning} onClick={() => setTurning(!turning)} className={chip(turning)}>
                      turning
                    </button>
                    <button type="button" aria-pressed={words} onClick={() => setWords(!words)} className={chip(words)}>
                      words
                    </button>
                    {me && !mineTab && (
                      <button type="button" aria-pressed={mine} onClick={() => (setMine(!mine), setSelected(null))} title="Light only what's yours" className={chip(mine)}>
                        mine
                      </button>
                    )}
                  </div>
                  <label className="mt-1 flex items-center gap-2 font-mono text-[11.5px] text-muted">
                    speed
                    <input type="range" min={0.2} max={4} step={0.1} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="h-8 min-w-0 flex-1 accent-accent" />
                  </label>
                </div>
                <div className={`${PART} flex flex-wrap items-center gap-x-4`}>
                  <button type="button" onClick={print} disabled={printing} title="Save this view as a poster (a PNG), with a legend and the date" className={chip(false)}>
                    {printing ? <><Rose label={null} /> drawing</> : "\\print"}
                  </button>
                  <button type="button" onClick={() => (map.current?.reset(), setSelected(null), setIsolate(null), setQuery(""), setChain(null), setStarsOn(false))} className={chip(false)}>
                    reset the view
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* what's picked */}
        {picked && (
          <aside aria-label="What's picked" className={`${PANEL} absolute bottom-[5.6rem] left-3 right-3 max-h-[42vh] overflow-y-auto px-4 py-3.5 sm:bottom-auto sm:left-auto sm:right-5 sm:top-[calc(50%-9rem)] sm:w-[300px] ${open ? "lg:right-[272px]" : ""}`}>
            <p className="flex items-center justify-between gap-3 font-mono text-[11px]">
              <span className="text-muted">
                {picked.kind}
                {picked.field && <span style={{ color: fieldColor(picked.field) }}>, {picked.field.toLowerCase()}</span>}
              </span>
              <button type="button" onClick={() => pick(null)} aria-label="Let go of it" className={`${CLOSE} -my-2 -mr-2`}>
                ✕
              </button>
            </p>
            <div className="mt-2 flex items-start gap-2.5">
              {picked.kind === "person" && picked.authorId && <CrestMark seed={picked.authorId} size={34} />}
              <p className="line-clamp-5 min-w-0 text-[18px] font-bold leading-[1.2] tracking-[-0.02em] text-paper [overflow-wrap:anywhere]">
                <MathText inline text={picked.title} />
              </p>
            </div>
            <p className="mt-1.5 font-mono text-[11.5px] text-soft">
              {picked.sub}, {longDate(picked.date)}
            </p>
            <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[12px]">
              {picked.kind === "paper" && (
                <button type="button" onClick={() => setReading(picked.id)} className="text-accent underline-offset-4 hover:underline">
                  read it here
                </button>
              )}
              {picked.href && (
                <Link href={picked.href} className={picked.kind === "paper" ? QUIET : "text-accent underline-offset-4 hover:underline"}>
                  {picked.kind === "paper" ? "its page" : "open it"}
                </Link>
              )}
              <button type="button" onClick={() => setFocus((f) => ({ i: picked.i, n: (f?.n ?? 0) + 1 }))} className={QUIET}>
                go to it
              </button>
            </p>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[12px]">
              <button type="button" aria-pressed={starsOn} onClick={() => setStarsOn(!starsOn)} title="Everything it's joined to, a few steps out, lit and lined" className={starsOn ? "text-accent" : QUIET}>
                its constellation
              </button>
              <button type="button" onClick={() => (setChain({ from: picked.i, to: null, path: null }), setStarsOn(false))} title="The shortest chain of joins from this to another thing" className={QUIET}>
                a path from here…
              </button>
              {picked.date < span[1] - 86_400_000 && (
                <button
                  type="button"
                  onClick={() => {
                    setNow(Math.max(0, (new Date(picked.date).setHours(23, 59, 59) - span[0]) / (span[1] - span[0])));
                    setCapsule(true);
                    setPlaying(false);
                    window.history.replaceState(null, "", `${here}on=${isoDay(picked.date)}&at=${encodeURIComponent(picked.id)}`);
                  }}
                  className={QUIET}
                  title="The whole map as it was the day this was made"
                >
                  the locus that day
                </button>
              )}
            </p>
            {picked.links.length > 0 && (
              <>
                <p className={`mt-3.5 ${HEAD}`}>joined to {picked.links.length}</p>
                <ul className="mt-1 flex flex-col">
                  {picked.links.slice(0, 12).map((i) => {
                    const e = model?.entities[i];
                    return e ? (
                      <li key={e.id}>
                        <button type="button" onClick={() => pick(e.i, true)} className="block w-full truncate py-0.5 text-left font-mono text-[11.5px] text-soft transition-colors hover:text-paper">
                          <span className="text-muted">{e.kind}</span>, {plain(e.title)}
                        </button>
                      </li>
                    ) : null;
                  })}
                </ul>
              </>
            )}
          </aside>
        )}

        {/* a path: the chain, step by step */}
        {chain && chain.to !== null && ends?.to && model && !tour && (
          <aside aria-label="A path between two things" className={`${PANEL} absolute bottom-[5.6rem] left-3 right-3 max-h-[42vh] overflow-y-auto px-4 py-3.5 sm:bottom-auto sm:left-auto sm:right-5 sm:top-[calc(50%-9rem)] sm:w-[300px] ${open ? "lg:right-[272px]" : ""}`}>
            <p className="flex items-center justify-between gap-3 font-mono text-[11px] text-accent">
              a path
              <button type="button" onClick={() => setChain(null)} aria-label="Put the path away" className={`${CLOSE} -my-2 -mr-2`}>
                ✕
              </button>
            </p>
            {chain.path ? (
              <>
                <p className="mt-2 line-clamp-6 text-[17px] leading-snug text-bright">
                  {chain.path.length - 1} {chain.path.length === 2 ? "step" : "steps"} from <MathText inline text={ends.from.title} /> to <MathText inline text={ends.to.title} />.
                </p>
                <ol className="mt-2.5 flex flex-col">
                  {chain.path.map((i, n) => {
                    const e = model.entities[i];
                    return (
                      <li key={e.id}>
                        <button type="button" onClick={() => setFocus((f) => ({ i: e.i, n: (f?.n ?? 0) + 1 }))} className="flex w-full items-baseline gap-2 py-0.5 text-left font-mono text-[11.5px] text-soft transition-colors hover:text-paper">
                          <span className="w-4 shrink-0 text-right tabular-nums text-accent">{n + 1}</span>
                          <span className="min-w-0 truncate">
                            <span className="text-muted">{e.kind}</span>, {plain(e.title, 44)}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
                <p className="mt-2.5 font-mono text-[11.5px]">
                  <button
                    type="button"
                    onClick={() =>
                      navigator.clipboard
                        ?.writeText(`${window.location.origin}${here}from=${encodeURIComponent(ends.from.id)}&to=${encodeURIComponent(ends.to?.id ?? "")}`)
                        .then(() => (setCopied(true), window.setTimeout(() => setCopied(false), 1800)))
                        .catch(() => {})
                    }
                    className={QUIET}
                  >
                    {copied ? "copied ✓" : "copy a link to this path"}
                  </button>
                </p>
              </>
            ) : (
              <p className="mt-2 text-[15.5px] leading-snug text-soft">Nothing joins them yet. A citation, an idea that builds on one of them, or a list that holds both would.</p>
            )}
          </aside>
        )}

        {/* the tour: what this stop is */}
        {stop && tour && (
          <div className={`${PANEL} locus-fade-fast absolute bottom-6 left-1/2 w-[min(560px,calc(100%-1.5rem))] -translate-x-1/2 px-5 py-4`} key={tour.at}>
            <p className="text-[19px] leading-snug text-bright sm:text-[21px]">
              <MathText inline text={stop.caption} />
            </p>
            <p className="mt-1.5 font-mono text-[11.5px] leading-5 text-soft">% {stop.sub}</p>
            <div className="mt-3 flex items-center gap-4 font-mono text-[12px]">
              <button type="button" onClick={() => setTour({ ...tour, at: Math.max(0, tour.at - 1) })} disabled={tour.at === 0} className={`${QUIET} disabled:opacity-30`} aria-label="The stop before">
                ◂
              </button>
              <span className="tabular-nums text-muted">
                {tour.at + 1} / {tour.stops.length}
              </span>
              <button type="button" onClick={() => (tour.at + 1 < tour.stops.length ? setTour({ ...tour, at: tour.at + 1 }) : endTour())} className={QUIET} aria-label="The next stop">
                ▸
              </button>
              <span className="relative h-px flex-1 bg-rule">
                <span className="absolute inset-y-0 left-0 bg-accent" style={{ animation: `locus-tour ${STOP_FOR}ms linear forwards` }} />
              </span>
              <button type="button" onClick={endTour} className={QUIET}>
                end the tour
              </button>
            </div>
            <style>{"@keyframes locus-tour { from { width: 0 } to { width: 100% } }"}</style>
          </div>
        )}

        {/* just now: what people are making while you watch */}
        {ticker.length > 0 && !tour && (
          <ul aria-live="polite" className="pointer-events-none absolute bottom-[7.4rem] left-3 flex max-w-[min(360px,calc(100%-1.5rem))] flex-col gap-1 sm:left-5">
            {ticker.map((line) => (
              <li key={line.key} className="locus-fade-fast truncate font-mono text-[11.5px] text-paper">
                <span className="mr-2 inline-block h-1.5 w-1.5 rounded-full bg-accent align-middle" />
                just now, {line.text}
              </li>
            ))}
          </ul>
        )}

        {/* the legend: what the colors are (press one to see just that) */}
        {model && !tour && (
          <div className="absolute bottom-3 left-3 hidden max-w-[46%] sm:left-5 sm:block">
            <p className={HEAD}>{colorBy === "field" ? "fields" : colorBy === "kind" ? "kinds" : colorBy === "person" ? "people" : "age"}</p>
            {colorBy === "age" ? (
              <p className="mt-1.5 flex items-center gap-2 font-mono text-[11px] text-soft">
                {longDate(model.span[0])}
                <span className="h-1.5 w-28" style={{ background: `linear-gradient(90deg, ${dot("#268bd2")}, ${dot("#d33682")}, ${dot("#ffc53d")})` }} />
                now
              </p>
            ) : (
              <ul className="mt-1 grid grid-cols-2 gap-x-5 font-mono text-[11.5px]">
                {(colorBy === "field"
                  ? FIELDS.map((f) => ({ key: f as string, label: f.toLowerCase(), color: fieldHex(f), count: fieldCounts[f], on: isolate === f, press: () => setIsolate(isolate === f ? null : f) }))
                  : colorBy === "kind"
                    ? SHOWN_KINDS.map((k) => ({ key: k.key as string, label: k.label, color: k.color, count: model.counts[k.key], on: false, press: () => toggle(k.key) }))
                    : topPeople.map((e) => ({ key: e.id, label: e.title, color: crestOf(e.authorId ?? "").outer, count: e.links.length, on: selected === e.i, press: () => pick(e.i, true) }))
                ).map((row) => (
                  <li key={row.key}>
                    <button type="button" onClick={row.press} className={`flex w-full items-center gap-2 py-px text-left transition-opacity ${isolate && !row.on && colorBy === "field" ? "opacity-40" : ""} ${hidden.has(row.key) ? "opacity-35" : ""}`}>
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: dot(row.color) }} />
                      <span className="min-w-0 flex-1 truncate text-soft">{row.label}</span>
                      <span className="tabular-nums text-muted">{shortCount(row.count)}</span>
                    </button>
                    {row.on && colorBy === "field" && (
                      <Link href={`/f/${fieldSlug(row.key)}`} className="ml-4 block pb-0.5 text-[11px] text-accent underline-offset-4 hover:underline">
                        its page
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* time: every month as a column of dots; play it back, or drag to any day */}
        {model && !tour && (
          <div className="absolute bottom-3 right-3 w-[min(330px,calc(100%-1.5rem))] sm:right-5">
            <p className="flex items-baseline justify-between gap-3 font-mono text-[11px] text-muted">
              <button type="button" onClick={() => (now >= 1 ? (setNow(0), setPlaying(true)) : setPlaying(!playing))} className="text-accent underline-offset-4 hover:underline">
                {playing ? "❚❚ pause" : now >= 1 ? "▶ \\grow: watch it grow" : "▶ go on"}
              </button>
              {now < 1 && !playing && (
                <button type="button" onClick={copyDay} title="A link that opens the map on this day" className={QUIET}>
                  {copied ? "copied ✓" : "link to this day"}
                </button>
              )}
              <span className="tabular-nums text-soft">{now >= 1 ? "now" : longDate(dayShown)}</span>
            </p>
            <div className="mt-1.5 flex h-9 items-end" aria-hidden="true">
              {strip.map((c, i) => (
                <span key={i} className="flex flex-1 flex-col-reverse items-center gap-[3px]">
                  {Array.from({ length: c.count ? Math.max(1, Math.round((c.count / tallest) * 6)) : 1 }, (_, k) => (
                    <span key={k} className="h-[3px] w-[3px] rounded-full" style={{ background: c.count && c.t <= now ? "var(--color-paper)" : "var(--color-rule-strong)" }} />
                  ))}
                </span>
              ))}
            </div>
            <input
              type="range"
              min={0}
              max={1000}
              value={Math.round(now * 1000)}
              onChange={(e) => {
                setPlaying(false);
                setNow(Number(e.target.value) / 1000);
              }}
              aria-label="Show the map as it was on a day"
              className="mt-1 block w-full accent-accent"
            />
          </div>
        )}
      </section>
      {readingPaper && <MapReader paper={readingPaper} onClose={() => setReading(null)} />}
      </main>
    </>
  );
}

// /locus is the garden (everyone's work); /locus?view=mine is my locus. (Read from the address, so links between
// them, and Back, just work.) Addresses from before there were two tabs go to the one that took their place:
// ?view=yours to my locus, ?view=plant and ?view=river to the garden (next.config.ts sends them on before the page
// is made; this catches one that got here anyway).
export default function LocusPage({ snapshot }: { snapshot: LocusData | null }) {
  const view = useSearchParams().get("view");
  const router = useRouter();
  const tab: LocusTab = view === "mine" || view === "yours" ? "mine" : "garden";
  useEffect(() => {
    if (view !== "yours" && view !== "plant" && view !== "river") return;
    const rest = new URLSearchParams(window.location.search);
    if (view === "yours") rest.set("view", "mine");
    else rest.delete("view");
    router.replace(`/locus${rest.size ? `?${rest}` : ""}`);
  }, [view, router]);
  return <LocusView key={tab} tab={tab} snapshot={snapshot} />;
}
