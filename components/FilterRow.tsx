"use client";

import { useEffect, useRef, type ReactNode } from "react";

// A filter row that may be wider than its screen: it scrolls sideways, and its right edge fades for as long as there's
// more that way (.locus-filter[data-more] in globals.css). What's chosen is brought into view, so a link to the last
// field doesn't open on a row that seems to have nothing chosen.
export default function FilterRow({ label, chosen, role = "group", className = "", children }: { label?: string; chosen?: string | null; role?: "group" | "tablist"; className?: string; children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const look = () => el.toggleAttribute("data-more", el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
    const size = new ResizeObserver(look); // (the row's own width, and its words': they widen when the font arrives)
    size.observe(el);
    for (const child of el.children) size.observe(child);
    el.addEventListener("scroll", look, { passive: true });
    return () => {
      size.disconnect();
      el.removeEventListener("scroll", look);
    };
  }, [children]);
  useEffect(() => {
    const el = row.current;
    const on = el?.querySelector<HTMLElement>('[aria-pressed="true"], [aria-selected="true"], [aria-current="page"]');
    if (!el || !on || el.scrollWidth <= el.clientWidth) return;
    const [box, it] = [el.getBoundingClientRect(), on.getBoundingClientRect()];
    if (it.left < box.left || it.right > box.right - EDGE) el.scrollTo({ left: el.scrollLeft + it.left - box.left - (box.width - it.width) / 2 }); // (only the row moves, never the page)
  }, [chosen]);
  return (
    <div ref={row} role={label ? role : undefined} aria-label={label} className={`locus-filter ${className}`}>
      {children}
    </div>
  );
}
const EDGE = 64; // px: the fade's width (4rem in globals.css)
