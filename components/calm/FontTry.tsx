"use client";

import { useEffect, useSyncExternalStore } from "react";
import localFont from "next/font/local";
import { Barlow, Barlow_Condensed, IBM_Plex_Mono, IBM_Plex_Sans, Instrument_Sans, Instrument_Serif, Jost, Nunito, Unbounded, Zilla_Slab } from "next/font/google";

// Eight faces to try on the calmer pages, each of a different kind, in development only (Fonts.tsx decides). A small
// box at the foot of the screen changes it; the choice is kept from page to page, and ?font=0 to 8 opens on one (0 is
// today's). Goes once one is picked.
// (Alte Haas Grotesk, by Yann Le Coroller: from its own download, not from mindcorpus. Its license is beside it.)
const haas = localFont({
  src: [
    { path: "./fonts/AlteHaasGroteskRegular.ttf", weight: "400 500", style: "normal" },
    { path: "./fonts/AlteHaasGroteskBold.ttf", weight: "600 700", style: "normal" },
  ],
  display: "swap",
  preload: false,
});
const jost = Jost({ subsets: ["latin"], style: ["normal", "italic"], display: "swap", preload: false });
const instrumentSerif = Instrument_Serif({ subsets: ["latin"], weight: "400", display: "swap", preload: false });
const instrumentSans = Instrument_Sans({ subsets: ["latin"], style: ["normal", "italic"], display: "swap", preload: false });
const plexMono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["500", "600"], display: "swap", preload: false });
const plexSans = IBM_Plex_Sans({ subsets: ["latin"], style: ["normal", "italic"], display: "swap", preload: false });
const condensed = Barlow_Condensed({ subsets: ["latin"], weight: ["600"], display: "swap", preload: false });
const barlow = Barlow({ subsets: ["latin"], weight: ["400", "500", "700"], style: ["normal", "italic"], display: "swap", preload: false });
const unbounded = Unbounded({ subsets: ["latin"], display: "swap", preload: false });
const nunito = Nunito({ subsets: ["latin"], style: ["normal", "italic"], display: "swap", preload: false });
const zilla = Zilla_Slab({ subsets: ["latin"], weight: ["400", "500", "700"], style: ["normal", "italic"], display: "swap", preload: false });

// head: the titles' own face. weight, track, size, line: how that face is set best when large.
type Face = { name: string; ui?: string; head?: string; weight?: string; track?: string; size?: string; line?: string };
const FACES: Face[] = [
  { name: "Fira Sans (today)" },
  { name: "Alte Haas (mindcorpus)", ui: haas.style.fontFamily, track: "-0.04em", size: "0.96" },
  { name: "Jost, geometric", ui: jost.style.fontFamily, weight: "500", track: "-0.025em", size: "1.04" },
  { name: "Instrument Serif, elegant", ui: instrumentSans.style.fontFamily, head: instrumentSerif.style.fontFamily, weight: "400", track: "-0.015em", size: "1.2", line: "1" },
  { name: "Plex Mono, typewriter", ui: plexSans.style.fontFamily, head: plexMono.style.fontFamily, weight: "500", track: "-0.05em", size: "0.84", line: "1.15" },
  { name: "Barlow Condensed, tall", ui: barlow.style.fontFamily, head: condensed.style.fontFamily, weight: "600", track: "-0.01em", size: "1.24", line: "0.98" },
  { name: "Unbounded, wide", ui: jost.style.fontFamily, head: unbounded.style.fontFamily, weight: "500", track: "-0.045em", size: "0.74", line: "1.18" },
  { name: "Nunito, soft", ui: nunito.style.fontFamily, weight: "800", track: "-0.025em" },
  { name: "Zilla Slab, slab", ui: zilla.style.fontFamily, track: "-0.02em", size: "1.06" },
];
const KEPT = "locus-font-try-2";
const valid = (n: string | null) => (n !== null && /^[0-8]$/.test(n) ? Number(n) : null);

// One choice for every page that's open. (A page left behind is kept, hidden: it must not bring its own back.)
let chosen: number | null = null;
const heard = new Set<() => void>();
const listen = (fn: () => void) => (heard.add(fn), () => void heard.delete(fn));
const current = () => (chosen ??= valid(new URLSearchParams(window.location.search).get("font")) ?? valid(localStorage.getItem(KEPT)) ?? 1);

export default function FontTry() {
  const at = useSyncExternalStore(listen, current, () => 1);
  useEffect(() => {
    // (it stays on for the pages you go to from here, until a reload)
    const root = document.documentElement.style;
    const face = FACES[at];
    const set = { "--font-ui": face.ui, "--font-head": face.head, "--head-weight": face.weight, "--head-track": face.track, "--head-size": face.size, "--head-line": face.line };
    for (const [name, value] of Object.entries(set)) if (value) root.setProperty(name, value); else root.removeProperty(name);
  }, [at]);
  function pick(n: number) {
    chosen = n;
    heard.forEach((fn) => fn());
    localStorage.setItem(KEPT, String(n));
    // The address follows, so it can be reloaded or sent. (Past the router: it isn't a move to another page.)
    const url = new URL(window.location.href);
    url.searchParams.set("font", String(n));
    History.prototype.replaceState.call(window.history, window.history.state, "", url);
  }
  return (
    <div className="fixed bottom-4 left-4 max-sm:bottom-24 z-50 flex items-center border border-rule-strong bg-ink pl-3 font-mono text-[13px] text-paper">
      <select aria-label="Try a font" value={at} onChange={(e) => pick(Number(e.target.value))} className="h-11 max-w-[15rem] bg-ink">
        {FACES.map((f, i) => (
          <option key={f.name} value={i}>
            {i}. {f.name}
          </option>
        ))}
      </select>
      <button type="button" onClick={() => pick((at + 1) % FACES.length)} className="h-11 border-l border-rule px-4 hover:underline">
        next
      </button>
    </div>
  );
}
