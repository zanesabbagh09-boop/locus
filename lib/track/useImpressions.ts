"use client";

import { useEffect, useState } from "react";
import { trackShown, type Source } from "./client";

// "Shown": a paper's row on screen (at least half of it) for a second. Every element inside the one given the
// returned ref and marked data-shown-paper="<paper id>" is watched, rows added later too. `skip`: an author whose
// own rows aren't counted.
export function useImpressions(source: Source, skip?: (authorId: string) => boolean) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!el || typeof IntersectionObserver === "undefined") return;
    const timers = new Map<Element, number>();
    const watched = new WeakSet<Element>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const id = (e.target as HTMLElement).dataset.shownPaper;
          if (!id) continue;
          if (e.isIntersecting) {
            if (!timers.has(e.target))
              timers.set(
                e.target,
                window.setTimeout(() => {
                  timers.delete(e.target);
                  if (!skip?.((e.target as HTMLElement).dataset.shownAuthor ?? "")) trackShown(id, source);
                  io.unobserve(e.target);
                }, 1000),
              );
          } else {
            window.clearTimeout(timers.get(e.target));
            timers.delete(e.target);
          }
        }
      },
      { threshold: 0.5 },
    );
    const scan = () =>
      el.querySelectorAll("[data-shown-paper]").forEach((row) => {
        if (watched.has(row)) return;
        watched.add(row);
        io.observe(row);
      });
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(el, { childList: true, subtree: true });
    return () => {
      mo.disconnect();
      io.disconnect();
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [el, source, skip]);
  return setEl;
}
