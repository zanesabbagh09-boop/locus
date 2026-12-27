"use client";

import { useRef, useState } from "react";
import FilterRow from "@/components/FilterRow";
import { FIELDS } from "@/lib/fields";
import Stage, { rng, type Frame, type Scene } from "./Stage";

// /about's five moving graphs, one hand for all: a point is a thing, a thin line joins two, a small name only where it's
// needed. All of it is made up for the page and says so ("(sample)"); each shows something the site does.
const TAU = Math.PI * 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (v: number) => {
  const x = clamp(v, 0, 1);
  return x * x * (3 - 2 * x);
};

// ---------- drafts: points kept inside a ring; now and then one is published, and leaves ----------
function drafts(): Scene {
  const r = rng(7);
  type Dot = { a: number; d: number; sa: number; sd: number; out: number; f: number };
  const dots: Dot[] = Array.from({ length: 42 }, (_, i) => ({ a: r() * TAU, d: 0.86 * Math.sqrt(r()), sa: (r() - 0.5) * 0.7, sd: r() * TAU, out: -1, f: i % FIELDS.length }));
  const gone: { f: number; t: number }[] = Array.from({ length: 17 }, () => ({ f: Math.floor(r() * FIELDS.length), t: -9 })); // (some are out already)
  let next = 1.6;
  let turn = 0;
  return ({ w, h, t, dt, dot, line, word, field, paper, soft, rule }: Frame) => {
    const narrow = w < 640;
    const R = narrow ? Math.min(w * 0.3, h * 0.25) : h * 0.4;
    const [cx, cy] = narrow ? [w / 2, h * 0.26] : [w * 0.27, h / 2];
    // where what's published goes: rows of dots, filled in order
    const cols = narrow ? 12 : 14;
    const gap = narrow ? (w - 24) / cols : Math.min(34, (w * 0.46) / cols);
    const slot = (n: number) => (narrow ? { x: 12 + gap / 2 + (n % cols) * gap, y: h * 0.76 + Math.floor(n / cols) * 24 } : { x: w * 0.52 + (n % cols) * gap, y: cy - 60 + Math.floor(n / cols) * 34 });
    const room = cols * (narrow ? 4 : 5);

    for (let i = 0; i < 120; i++) dot(cx + R * Math.cos((i / 120) * TAU + t * 0.03), cy + R * Math.sin((i / 120) * TAU + t * 0.03), 1.1, rule);
    if (t > next) {
      next = t + 1.5;
      if (gone.length >= room) gone.length = 0;
      const d = dots[turn++ % dots.length];
      if (d.out < 0) d.out = 0;
    }
    let order = 0;
    for (const d of dots) {
      d.a += d.sa * dt;
      const dist = R * clamp(d.d + 0.07 * Math.sin(t * 0.8 + d.sd), 0, 0.93);
      const [x, y] = [cx + dist * Math.cos(d.a), cy + dist * Math.sin(d.a)];
      if (d.out < 0) {
        dot(x, y, 2.6, soft, 0.9);
        continue;
      }
      d.out += dt / 1.3;
      const to = slot(gone.length + order++);
      const m = smooth(d.out);
      const [px, py] = [x + (to.x - x) * m, y + (to.y - y) * m - (narrow ? 0 : Math.sin(m * Math.PI) * 46)];
      line(x, y, px, py, field(d.f), 0.35 * (1 - m));
      dot(px, py, 2.6 + 2 * m, field(d.f));
      if (d.out >= 1) {
        gone.push({ f: d.f, t });
        d.out = -1; // (a new draft takes its place)
        d.a = r() * TAU;
      }
    }
    gone.forEach((g, n) => {
      const at = slot(n);
      dot(at.x, at.y, 4.6, field(g.f));
      const age = t - g.t;
      if (age < 0.9) {
        // (it lands: one thin ring, once)
        dot(at.x, at.y, 4.6 + 9 * smooth(age / 0.9), field(g.f), 0.22 * (1 - age / 0.9));
      }
    });
    word("drafts", cx, cy + R + 22, soft, "center");
    word("published", narrow ? w / 2 : slot(0).x - 4, narrow ? h * 0.76 - 26 : slot(0).y - 34, paper, narrow ? "center" : "left");
  };
}
export const DraftsGraph = () => <Stage make={drafts} caption="your work (sample)" label="Grey dots, the drafts, move about inside a ring. Now and then one takes its field's color, leaves the ring and joins the published ones." />;

