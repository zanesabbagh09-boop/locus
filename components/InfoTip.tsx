"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";

// ⓘ: what a feature is, for whoever asks, instead of a sentence on the page. The post row's tooltip (ink on
// paper, Plex Mono), wrapped to a short column; it shows on hover, on keyboard focus, and on a tap. Over the ⓘ, or under
// it where there's no room above, and never past the sides of the window. Put away, it takes no room at all.
const EDGE = 12; // px kept clear at the window's sides
const ABOVE = 72; // …and at the top, where the bar is

export default function InfoTip({ children, label = "what's this?", className = "" }: { children: ReactNode; label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const box = useRef<HTMLSpanElement>(null);
  const tip = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const at = box.current?.getBoundingClientRect();
    const el = tip.current;
    if (!open || !at || !el) return;
    const { width, height } = el.getBoundingClientRect();
    const wanted = at.left + at.width / 2 - width / 2;
    const left = Math.max(EDGE, Math.min(wanted, document.documentElement.clientWidth - EDGE - width));
    el.style.left = `${left - at.left}px`;
    el.style.top = at.top - height - 8 < ABOVE ? `${at.height + 8}px` : `${-height - 8}px`;
  }, [open]);

  // A press anywhere else, or Escape, puts it away (a tap doesn't always move the focus).
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !(e.target instanceof Node && box.current?.contains(e.target)) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  return (
    <span ref={box} className={`relative inline-flex align-baseline ${className}`} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        aria-label={label}
        aria-describedby={id}
        aria-expanded={open}
        onClick={() => setOpen(true)}
        onFocus={(e) => e.currentTarget.matches(":focus-visible") && setOpen(true)}
        onBlur={() => setOpen(false)}
        className="relative font-mono text-muted transition-colors before:absolute before:-inset-1.5 before:content-[''] hover:text-paper focus-visible:text-paper"
      >
        ⓘ
      </button>
      <span
        ref={tip}
        id={id}
        role="tooltip"
        hidden={!open}
        className="pointer-events-none absolute z-50 w-max max-w-[260px] whitespace-normal bg-paper px-2 py-1 text-left font-mono text-[12px] lowercase leading-4 text-ink"
      >
        {children}
      </span>
    </span>
  );
}
