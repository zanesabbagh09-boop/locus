"use client";

import { setTheme, THEME_NAME, useTheme } from "@/lib/useTheme";

// Switches the site between night (black) and day (white), and remembers the choice. Until it's pressed, the
// visitor's system setting decides. The icon is where it takes you: the sun to day, the moon to night.
export default function ThemeToggle() {
  const theme = useTheme();
  const next = theme === "white" ? "black" : "white";
  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      title={`${THEME_NAME[theme]} → ${THEME_NAME[next]}`}
      aria-label={`theme: ${THEME_NAME[theme]}. switch to ${THEME_NAME[next]}`}
      className="flex h-10 w-10 items-center justify-center border border-rule text-accent transition-colors hover:border-accent"
    >
      {next === "white" ? (
        // Sun: to day
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      ) : (
        // Moon: to night
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        </svg>
      )}
    </button>
  );
}
