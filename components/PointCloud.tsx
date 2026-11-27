"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { FIELDS, fieldColor } from "@/lib/fields";

export type CloudItem = { id: string; field: string; title: string; sections: string[]; href?: string };

type Dot = {
  x: number;
  y: number;
  r: number;
  color: string;
  field: string;
  label: string;
  detail: string;
  href?: string;
  group: string; // which paper/idea this dot belongs to
  first: boolean; // the paper's first dot (gets a ring)
};

const HEIGHT = 300;

// Repeatable "random" numbers from a string, so every dot lands in the same place on every visit.
function seededRandom(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296; // 0 ≤ n < 1
  };
}

// The locus of everything published: one dot per section of each paper (one per idea),
// grouped by field, joined into a network. Hover shows what a dot is; click opens the paper.
export default function PointCloud({
  items,
  activeField,
  onPickField,
}: {
  items: CloudItem[];
  activeField: string;
  onPickField: (field: string) => void;
}) {
  const router = useRouter();
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const [hovered, setHovered] = useState<Dot | null>(null);

  // Dot positions in 0..1 coordinates (multiplied by the canvas size when drawing).
  const dots = useMemo(() => {
    const out: Dot[] = [];
    for (const item of items) {
      const index = (FIELDS as readonly string[]).indexOf(item.field);
      const slot = index === -1 ? FIELDS.length - 1 : index;
      const angle = (slot / FIELDS.length) * Math.PI * 2 - Math.PI / 2; // first field at the top
      const rand = seededRandom(item.id);
      const spread = () => rand() + rand() + rand() - 1.5; // mostly near 0, sometimes up to ±1.5

      // Each paper is a clump near its field's spot; each section is a dot inside the clump.
      const clumpX = 0.5 + Math.cos(angle) * 0.32 + spread() * 0.05;
      const clumpY = 0.5 + Math.sin(angle) * 0.3 + spread() * 0.08;
      const parts = item.sections.length > 0 ? item.sections : [""];
      parts.forEach((section, k) => {
        out.push({
          x: clumpX + spread() * 0.02,
          y: clumpY + spread() * 0.045,
          r: item.sections.length > 0 ? 2.2 : 3,
          color: fieldColor(item.field),
          field: item.field,
          label: item.title,
          detail: section,
          href: item.href,
          group: item.id,
          first: k === 0,
        });
      });
    }
    return out;
  }, [items]);

  // Lines: each paper's sections in a chain, plus a faint dashed link from each paper/idea
  // to its nearest neighbour in the same field.
  const links = useMemo(() => {
    const chain: [Dot, Dot][] = [];
    for (let i = 1; i < dots.length; i++) if (dots[i].group === dots[i - 1].group) chain.push([dots[i - 1], dots[i]]);

    const near: [Dot, Dot][] = [];
    const seen = new Set<string>();
    const heads = dots.filter((d) => d.first);
    for (const h of heads) {
      let best: Dot | null = null;
      let bestDistance = Infinity;
      for (const o of heads) {
        if (o === h || o.field !== h.field) continue;
        const distance = (o.x - h.x) ** 2 + (o.y - h.y) ** 2;
        if (distance < bestDistance) {
          bestDistance = distance;
          best = o;
        }
      }
      if (best) {
        const key = [h.group, best.group].sort().join("|");
        if (!seen.has(key)) {
          seen.add(key);
          near.push([h, best]);
        }
      }
    }
    return { chain, near };
  }, [dots]);

  // Keep the canvas as wide as its container.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Draw: links first, then glowing dots, then rings. Dots outside the chosen field fade back.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || width === 0) return;
    const pixelRatio = window.devicePixelRatio || 1;
    canvas.width = width * pixelRatio;
    canvas.height = HEIGHT * pixelRatio;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${HEIGHT}px`;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(pixelRatio, pixelRatio);
    const faded = (d: Dot) => activeField !== "ALL" && d.field !== activeField;
    const line = (a: Dot, b: Dot) => {
      ctx.beginPath();
      ctx.moveTo(a.x * width, a.y * HEIGHT);
      ctx.lineTo(b.x * width, b.y * HEIGHT);
      ctx.stroke();
    };

    ctx.lineWidth = 1;
    for (const [a, b] of links.chain) {
      ctx.globalAlpha = faded(a) ? 0.06 : 0.45;
      ctx.strokeStyle = a.color;
      line(a, b);
    }
    ctx.setLineDash([3, 4]);
    for (const [a, b] of links.near) {
      ctx.globalAlpha = faded(a) ? 0.04 : 0.28;
      ctx.strokeStyle = a.color;
      line(a, b);
    }
    ctx.setLineDash([]);

    for (const d of dots) {
      ctx.globalAlpha = faded(d) ? 0.15 : 0.95;
      ctx.fillStyle = d.color;
      ctx.shadowColor = d.color;
      ctx.shadowBlur = faded(d) ? 0 : 8; // glow
      ctx.beginPath();
      ctx.arc(d.x * width, d.y * HEIGHT, d === hovered ? d.r + 2.5 : d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;

    for (const d of dots) {
      if (!d.first || !d.href) continue; // a ring marks where each paper starts
      ctx.globalAlpha = faded(d) ? 0.1 : 0.75;
      ctx.strokeStyle = d.color;
      ctx.beginPath();
      ctx.arc(d.x * width, d.y * HEIGHT, d.r + 4, 0, Math.PI * 2);
      ctx.stroke();
    }
  }, [dots, links, width, activeField, hovered]);

  // The dot under the mouse (within 12px), if any.
  function dotAt(clientX: number, clientY: number): Dot | null {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const mx = clientX - rect.left;
    const my = clientY - rect.top;
    let best: Dot | null = null;
    let bestDistance = 12 * 12;
    for (const d of dots) {
      const dx = d.x * width - mx;
      const dy = d.y * HEIGHT - my;
      if (dx * dx + dy * dy < bestDistance) {
        best = d;
        bestDistance = dx * dx + dy * dy;
      }
    }
    return best;
  }

  const counts = new Map<string, number>();
  for (const item of items) counts.set(item.field, (counts.get(item.field) ?? 0) + 1);

  return (
    <div className="flex flex-col gap-5 md:flex-row">
      {/* +2 = room for the 1px dashed border top and bottom */}
      <div ref={wrapRef} className="relative min-w-0 flex-1 border border-dashed border-paper/30" style={{ height: HEIGHT + 2 }}>
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className={hovered?.href ? "cursor-pointer" : ""}
          onMouseMove={(e) => setHovered(dotAt(e.clientX, e.clientY))}
          onMouseLeave={() => setHovered(null)}
          onClick={(e) => {
            const d = dotAt(e.clientX, e.clientY);
            if (d?.href) router.push(d.href);
          }}
        />
        {hovered && (
          <div
            className="pointer-events-none absolute z-10 max-w-[240px] border bg-ink px-3 py-2 font-mono text-xs leading-5"
            style={{
              left: Math.min(Math.max(hovered.x * width - 20, 0), Math.max(width - 240, 0)),
              top: hovered.y * HEIGHT + 14,
              borderColor: hovered.color,
            }}
          >
            <p className="uppercase" style={{ color: hovered.color }}>
              {hovered.label}
            </p>
            {hovered.detail && <p className="uppercase text-paper/60">{hovered.detail}</p>}
          </div>
        )}
      </div>

      <ul className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono md:w-60 md:grid-cols-1 md:self-end">
        {FIELDS.map((field) => (
          <li key={field}>
            <button
              onClick={() => onPickField(activeField === field ? "ALL" : field)}
              aria-pressed={activeField === field}
              style={{ "--field": fieldColor(field) } as CSSProperties}
              className={`flex w-full items-center gap-2 border px-2.5 py-1.5 text-left text-xs uppercase transition-colors hover:border-[var(--field)] ${activeField === field ? "border-[var(--field)]" : "border-transparent"}`}
            >
              <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ background: fieldColor(field) }} />
              <span className="text-[var(--field)]">{field}</span>
              <span className="ml-auto text-[var(--field)] opacity-60">{counts.get(field) ?? 0}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
