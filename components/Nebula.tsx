"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FIELDS, fieldHex } from "@/lib/fields";
import { FieldLegend, seededRandom, timeTicks, type CloudItem } from "@/components/PointCloud";

// The mind nebula: Discover as a machine that runs on its own.
// A tilted, slowly turning galaxy. Each field is a spiral arm, and distance from the core is time:
// the oldest work sits near the centre, the newest out at the rim. Papers are stars with their sections
// in orbit, ideas are smaller stars, and each idea is tied to the paper it builds on by a filament that
// light keeps travelling along. The core is the locus mark (12 dots around one) spinning like a rotor.
// Every few seconds it sends out a wave, and a scanner locks onto one post after another, typing out
// what it found. Point at anything (here, or its tile in the feed below) and the machine holds still so you
// can look. Click a post and the page finds it in the feed.

type Star = {
  item: number;
  hex: string;
  field: string;
  rho: number; // distance from the core: 0 … 1
  theta: number; // angle around the core
  z: number; // height above the disk
  r: number; // radius in px
  orbits: { name: string; a: number; d: number; speed: number }[]; // its sections, circling it
};
type Dust = { rho: number; theta: number; z: number; size: number; alpha: number; tw: number; field: string | null };
type Cloud = { rho: number; theta: number; size: number; hex: string; field: string };
type Galaxy = {
  stars: Star[];
  dust: Map<string, Dust[]>; // grouped by color: one fill change per group
  clouds: Cloud[];
  links: { from: number; to: number; phase: number }[]; // star → star (paper → the idea built on it)
  rings: { rho: number; label: string }[]; // dates, as rings around the core
  order: number[]; // the order the scanner visits posts in: newest first
  counts: { papers: number; ideas: number; sections: number };
};

const DAY = 86_400_000;
const TILT = 0.38; // how flat the disk looks (1 = seen from straight above)
const TWIST = 2.3; // how tightly the arms wind
const SPIN = (Math.PI * 2) / 260_000; // one turn every ~4 minutes
const SCAN_EVERY = 4200; // ms the scanner stays on one post
const WAVE_EVERY = 6500; // ms between the core's waves
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const kindOf = (item: CloudItem) => item.kind ?? (item.href?.startsWith("/p/") ? "paper" : "idea");

