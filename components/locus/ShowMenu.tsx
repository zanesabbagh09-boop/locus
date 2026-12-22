"use client";

import { useEffect, useRef, useState } from "react";
import Rose from "@/components/Rose";
import { typingIn } from "@/components/Shortcuts";
import { allOrNone, SHOWN_KEYS, type Shown } from "@/lib/locus/shown";

// \show, the one word over a world: a box each for what can be shown, then \home and \share. h turns every box on or off.
export default function ShowMenu({ shown, onShown, onHome, onShare, sharing }: { shown: Shown; onShown: (now: Shown) => void; onHome: () => void; onShare?: () => void; sharing: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const word = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) {
        setOpen(false);
        word.current?.focus();
        return;
      }
      if (e.key !== "h" || e.repeat || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || typingIn(e.target as Element) || document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      onShown(allOrNone(shown));
    };
    const away = (e: PointerEvent) => open && !box.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("keydown", key);
    window.addEventListener("pointerdown", away);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("pointerdown", away);
    };
  }, [open, shown, onShown]);
  const row = "flex min-h-7 w-full items-center gap-2.5 text-left text-soft hover:text-paper max-sm:min-h-10";
  return (
    <div ref={box} data-over="" className="absolute bottom-3 right-3 z-10 flex flex-col items-end font-mono text-[12px] sm:bottom-4 sm:right-5">
      {open && (
        <div id="show-menu" className="mb-1 w-[148px] border border-rule-strong bg-black px-3 py-1.5 max-sm:w-[176px]">
          {SHOWN_KEYS.map((k) => (
            <button key={k} type="button" role="checkbox" aria-checked={shown[k]} onClick={() => onShown({ ...shown, [k]: !shown[k] })} className={`${row} ${shown[k] ? "!text-paper" : ""}`}>
              <span aria-hidden="true" className={`h-2 w-2 shrink-0 border ${shown[k] ? "border-white bg-white" : "border-rule-strong"}`} />
              {k}
            </button>
          ))}
          <span aria-hidden="true" className="my-1.5 block border-t border-rule" />
          <button type="button" onClick={() => (onHome(), setOpen(false))} className={row}>
            \home
          </button>
          {onShare && (
            <button type="button" onClick={onShare} disabled={sharing} className={row}>
              {sharing ? <Rose label="making the picture" /> : "\\share"}
            </button>
          )}
        </div>
      )}
      <button ref={word} type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="show-menu" aria-keyshortcuts="h" className="inline-flex min-h-7 items-center bg-black/80 px-1.5 text-soft hover:text-paper max-sm:min-h-10">
        \show
      </button>
    </div>
  );
}
