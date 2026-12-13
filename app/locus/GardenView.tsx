"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import MathText from "@/components/MathText";
import LocusMap, { type LocusPose } from "@/components/LocusMap";
import { colorize, KINDS } from "@/lib/locus/build";
import { BED, buildGarden, GARDEN, type Plot } from "@/lib/locus/garden";
import type { LocusData } from "@/lib/locus/data";
import type { LocusSample } from "@/lib/locus/demo";
import { useRouter } from "next/navigation";
import LoadError from "@/components/LoadError";
import { useFieldColors } from "@/lib/fieldColors";
import Waiting from "@/components/Waiting";

// The rows of plants that "the garden" used to be: nothing shows it now. \locus has two tabs since the forms came
// (app/locus/LocusPage.tsx): "the garden" there is everyone's work in any of twelve forms, and this was left in
// place, unused, rather than deleted.
// Everyone who has made something here, each with a plant of their own, planted in rows in a
// raised bed (lib/locus/garden.ts: so many to a row, and a new row whenever one fills). The same view as the map of everything draws it. Pick a plant (or a name in the
// list) and the view flies to it and the others dim; pick a point of light on it and it says what it is.
// With `sample` (the about page, components/about/Grow.tsx) it draws a made-up locus instead, inside its box: no header,
// no list of gardeners, no links (the people aren't real), and only what had been made by `sample.until`.

const clock = () => Date.now();
const PANEL = "border border-rule bg-ink";
const QUIET = "text-soft underline-offset-4 hover:text-paper hover:underline";
const GOLD = "text-accent underline-offset-4 hover:underline";

