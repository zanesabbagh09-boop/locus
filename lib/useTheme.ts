"use client";

import { useEffect, useState } from "react";

// Live "day" | "night": updates the moment the toggle flips data-theme on <html>.
export function useTheme(): "day" | "night" {
  const [theme, setTheme] = useState<"day" | "night">("night");

  useEffect(() => {
    const html = document.documentElement;
    const read = () => setTheme(html.dataset.theme === "day" ? "day" : "night");
    read();
    const watcher = new MutationObserver(read);
    watcher.observe(html, { attributes: true, attributeFilter: ["data-theme"] });
    return () => watcher.disconnect();
  }, []);

  return theme;
}