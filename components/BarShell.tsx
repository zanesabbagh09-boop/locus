"use client";

import { useEffect, useRef, type ReactNode } from "react";

// The top bar's frame. Fixed, one height, see-through at the top of a page; after 80px of scroll it takes the
// page's background and a hairline, and the wordmark beside the rose folds away (globals.css, .locus-bar).
// Only an attribute changes, so nothing in the page moves.
export default function BarShell({ children }: { children: ReactNode }) {
  const bar = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    let scrolled: boolean | null = null;
    const read = () => {
      const now = window.scrollY > 80;
      if (now === scrolled) return;
      scrolled = now;
      el.toggleAttribute("data-scrolled", now);
    };
    read();
    window.addEventListener("scroll", read, { passive: true });
    return () => window.removeEventListener("scroll", read);
  }, []);
  // A menu that was opened by keyboard closes on Escape (it's open while something in it has focus).
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape" && document.activeElement instanceof HTMLElement && bar.current?.contains(document.activeElement)) document.activeElement.blur();
  };
  return (
    <header ref={bar} data-topbar className="locus-bar" onKeyDown={onKeyDown}>
      <div className="flex h-full items-center justify-between gap-3 px-5 lg:px-8">{children}</div>
    </header>
  );
}
