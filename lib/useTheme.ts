"use client";

import { useSyncExternalStore } from "react";

// "solarized" (the default: gold on Solarized blue) or "black" (night: the original black look).
export type Theme = "solarized" | "black";

function subscribe(onChange: () => void) {
  const watcher = new MutationObserver(onChange);
  watcher.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => watcher.disconnect();
}
const read = (): Theme => (document.documentElement.dataset.theme === "black" ? "black" : "solarized");

// Live: updates the moment the toggle flips data-theme on <html>.
export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, read, () => "solarized");
}

// Switch, and remember it for next time (the layout's script applies it before the page paints).
export function setTheme(next: Theme) {
  if (next === "black") document.documentElement.dataset.theme = "black";
  else delete document.documentElement.dataset.theme;
  try {
    localStorage.setItem("locus-theme", next);
  } catch {}
}
