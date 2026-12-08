"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import LogoMark from "@/components/LogoMark";
import MathText from "@/components/MathText";
import CrestMark from "@/components/Crest";
import LocusMap, { type LocusHandle } from "@/components/LocusMap";
import { createClient } from "@/lib/supabase/client";
import { FIELDS, fieldHex } from "@/lib/fields";
import { crestOf } from "@/lib/profile/crest";
import { loadLocus, type LocusData } from "@/lib/locus/data";
import { buildLocus, colorize, COLOR_BY, FORM, KINDS, LAYOUTS, THREAD, type ColorBy, type Kind, type Layout } from "@/lib/locus/build";

// \locus: the locus of everything. One map with every public thing on the site in it, as points of light.
// By default it's a single plant (lib/locus/build.ts says what each part is); the panel rearranges the same
// points by field, by time or by person, recolors them, hides kinds of thing, and the strip along the bottom
// plays the whole history back. Press any point to see what it is and what it's joined to.

const clock = () => Date.now();
const PANEL = "border border-[#33444a] bg-black/80 backdrop-blur-sm";
const HEAD = "font-mono text-[10.5px] uppercase tracking-[0.2em] text-[#586e75]";
const chip = (on: boolean) => `border px-2 py-0.5 font-mono text-[11.5px] transition-colors ${on ? "border-[#ffc53d] text-[#ffc53d]" : "border-[#33444a] text-[#93a1a1] hover:text-[#eee8d5]"}`;
const longDate = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }).toLowerCase();

