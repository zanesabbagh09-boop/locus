"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { fieldHex, dimHex } from "@/lib/fields";
// links = ids of other posts this one builds on.
// Day mode: darken field colors on the canvas so they read on white.
const tone = (hex: string) => (document.documentElement.dataset.theme === "day" ? dimHex(hex) : hex);
export type CloudItem = { id: string; field: string; title: string; sections: string[]; date: number; href?: string; links?: string[] };

type Node = {
  kind: "field" | "post" | "section";
  field: string;
  color: string;
  label: string;
  detail: string;
  href?: string;
  r: number; // radius in pixels
  charge: number; // how hard it pushes the others away
  x: number;
  y: number;
  vx: number;
  vy: number;
  held: boolean; // being dragged right now
  phase: number; // offsets its drift so dots don't move in lockstep
};
type Link = { a: number; b: number; len: number }; // len = the spring's resting length

const HEIGHT = 380;

// Repeatable "random" numbers from a string, so the network starts the same way every visit.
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

// The network: one hub per field, every post tied to its field's hub,
// every section tied to its paper, every idea tied to the paper it builds on.
function buildGraph(items: CloudItem[]) {
  const nodes: Node[] = [];
  const links: Link[] = [];
  const at = new Map<string, number>(); // id → node index
  const rand = seededRandom(items.map((i) => i.id).join("|"));
  const add = (n: Pick<Node, "kind" | "field" | "color" | "label" | "detail" | "href" | "r" | "charge">) => {
    nodes.push({ ...n, x: (rand() - 0.5) * 400, y: (rand() - 0.5) * 240, vx: 0, vy: 0, held: false, phase: rand() * Math.PI * 2 });
    return nodes.length - 1;
  };
  const hub = (field: string) => {
    const key = `field:${field}`;
    if (!at.has(key)) at.set(key, add({ kind: "field", field, color: fieldHex(field), label: field.toLowerCase(), detail: "", r: 7, charge: 3 }));
    return at.get(key)!;
  };
  for (const item of items) {
    const color = fieldHex(item.field);
    const post = add({ kind: "post", field: item.field, color, label: item.title, detail: "", href: item.href, r: 4 + Math.min(item.sections.length, 10) * 0.35, charge: 1.5 });
    at.set(item.id, post);
    links.push({ a: hub(item.field), b: post, len: 80 });
    for (const section of item.sections) {
      const s = add({ kind: "section", field: item.field, color, label: item.title, detail: section, href: item.href, r: 2.2, charge: 0.4 });
      links.push({ a: post, b: s, len: 24 });
    }
  }
  for (const item of items)
    for (const target of item.links ?? []) {
      const a = at.get(item.id);
      const b = at.get(target);
      if (a !== undefined && b !== undefined) links.push({ a, b, len: 110 });
    }
  // Who is tied to whom, for hover highlighting.
  const near = nodes.map(() => new Set<number>());
  for (const l of links) {
    near[l.a].add(l.b);
    near[l.b].add(l.a);
  }
  return { nodes, links, near };
}

