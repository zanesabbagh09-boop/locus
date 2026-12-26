"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { hush, onSay, said } from "@/lib/say";

// What just happened, in one mono line at the bottom of the window (lib/say.ts). It leaves by itself, but not while
// it's pointed at or holds the focus. Screen readers hear it: the region is always on the page.
const STAY = 4200;

export default function Toast() {
  const toast = useSyncExternalStore(onSay, said, () => null);
  const [held, setHeld] = useState(false);
  const id = toast?.id;
  useEffect(() => {
    if (id === undefined || held) return;
    const timer = window.setTimeout(() => hush(id), STAY);
    return () => window.clearTimeout(timer);
  }, [id, held]);
  const done = () => {
    setHeld(false);
    hush(id);
  };
  const LINK = "locus-link min-h-10 shrink-0 text-paper";
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[95] flex justify-center p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div role="status" aria-live="polite">
        {toast && (
          <div
            key={toast.id}
            onPointerEnter={() => setHeld(true)}
            onPointerLeave={() => setHeld(false)}
            onFocus={() => setHeld(true)}
            onBlur={() => setHeld(false)}
            className={`locus-meta pointer-events-auto flex min-h-11 items-center gap-x-5 border bg-ink px-4 text-paper ${toast.bad ? "border-error" : "border-rule-strong"}`}
          >
            <span className="py-2.5">
              <span className={toast.bad ? "text-error" : "text-muted"}>%</span> {toast.text}
            </span>
            {toast.action &&
              (toast.action.href ? (
                <Link href={toast.action.href} onClick={done} className={LINK}>
                  {toast.action.label}
                </Link>
              ) : (
                <button
                  type="button"
                  className={LINK}
                  onClick={() => {
                    const run = toast.action?.run;
                    done();
                    run?.();
                  }}
                >
                  {toast.action.label}
                </button>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}
