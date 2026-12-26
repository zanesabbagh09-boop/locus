"use client";

import { useEffect, useRef, type ReactNode } from "react";

// The top bar's frame. Fixed, one height, see-through over a cloud (`solid`: every other page); after 80px of scroll it takes the
// page's background and a hairline, and the wordmark beside the rose folds away (globals.css, .locus-bar).
// Only an attribute changes, so nothing in the page moves.
export default function BarShell({ children, solid = false }: { children: ReactNode; solid?: boolean }) {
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
  // The phone's \menu closes on a press anywhere else, on Escape, and once you've scrolled past it.
  useEffect(() => {
    const menu = () => bar.current?.querySelector<HTMLDetailsElement>("details[open]");
    const away = (e: Event) => {
      const open = menu();
      if (open && !(e.target instanceof Node && open.contains(e.target))) open.open = false;
    };
    const key = (e: KeyboardEvent) => {
      const open = e.key === "Escape" ? menu() : null;
      if (!open) return;
      open.open = false;
      open.querySelector("summary")?.focus();
    };
    let from = 0;
    const scrolled = () => {
      const open = menu();
      if (!open) from = window.scrollY;
      else if (Math.abs(window.scrollY - from) > 60) open.open = false;
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    window.addEventListener("scroll", scrolled, { passive: true });
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
      window.removeEventListener("scroll", scrolled);
    };
  }, []);
  // A menu that was opened by keyboard closes on Escape (it's open while something in it has focus).
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape" && document.activeElement instanceof HTMLElement && bar.current?.contains(document.activeElement)) document.activeElement.blur();
  };
  return (
    <header ref={bar} data-topbar data-solid={solid || undefined} className="locus-bar" onKeyDown={onKeyDown}>
      <div className="flex h-full items-center justify-between gap-3 px-5 lg:px-8">{children}</div>
    </header>
  );
}