function build(items: CloudItem[]): Galaxy {
  const present: string[] = FIELDS.filter((f) => items.some((i) => i.field === f));
  const arms = present.length ? present : ["Other"];
  const armAngle = (f: string) => (Math.max(0, arms.indexOf(f)) / arms.length) * Math.PI * 2 + 0.6;
  const first = Math.min(...items.map((i) => i.date));
  const last = Math.max(...items.map((i) => i.date));
  const span = Math.max(last - first, DAY);
  const rhoOf = (date: number) => 0.17 + 0.78 * Math.pow(Math.min(1, Math.max(0, (date - first) / span)), 0.85);

  const stars: Star[] = items.map((item, i) => {
    const rand = seededRandom(item.id);
    const gauss = () => Math.sqrt(-2 * Math.log(rand() + 1e-9)) * Math.cos(Math.PI * 2 * rand());
    const rho = Math.min(1, Math.max(0.12, rhoOf(item.date) + gauss() * 0.02));
    const paper = kindOf(item) === "paper";
    return {
      item: i,
      hex: fieldHex(item.field),
      field: item.field,
      rho,
      theta: armAngle(item.field) + TWIST * rho + gauss() * 0.15 * (1.15 - rho),
      z: gauss() * 0.018,
      r: (paper ? 3.2 + Math.min(item.sections.length, 8) * 0.22 : 2.3) * (1 + 0.6 * (1 - Math.min(1, items.length / 40))), // fewer posts → bigger stars
      orbits: item.sections.slice(0, 10).map((name, j) => ({ name, a: rand() * Math.PI * 2, d: 0.02 + j * 0.0055, speed: (0.35 + rand() * 0.5) * (j % 2 ? -1 : 1) })),
    };
  });

  // Dust: the nebula itself. More of it along the busier arms; a little loose dust around the core.
  const rand = seededRandom(items.map((i) => i.id).join("|"));
  const gauss = () => Math.sqrt(-2 * Math.log(rand() + 1e-9)) * Math.cos(Math.PI * 2 * rand());
  const weights = arms.map((f) => 1 + items.filter((i) => i.field === f).length);
  const total = weights.reduce((a, b) => a + b, 0);
  const pickArm = () => {
    let x = rand() * total;
    for (let k = 0; k < arms.length; k++) if ((x -= weights[k]) < 0) return arms[k];
    return arms[arms.length - 1];
  };
  const dust = new Map<string, Dust[]>();
  const n = Math.min(2400, 1000 + items.length * 20);
  for (let k = 0; k < n; k++) {
    const loose = rand() < 0.14;
    const field = loose ? null : pickArm();
    const rho = loose ? Math.pow(rand(), 1.6) * 0.45 + 0.03 : Math.pow(rand(), 0.75) * 0.97 + 0.03;
    const theta = loose ? rand() * Math.PI * 2 : armAngle(field!) + TWIST * rho + gauss() * 0.24 * (1.25 - rho);
    const hex = field ? fieldHex(field) : "#93a1a1";
    const list = dust.get(hex) ?? [];
    list.push({ rho, theta, z: gauss() * 0.028 * (1.1 - rho), size: 0.6 + rand() * rand() * 1.6, alpha: 0.25 + rand() * 0.5, tw: rand() * Math.PI * 2, field });
    dust.set(hex, list);
  }

  // Clouds: soft colored haze along each arm, thicker where a field has more posts.
  const clouds: Cloud[] = [];
  arms.forEach((f, k) => {
    const m = 6 + Math.min(10, Math.round((weights[k] - 1) * 1.2));
    for (let j = 0; j < m; j++) {
      const rho = 0.15 + rand() * 0.85;
      clouds.push({ rho, theta: armAngle(f) + TWIST * rho + gauss() * 0.16, size: 90 + rand() * 90, hex: fieldHex(f), field: f });
    }
  });

  const index = new Map(items.map((item, i) => [item.id, i]));
  const links: Galaxy["links"] = [];
  items.forEach((item, i) => {
    for (const target of item.links ?? []) {
      const j = index.get(target);
      if (j !== undefined) links.push({ from: j, to: i, phase: rand() });
    }
  });

  const rings = timeTicks(first - span * 0.05, last, 5).map(({ t, label }) => ({ rho: rhoOf(t), label }));
  const order = items.map((_, i) => i).sort((a, b) => items[b].date - items[a].date);
  const papers = items.filter((i) => kindOf(i) === "paper");
  return {
    stars,
    dust,
    clouds,
    links,
    rings,
    order,
    counts: { papers: papers.length, ideas: items.length - papers.length, sections: papers.reduce((s, p) => s + p.sections.length, 0) },
  };
}

// A soft round glow in one color, drawn once and reused (much faster than canvas shadows).
const sprites = new Map<string, HTMLCanvasElement>();
function sprite(hex: string) {
  let c = sprites.get(hex);
  if (!c) {
    c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d")!;
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, hex);
    grad.addColorStop(0.25, `${hex}66`);
    grad.addColorStop(1, `${hex}00`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    sprites.set(hex, c);
  }
  return c;
}

function fit(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(s + "…").width > max) s = s.slice(0, -1);
  return s.trimEnd() + "…";
}