// ---------- versions: a paper's length as it's written, always moving on; a larger dot where a version went out ----------
function versions(): Scene {
  const r = rng(21);
  const STEP = 0.16; // seconds between edits
  const pts: { v: number; ver: number }[] = [];
  let [value, version, wait, since] = [0.3, 0, 12, 0];
  let push = 1;
  const edit = () => {
    if (r() < 0.07) push = r() < 0.32 ? -0.7 : 1; // (writing, then a stretch of cutting)
    value = clamp(value + push * r() * 0.022 + (0.5 - value) * 0.035, 0.08, 0.92);
    let ver = 0;
    if (--wait <= 0) [ver, wait] = [++version, 24 + Math.floor(r() * 26)];
    pts.push({ v: value, ver });
    if (pts.length > 400) pts.shift();
  };
  for (let i = 0; i < 260; i++) edit();
  return ({ pen, w, h, dt, dot, line, word, paper, soft, rule, field, pointer }: Frame) => {
    since += dt;
    while (since > STEP) {
      since -= STEP;
      edit();
    }
    const gap = w < 640 ? 5 : 7;
    const [top, foot, right] = [40, h - 34, w - 26];
    const X = (i: number) => right - (pts.length - 1 - i) * gap - (since / STEP) * gap;
    const Y = (v: number) => foot - v * (foot - top);
    line(0, foot, w, foot, rule);
    pen.beginPath();
    pts.forEach((p, i) => (i ? pen.lineTo(X(i), Y(p.v)) : pen.moveTo(X(i), Y(p.v))));
    pen.strokeStyle = paper;
    pen.stroke();
    let hot = -1;
    pts.forEach((p, i) => {
      if (p.ver && pointer && Math.abs(X(i) - pointer.x) < 26) hot = i;
    });
    pts.forEach((p, i) => {
      const [x, y] = [X(i), Y(p.v)];
      if (x < -20) return;
      if (!p.ver) return void (i % 2 || dot(x, y, 1.6, soft));
      for (let yy = y + 10; yy < foot; yy += 7) dot(x, yy, 0.8, rule);
      dot(x, y, i === hot ? 7 : 5, field(0));
      word(`v${p.ver}`, x, y - 18, i === hot ? paper : soft, "center", smooth(x / 40));
    });
    const last = pts[pts.length - 1];
    dot(X(pts.length - 1), Y(last.v), 3, paper);
    word("words", 0, 12, soft);
    word("now", w, h - 12, soft, "right");
  };
}
export const VersionsGraph = () => <Stage make={versions} caption="one paper, as it changes (sample)" label="A line for a paper's length moves steadily to the left as it's written. A larger numbered dot marks each version that was published." />;

