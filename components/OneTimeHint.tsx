"use client";

import { useEffect, useState, type ReactNode } from "react";

// Something worth pointing out once: shown until "got it" is pressed, then never again in this browser.
export default function OneTimeHint({ id, children, className = "" }: { id: string; children: ReactNode; className?: string }) {
  const key = `locus-hint-${id}`;
  const [show, setShow] = useState(false); // decided in the browser (the server can't know what you've seen)
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        setShow(localStorage.getItem(key) === null);
      } catch {
        setShow(false); // storage is blocked: it couldn't be dismissed for good, so leave it out
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [key]);
  if (!show) return null;
  return (
    <div role="note" className={`locus-fade-fast flex flex-wrap items-start justify-between gap-x-6 gap-y-2 border border-dashed border-rule-strong px-4 py-3 ${className}`}>
      <div className="min-w-0 flex-1 font-mono text-[12.5px] leading-6 text-soft">{children}</div>
      <button
        type="button"
        onClick={() => {
          try {
            localStorage.setItem(key, "1");
          } catch {}
          setShow(false);
        }}
        className="shrink-0 border border-rule px-2.5 py-1 font-mono text-[12px] text-soft transition-colors hover:border-accent hover:text-accent"
      >
        got it
      </button>
    </div>
  );
}
