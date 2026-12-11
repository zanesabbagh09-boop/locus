"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import LocusMark from "@/components/LocusMark";
import MathText from "@/components/MathText";
import LocusMap, { type LocusPose } from "@/components/LocusMap";
import { colorize, KINDS } from "@/lib/locus/build";
import { BED, buildGarden, GARDEN, type Plot } from "@/lib/locus/garden";
import { loadLocus, type LocusData } from "@/lib/locus/data";
import LoadError from "@/components/LoadError";
import { useFieldColors } from "@/lib/fieldColors";

// The garden: everyone who has made something here, each with a plant of their own, planted in rows in a
// raised bed (lib/locus/garden.ts: so many to a row, and a new row whenever one fills). The same view as the map of everything draws it. Pick a plant (or a name in the
// list) and the view flies to it and the others dim; pick a point of light on it and it says what it is.

const clock = () => Date.now();
const PANEL = "border border-rule bg-ink/80 backdrop-blur-sm";
const QUIET = "text-soft underline-offset-4 hover:text-paper hover:underline";
const GOLD = "text-accent underline-offset-4 hover:underline";

export default function GardenPage() {
  const [loaded, setLoaded] = useState<{ data: LocusData; at: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [chosen, setChosen] = useState<number | null>(null); // a plant, by its place in garden.plots
  const [picked, setPicked] = useState<number | null>(null); // a thing on it
  const [query, setQuery] = useState("");
  const [view, setView] = useState(0); // counts up each time the view is sent somewhere
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    loadLocus(attempt > 0).then(
      (data) => !cancelled && setLoaded({ data, at: clock() }),
      () => !cancelled && setFailed(true),
    );
    return () => {
      cancelled = true;
    };
  }, [attempt]);
  const retry = () => {
    setFailed(false);
    setAttempt((n) => n + 1);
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

  const plot: Plot | null = garden && chosen !== null ? garden.plots[chosen] : null;
  const thing = model && picked !== null ? model.entities[picked] : null;
  const asked = query.trim().toLowerCase();
  const listed = garden ? garden.plots.map((p, k) => ({ p, k })).filter(({ p }) => !asked || p.name.toLowerCase().includes(asked)) : [];

  return (
    <main className="bg-ink text-paper">
      <SiteHeader active="garden" />
      <section aria-label="The garden" className="relative h-[calc(100dvh-4.1rem)] min-h-[520px] overflow-hidden lg:h-[100dvh]">
        {model && <LocusMap model={model} layout="plant" colors={colors} state={state} now={1} turning speed={0.45} labels selected={picked} focus={null} onPick={pick} pose={pose} />}
        {!model && (
          <div className="absolute inset-0 flex items-center justify-center gap-3">
            {failed ? (
              <LoadError what="the garden" onRetry={retry} className="pointer-events-auto mx-6 max-w-md" />
            ) : loaded && !garden ? (
              <p className="font-mono text-[13px] text-soft">% nothing has been planted yet.</p>
            ) : (
              <>
                <LocusMark size={22} className="animate-[spin_5s_linear_infinite] text-accent" />
                <p role="status" className="font-mono text-[12px] text-muted">% walking the rows…</p>
              </>
            )}
          </div>
        )}

        {/* what this is */}
        <div className="pointer-events-none absolute left-4 top-4 max-w-[min(310px,calc(100%-2rem))] sm:left-6 sm:top-5">
          <p className="font-mono text-[12px] text-soft">{"\\garden"}</p>
          <h1 className="mt-1 text-[24px] leading-[1.05] text-accent sm:text-[30px]">The garden.</h1>
          <p className="mt-2 font-mono text-[11px] leading-5 text-muted">
            % everyone who has made something here, each with a plant of their own. {GARDEN.perRow} to a row; a new row is dug whenever one fills.
            {garden && garden.left > 0 && <> the {garden.plots.length} busiest are shown; {garden.left} more are still seedlings.</>}
          </p>
          <p className="pointer-events-auto mt-2 font-mono text-[12px]">
            <Link href="/locus" className={QUIET}>
              ← all of it as one plant
            </Link>
          </p>
        </div>

        {/* the gardeners */}
        {garden && (
          <aside aria-label="The gardeners" className={`${PANEL} absolute bottom-4 left-4 flex max-h-[min(30%,360px)] sm:max-h-[min(46%,360px)] w-[min(250px,calc(100%-2rem))] flex-col p-3 sm:left-6 sm:bottom-5`}>
            <p className="font-mono text-[12px] text-muted">
              {garden.plots.length} {garden.plots.length === 1 ? "gardener" : "gardeners"} · {garden.rows} {garden.rows === 1 ? "row" : "rows"}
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
          <aside aria-label="The chosen plant" className={`${PANEL} locus-fade-fast absolute right-4 top-4 w-[min(300px,calc(100%-2rem))] p-4 sm:right-6 sm:top-5`}>
            <div className="flex items-start justify-between gap-3">
              <p className="font-mono text-[11px] text-muted">{"\\plant"}</p>
              <button type="button" onClick={() => choose(null)} aria-label="Back to the whole garden" title="Back to the whole garden (Esc)" className="-mt-1 px-1 font-mono text-[14px] text-muted hover:text-paper">
                ✕
              </button>
            </div>
            <p className="mt-1 text-[22px] leading-tight text-paper">{plot.name}</p>
            <p className="mt-1 font-mono text-[12px] text-soft">
              row {plot.row + 1} · {plot.papers} {plot.papers === 1 ? "paper" : "papers"} · {plot.things} {plot.things === 1 ? "thing" : "things"} made
            </p>
            <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[12.5px]">
              <Link href={`/u/${plot.id}`} className={GOLD}>
                their page →
              </Link>
              <Link href={`/locus?who=${plot.id}`} className={QUIET}>
                find them on \locus →
              </Link>
            </p>
            {thing && (
              <div className="mt-4 border-t border-rule pt-3">
                <p className="font-mono text-[11px] text-muted">
                  {KINDS.find((x) => x.key === thing.kind)?.label ?? thing.kind}
                  {thing.field ? ` · ${thing.field.toLowerCase()}` : ""}
                </p>
                <p className="mt-1 line-clamp-3 text-[16px] leading-snug">
                  <MathText inline text={thing.title} />
                </p>
                {thing.href && (
                  <Link href={thing.href} className={`mt-2 inline-block font-mono text-[12.5px] ${GOLD}`}>
                    open it →
                  </Link>
                )}
              </div>
            )}
            {!thing && <p className="mt-3 font-mono text-[11px] text-muted">% press any point of light on it to see what it is.</p>}
          </aside>
        )}
        {garden && !plot && <p className="pointer-events-none absolute bottom-4 right-4 hidden font-mono sm:block text-[11px] text-muted sm:bottom-5 sm:right-6">% drag to turn · scroll to zoom · press a plant</p>}
      </section>
    </main>
  );
}