// ---------- the map: papers, and which cite or build on which. It grows, it drifts, and a dot can be dragged ----------
const TITLES = ["On the Basel problem", "Bounds for elliptic curves", "Counting spin glasses", "Toward learned indexes", "Remarks on price stickiness", "The shape of a coral reef", "Memory after sleep", "On vagueness", "Notes on bell ringing", "A shorter proof of the lemma", "Heat in cities", "Matching markets, briefly", "Primes in short intervals", "What a cell counts", "Attention and error", "Rules and exceptions"];
function map(): Scene {
  const r = rng(5);
  const MOST = 72;
  type Node = { x: number; y: number; vx: number; vy: number; f: number; deg: number; born: number; name: string; drift: number };
  const nodes: Node[] = [];
  const links: [number, number][] = [];
  const signals: { l: number; t: number }[] = [];
  let [next, spark] = [0, 2];
  let held = -1;
  const add = (t: number) => {
    const i = nodes.length;
    let on = -1;
    if (i) {
      // it joins something already joined to a lot, more often than not
      const ends = links.flat();
      on = ends.length && r() < 0.68 ? ends[Math.floor(r() * ends.length)] : Math.floor(r() * i);
    }
    const a = r() * TAU;
    const from = on < 0 ? { x: 0, y: 0 } : nodes[on];
    nodes.push({ x: from.x + 30 * Math.cos(a), y: from.y + 30 * Math.sin(a), vx: 0, vy: 0, f: on >= 0 && r() < 0.62 ? nodes[on].f : Math.floor(r() * FIELDS.length), deg: 0, born: t, name: TITLES[i % TITLES.length], drift: r() * TAU });
    const join = (k: number) => {
      links.push([i, k]);
      nodes[i].deg++;
      nodes[k].deg++;
    };
    if (on >= 0) join(on);
    if (i > 6 && r() < 0.3) {
      const k = Math.floor(r() * i);
      if (k !== on) join(k);
    }
  };
  return ({ w, h, t, dt, pointer, dot, line, word, paper, soft, rule, field, ground, pen }: Frame) => {
    if (nodes.length < MOST && t >= next) {
      add(t);
      next = t + (nodes.length < 14 ? 0.08 : 0.32);
    }
    const near = Math.sqrt((w * h) / MOST);
    const [rest, push] = [near * 0.74, near * near * 9];
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      for (let k = i + 1; k < nodes.length; k++) {
        const b = nodes[k];
        const [dx, dy] = [a.x - b.x, a.y - b.y];
        const d2 = Math.max(80, dx * dx + dy * dy);
        const f = push / d2 / Math.sqrt(d2);
        a.vx += dx * f * dt * 10;
        a.vy += dy * f * dt * 10;
        b.vx -= dx * f * dt * 10;
        b.vy -= dy * f * dt * 10;
      }
      // (held loosely to the middle, more firmly up and down than across; and never quite at rest)
      a.vx += (-a.x * 0.34 * (h / w) + Math.cos(t * 0.35 + a.drift) * 13) * dt * 3;
      a.vy += (-a.y * 0.42 * (w / h) * 1.1 + Math.sin(t * 0.29 + a.drift * 2) * 13) * dt * 3;
    }
    for (const [i, k] of links) {
      const [a, b] = [nodes[i], nodes[k]];
      const [dx, dy] = [b.x - a.x, b.y - a.y];
      const d = Math.max(1, Math.hypot(dx, dy));
      const f = ((d - rest) / d) * dt * 14;
      a.vx += dx * f;
      a.vy += dy * f;
      b.vx -= dx * f;
      b.vy -= dy * f;
    }
    const at = pointer && { x: pointer.x - w / 2, y: pointer.y - h / 2 };
    let hot = held;
    if (at && held < 0) {
      let best = 24 * 24;
      nodes.forEach((n, i) => {
        const d = (n.x - at.x) ** 2 + (n.y - at.y) ** 2;
        if (d < best) [best, hot] = [d, i];
      });
    }
    held = pointer?.down ? hot : -1;
    const calm = Math.exp(-dt * 3.4);
    nodes.forEach((n, i) => {
      if (i === held && at) return void Object.assign(n, { x: at.x, y: at.y, vx: 0, vy: 0 });
      n.vx *= calm;
      n.vy *= calm;
      n.x = clamp(n.x + n.vx * dt, 12 - w / 2, w / 2 - 12);
      n.y = clamp(n.y + n.vy * dt, 12 - h / 2, h / 2 - 12);
    });
    if (t > spark && links.length) {
      spark = t + 0.7;
      signals.push({ l: Math.floor(r() * links.length), t });
    }

    const kin = new Set<number>(hot >= 0 ? [hot] : []);
    if (hot >= 0) for (const [i, k] of links) if (i === hot || k === hot) kin.add(i).add(k);
    const [ox, oy] = [w / 2, h / 2];
    for (const [i, k] of links) {
      const [a, b] = [nodes[i], nodes[k]];
      const mine = i === hot || k === hot;
      const m = smooth((t - a.born) / 0.6);
      line(b.x + ox, b.y + oy, b.x + (a.x - b.x) * m + ox, b.y + (a.y - b.y) * m + oy, mine ? paper : soft, mine ? 0.9 : hot >= 0 ? 0.14 : 0.4);
    }
    // a citation, on its way
    for (let s = signals.length - 1; s >= 0; s--) {
      const age = (t - signals[s].t) / 1.1;
      if (age > 1) signals.splice(s, 1);
      else {
        const [a, b] = links[signals[s].l].map((i) => nodes[i]);
        dot(a.x + (b.x - a.x) * smooth(age) + ox, a.y + (b.y - a.y) * smooth(age) + oy, 1.9, paper, hot >= 0 ? 0.2 : 1);
      }
    }
    nodes.forEach((n, i) => {
      const size = (2.8 + 1.5 * Math.sqrt(n.deg)) * smooth((t - n.born) / 0.5);
      dot(n.x + ox, n.y + oy, size, field(n.f), hot >= 0 && !kin.has(i) ? 0.22 : 1);
    });
    if (hot >= 0) {
      const n = nodes[hot];
      const wide = pen.measureText(n.name).width;
      const x = clamp(n.x + ox + 16, 4, w - wide - 8);
      const y = n.y + oy < 34 ? n.y + oy + 26 : n.y + oy - 22;
      pen.fillStyle = ground;
      pen.fillRect(x - 5, y - 11, wide + 10, 22);
      word(n.name, x, y, paper);
    }
    void rule;
  };
}
export const MapGraph = () => <Stage make={map} tall settle={34} caption="papers and what they cite (sample). drag one" label="A web of dots, one for each paper, in its field's color, joined by thin lines where one cites another. It grows and drifts. Pointing at a dot names it and lights what it's joined to." />;

