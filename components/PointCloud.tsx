"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { FIELDS, fieldColor } from "@/lib/fields";

export type CloudItem = { id: string; field: string; title: string; sections: string[]; href?: string };

type Dot = { x: number; y: number; r: number; color: string; field: string; label: string; detail: string; href?: string };

const HEIGHT = 260;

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
// grouped by field around an ellipse. Hover shows what a dot is; click opens the paper.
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
      for (const section of parts) {
        out.push({
          x: clumpX + spread() * 0.015,
          y: clumpY + spread() * 0.035,
          r: item.sections.length > 0 ? 2 : 2.8,
          color: fieldColor(item.field),
          field: item.field,
          label: item.title,
          detail: section,
          href: item.href,
        });
      }
    }
    return out;
  }, [items]);

  // Keep the canvas as wide as its container.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Draw every dot; dots outside the chosen field fade back.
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

    // Graph-paper grid: a faint grey line every 32px. (+0.5 keeps 1px lines crisp.)
    const STEP = 32;
    ctx.strokeStyle = "rgba(160, 162, 175, 0.12)";
    ctx.lineWidth = 1;
    for (let x = STEP; x < width; x += STEP) {
      ctx.beginPath();
      ctx.moveTo(Math.round(x) + 0.5, 0);
      ctx.lineTo(Math.round(x) + 0.5, HEIGHT);
      ctx.stroke();
    }
    for (let y = STEP; y < HEIGHT; y += STEP) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
      ctx.stroke();
    }

    for (const d of dots) {
      const faded = activeField !== "ALL" && d.field !== activeField;
      ctx.globalAlpha = faded ? 0.15 : 0.85;
      ctx.fillStyle = d.color;
      ctx.shadowColor = d.color;
      ctx.shadowBlur = faded ? 0 : 6; // soft glow
      ctx.beginPath();
      ctx.arc(d.x * width, d.y * HEIGHT, d === hovered ? d.r + 2.5 : d.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [dots, width, activeField, hovered]);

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
      <div ref={wrapRef} className="relative min-w-0 flex-1 border border-paper/20" style={{ height: HEIGHT + 2 }}>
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
            className="pointer-events-none absolute z-10 max-w-[220px] border bg-ink px-3 py-2 text-xs leading-5"
            style={{ left: Math.min(Math.max(hovered.x * width - 20, 0), Math.max(width - 220, 0)), top: hovered.y * HEIGHT + 14, borderColor: hovered.color }}
          >
            <p className="font-medium" style={{ color: hovered.color }}>{hovered.label}</p>
            {hovered.detail && <p className="text-paper/60">{hovered.detail}</p>}
          </div>
        )}
      </div>

      <ul className="grid grid-cols-2 gap-x-3 gap-y-1 md:w-56 md:grid-cols-1 md:self-end">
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
