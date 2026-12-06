"use client";

import { useEffect, useRef, useState } from "react";
import { openForPreview } from "@/lib/pdf/preview";

// The top of a paper's first page, torn off: its real title, author and opening lines, drawn from the PDF.
// Zoomed past the side margins so the words are big enough to read. Drawn only when it scrolls near the screen,
// so a long feed doesn't download every PDF at once (and then only the parts of it page 1 needs).

// A ragged bottom edge, different for every paper (the same paper always tears the same way).
export function tornEdge(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const rand = () => {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    return h / 4294967296;
  };
  const points = ["0 0", "100% 0"];
  const steps = 22;
  for (let i = steps; i >= 0; i--) {
    const rise = 3 + rand() * 9 + (i % 2) * 3; // px up from the bottom
    points.push(`${((i / steps) * 100).toFixed(2)}% calc(100% - ${rise.toFixed(1)}px)`);
  }
  return `polygon(${points.join(", ")})`;
}

// `size` is the fragment's height, as classes (so it can change with the card's width).
export default function PageFragment({ url, seed, size = "h-[150px]" }: { url: string; seed: string; size?: string }) {
  const holder = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [state, setState] = useState<"waiting" | "drawn" | "failed">("waiting");

  // 1) Wait until it's within 300px of the screen.
  useEffect(() => {
    const el = holder.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin: "300px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // 2) Then draw page 1, wider than the box, and show its top.
  useEffect(() => {
    if (!near) return;
    let cancelled = false;
    async function draw() {
      const box = holder.current;
      if (!box) return;
      const pdf = await openForPreview(url); // only the parts of the file page 1 needs
      try {
        if (cancelled) return;
        const page = await pdf.getPage(1);
        const width = box.clientWidth || 320;
        const base = page.getViewport({ scale: 1 });
        const shown = width * 1.18; // the page is drawn wider than the box: most of the side margins fall outside
        const ratio = window.devicePixelRatio || 1;
        const viewport = page.getViewport({ scale: (shown / base.width) * ratio });
        const cssHeight = viewport.height / ratio;
        const canvas = document.createElement("canvas");
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        canvas.style.cssText = `position:absolute;left:${(width - shown) / 2}px;top:${-0.06 * cssHeight}px;width:${shown}px;height:${cssHeight}px`;
        await page.render({ canvas, viewport }).promise;
        if (cancelled) return;
        box.replaceChildren(canvas);
        setState("drawn");
      } finally {
        pdf.loadingTask.destroy();
      }
    }
    draw().catch(() => {
      if (!cancelled) setState("failed");
    });
    return () => {
      cancelled = true;
    };
  }, [near, url]);

  if (state === "failed") return null;
  return (
    <div className={`relative drop-shadow-[0_8px_16px_rgba(0,0,0,0.3)] ${size}`}>
      <div
        ref={holder}
        aria-hidden="true"
        className={`absolute inset-0 overflow-hidden bg-white transition-opacity duration-500 ${state === "drawn" ? "opacity-100" : "opacity-[0.06]"}`}
        style={{ clipPath: tornEdge(seed) }}
      />
    </div>
  );
}