export default function LocusPage() {
  const [loaded, setLoaded] = useState<{ data: LocusData; at: number; detail: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [me, setMe] = useState<string | null>(null);
  const [layout, setLayout] = useState<Layout>("plant");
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
  const map = useRef<LocusHandle>(null);

  useEffect(() => {
    let cancelled = false;
    createClient()
      .auth.getSession()
      .then(({ data }) => !cancelled && setMe(data.session?.user.id ?? null))
      .catch(() => {});
    loadLocus()
      .then((data) => !cancelled && setLoaded({ data, at: clock(), detail: window.innerWidth < 720 ? 0.55 : 1 })) // a phone draws the plant's own shape with fewer points
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, []);
  const model = useMemo(() => (loaded ? buildLocus(loaded.data, loaded.at, loaded.detail) : null), [loaded]);
  const colors = useMemo(() => (model ? colorize(model, colorBy) : new Float32Array(0)), [model, colorBy]);

  const pick = (i: number | null, fly = false) => {
    setSelected(i);
    if (i !== null && fly) setFocus((f) => ({ i, n: (f?.n ?? 0) + 1 }));
  };
  // A link here can name a thing (/locus?at=paper:<id>) or a person (/locus?who=<id>): open on it.
  useEffect(() => {
    if (!model) return;
    const asked = new URLSearchParams(window.location.search);
    const id = asked.get("at") ?? (asked.get("who") ? `person:${asked.get("who")}` : null);
    const found = id ? model.entities.find((e) => e.id === id) : undefined;
    if (!found) return;
    const frame = requestAnimationFrame(() => {
      setSelected(found.i);
      setFocus({ i: found.i, n: 1 });
    });
    return () => cancelAnimationFrame(frame);
  }, [model]);

  // What the search finds.
  const q = query.trim().toLowerCase();
  const found = useMemo(() => (model && q.length >= 2 ? model.entities.filter((e) => `${e.title} ${e.sub} ${e.authorName}`.toLowerCase().includes(q)) : []), [model, q]);

  // How lit each point is: off if its kind is switched off, dimmed if something else is being looked at.
  const state = useMemo(() => {
    if (!model) return new Float32Array(0);
    const out = new Float32Array(model.count);
    const kinds = KINDS.map((k) => !hidden.has(k.key));
    let lit: Set<number> | null = null;
    if (selected !== null && model.entities[selected]) lit = new Set([selected, ...model.entities[selected].links]);
    else if (q.length >= 2) lit = new Set(found.map((e) => e.i));
    else if (mine && me) lit = new Set(model.entities.filter((e) => e.authorId === me).map((e) => e.i));
    for (let i = 0; i < model.count; i++) {
      const kind = model.kindOf[i];
      const a = model.entities[model.owner[i]];
      const b = model.entities[model.owner2[i]];
      let on = kind === FORM ? !hidden.has("form") : kind === THREAD ? !hidden.has("thread") && !!a && !!b && kinds[KINDS.findIndex((k) => k.key === a.kind)] && kinds[KINDS.findIndex((k) => k.key === b.kind)] : kinds[kind];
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
  }, [model, hidden, isolate, selected, q, found, mine, me]);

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

  const toggle = (key: string) =>
    setHidden((before) => {
      const next = new Set(before);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const picked = model && selected !== null ? model.entities[selected] : null;
  const open = panel ?? (typeof window !== "undefined" && window.innerWidth >= 1024);
  const tallest = model ? Math.max(1, ...model.months.map((m) => m.count)) : 1;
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

  return (
    <main className="bg-black text-[#eee8d5]">
      <SiteHeader active="locus" />
      <section aria-label="The locus of everything" className="relative h-[calc(100dvh-4.1rem)] min-h-[520px] overflow-hidden lg:h-[100dvh]">
        {model && <LocusMap ref={map} model={model} layout={layout} colors={colors} state={state} now={now} turning={turning} speed={speed} labels={words} selected={selected} focus={focus} onPick={(i) => pick(i)} />}
        {!model && (
          <div className="absolute inset-0 flex items-center justify-center gap-3">
            {failed ? (
              <p className="font-mono text-[13px] text-[#93a1a1]">the map couldn&apos;t be drawn. try again in a moment.</p>
            ) : (
              <>
                <LogoMark size={22} className="animate-[spin_5s_linear_infinite] text-[#ffc53d]" />
                <p className="font-mono text-[12px] text-[#586e75]">% gathering everything…</p>
              </>
            )}
          </div>
        )}

        {/* what this is, and the search */}
        <div className="pointer-events-none absolute left-4 top-4 max-w-[min(300px,calc(100%-2rem))] sm:left-6 sm:top-5">
          <p className="font-mono text-[12px] text-[#93a1a1]">{"\\locus"}</p>
          <h1 className="mt-1 text-[24px] leading-[1.05] text-[#ffc53d] sm:text-[30px]">The locus of everything.</h1>
          <p className="mt-2 hidden font-mono text-[11px] leading-5 text-[#586e75] xl:block">
            % <i>locus</i>, n. the set of all points that satisfy a condition.
            <br />% here: every point of light is something someone made on this site.
          </p>
          {model && (
            <div className="pointer-events-auto mt-3 w-full max-w-[330px]">
              <input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelected(null);
                }}
                placeholder={`find one of ${things.toLocaleString()} things…`}
                aria-label="Find something on the map"
                className="w-full border border-[#33444a] bg-black/80 px-3 py-1.5 font-mono text-[12.5px] text-[#eee8d5] outline-none transition-colors placeholder:text-[#586e75] focus:border-[#ffc53d]"
              />
              {q.length >= 2 && (
                <ul className={`${PANEL} mt-1 max-h-[38vh] overflow-y-auto border-t-0`}>
                  {found.slice(0, 40).map((e) => (
                    <li key={e.id}>
                      <button type="button" onClick={() => pick(e.i, true)} className="block w-full truncate px-3 py-1.5 text-left font-mono text-[12px] text-[#93a1a1] transition-colors hover:bg-[#073642] hover:text-[#eee8d5]">
                        <span style={{ color: KINDS.find((k) => k.key === e.kind)?.color }}>{e.kind}</span> · {e.title.replace(/\$+/g, "").slice(0, 80)}
                      </button>
                    </li>
                  ))}
                  {found.length === 0 && <li className="px-3 py-2 font-mono text-[12px] text-[#586e75]">% nothing here matches that.</li>}
                </ul>
              )}
            </div>
          )}
          {model && things === 0 && <p className="mt-3 font-mono text-[12px] text-[#93a1a1]">% nothing has been made here yet. this is the form it will fill.</p>}
        </div>

        {/* the panel: arrangement, colors, what's shown, motion */}
        {model && (
          <div className="absolute right-3 top-3 sm:right-5 sm:top-5">
            {!open ? (
              <button type="button" onClick={() => setPanel(true)} className={`${PANEL} px-3 py-1.5 font-mono text-[12px] text-[#93a1a1] hover:text-[#ffc53d]`}>
                view ›
              </button>
            ) : (
              <div className={`${PANEL} max-h-[calc(100dvh-13rem)] w-[236px] overflow-y-auto px-3.5 py-3`}>
                <p className="flex items-center justify-between">
                  <span className={HEAD}>view</span>
                  <button type="button" onClick={() => setPanel(false)} aria-label="Put the panel away" className="px-1 font-mono text-[13px] text-[#586e75] hover:text-[#eee8d5]">
                    ✕
                  </button>
                </p>
                <p className={`mt-3 ${HEAD}`}>form</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {LAYOUTS.map((l) => (
                    <button key={l.key} type="button" title={l.what} aria-pressed={layout === l.key} onClick={() => setLayout(l.key)} className={chip(layout === l.key)}>
                      {l.label}
                    </button>
                  ))}
                </div>
                <p className={`mt-3.5 ${HEAD}`}>color by</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {COLOR_BY.map((c) => (
                    <button key={c.key} type="button" aria-pressed={colorBy === c.key} onClick={() => (setColorBy(c.key), setIsolate(null))} className={chip(colorBy === c.key)}>
                      {c.label}
                    </button>
                  ))}
                </div>
                <p className={`mt-3.5 ${HEAD}`}>show</p>
                <ul className="mt-1.5 flex flex-col gap-0.5">
                  {[...KINDS.map((k) => ({ key: k.key as string, label: k.label, part: k.part, color: k.color, count: model.counts[k.key as Kind] })), { key: "thread", label: "threads", part: "what joins them", color: "#93a1a1", count: null }, { key: "form", label: "the form", part: "the faint dust", color: "#586e75", count: null }].map((k) => (
                    <li key={k.key}>
                      <button type="button" role="switch" aria-checked={!hidden.has(k.key)} onClick={() => toggle(k.key)} title={`${k.label}: ${k.part}`} className={`flex w-full items-center gap-2 py-0.5 text-left font-mono text-[11.5px] transition-opacity ${hidden.has(k.key) ? "opacity-35" : ""}`}>
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: k.color }} />
                        <span className="text-[#eee8d5]">{k.label}</span>
                        <span className="min-w-0 flex-1 truncate text-[#586e75]">{k.part}</span>
                        {k.count !== null && <span className="tabular-nums text-[#93a1a1]">{k.count}</span>}
                      </button>
                    </li>
                  ))}
                </ul>
                <p className={`mt-3.5 ${HEAD}`}>motion</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <button type="button" aria-pressed={turning} onClick={() => setTurning(!turning)} className={chip(turning)}>
                    turning
                  </button>
                  <button type="button" aria-pressed={words} onClick={() => setWords(!words)} className={chip(words)}>
                    words
                  </button>
                  {me && (
                    <button type="button" aria-pressed={mine} onClick={() => (setMine(!mine), setSelected(null))} title="Light only what's yours" className={chip(mine)}>
                      mine
                    </button>
                  )}
                </div>
                <label className="mt-2 flex items-center gap-2 font-mono text-[11px] text-[#586e75]">
                  speed
                  <input type="range" min={0.2} max={4} step={0.1} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="min-w-0 flex-1 accent-[#ffc53d]" />
                </label>
                <button type="button" onClick={() => (map.current?.reset(), setSelected(null), setIsolate(null), setQuery(""))} className="mt-3 font-mono text-[11.5px] text-[#93a1a1] underline-offset-4 hover:text-[#ffc53d] hover:underline">
                  reset the view
                </button>
              </div>
            )}
          </div>
        )}

        {/* what's picked */}
        {picked && (
          <aside aria-label="What's picked" className={`${PANEL} absolute bottom-[5.6rem] left-3 right-3 max-h-[42vh] overflow-y-auto px-4 py-3.5 sm:bottom-auto sm:left-auto sm:right-5 sm:top-[calc(50%-9rem)] sm:w-[300px] ${open ? "lg:right-[272px]" : ""}`}>
            <p className="flex items-center justify-between gap-3 font-mono text-[11px]">
              <span style={{ color: KINDS.find((k) => k.key === picked.kind)?.color }}>
                {picked.kind}
                {picked.field && <span style={{ color: fieldHex(picked.field) }}> · {picked.field.toLowerCase()}</span>}
              </span>
              <button type="button" onClick={() => setSelected(null)} aria-label="Let go of it" className="px-1 text-[13px] text-[#586e75] hover:text-[#eee8d5]">
                ✕
              </button>
            </p>
            <div className="mt-2 flex items-start gap-2.5">
              {picked.kind === "person" && picked.authorId && <CrestMark seed={picked.authorId} size={34} />}
              <p className="line-clamp-5 min-w-0 text-[17.5px] leading-snug text-[#fdf6e3] [overflow-wrap:anywhere]">
                <MathText inline text={picked.title} />
              </p>
            </div>
            <p className="mt-1.5 font-mono text-[11.5px] text-[#93a1a1]">
              {picked.sub} · {longDate(picked.date)}
            </p>
            <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[12px]">
              {picked.href && (
                <Link href={picked.href} className="text-[#ffc53d] underline-offset-4 hover:underline">
                  open it →
                </Link>
              )}
              <button type="button" onClick={() => setFocus((f) => ({ i: picked.i, n: (f?.n ?? 0) + 1 }))} className="text-[#93a1a1] underline-offset-4 hover:text-[#eee8d5] hover:underline">
                go to it
              </button>
            </p>
            {picked.links.length > 0 && (
              <>
                <p className={`mt-3.5 ${HEAD}`}>joined to {picked.links.length}</p>
                <ul className="mt-1 flex flex-col">
                  {picked.links.slice(0, 12).map((i) => {
                    const e = model?.entities[i];
                    return e ? (
                      <li key={e.id}>
                        <button type="button" onClick={() => pick(e.i, true)} className="block w-full truncate py-0.5 text-left font-mono text-[11.5px] text-[#93a1a1] transition-colors hover:text-[#eee8d5]">
                          <span style={{ color: KINDS.find((k) => k.key === e.kind)?.color }}>{e.kind}</span> · {e.title.replace(/\$+/g, "").slice(0, 60)}
                        </button>
                      </li>
                    ) : null;
                  })}
                </ul>
              </>
            )}
          </aside>
        )}

        {/* the legend: what the colors are (press one to see just that) */}
        {model && (
          <div className="absolute bottom-3 left-3 hidden max-w-[46%] sm:left-5 sm:block">
            <p className={HEAD}>{colorBy === "field" ? "fields · papers" : colorBy === "kind" ? "kinds" : colorBy === "person" ? "people" : "age"}</p>
            {colorBy === "age" ? (
              <p className="mt-1.5 flex items-center gap-2 font-mono text-[11px] text-[#93a1a1]">
                {longDate(model.span[0])}
                <span className="h-1.5 w-28" style={{ background: "linear-gradient(90deg, #268bd2, #d33682, #ffc53d)" }} />
                now
              </p>
            ) : (
              <ul className="mt-1 grid grid-cols-2 gap-x-5 font-mono text-[11.5px]">
                {(colorBy === "field"
                  ? FIELDS.map((f) => ({ key: f as string, label: f.toLowerCase(), color: fieldHex(f), count: fieldCounts[f], on: isolate === f, press: () => setIsolate(isolate === f ? null : f) }))
                  : colorBy === "kind"
                    ? KINDS.map((k) => ({ key: k.key as string, label: k.label, color: k.color, count: model.counts[k.key], on: false, press: () => toggle(k.key) }))
                    : topPeople.map((e) => ({ key: e.id, label: e.title, color: crestOf(e.authorId ?? "").outer, count: e.links.length, on: selected === e.i, press: () => pick(e.i, true) }))
                ).map((row) => (
                  <li key={row.key}>
                    <button type="button" onClick={row.press} className={`flex w-full items-center gap-2 py-px text-left transition-opacity ${isolate && !row.on && colorBy === "field" ? "opacity-40" : ""} ${hidden.has(row.key) ? "opacity-35" : ""}`}>
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: row.color }} />
                      <span className="min-w-0 flex-1 truncate text-[#93a1a1]">{row.label}</span>
                      <span className="tabular-nums text-[#586e75]">{row.count}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* time: every month as a bar; play it back, or drag to any day */}
        {model && (
          <div className="absolute bottom-3 right-3 w-[min(330px,calc(100%-1.5rem))] sm:right-5">
            <p className="flex items-baseline justify-between font-mono text-[11px] text-[#586e75]">
              <button type="button" onClick={() => (now >= 1 ? (setNow(0), setPlaying(true)) : setPlaying(!playing))} className="text-[#ffc53d] underline-offset-4 hover:underline">
                {playing ? "❚❚ pause" : now >= 1 ? "▶ \\grow: watch it grow" : "▶ go on"}
              </button>
              <span className="tabular-nums text-[#93a1a1]">{now >= 1 ? "now" : longDate(model.span[0] + (model.span[1] - model.span[0]) * now)}</span>
            </p>
            <div className="relative mt-1.5 flex h-9 items-end gap-px" aria-hidden="true">
              {model.months.map((m, i) => (
                <span key={i} title={`${m.label}: ${m.count}`} className="min-w-[2px] flex-1" style={{ height: `${Math.max(6, (m.count / tallest) * 100)}%`, background: m.t <= now ? "#ffc53d" : "#33444a", opacity: m.count ? 0.9 : 0.35 }} />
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
              className="mt-1 block w-full accent-[#ffc53d]"
            />
          </div>
        )}
      </section>
    </main>
  );
}
