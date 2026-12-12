"use client";

import { useEffect, useId, useRef, useState } from "react";
import { EVOLUTIONS, GROWS, evolutionOf, standingOf } from "@/lib/locus/levels";

// The level by someone's name (DESIGN.md, Levels): "\crown · lv 5", and under it a thin bar, "37 / 50 to \ascended".
// Pressing the level opens what grows what on their plant, one line each. Plain arithmetic (lib/locus/levels.ts),
// so it costs nothing to show; the plant itself (components/OwnPlant.tsx) loads on its own.

export default function LevelLine({ papers, fields, className = "" }: { papers: number; fields: string[]; className?: string }) {
  const standing = standingOf(papers);
  const evolution = evolutionOf(fields);
  const [open, setOpen] = useState(false);
  const [room, setRoom] = useState(360); // (as wide as there's room for, right of where it starts)
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  if (standing.papers === 0) return null;
  const { rung, next, onPlant } = standing;
  const [have, need] = next ? [next.have, next.need] : onPlant ? [onPlant.have, 100] : [1, 1];
  const share = Math.max(0.02, Math.min(1, have / need));
  return (
    <div ref={box} className={`relative inline-block font-mono text-[13px] ${className}`}>
      <button
        type="button"
        onClick={() => {
          setRoom(Math.max(220, Math.min(360, window.innerWidth - (box.current?.getBoundingClientRect().left ?? 0) - 16)));
          setOpen((o) => !o);
        }}
        aria-expanded={open}
        aria-controls={id}
        className="text-paper underline-offset-4 hover:underline"
      >
        {rung.name} · lv {rung.level}
        {evolution && <span className="text-muted"> · {EVOLUTIONS[evolution].name}</span>}
      </button>
      <div className="mt-1.5 w-[220px]">
        <div className="h-px w-full bg-rule" aria-hidden="true">
          <div className="h-px bg-paper" style={{ width: `${share * 100}%` }} />
        </div>
        <p className="mt-1 text-[11.5px] tabular-nums text-muted">
          {next ? `${have} / ${need} to ${next.rung.name}` : onPlant ? `plant ${onPlant.n}: ${have} / 100` : ""}
        </p>
      </div>
      {open && (
        <div id={id} role="dialog" aria-label="What grows the plant" style={{ width: room }} className="absolute left-0 top-full z-30 mt-2 border border-rule-strong bg-ink px-4 py-3 text-[12px] leading-6">
          <p className="text-paper">
            {rung.name}: {rung.what}
          </p>
          <ul className="mt-2 text-soft">
            {GROWS.map(([part, what]) => (
              <li key={part}>
                <span className="text-paper">{part}</span> · {what}
              </li>
            ))}
          </ul>
          {evolution && (
            <p className="mt-2 text-soft">
              <span className="text-paper">{EVOLUTIONS[evolution].name}</span> · {EVOLUTIONS[evolution].what}, from writing mostly in {EVOLUTIONS[evolution].field.toLowerCase()}
            </p>
          )}
          <p className="mt-2 text-muted">every 100 papers a seed falls and a new plant starts beside the old one.</p>
        </div>
      )}
    </div>
  );
}
