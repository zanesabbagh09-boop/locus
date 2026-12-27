"use client";

import { useEffect, useRef } from "react";

// The dot that walks an ArcList: it jumps from each entry to the next along a small arc of its own, drawing the arc
// as it goes, sits a moment, and jumps on. From the last it goes back to the first. When an entry is added the list
// makes a new one, which starts by jumping to it. It moves only while it's on screen; with less motion it sits still.
const JUMP = 620;
const SIT = 620;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export default function ArcWalker({ rows, row, x, color }: { rows: number; row: number; x: number; color: string }) {
  const dot = useRef<SVGCircleElement>(null);
  const ring = useRef<SVGCircleElement>(null);
  const trail = useRef<SVGPathElement>(null);
  useEffect(() => {
    const [d, r, line] = [dot.current, ring.current, trail.current];
    const svg = d?.ownerSVGElement;
    if (!d || !r || !line || !svg || rows < 2) return;
    const y = (i: number) => i * row + row / 2;
    const stand = (i: number) => {
      for (const c of [d, r]) {
        c.setAttribute("cx", String(x));
        c.setAttribute("cy", String(y(i)));
      }
    };
    let from = rows - 2; // (first to the last one: the one just added)
    stand(from);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let [raf, began, length] = [0, 0, 0];
    const set = (now: number) => {
      const to = (from + 1) % rows;
      const reach = to ? Math.min(x - 6, 30) : x - 6;
      line.setAttribute("d", `M${x} ${y(from)}C${x - reach} ${y(from)} ${x - reach} ${y(to)} ${x} ${y(to)}`);
      length = line.getTotalLength();
      line.setAttribute("stroke-dasharray", `${length} ${length}`);
      began = now;
    };
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (!began) set(now);
      const t = now - began;
      const long = from === rows - 1 ? JUMP * 1.4 : JUMP;
      if (t <= long) {
        const k = ease(t / long);
        const p = line.getPointAtLength(k * length);
        d.setAttribute("cx", String(p.x));
        d.setAttribute("cy", String(p.y));
        line.setAttribute("stroke-dashoffset", String(length * (1 - k)));
        line.setAttribute("opacity", "1");
        r.setAttribute("opacity", "0");
        return;
      }
      const s = Math.min(1, (t - long) / SIT);
      stand((from + 1) % rows);
      r.setAttribute("r", String(5 + s * 7));
      r.setAttribute("opacity", String(1 - s));
      line.setAttribute("opacity", String(1 - s));
      if (s === 1) {
        from = (from + 1) % rows;
        set(now);
      }
    };
    const seen = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(raf);
      began = 0;
      if (e.isIntersecting) raf = requestAnimationFrame(draw);
    });
    seen.observe(svg);
    return () => {
      cancelAnimationFrame(raf);
      seen.disconnect();
    };
  }, [rows, row, x]);
  return (
    <g>
      <path ref={trail} fill="none" stroke={color} strokeWidth="1.5" opacity="0" />
      <circle ref={ring} fill="none" stroke={color} strokeWidth="1.2" opacity="0" r="5" />
      <circle ref={dot} fill={color} r="5.5" />
    </g>
  );
}
