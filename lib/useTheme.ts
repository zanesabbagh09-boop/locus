"use client";

import { useSyncExternalStore } from "react";
import { dayInk, dayText } from "@/lib/locus/dayColor";

// Two themes: "black" (night) and "white" (day). The names are what data-theme on <html> and the saved choice say.
// With no choice saved, the visitor's system setting picks one (the layout's script, before the page paints).
export type Theme = "black" | "white";
export const THEME_NAME: Record<Theme, string> = { black: "night", white: "day" };
const CHOICE = "locus-theme-choice"; // told when a choice is made or forgotten

function subscribe(onChange: () => void) {
  const watcher = new MutationObserver(onChange);
  watcher.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => watcher.disconnect();
}
const read = (): Theme => (document.documentElement.dataset.theme === "white" ? "white" : "black");

// Live: updates the moment the theme changes on <html>.
export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, read, () => "black");
}

// Is the page white right now? (For drawing code outside React.)
export const isDay = () => typeof document !== "undefined" && document.documentElement.dataset.theme === "white";

// Switch, and remember it (from then on the system setting no longer decides).
export function setTheme(next: Theme) {
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem("locus-theme", next);
  } catch {}
  window.dispatchEvent(new Event(CHOICE));
}

// Forget the choice: the system setting decides again.
export function followSystem() {
  try {
    localStorage.removeItem("locus-theme");
  } catch {}
  document.documentElement.dataset.theme = matchMedia("(prefers-color-scheme: light)").matches ? "white" : "black";
  window.dispatchEvent(new Event(CHOICE));
}

// Whether the visitor has chosen (false: the system setting decides). Live; null until the page is in a browser.
export function useChosenTheme(): boolean | null {
  return useSyncExternalStore(
    (onChange) => {
      window.addEventListener(CHOICE, onChange);
      window.addEventListener("storage", onChange); // (chosen in another tab)
      return () => {
        window.removeEventListener(CHOICE, onChange);
        window.removeEventListener("storage", onChange);
      };
    },
    hasChosenTheme,
    () => null,
  );
}
function hasChosenTheme(): boolean {
  try {
    const saved = localStorage.getItem("locus-theme");
    return saved === "black" || saved === "white" || saved === "day";
  } catch {
    return false;
  }
}

// Colors chosen for night (gold, cream, a field's hue), as the current theme should show them: unchanged at night;
// by day deepened for white, as marks (ink: dots, borders, fills) or as words (text: at least 4.5:1). See dayColor.ts.
export function useTones() {
  const day = useTheme() === "white";
  return { day, ink: (c: string) => (day ? dayInk(c) : c), text: (c: string) => (day ? dayText(c) : c) };
}
