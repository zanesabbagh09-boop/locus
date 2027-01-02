"use client";

import { lazy, Suspense, useEffect, useRef, useState, type ComponentType } from "react";

// The front page's moving parts, fetched only when they're wanted, so its words are there first on a slow phone: what's
// around the headline once the page has settled, each demo when it's a screen away. Until then, room of about its height.
function later<P extends object>(load: () => Promise<{ default: ComponentType<P> }>, room: string, when: "near" | "settled" = "near") {
  const Part = lazy(load);
  return function Later(props: P) {
    const box = useRef<HTMLDivElement>(null);
    const [now, setNow] = useState(false);
    useEffect(() => {
      if (when === "settled") {
        const go = () => setNow(true);
        if (!("requestIdleCallback" in window)) {
          const t = setTimeout(go, 300);
          return () => clearTimeout(t);
        }
        const t = requestIdleCallback(go, { timeout: 2000 });
        return () => cancelIdleCallback(t);
      }
      const watcher = new IntersectionObserver((seen) => seen.some((e) => e.isIntersecting) && (setNow(true), watcher.disconnect()), { rootMargin: "800px 0px" });
      if (box.current) watcher.observe(box.current);
      return () => watcher.disconnect();
    }, []);
    const wait = <div ref={box} aria-hidden="true" className={"className" in props ? String(props.className) : room} />;
    return now ? (
      <Suspense fallback={wait}>
        <Part {...props} />
      </Suspense>
    ) : (
      wait
    );
  };
}

export const Wall = later(() => import("@/components/about/Wall"), "", "settled");
export const SideDots = later(() => import("@/components/about/SideDots"), "hidden", "settled");
export const CompileDemo = later(() => import("@/components/about/CompileDemo"), "h-[70.5rem] md:h-[52.5rem]");
export const DesignDemo = later(() => import("@/components/about/DesignDemo"), "h-[91rem] md:h-[99rem] lg:h-[61.5rem]");
export const PublishDemo = later(() => import("@/components/about/PublishDemo"), "h-[44rem] md:h-[40.5rem] lg:h-[25.5rem]");
export const BuildDemo = later(() => import("@/components/about/BuildDemo"), "h-[32rem]");
export const TemplatesDemo = later(() => import("@/components/about/TemplatesDemo"), "h-[53rem] md:h-[65.5rem] lg:h-[48.5rem]");
export const Prompt = later(() => import("@/components/about/Prompt"), "h-[40rem]");
export const PaperDrawing = later(() => import("@/components/calm/Tile"), "h-full");