// ---------- fields: a loose crowd; the chosen field gathers in the middle and the rest step back ----------
function crowd(chosen: () => number): Scene {
  const r = rng(11);
  const PER = 34;
  const all = Array.from({ length: PER * FIELDS.length }, (_, i) => ({ f: i % FIELDS.length, n: Math.floor(i / FIELDS.length), a: r() * TAU, d: Math.sqrt(r()), s: 0.03 + 0.05 * r(), p: r() * TAU, m: 0 }));
  return ({ pen, w, h, t, dt, dot, word, field, ground }: Frame) => {
    const on = chosen();
    const [cx, cy] = [w / 2, h / 2 - 8];
    const disc = Math.min(w, h) * 0.235;
    for (const d of all) {
      d.m += ((d.f === on ? 1 : 0) - d.m) * (1 - Math.exp(-dt * (1.5 + (d.n % 7) * 0.3)));
      d.a += d.s * dt;
      // the crowd: round the whole frame, leaving the middle to whoever is chosen
      const out = 0.56 + 0.44 * d.d;
      const x0 = cx + (w / 2 - 10) * out * Math.cos(d.a) + 7 * Math.sin(t * 0.7 + d.p);
      const y0 = cy + (h / 2 - 16) * out * Math.sin(d.a) + 7 * Math.cos(t * 0.6 + d.p);
      const k = disc * Math.sqrt((d.n + 0.5) / PER);
      const turn = d.n * GOLDEN + t * 0.16;
      const m = smooth(d.m);
      dot(x0 + (cx + k * Math.cos(turn) - x0) * m, y0 + (cy + k * Math.sin(turn) - y0) * m, 2.3 + 2.7 * m, field(d.f), 0.42 + 0.58 * m);
    }
    const wide = pen.measureText(FIELDS[on]).width + 16;
    pen.fillStyle = ground;
    pen.fillRect(cx - wide / 2, cy + disc + 14, wide, 24);
    word(FIELDS[on].toLowerCase(), cx, cy + disc + 26, field(on), "center");
  };
}
const EACH = 4; // seconds a field has the middle, until one is picked
export function FieldsGraph() {
  const [picked, setPicked] = useState<number | null>(null);
  const pick = useRef<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [make] = useState(() => () => {
    const began = performance.now();
    return crowd(() => pick.current ?? Math.floor((performance.now() - began) / 1000 / EACH) % FIELDS.length);
  });
  return (
    <div ref={box}>
      <Stage make={make} settle={5} caption="a week of papers (sample)" label="A loose crowd of dots in eight colors, one color for each field. The chosen field's dots gather in the middle and the others step back." />
      <FilterRow label="Bring one field forward" chosen={picked === null ? null : FIELDS[picked]} className="locus-fields mt-4">
        {FIELDS.map((f, i) => (
          <button
            key={f}
            type="button"
            aria-pressed={picked === i}
            onClick={() => {
              const now = picked === i ? null : i;
              setPicked(now);
              pick.current = now;
              box.current?.querySelector("[data-stage]")?.dispatchEvent(new Event("told"));
            }}
          >
            {f.toLowerCase()}
          </button>
        ))}
      </FilterRow>
    </div>
  );
}

