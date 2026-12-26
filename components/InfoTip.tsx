"use client";

import { useId, useState, type ReactNode } from "react";

// ⓘ: what a feature is, for whoever asks, instead of a sentence on the page. The post row's tooltip (ink on
// paper, Plex Mono 11px), wrapped to a short column; it shows on hover, on keyboard focus, and on a tap.
export default function InfoTip({ children, label = "what's this?", className = "" }: { children: ReactNode; label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <span className={`group relative inline-flex align-baseline ${className}`} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        aria-label={label}
        aria-describedby={id}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        onBlur={() => setOpen(false)}
        className="relative font-mono text-muted transition-colors before:absolute before:-inset-1.5 before:content-[''] hover:text-paper focus-visible:text-paper"
      >
        ⓘ
      </button>
      <span
        id={id}
        role="tooltip"
        className={`locus-tip pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 w-max max-w-[260px] -translate-x-1/2 bg-paper px-2 py-1 text-left font-mono text-[12px] lowercase leading-4 text-ink ${open ? "!opacity-100" : ""}`}
      >
        {children}
      </span>
    </span>
  );
}