// One step of physics: everything repels, links pull like springs, a weak pull keeps it centered.
function tick(nodes: Node[], links: Link[], heat: number) {
  for (let i = 0; i < nodes.length; i++)
    for (let j = i + 1; j < nodes.length; j++) {
      const p = nodes[i];
      const q = nodes[j];
      let dx = q.x - p.x;
      const dy = q.y - p.y;
      if (dx === 0 && dy === 0) dx = 1;
      const f = (70 * p.charge * q.charge * heat) / Math.max(dx * dx + dy * dy, 25);
      p.vx -= dx * f;
      p.vy -= dy * f;
      q.vx += dx * f;
      q.vy += dy * f;
    }
  for (const l of links) {
    const p = nodes[l.a];
    const q = nodes[l.b];
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    const f = ((d - l.len) / d) * 0.06 * heat;
    p.vx += dx * f;
    p.vy += dy * f;
    q.vx -= dx * f;
    q.vy -= dy * f;
  }
  for (const n of nodes) {
    n.vx -= n.x * 0.004 * heat;
    n.vy -= n.y * 0.009 * heat; // stronger up/down: the map is wider than it is tall
    if (n.held) {
      n.vx = n.vy = 0;
      continue;
    }
    n.vx *= 0.7;
    n.vy *= 0.7;
    n.x += n.vx;
    n.y += n.vy;
  }
}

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
  const [hovered, setHovered] = useState<number | null>(null);
  const graph = useMemo(() => buildGraph(items), [items]);

  // Things the animation loop reads without restarting.
  const heat = useRef(1); // 1 = moving a lot, ~0 = settled
  const view = useRef({ s: 1, ox: 0, oy: 0 }); // screen = world × s + offset
  const live = useRef({ hovered: null as number | null, field: activeField });
  const drag = useRef<{ i: number; x: number; y: number; moved: boolean } | null>(null);
  useEffect(() => {
    live.current = { hovered, field: activeField };
  }, [hovered, activeField]);
  useEffect(() => {
    heat.current = 1;
  }, [graph]);

  // Keep the canvas as wide as its container.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Animation loop: physics until settled, a gentle drift forever (unless reduced motion is on).
  useEffect(() => {
    const canvas = canvasRef.current;
    const { nodes, links, near } = graph;
    if (!canvas || width === 0 || nodes.length === 0) return;
    const pixelRatio = window.devicePixelRatio || 1;
    canvas.width = width * pixelRatio;
    canvas.height = HEIGHT * pixelRatio;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${HEIGHT}px`;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const font = getComputedStyle(canvas).fontFamily;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;

    const draw = (time: number) => {
      if (heat.current > 0.005) {
        tick(nodes, links, heat.current);
        heat.current *= 0.98;
      }
      // Fit everything in view (frozen while dragging, so the dot stays under your finger).
      if (!drag.current) {
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const n of nodes) {
          minX = Math.min(minX, n.x);
          maxX = Math.max(maxX, n.x);
          minY = Math.min(minY, n.y);
          maxY = Math.max(maxY, n.y);
        }
        const s = Math.min(1.4, (width - 80) / Math.max(maxX - minX, 1), (HEIGHT - 70) / Math.max(maxY - minY, 1));
        view.current = { s, ox: width / 2 - ((minX + maxX) / 2) * s, oy: HEIGHT / 2 - ((minY + maxY) / 2) * s };
      }
      const { s, ox, oy } = view.current;
      const SX = (n: Node) => n.x * s + ox + (still ? 0 : Math.sin(time / 1600 + n.phase) * 1.2);
      const SY = (n: Node) => n.y * s + oy + (still ? 0 : Math.cos(time / 1900 + n.phase) * 1.2);
      const { hovered: h, field } = live.current;
      const lit = (i: number) => (h !== null ? i === h || near[h].has(i) : field === "ALL" || nodes[i].field === field);

      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      ctx.clearRect(0, 0, width, HEIGHT);

      ctx.lineWidth = 1;
      for (const l of links) {
        const on = lit(l.a) && lit(l.b);
        ctx.globalAlpha = on ? (h !== null ? 0.95 : 0.45) : 0.05;
        ctx.strokeStyle = tone(nodes[l.b].color);
        ctx.beginPath();
        ctx.moveTo(SX(nodes[l.a]), SY(nodes[l.a]));
        ctx.lineTo(SX(nodes[l.b]), SY(nodes[l.b]));
        ctx.stroke();
      }

      nodes.forEach((n, i) => {
        ctx.globalAlpha = lit(i) ? 1 : 0.12;
        ctx.fillStyle = tone(n.color);
        ctx.shadowColor = n.color;
        ctx.shadowBlur = i === h ? 14 : 0;
        ctx.beginPath();
        ctx.arc(SX(n), SY(n), i === h ? n.r + 2 : n.r, 0, Math.PI * 2);
        ctx.fill();
        if (n.kind === "field") {
          ctx.shadowBlur = 0;
          ctx.strokeStyle = tone(n.color);
          ctx.beginPath();
          ctx.arc(SX(n), SY(n), n.r + 4, 0, Math.PI * 2);
          ctx.stroke();
        }
      });
      ctx.shadowBlur = 0;

      // Theme colors, read fresh each draw so the canvas follows day/night mode.
      const css = getComputedStyle(document.documentElement);
      const INK = css.getPropertyValue("--color-ink").trim() || "#000000";
      const PAPER = css.getPropertyValue("--color-paper").trim() || "#ffffff";

      // Field names under their hubs.
      ctx.font = `600 13px ${font}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillStyle = PAPER;
      nodes.forEach((n, i) => {
        if (n.kind !== "field") return;
        ctx.globalAlpha = lit(i) ? 1 : 0.25;
        ctx.fillText(n.label, SX(n), SY(n) + n.r + 8);
      });

      // What you're hovering: its title (and section) above it.
      if (h !== null && nodes[h].kind !== "field") {
        const n = nodes[h];
        const text = n.detail ? `${n.label} · ${n.detail}` : n.label;
        const w = Math.min(ctx.measureText(text).width, width - 24);
        const x = Math.min(Math.max(SX(n), w / 2 + 12), width - w / 2 - 12);
        const y = SY(n) - n.r - 30;
        ctx.globalAlpha = 1;
        ctx.fillStyle = INK;
        ctx.fillRect(x - w / 2 - 6, y - 3, w + 12, 22);
        ctx.fillStyle = PAPER;
        ctx.fillText(text, x, y, width - 24);
      }

      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [graph, width]);

  // The dot under the pointer (within 14px), if any.
  function nodeAt(clientX: number, clientY: number): number | null {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const { s, ox, oy } = view.current;
    let best: number | null = null;
    let bestDistance = 14 * 14;
    for (let i = 0; i < graph.nodes.length; i++) {
      const n = graph.nodes[i];
      const d = (n.x * s + ox - (clientX - rect.left)) ** 2 + (n.y * s + oy - (clientY - rect.top)) ** 2;
      if (d < bestDistance) {
        best = i;
        bestDistance = d;
      }
    }
    return best;
  }

  return (
    <div ref={wrapRef} className="relative" style={{ height: HEIGHT }}>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={`touch-none ${hovered !== null ? "cursor-grab" : ""}`}
        onPointerDown={(e) => {
          const i = nodeAt(e.clientX, e.clientY);
          if (i === null) return;
          drag.current = { i, x: e.clientX, y: e.clientY, moved: false };
          graph.nodes[i].held = true;
          setHovered(i);
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) {
            const i = nodeAt(e.clientX, e.clientY);
            if (i !== hovered) setHovered(i);
            return;
          }
          if (Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > 4) d.moved = true;
          if (!d.moved) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const { s, ox, oy } = view.current;
          const n = graph.nodes[d.i];
          n.x = (e.clientX - rect.left - ox) / s;
          n.y = (e.clientY - rect.top - oy) / s;
          heat.current = Math.max(heat.current, 0.3); // wake the physics so its neighbours follow
        }}
        onPointerUp={() => {
          const d = drag.current;
          if (!d) return;
          drag.current = null;
          const n = graph.nodes[d.i];
          n.held = false;
          if (d.moved) return;
          if (n.kind === "field") onPickField(activeField === n.field ? "ALL" : n.field);
          else if (n.href) router.push(n.href);
        }}
        onPointerLeave={() => {
          if (!drag.current) setHovered(null);
        }}
      />
    </div>
  );
}