// ---------- readers: a stream through four gates; at each, some go no further ----------
const GATES = ["shown", "opened", "read", "followed"];
const STAY = [1, 0.62, 0.55, 0.34]; // how many of those who come to a gate go through it
function readers(): Scene {
  const r = rng(3);
  type Dot = { x: number; y: number; v: number; gate: number; fall: number; vy: number; p: number };
  const dots: Dot[] = [];
  const count = [0, 0, 0, 0];
  let next = -99;
  let began = false;
  return ({ w, h, t, dt, dot, word, paper, soft, rule, field }: Frame) => {
    const narrow = w < 640;
    const gate = (g: number) => w * (0.1 + 0.265 * g);
    const [top, foot] = [58, h - 12];
    const mid = (top + foot) / 2;
    const step = (dt: number, t: number) => {
      if (t > next) {
        next = t + 0.075;
        dots.push({ x: -0.06, y: (r() + r() + r()) / 1.5 - 1, v: 0.085 + 0.05 * r(), gate: 0, fall: 0, vy: 0, p: r() * TAU });
      }
      for (let i = dots.length - 1; i >= 0; i--) {
        const d = dots[i];
        if (d.fall) {
          d.fall += dt / 1.4;
          d.vy += dt * 0.5;
          d.y += d.vy * dt;
          d.x += d.v * 0.35 * dt;
        } else {
          d.x += d.v * dt;
          if (d.gate < 4 && d.x >= 0.1 + 0.265 * d.gate) {
            if (r() < STAY[d.gate]) count[d.gate++]++;
            else d.fall = 0.001;
          }
        }
        if (d.fall > 1 || d.x > 1.05) dots.splice(i, 1);
      }
    };
    if (!began) {
      // (it's under way when you first see it)
      began = true;
      for (let s = 0; s < 400; s++) step(0.03, s * 0.03 - 12);
      next = t;
    }
    step(dt, t);
    GATES.forEach((name, g) => {
      for (let y = top; y < foot; y += 8) dot(gate(g), y, 1, rule);
      const align = narrow && g === 0 ? "left" : narrow && g === 3 ? "right" : "center";
      const x = align === "left" ? 0 : align === "right" ? w : gate(g);
      word(name, x, 12, soft, align);
      word(count[g].toLocaleString("en-US"), x, 34, paper, align);
    });
    for (const d of dots) {
      const spread = (foot - top) * 0.4 * (1 - 0.13 * d.gate);
      const y = mid + d.y * spread + 5 * Math.sin(t + d.p);
      if (y > foot) continue;
      dot(d.x * w, y, 2.3 + 0.5 * d.gate, d.fall ? soft : d.gate === 4 ? field(0) : paper, d.fall ? 0.7 * (1 - d.fall) : 0.45 + 0.13 * d.gate);
    }
  };
}
export const ReadersGraph = () => <Stage make={readers} settle={1} caption="one paper's readers (sample)" label="Dots stream from left to right through four gates: shown, opened, read and followed. At each gate some fall away, and a count of those who passed goes up." />;
