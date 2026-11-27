import type { ReactNode } from "react";

// Shared look for every sidebar button: a square outline, uppercase, letter-spaced.
export const ITEM =
  "flex w-full items-center gap-3 border px-4 py-3 text-xs font-medium tracking-[0.15em] transition-colors";
export const INACTIVE = "border-accent/50 text-accent hover:bg-accent hover:text-ink";
export const ACTIVE = "border-accent bg-accent text-ink"; // the page you're on
export const PRIMARY = "border-accent bg-accent font-semibold text-ink hover:bg-transparent hover:text-accent";

// A 16px line icon that takes the text color of its button.
export function Icon({ children }: { children: ReactNode }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      {children}
    </svg>
  );
}
