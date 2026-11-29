"use client";

import { useEffect, useState } from "react";

type Theme = "night" | "day";

// Flips the site between night (black) and day (white), and remembers the choice.
export default function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>("night");

  // Match the button to whatever theme the page loaded with.
  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === "day" ? "day" : "night");
  }, []);

  function toggle() {
    const next: Theme = theme === "day" ? "night" : "day";
    setTheme(next);
    if (next === "day") document.documentElement.dataset.theme = "day";
    else delete document.documentElement.dataset.theme;
    try {
      localStorage.setItem("locus-theme", next);
    } catch {}
  }

  const label = theme === "day" ? "night mode" : "day mode";

  return (
    <button
      type="button"
      onClick={toggle}
      title={label}
      aria-label={label}
      className="flex h-10 w-10 items-center justify-center border border-paper/20 text-accent transition-colors hover:border-accent"
    >
      {theme === "day" ? (
        // Moon: click to go back to night
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        </svg>
      ) : (
        // Sun: click to go to day
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      )}
    </button>
  );
}