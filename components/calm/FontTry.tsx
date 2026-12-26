"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Albert_Sans, Atkinson_Hyperlegible_Next, Figtree, Hanken_Grotesk, Instrument_Sans, Newsreader, Schibsted_Grotesk, Source_Sans_3 } from "next/font/google";

// Eight faces to try on the calmer pages, in development only (Fonts.tsx decides). A small box at the foot of the
// screen changes it; the choice is kept from page to page, and ?font=1 to 9 opens on one. Goes once one is picked.
const figtree = Figtree({ subsets: ["latin"], style: ["normal", "italic"], display: "swap", preload: false });
const hanken = Hanken_Grotesk({ subsets: ["latin"], style: ["normal", "italic"], display: "swap", preload: false });
const instrument = Instrument_Sans({ subsets: ["latin"], style: ["normal", "italic"], display: "swap", preload: false });
const albert = Albert_Sans({ subsets: ["latin"], style: ["normal", "italic"], display: "swap", preload: false });
const schibsted = Schibsted_Grotesk({ subsets: ["latin"], style: ["normal", "italic"], display: "swap", preload: false });
const source = Source_Sans_3({ subsets: ["latin"], style: ["normal", "italic"], display: "swap", preload: false });
const atkinson = Atkinson_Hyperlegible_Next({ subsets: ["latin"], style: ["normal", "italic"], display: "swap", preload: false });
const newsreader = Newsreader({ subsets: ["latin"], style: ["normal", "italic"], display: "swap", preload: false });

const FACES: { name: string; ui: string; head?: string }[] = [
  { name: "Fira Sans (now)", ui: "" },
  { name: "Figtree", ui: figtree.style.fontFamily },
  { name: "Hanken Grotesk", ui: hanken.style.fontFamily },
  { name: "Instrument Sans", ui: instrument.style.fontFamily },
  { name: "Albert Sans", ui: albert.style.fontFamily },
  { name: "Schibsted Grotesk", ui: schibsted.style.fontFamily },
  { name: "Source Sans", ui: source.style.fontFamily },
  { name: "Atkinson Hyperlegible", ui: atkinson.style.fontFamily },
  { name: "Newsreader titles, Source Sans text", ui: source.style.fontFamily, head: newsreader.style.fontFamily },
];
const KEPT = "locus-font-try";
const valid = (n: number) => (Number.isInteger(n) && n >= 1 && n <= FACES.length ? n - 1 : null);

// One choice for every page that's open. (A page left behind is kept, hidden: it must not bring its own back.)
let chosen: number | null = null;
const heard = new Set<() => void>();
const listen = (fn: () => void) => (heard.add(fn), () => void heard.delete(fn));
const current = () => (chosen ??= valid(Number(new URLSearchParams(window.location.search).get("font"))) ?? valid(Number(localStorage.getItem(KEPT))) ?? 0);

export default function FontTry() {
  const at = useSyncExternalStore(listen, current, () => 0);
  useEffect(() => {
    // (it stays on for the pages you go to from here, until a reload)
    const root = document.documentElement.style;
    const face = FACES[at];
    if (face.ui) root.setProperty("--font-ui", face.ui);
    else root.removeProperty("--font-ui");
    if (face.head) root.setProperty("--font-head", face.head);
    else root.removeProperty("--font-head");
  }, [at]);
  function pick(n: number) {
    chosen = n;
    heard.forEach((fn) => fn());
    localStorage.setItem(KEPT, String(n + 1));
    // The address follows, so it can be reloaded or sent. (Past the router: it isn't a move to another page.)
    const url = new URL(window.location.href);
    url.searchParams.set("font", String(n + 1));
    History.prototype.replaceState.call(window.history, window.history.state, "", url);
  }
  return (
    <div className="fixed bottom-4 left-4 max-sm:bottom-24 z-50 flex items-center border border-rule-strong bg-ink pl-3 font-mono text-[13px] text-paper">
      <select aria-label="Try a font" value={at} onChange={(e) => pick(Number(e.target.value))} className="h-11 max-w-[11rem] bg-ink">
        {FACES.map((f, i) => (
          <option key={f.name} value={i}>
            {i + 1}. {f.name}
          </option>
        ))}
      </select>
      <button type="button" onClick={() => pick((at + 1) % FACES.length)} className="h-11 border-l border-rule px-4 hover:underline">
        next
      </button>
    </div>
  );
}