export default function Nebula({
  items,
  activeField,
  onPickField,
  focus,
  onPickPost,
}: {
  items: CloudItem[];
  activeField: string;
  onPickField: (field: string) => void;
  focus?: { readonly current: string | null }; // the post you're pointing at in the feed: the machine holds on it
  onPickPost?: (id: string) => boolean; // a click on a post; true when the page showed it (in the feed)
}) {
  const router = useRouter();
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [w, setW] = useState(0);
  const [hover, setHover] = useState<{ star: number; orbit?: string } | null>(null);
  const galaxy = useMemo(() => (items.length ? build(items) : null), [items]);
  const h = w < 640 ? 380 : 520;

  // Everything the animation reads without restarting.
  const live = useRef({ hover: null as { star: number; orbit?: string } | null, field: activeField, visible: true });
  useEffect(() => {
    live.current.hover = hover;
    live.current.field = activeField;
  }, [hover, activeField]);
  const placed = useRef<{ star: number; x: number; y: number; r: number }[]>([]); // where each star was last drawn
  const orbitsAt = useRef<{ star: number; name: string; x: number; y: number }[]>([]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const size = new ResizeObserver(([entry]) => setW(Math.round(entry.contentRect.width)));
    size.observe(el);
    // Stop the machine while it's scrolled out of view.
    const seen = new IntersectionObserver(([entry]) => (live.current.visible = entry.isIntersecting));
    seen.observe(el);
    return () => {
      size.disconnect();
      seen.disconnect();
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !galaxy || w === 0) return;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = w * ratio;
    canvas.height = h * ratio;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const cx = w / 2;
    const cy = h / 2 + 22;
    const RX = Math.min(w / 2 - 28, (h / 2 - 64) / TILT) * 0.88;
    const RY = RX * TILT;
    const RZ = RX * 0.55;

    let rot = 0.6; // the galaxy's turn
    let speed = still ? 0 : SPIN;
    let clock = 0; // ms the machine has been running (stops while hidden)
    let intro = still ? 1 : 0;
    let target = galaxy.order[0];
    let lockedAt = 0; // when the scanner locked onto the current target
    let lastHover: number | null = null;
    let nextScan = SCAN_EVERY;
    let step = 0; // which post in galaxy.order the scanner is on

    // The post you're pointing at: on the nebula, else its tile in the feed (star i is item i).
    const index = new Map(items.map((item, i) => [item.id, i]));
    const pointed = (): { star: number; orbit?: string } | null => {
      if (live.current.hover) return live.current.hover;
      const i = focus?.current ? index.get(focus.current) : undefined;
      if (i === undefined) return null;
      return live.current.field === "ALL" || galaxy.stars[i].field === live.current.field ? { star: i } : null;
    };

    const project = (rho: number, theta: number, z: number) => {
      const a = theta + rot;
      const s = Math.sin(a);
      return { x: cx + rho * Math.cos(a) * RX, y: cy + rho * s * RY - z * RZ, depth: s };
    };
    const ease = (u: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, u)), 3);

    const paint = () => {
      const css = getComputedStyle(document.documentElement);
      const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
      const BRIGHT = v("--color-bright", "#fdf6e3");
      const FAINT = v("--color-faint", "#586e75");
      const MUTED = v("--color-muted", "#839496");
      const ACCENT = v("--color-accent", "#ffc53d");
      const mono = v("--font-cm-mono", "ui-monospace, monospace");
      const tone = (hex: string) => hex; // field colors as they are (both themes are dark)
      const hv = pointed();
      const field = live.current.field;
      const shown = (f: string | null) => field === "ALL" || f === field;
      const t = clock;

      // The lit post: the one you point at, else the scanner's.
      if (hv) {
        if (hv.star !== lastHover) lockedAt = t;
        target = hv.star;
      } else if (lastHover !== null) {
        lockedAt = t; // you let go: the scanner picks up where it was
        target = galaxy.order[step % galaxy.order.length];
      }
      lastHover = hv ? hv.star : null;
      const related = new Set<number>([target]);
      for (const l of galaxy.links) {
        if (l.from === target) related.add(l.to);
        if (l.to === target) related.add(l.from);
      }

      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const glow = "lighter"; // light adds up on a dark page
      const grow = (rho: number) => rho * ease(intro * 1.35 - rho * 0.35); // the big bang: everything flies out from the core

      // Rings: dates around the core, labelled at the top.
      ctx.globalCompositeOperation = "source-over";
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 6]);
      ctx.font = `10.5px ${mono}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      for (const ring of galaxy.rings) {
        const rr = grow(ring.rho);
        if (rr < 0.05) continue;
        ctx.globalAlpha = 0.45;
        ctx.strokeStyle = FAINT;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rr * RX, rr * RY, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 0.8;
        ctx.fillStyle = FAINT;
        ctx.fillText(ring.label, cx, cy - rr * RY - 3);
      }
      ctx.setLineDash([]);

      // Haze.
      ctx.globalCompositeOperation = glow;
      for (const c of galaxy.clouds) {
        const p = project(grow(c.rho), c.theta, 0);
        const s = c.size * (0.85 + 0.15 * p.depth);
        ctx.globalAlpha = 0.11 * (shown(c.field) ? 1 : 0.15);
        ctx.drawImage(sprite(tone(c.hex)), p.x - s / 2, p.y - (s * 0.6) / 2, s, s * 0.6);
      }
      // The core's light.
      const flare = intro < 0.35 ? (1 - intro / 0.35) * 2.5 : 0; // a flash as the machine starts
      ctx.globalAlpha = 0.35;
      ctx.drawImage(sprite(ACCENT), cx - 90 - flare * 60, cy - 50 - flare * 30, 180 + flare * 120, 100 + flare * 60);

      // Dust, twinkling.
      for (const [hex, list] of galaxy.dust) {
        ctx.fillStyle = tone(hex);
        for (const d of list) {
          const p = project(grow(d.rho), d.theta, d.z);
          const tw = still ? 1 : 0.7 + 0.3 * Math.sin(t / 900 + d.tw);
          ctx.globalAlpha = d.alpha * tw * (0.6 + 0.4 * (p.depth + 1) / 2) * (shown(d.field) || d.field === null ? 1 : 0.12);
          ctx.fillRect(p.x, p.y, d.size, d.size);
        }
      }

      // Filaments: each idea tied to the paper it builds on, bending around the core, with light running along them.
      const pos = galaxy.stars.map((s) => project(grow(s.rho), s.theta, s.z));
      ctx.globalCompositeOperation = "source-over";
      for (const l of galaxy.links) {
        const A = pos[l.from];
        const B = pos[l.to];
        const mx = (A.x + B.x) / 2 + (cx - (A.x + B.x) / 2) * 0.3;
        const my = (A.y + B.y) / 2 + (cy - (A.y + B.y) / 2) * 0.3;
        const lit = related.has(l.from) && related.has(l.to);
        const visible = shown(galaxy.stars[l.from].field) || shown(galaxy.stars[l.to].field);
        ctx.globalAlpha = (lit ? 0.85 : 0.12) * (visible ? 1 : 0.15) * intro;
        ctx.strokeStyle = lit ? BRIGHT : tone(galaxy.stars[l.to].hex);
        ctx.lineWidth = lit ? 1.2 : 1;
        ctx.beginPath();
        ctx.moveTo(A.x, A.y);
        ctx.quadraticCurveTo(mx, my, B.x, B.y);
        ctx.stroke();
        if (still || !visible) continue;
        // a pulse and its short tail, paper → idea
        for (let k = 0; k < 4; k++) {
          const u = ((t / 3400 + l.phase) % 1) - k * 0.018;
          if (u < 0) continue;
          const x = (1 - u) * (1 - u) * A.x + 2 * (1 - u) * u * mx + u * u * B.x;
          const y = (1 - u) * (1 - u) * A.y + 2 * (1 - u) * u * my + u * u * B.y;
          ctx.globalAlpha = (lit ? 1 : 0.5) * (1 - k * 0.28) * intro;
          ctx.fillStyle = BRIGHT;
          ctx.beginPath();
          ctx.arc(x, y, 1.6 - k * 0.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // The core's wave: a ring that leaves the core every few seconds; stars flare as it passes them.
      const wave = still ? -1 : ((t % WAVE_EVERY) / WAVE_EVERY) * 1.08;
      if (wave > 0 && intro >= 1) {
        ctx.globalAlpha = Math.max(0, 1 - wave) * 0.3;
        ctx.strokeStyle = BRIGHT;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(cx, cy, wave * RX, wave * RY, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Stars, far side first. Sections circle their paper.
      const drawn: typeof placed.current = [];
      const orbitDots: typeof orbitsAt.current = [];
      const byDepth = galaxy.stars.map((_, i) => i).sort((a, b) => pos[a].depth - pos[b].depth);
      for (const i of byDepth) {
        const s = galaxy.stars[i];
        const p = pos[i];
        const near = (p.depth + 1) / 2; // 0 far … 1 near
        const flareUp = wave > 0 ? Math.max(0, 1 - Math.abs(s.rho - wave) / 0.04) : 0;
        let alpha = (0.6 + 0.4 * near) * intro;
        if (!shown(s.field)) alpha *= 0.12;
        else if (hv && !related.has(i)) alpha *= 0.35;
        const r = s.r * (0.85 + 0.3 * near) * (1 + flareUp * 0.4);
        ctx.globalCompositeOperation = glow;
        ctx.globalAlpha = alpha * (0.5 + flareUp * 0.5);
        const g = r * 6;
        ctx.drawImage(sprite(tone(s.hex)), p.x - g, p.y - g, g * 2, g * 2);
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = alpha;
        ctx.fillStyle = tone(s.hex);
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
        if (s.orbits.length) {
          ctx.fillStyle = BRIGHT;
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(0.8, r * 0.35), 0, Math.PI * 2); // a hot white centre on papers
          ctx.fill();
        }
        ctx.fillStyle = tone(s.hex);
        for (const o of s.orbits) {
          const a = o.a + (still ? 0 : (t / 1000) * o.speed);
          const q = project(grow(s.rho) + o.d * Math.cos(a), s.theta + (o.d * Math.sin(a)) / Math.max(s.rho, 0.12), s.z);
          ctx.globalAlpha = alpha * 0.85;
          ctx.beginPath();
          ctx.arc(q.x, q.y, 1.3, 0, Math.PI * 2);
          ctx.fill();
          orbitDots.push({ star: i, name: o.name, x: q.x, y: q.y });
        }
        if (shown(s.field)) drawn.push({ star: i, x: p.x, y: p.y, r });
      }
      placed.current = drawn;
      orbitsAt.current = orbitDots;

      // The rotor: the locus mark at the core, 12 dots around one, turning faster than the galaxy.
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = ACCENT;
      const spinR = 0.075 * Math.max(0.3, ease(intro * 2));
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2 + rot * 5;
        ctx.globalAlpha = 0.55 + 0.45 * ((Math.sin(a) + 1) / 2);
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * spinR * RX, cy + Math.sin(a) * spinR * RY, 1.9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, 2.6 + (still ? 0 : Math.sin(t / 420) * 0.7), 0, Math.PI * 2);
      ctx.fill();

      // HUD: what the machine is, what it holds, what it's doing.
      ctx.globalAlpha = 1;
      ctx.textBaseline = "alphabetic";
      ctx.textAlign = "left";
      ctx.font = `13px ${mono}`;
      ctx.fillStyle = BRIGHT;
      ctx.fillText("\\nebula", 4, 18);
      ctx.font = `11.5px ${mono}`;
      ctx.fillStyle = MUTED;
      const { papers, ideas, sections } = galaxy.counts;
      ctx.fillText(`${papers} papers · ${sections} sections · ${ideas} ideas`, 4, 36);
      ctx.fillStyle = FAINT;
      ctx.fillText("core = oldest · rim = newest", 4, 52);
      ctx.textAlign = "right";
      const status = still ? "still" : hv ? "holding" : "scanning";
      ctx.fillStyle = MUTED;
      ctx.fillText(status, w - 4, 18);
      const statusW = ctx.measureText(status).width;
      ctx.globalAlpha = hv || still ? 1 : 0.4 + 0.6 * Math.abs(Math.sin(t / 500));
      ctx.fillStyle = hv ? BRIGHT : ACCENT;
      ctx.beginPath();
      ctx.arc(w - 4 - statusW - 9, 14, 3, 0, Math.PI * 2);
      ctx.fill();

      if (intro < 1 || target === undefined) return;

      // The lock: a turning reticle on the target, a beam from the core when it first locks,
      // and a dashed line up to what it found, typed out letter by letter.
      const T = pos[target];
      const s = galaxy.stars[target];
      const item = items[s.item];
      const since = t - lockedAt;
      const rr = s.r + 9;
      ctx.globalAlpha = 1;
      ctx.strokeStyle = BRIGHT;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 4]);
      ctx.lineDashOffset = still ? 0 : -t / 60;
      ctx.beginPath();
      ctx.arc(T.x, T.y, rr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2 + Math.PI / 4;
        ctx.beginPath();
        ctx.moveTo(T.x + Math.cos(a) * (rr + 3), T.y + Math.sin(a) * (rr + 3));
        ctx.lineTo(T.x + Math.cos(a) * (rr + 8), T.y + Math.sin(a) * (rr + 8));
        ctx.stroke();
      }
      if (!still && !hv && since < 700) {
        ctx.globalAlpha = (1 - since / 700) * 0.7;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(T.x, T.y);
        ctx.stroke();
      }
      const labelY = 84;
      const top = T.y - rr - 10;
      if (top > labelY + 6) {
        ctx.globalAlpha = 0.9;
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        ctx.moveTo(T.x + 0.5, top);
        ctx.lineTo(T.x + 0.5, labelY + 6);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      const when = new Date(item.date);
      const orbit = hv?.star === target ? hv.orbit : undefined;
      const meta = `\\${kindOf(item)}[${item.field.toLowerCase()}] · ${MONTHS[when.getMonth()]} ${when.getDate()}`;
      const title = orbit ? `${item.title} — ${orbit}` : item.title;
      const typed = still || hv ? 1e9 : Math.floor(since / 22); // letters shown so far
      const left = T.x < w * 0.62;
      const room = left ? w - T.x - 16 : T.x - 16;
      ctx.textAlign = left ? "left" : "right";
      const tx = left ? T.x - 2 : T.x + 2;
      ctx.globalAlpha = 1;
      ctx.font = `11.5px ${mono}`;
      ctx.fillStyle = MUTED;
      const metaText = fit(ctx, meta, room);
      ctx.fillText(metaText.slice(0, typed), tx, labelY - 20);
      ctx.font = `14px ${mono}`;
      ctx.fillStyle = BRIGHT;
      const titleText = fit(ctx, title, room);
      const shownTitle = titleText.slice(0, Math.max(0, typed - metaText.length));
      ctx.fillText(shownTitle + (shownTitle.length < titleText.length && Math.floor(t / 300) % 2 ? "▍" : ""), tx, labelY);
    };

    let frame = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(50, now - last);
      last = now;
      if (live.current.visible) {
        clock += dt;
        if (intro < 1) intro = Math.min(1, intro + dt / 1800);
        // Pointing at the nebula (or a tile in the feed) slows it to a stop; letting go spins it back up.
        const holding = pointed() !== null;
        const want = holding ? 0 : SPIN;
        speed += (want - speed) * 0.06;
        rot += speed * dt;
        // The scanner moves on every few seconds (unless you're pointing at something).
        if (!holding && intro >= 1 && clock > nextScan) {
          step++;
          target = galaxy.order[step % galaxy.order.length];
          lockedAt = clock;
          nextScan = clock + SCAN_EVERY;
        }
        if (holding) nextScan = clock + SCAN_EVERY;
        paint();
      }
      frame = requestAnimationFrame(loop);
    };
    if (still) {
      paint();
      // still mode only repaints when something changes (pointing, filters, theme): see the effect below
      const repaint = () => paint();
      window.addEventListener("locus-nebula-repaint", repaint);
      window.addEventListener("locus-focus", repaint); // pointing at a tile in the feed
      return () => {
        window.removeEventListener("locus-nebula-repaint", repaint);
        window.removeEventListener("locus-focus", repaint);
      };
    }
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [galaxy, items, w, h, focus]);

  // Reduced motion: nothing animates, so repaint by hand when what's shown changes.
  useEffect(() => {
    window.dispatchEvent(new Event("locus-nebula-repaint"));
  }, [hover, activeField]);

  // The star (or orbiting section) under the pointer, within 14px.
  function hit(clientX: number, clientY: number): { star: number; orbit?: string } | null {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    let best: { star: number; orbit?: string } | null = null;
    let bestD = 14 * 14;
    for (const p of placed.current) {
      const d = (p.x - x) ** 2 + (p.y - y) ** 2 - p.r * p.r;
      if (d < bestD) {
        best = { star: p.star };
        bestD = d;
      }
    }
    for (const o of orbitsAt.current) {
      const d = (o.x - x) ** 2 + (o.y - y) ** 2 + 6; // the paper itself wins close calls
      if (d < bestD) {
        best = { star: o.star, orbit: o.name };
        bestD = d;
      }
    }
    return best;
  }

  function open(star: number) {
    const item = galaxy ? items[galaxy.stars[star].item] : undefined;
    if (!item) return;
    if (onPickPost?.(item.id)) return; // the page found it in the feed
    if (!item.href) return;
    if (item.href.startsWith("#")) document.querySelector(item.href)?.scrollIntoView({ behavior: "smooth", block: "center" });
    else router.push(item.href);
  }

  return (
    <div>
      <div ref={wrapRef} className="relative" style={{ height: h }}>
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className={hover ? "cursor-pointer" : "cursor-crosshair"}
          onPointerMove={(e) => {
            const next = hit(e.clientX, e.clientY);
            if (next?.star !== hover?.star || next?.orbit !== hover?.orbit) setHover(next);
          }}
          onPointerLeave={() => setHover(null)}
          onClick={(e) => {
            const at = hit(e.clientX, e.clientY);
            if (at) open(at.star);
          }}
        />
      </div>
      <FieldLegend items={items} activeField={activeField} onPickField={onPickField} />
    </div>
  );
}
