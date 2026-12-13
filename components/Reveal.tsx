"use client";

import { useEffect, useRef, type ElementType, type ReactNode } from "react";

// A section that rises 12px and fades in, once, when it enters the window (300ms). The page's only motion besides
// the clouds. What's already on screen when the page opens never hides; without JavaScript, and with reduced
// motion, everything is simply there.
export default function Reveal({ as: Tag = "div", className = "", children, ...rest }: { as?: ElementType; className?: string; children: ReactNode } & Record<string, unknown>) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (el.getBoundingClientRect().top < window.innerHeight * 0.92) return; // already in view: leave it be
    el.classList.add("locus-below");
    const watcher = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        el.classList.add("locus-arrive");
        el.classList.remove("locus-below");
        watcher.disconnect();
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    watcher.observe(el);
    return () => watcher.disconnect();
  }, []);
  return (
    <Tag ref={ref} className={className} {...rest}>
      {children}
    </Tag>
  );
}