export default function GardenView({ snapshot = null, sample }: { snapshot?: LocusData | null; sample?: LocusSample }) {
  const router = useRouter();
  const [loaded, setLoaded] = useState<{ data: LocusData; at: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [chosen, setChosen] = useState<number | null>(null); // a plant, by its place in garden.plots
  const [picked, setPicked] = useState<number | null>(null); // a thing on it
  const [query, setQuery] = useState("");
  const [view, setView] = useState(0); // counts up each time the view is sent somewhere
  // The site as the server keeps it (lib/locus/server.ts), sent with the page. (Or the about page's sample.)
  const [sampleData, sampleAt] = [sample?.data, sample?.at];
  useEffect(() => {
    const frame = requestAnimationFrame(() => (sampleData && sampleAt !== undefined ? setLoaded({ data: sampleData, at: sampleAt }) : snapshot ? setLoaded({ data: snapshot, at: clock() }) : setFailed(true)));
    return () => cancelAnimationFrame(frame);
  }, [snapshot, sampleData, sampleAt]);
  const retry = () => {
    setFailed(false);
    router.refresh();
  };
  const hues = useFieldColors(); // someone's own field colors: the garden is planted again in them
  const garden = useMemo(() => (loaded ? buildGarden(loaded.data, loaded.at) : null), [loaded, hues]); // eslint-disable-line react-hooks/exhaustive-deps
  const model = garden?.model ?? null;
  const colors = useMemo(() => (model ? colorize(model, "field") : new Float32Array(0)), [model]);
  // the chosen plant at full strength, the rest dimmed
  const state = useMemo(() => {
    if (!garden) return new Float32Array(0);
    const out = new Float32Array(garden.model.count).fill(1);
    if (chosen !== null) for (let i = 0; i < out.length; i++) if (garden.plotOf[i] !== chosen) out[i] = garden.plotOf[i] === BED ? 0.14 : 0.2; // (the bed and the other plants step back)
    return out;
  }, [garden, chosen]);
  // where the view is: the whole garden from a little above, or one plant
  const pose = useMemo<LocusPose | null>(() => {
    if (!garden) return null;
    const plot = chosen !== null ? garden.plots[chosen] : null;
    // (a plant's middle is half way up its stem: its roots hang as far below the ground as its flower stands above)
    const middle = garden.plots.reduce((sum, p) => sum + (p.at[1] + p.top[1]) / 2, 0) / garden.plots.length;
    if (!plot) return { n: view + 1, target: [0, middle + 0.5, 0], dist: Math.min(22, 7.5 + garden.radius * 1.6), pitch: 0.5 };
    return { n: view + 1, target: [plot.at[0], plot.top[1] - 0.3 * (plot.top[1] - plot.at[1]), plot.at[2]], dist: Math.max(2.4, 6.4 * plot.size), pitch: 0.3 }; // (from a little above, so the near board isn't in the way)
  }, [garden, chosen, view]);

  const choose = (k: number | null) => {
    setChosen(k);
    setPicked(null);
    setView((n) => n + 1);
  };
  // A point of light was pressed: its plant is chosen, and (unless it's the gardener's own lantern) it's named.
  const pick = (i: number | null) => {
    if (!garden || i === null) return setPicked(null);
    const k = garden.plots.findIndex((p) => i >= p.first && i < p.last);
    if (k < 0) return;
    if (k !== chosen) {
      setChosen(k);
      setView((n) => n + 1);
    }
    setPicked(garden.model.entities[i]?.kind === "person" ? null : i);
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || (e.target as HTMLElement | null)?.closest("input, textarea")) return;
      setChosen(null);
      setPicked(null);
      setView((n) => n + 1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  const Frame = sample ? "div" : "main"; // (on the about page it's a box in that page's main)
  const plot: Plot | null = garden && chosen !== null ? garden.plots[chosen] : null;
  const thing = model && picked !== null ? model.entities[picked] : null;
  const asked = query.trim().toLowerCase();
  // how far through its history the sample is (0…1 of the garden's own span); the real garden is always now
  const now = sample && garden ? Math.min(1, Math.max(0, (sample.until - garden.model.span[0]) / Math.max(1, garden.model.span[1] - garden.model.span[0]))) : 1;
  const listed = garden ? garden.plots.map((p, k) => ({ p, k })).filter(({ p }) => !asked || p.name.toLowerCase().includes(asked)) : [];

  return (
    <Frame className="bg-ink text-paper">
      {!sample && <SiteHeader active="locus" />}
      <section aria-label="The garden" className={sample ? "absolute inset-0 overflow-hidden" : "relative h-[calc(100dvh-4.1rem)] min-h-[520px] overflow-hidden lg:h-[100dvh]"}>
        {model && <LocusMap model={model} layout="plant" colors={colors} state={state} now={now} turning speed={0.45} labels={now >= 1} selected={picked} focus={null} onPick={pick} pose={pose} mode={sample ? "embed" : "full"} />}
        {!model && (
          <div className="absolute inset-0 flex items-center justify-center gap-3">
            {failed ? (
              <LoadError what="the garden" onRetry={retry} className="pointer-events-auto mx-6 max-w-md" />
            ) : loaded && !garden ? (
              <p className="font-mono text-[13px] text-soft">% nothing has been planted yet.</p>
            ) : (
              <Waiting>% walking the rows…</Waiting>
            )}
          </div>
        )}

        {/* what this is */}
        {!sample && <div className="pointer-events-none absolute left-4 top-4 max-w-[min(310px,calc(100%-2rem))] sm:left-6 sm:top-5">
          <h1 className="text-[24px] leading-[1.05] text-accent sm:text-[30px]">The garden.</h1>
          <p className="mt-2 font-mono text-[11px] leading-5 text-muted">
            % everyone who has made something here, each with a plant of their own. {GARDEN.perRow} to a row; a new row is dug whenever one fills.
            {garden && garden.left > 0 && <> the {garden.plots.length} busiest are shown; {garden.left} more are still seedlings.</>}
          </p>
        </div>}

        {/* the gardeners */}
        {garden && !sample && (
          <aside aria-label="The gardeners" className={`${PANEL} absolute bottom-4 left-4 flex max-h-[min(30%,360px)] sm:max-h-[min(46%,360px)] w-[min(250px,calc(100%-2rem))] flex-col p-3 sm:left-6 sm:bottom-5`}>
            <p className="font-mono text-[12px] text-muted">
              {garden.plots.length} {garden.plots.length === 1 ? "gardener" : "gardeners"}, {garden.rows} {garden.rows === 1 ? "row" : "rows"}
            </p>
            {garden.plots.length > 6 && (
              <input value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Find a gardener" placeholder="find someone…" className="mt-2 w-full border border-rule bg-ink/80 px-2 py-1 font-mono text-[12px] text-paper outline-none placeholder:text-muted focus:border-accent" />
            )}
            <ul className="mt-2 min-h-0 flex-1 overflow-y-auto">
              {listed.map(({ p, k }) => (
                <li key={p.id}>
                  <button type="button" onClick={() => choose(k === chosen ? null : k)} aria-pressed={k === chosen} className={`flex w-full items-baseline justify-between gap-3 py-[3px] text-left font-mono text-[12.5px] transition-colors ${k === chosen ? "text-accent" : "text-soft hover:text-paper"}`}>
                    <span className="min-w-0 truncate">{p.name}</span>
                    <span className="shrink-0 tabular-nums text-muted">{p.things}</span>
                  </button>
                </li>
              ))}
              {listed.length === 0 && <li className="py-1 font-mono text-[12px] text-muted">% nobody by that name.</li>}
            </ul>
          </aside>
        )}

        {/* the plant that's chosen, and the thing picked on it */}
        {plot && (
          <aside aria-label="The chosen plant" className={`${PANEL} locus-fade-fast ${sample ? "" : "locus-bell-below"} absolute right-4 top-4 w-[min(300px,calc(100%-2rem))] p-4 sm:right-6 sm:top-5`}>
            <div className="flex items-start justify-between gap-3">
              <p className="font-mono text-[11px] text-muted">{"\\plant"}</p>
              <button type="button" onClick={() => choose(null)} aria-label="Back to the whole garden" title="Back to the whole garden (Esc)" className="-mt-1 px-1 font-mono text-[14px] text-muted hover:text-paper">
                ✕
              </button>
            </div>
            <p className="mt-1 text-[22px] leading-tight text-paper">{plot.name}</p>
            <p className="mt-1 font-mono text-[12px] text-soft">
              row {plot.row + 1}
              {!sample && <>, {plot.papers} {plot.papers === 1 ? "paper" : "papers"}, {plot.things} {plot.things === 1 ? "thing" : "things"} made</>}
            </p>
            {!sample && <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[12.5px]">
              <Link href={`/u/${plot.id}`} className={GOLD}>
                their page
              </Link>
              <Link prefetch={false} href={`/locus?who=${plot.id}`} className={QUIET}>
                find them on \locus
              </Link>
            </p>}
            {thing && (
              <div className="mt-4 border-t border-rule pt-3">
                <p className="font-mono text-[11px] text-muted">
                  {KINDS.find((x) => x.key === thing.kind)?.label ?? thing.kind}
                  {thing.field ? `, ${thing.field.toLowerCase()}` : ""}
                </p>
                <p className="mt-1 line-clamp-3 text-[16px] leading-snug">
                  <MathText inline text={thing.title} />
                </p>
                {thing.href && !sample && (
                  <Link href={thing.href} className={`mt-2 inline-block font-mono text-[12.5px] ${GOLD}`}>
                    open it
                  </Link>
                )}
              </div>
            )}
            {!thing && <p className="mt-3 font-mono text-[11px] text-muted">% press any point of light on it to see what it is.</p>}
          </aside>
        )}
        {garden && !plot && !sample && <p className="pointer-events-none absolute bottom-4 right-4 hidden font-mono sm:block text-[11px] text-muted sm:bottom-5 sm:right-6">% drag to turn, scroll to zoom, press a plant</p>}
      </section>
    </Frame>
  );
}
