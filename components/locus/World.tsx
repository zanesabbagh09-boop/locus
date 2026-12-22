"use client";

import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import { useFieldColors } from "@/lib/fieldColors";
import type { Arrangement, World as TheWorld } from "@/lib/locus/map/world";
import { FOCAL } from "@/lib/locus/gl";
import { clamp, mix, type V3 } from "@/lib/locus/map/space";
import { sceneOf, type Scene } from "@/lib/locus/scene";
import { boundsOf, homeOf, nearTo, type Bounds, type Edges } from "@/lib/locus/view";
import { stageOn, type Eye } from "@/lib/locus/worldGl";
import { namer, tagger, type Box, type Naming } from "@/components/locus/tags";

// Someone's world, live: everything they've written as curves made of dots (lib/locus/map/, lib/locus/scene.ts), in
// one space you move through. One WebGL canvas, and a plain one over it for the names. Dots on black in both themes.
//
// Drag orbits (flat: pans), a scroll zooms to the pointer, a right or shift drag pans, a double click flies to what's
// under it. Arrow keys turn, with shift they pan, + and − zoom, 0 goes home. One finger orbits, two pinch and pan, a
// double tap flies. Nothing in it moves by itself; left alone for ten seconds, the view sways slowly from side to side,
// until any input. quiet: it's only looked at (a profile), and always sways. With reduced motion it's still, and the view
// jumps.
export type WorldHandle = { home: () => void; toSubject: (i: number) => void; toThing: (i: number) => void };
export type Pointed = { subject: number; thing: number }; // (−1: none)

const DRIFT = 10; // seconds
const TURN = { x: 0.0055, y: 0.0042 }; // radians a pixel
const turnTo = (from: number, to: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)); // the same way round, the short way
const between = (a: V3, b: V3, t: number): V3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export default function World({
  world,
  name,
  label,
  arrangement = "constellation",
  flat = false,
  links = false,
  labels = false,
  quiet = false,
  intro = false,
  before = null,
  lit = -1,
  open = -1,
  edges,
  keepOut,
  onPoint,
  onPick,
  onTouch,
  ref,
}: {
  world: TheWorld;
  name: string; // the core's: whose world this is
  label: string; // what the picture is, for a screen reader
  arrangement?: Arrangement;
  flat?: boolean; // on one plane, seen straight on
  links?: boolean;
  labels?: boolean; // every subject named; without it, only what's pointed at
  quiet?: boolean; // small, inside a page: it turns slowly by itself, and takes no input
  intro?: boolean; // the first visit: fly in, and every line is drawn on
  before?: Record<string, number> | null; // how many lines each subject had last time (by its key): the ones since are drawn on, and said
  lit?: number; // the subject pointed at from outside (its row in the list)
  open?: number; // the paper whose card is open: it stays named
  edges?: Edges; // how much of each side the page's own words lie over (px): the whole world is first seen clear of it
  keepOut?: () => Box[]; // and exactly where they are (px): no name goes there
  onPoint?: (at: Pointed) => void;
  onPick?: (thing: number, subject: number) => void; // pressed: a paper, or a curve (−1, −1: neither)
  onTouch?: () => void; // moved by hand
  ref?: Ref<WorldHandle>;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const over = useRef<HTMLCanvasElement>(null);
  const sums = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const [generation, setGeneration] = useState(0); // goes up when it has to start again on a fresh canvas
  const tries = useRef(0);
  const hues = useFieldColors();
  const live = useRef({ arrangement, flat, links, labels, lit, open, edges, keepOut, onPoint, onPick, onTouch, name, before });
  useEffect(() => {
    live.current = { arrangement, flat, links, labels, lit, open, edges, keepOut, onPoint, onPick, onTouch, name, before };
  });
  const moves = useRef<(WorldHandle & { recolor: () => void; uncover: (i: number) => void }) | null>(null);
  useImperativeHandle(ref, () => ({
    home: () => moves.current?.home(),
    toSubject: (i) => moves.current?.toSubject(i),
    toThing: (i) => moves.current?.toThing(i),
  }));
  useEffect(() => moves.current?.recolor(), [hues]);
  // (once its card is out)
  useEffect(() => {
    if (open < 0) return;
    const then = window.setTimeout(() => moves.current?.uncover(open), 360);
    return () => window.clearTimeout(then);
  }, [open]);
  const place = useRef<{ world: TheWorld; eye: Eye; home: boolean } | null>(null); // where you are in it (kept if the canvas has to be made again)
  const introduced = useRef(false);
  // the rule each one is drawn from, written under its name
  const equations = useMemo(
    () =>
      world.subjects.flatMap((s, i) => {
        if (!s.tex) return [];
        try {
          return [{ i, html: katex.renderToString(s.tex, { throwOnError: false, trust: false, output: "html", maxSize: 4, maxExpand: 50 }) }];
        } catch {
          return [];
        }
      }),
    [world],
  );

  useEffect(() => {
    const el = canvas.current;
    const frame = box.current;
    const pen = over.current?.getContext("2d");
    if (!el || !frame || !pen) return;
    const again = () => (tries.current++ < 4 ? setGeneration((n) => n + 1) : setFailed(true));
    const stage = stageOn(el);
    if (!stage) {
      const later = requestAnimationFrame(again);
      return () => cancelAnimationFrame(later);
    }
    const phone = Math.min(window.innerWidth, window.innerHeight) < 560;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    // (what's grown since last time, unless it's been shown already)
    const had = introduced.current ? null : live.current.before;
    const scene: Scene = sceneOf(stage, world, had ?? (intro && !introduced.current ? {} : undefined));
    const n = world.subjects.length;
    const settled = window.setTimeout(() => (tries.current = 0), 3000);
    const face = getComputedStyle(document.documentElement).getPropertyValue("--font-plex").trim() || "ui-monospace";
    const names = tagger(face);

    // ---- the frame ----
    let size = { w: 1, h: 1, dpr: 1 };
    let dirty = true; // (only what changes is drawn again)
    let bounds: Bounds;
    const homeNow = () => {
      const [e, across, down] = [live.current.edges, Math.max(size.w, 1), Math.max(size.h, 1)];
      const edges = e && { left: Math.min(0.24, e.left / across), right: Math.min(0.24, e.right / across), top: Math.min(0.2, e.top / down), bottom: Math.min(0.2, e.bottom / down) };
      return homeOf(world, at.to, size.w / size.h, { flat: live.current.flat || at.to === "shelves", edges });
    };
    const at = { from: live.current.arrangement, to: live.current.arrangement, go: 1, flat: live.current.flat ? 1 : 0, links: live.current.links ? 1 : 0 };
    const been = place.current?.world === world && !place.current.home ? place.current.eye : null;
    const c: Eye = been ?? { yaw: 0, pitch: 0, dist: 10, target: [0, 0, 0] };
    const goal: Eye = { ...c, target: [...c.target] };
    let flight: { from: Eye; to: Eye; t: number; long: number; high: number; then?: () => void } | null = null; // (high: how far it backs off on the way)
    const land = (e: Eye) => {
      Object.assign(c, { ...e, target: [...e.target] });
      Object.assign(goal, { ...e, target: [...e.target] });
    };
    const fly = (to: Eye, long?: number) => {
      dirty = true;
      const e = { ...to, yaw: turnTo(c.yaw, to.yaw), target: [...to.target] as V3 };
      if (still.matches) return land(e);
      // (from one thing to another far from it: back a little, over, and in, not straight through what's between)
      const over = Math.hypot(...e.target.map((v, k) => v - c.target[k])) / Math.max(1, c.dist, e.dist);
      const away = over + Math.abs(Math.log(e.dist / c.dist)) + Math.abs(e.yaw - c.yaw);
      flight = { from: { ...c, target: [...c.target] }, to: e, t: 0, long: long ?? clamp(0.8 + away * 0.45, 0.9, 2.2), high: clamp((over - 0.5) * 0.7) };
    };
    const measure = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const was = size;
      size = { w: Math.max(1, frame.clientWidth), h: Math.max(1, frame.clientHeight), dpr };
      for (const x of [el, pen.canvas]) {
        x.width = Math.round(size.w * dpr);
        x.height = Math.round(size.h * dpr);
      }
      dirty = true;
      const home = homeNow();
      bounds = boundsOf(world, at.to, home);
      // (a new shape of frame: what was all in view still is)
      if (!been && was.w <= 1) land(home);
      else if (atHome && !flight && Math.abs(was.w / was.h - size.w / size.h) > 0.02) land({ ...home, yaw: c.yaw });
      place.current = { world, eye: c, home: atHome };
    };
    let atHome = !been; // nobody has moved it from where it was first seen
    let idle = 0; // seconds since it was last moved by hand
    let quietly = 0; // how much of the drift there is, 0 … 1

    // ---- moving ----
    const touched = () => {
      idle = 0;
      atHome = false;
      flight = null;
      dirty = true;
      live.current.onTouch?.();
    };
    const keepIn = () => {
      goal.dist = clamp(goal.dist, bounds.dist[0], bounds.dist[1]);
      goal.pitch = clamp(goal.pitch, -1.45, 1.45);
      for (let k = 0; k < 3; k++) goal.target[k] = clamp(goal.target[k], bounds.lo[k], bounds.hi[k]);
      if (at.to === "shelves") return;
      // close to, there's always something near: in the empty black between things, the view slides to the nearest
      let least = Infinity;
      let to: V3 = [0, 0, 0];
      for (const q of [{ at: world.core.at[at.to], r: world.core.r }, ...world.subjects.map((_, i) => scene.subject(i))]) {
        const d = Math.hypot(...q.at.map((v, k) => v - goal.target[k])) - q.r;
        if (d < least) [least, to] = [d, q.at];
      }
      const room = 0.6 * goal.dist;
      if (least > room) goal.target = between(goal.target, to, (least - room) / Math.hypot(...to.map((v, k) => v - goal.target[k])));
    };
    const flatNow = () => live.current.flat;
    const orbit = (dx: number, dy: number) => {
      goal.yaw = c.yaw += dx * TURN.x;
      goal.pitch = c.pitch = clamp(c.pitch + dy * TURN.y, -1.45, 1.45);
    };
    const pan = (dx: number, dy: number) => {
      const k = c.dist / (FOCAL * (size.h / 2));
      const [sy, cy, sp, cp] = [Math.sin(c.yaw), Math.cos(c.yaw), Math.sin(c.pitch), Math.cos(c.pitch)];
      // (across the frame, and up it, in the world: the thing under the finger stays under it)
      const [ax, up] = [-dx * k, dy * k];
      goal.target = [goal.target[0] + cy * ax + sp * sy * up, goal.target[1] + cp * up, goal.target[2] + sy * ax - sp * cy * up];
      keepIn();
      c.target = [...goal.target];
    };
    const under = (x: number, y: number): V3 => {
      const k = c.dist / (FOCAL * (size.h / 2));
      const [ax, up] = [(x - size.w / 2) * k, -(y - size.h / 2) * k];
      const [sy, cy, sp, cp] = [Math.sin(c.yaw), Math.cos(c.yaw), Math.sin(c.pitch), Math.cos(c.pitch)];
      return [c.target[0] + cy * ax + sp * sy * up, c.target[1] + cp * up, c.target[2] + sy * ax - sp * cy * up];
    };
    const zoom = (by: number, x = size.w / 2, y = size.h / 2) => {
      const was = goal.dist;
      goal.dist = clamp(was * by, bounds.dist[0], bounds.dist[1]);
      goal.target = between(goal.target, under(x, y), 1 - goal.dist / was);
      keepIn();
      if (still.matches) land(goal);
    };
    const toSubject = (i: number) => {
      const spot = world.subjects[i]?.spots[at.to];
      if (!spot) return;
      scene.make(i);
      idle = 0;
      atHome = false;
      const turned = at.to !== "shelves" && !flatNow();
      const aspect = size.w / size.h;
      const from = { yaw: turned ? c.yaw : 0, pitch: turned ? clamp(c.pitch, -0.35, 0.1) : 0 };
      if (spot.box) return fly({ ...from, dist: nearTo(Math.max(spot.box[1], spot.box[0] / aspect) * 1.05), target: [...spot.at] });
      // (where its papers are, with a good part of it round them)
      const heart = scene.heart(i);
      const reach = Math.max(heart.r + 0.22 * spot.r, 0.62 * spot.r) * Math.max(1, 1 / aspect);
      fly({ ...from, dist: nearTo(reach), target: heart.at });
    };
    const toThing = (i: number) => {
      const t = world.things[i];
      if (!t) return;
      const spot = world.subjects[t.subject].spots[at.to];
      scene.make(t.subject);
      idle = 0;
      atHome = false;
      fly({ yaw: c.yaw, pitch: c.pitch, dist: Math.max(1.05, spot.r * 1.7), target: scene.thing(i).at });
    };
    const goHome = () => {
      idle = 0;
      atHome = true;
      fly(homeNow());
    };
    // a paper that its own card came to lie over: the view moves along, just enough to see it
    const uncover = (i: number) => {
      if (flight) return void (flight.then = () => uncover(i)); // (once it's there)
      if (fingers.size || live.current.open !== i || !world.things[i]) return;
      const s = scene.thing(i);
      const [x, y] = [s.x / size.dpr, s.y / size.dpr];
      const on = live.current.keepOut?.().find((b) => x > b[0] - 12 && x < b[2] + 12 && y > b[1] - 12 && y < b[3] + 12);
      if (!on) return;
      // (above a card that's as wide as the frame, beside one that isn't: on the side with more room)
      const across = on[2] - on[0] > size.w * 0.7 ? 0 : on[0] > size.w - on[2] ? on[0] - 90 - x : on[2] + 90 - x;
      const down = across ? 0 : on[1] - 70 - y;
      const k = s.z / (FOCAL * (size.h / 2));
      const [sy, cy, sp, cp] = [Math.sin(c.yaw), Math.cos(c.yaw), Math.sin(c.pitch), Math.cos(c.pitch)];
      const [ax, up] = [-across * k, down * k];
      fly({ ...c, target: [c.target[0] + cy * ax + sp * sy * up, c.target[1] + cp * up, c.target[2] + sy * ax - sp * cy * up] }, 0.7);
    };
    moves.current = { home: goHome, toSubject, toThing, uncover, recolor: () => ((dirty = true), scene.recolor()) };

    // ---- the pointer ----
    const fingers = new Map<number, { x: number; y: number }>();
    let [moved, pinch, panning] = [0, 0, false];
    let mouse: { x: number; y: number } | null = null;
    let tap = { t: 0, x: 0, y: 0 };
    const local = (e: MouseEvent) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    // the paper under a point, else the curve
    const what = (p: { x: number; y: number }, reach = 13): Pointed => {
      const { dpr } = size;
      let [thing, subject, best] = [-1, -1, Infinity];
      world.things.forEach((t, i) => {
        if (!scene.made(t.subject)) return;
        const s = scene.thing(i);
        if (s.z < 0.2) return;
        const d = Math.hypot(s.x / dpr - p.x, s.y / dpr - p.y) - Math.min(16, s.px / dpr);
        const score = d + s.z * 0.12 + (t.kind === "idea" ? 1.5 : 0);
        if (d < reach && score < best) [thing, best] = [i, score];
      });
      if (thing >= 0) return { thing, subject: world.things[thing].subject };
      best = Infinity;
      for (let i = 0; i < n; i++) {
        if (!scene.made(i)) continue;
        const s = scene.subject(i);
        const { spots, reach: [side, above, below] } = world.subjects[i];
        const b = at.to === "shelves" ? spots.shelves.box : null;
        const unit = b ? scene.place(s.at).px / dpr : 0;
        const [dx, dy, r] = [p.x - s.x / dpr, p.y - s.y / dpr, (s.px / dpr) * 0.95];
        const inside = b ? Math.abs(dx) < b[0] * unit && Math.abs(dy) < b[1] * unit : (dx / (r * side)) ** 2 + (dy / (r * (dy < 0 ? above : below))) ** 2 < 1;
        if (s.z > 0.2 && inside && s.z < best) [subject, best] = [i, s.z];
      }
      return { thing: -1, subject };
    };
    let pointed: Pointed = { thing: -1, subject: -1 };
    const point = (p: Pointed) => {
      if (p.thing === pointed.thing && p.subject === pointed.subject) return;
      pointed = p;
      dirty = true;
      el.style.cursor = p.thing >= 0 ? "pointer" : "";
      live.current.onPoint?.(p);
    };
    const flyThere = (p: { x: number; y: number }) => {
      const w = what(p);
      if (w.thing >= 0) return toThing(w.thing);
      if (w.subject >= 0) return toSubject(w.subject);
      atHome = false;
      fly({ ...c, dist: clamp(c.dist * 0.55, ...bounds.dist), target: between(c.target, under(p.x, p.y), 0.8) });
    };
    const apartNow = () => {
      const [a, b] = [...fingers.values()];
      return fingers.size === 2 ? Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) : 0; // (0: there aren't two)
    };
    const down = (e: PointerEvent) => {
      touched();
      panning = e.button === 2 || e.shiftKey || flatNow();
      el.setPointerCapture(e.pointerId);
      fingers.set(e.pointerId, local(e));
      [moved, pinch] = [0, apartNow()];
    };
    const move = (e: PointerEvent) => {
      const p = local(e);
      const was = fingers.get(e.pointerId);
      if (!was) {
        mouse = e.pointerType === "touch" ? null : p;
        return;
      }
      fingers.set(e.pointerId, p);
      const [dx, dy] = [p.x - was.x, p.y - was.y];
      moved += Math.abs(dx) + Math.abs(dy);
      if (fingers.size === 2) {
        touched();
        const [a, b] = [...fingers.values()];
        const apart = apartNow();
        zoom(pinch / apart, (a.x + b.x) / 2, (a.y + b.y) / 2);
        c.dist = goal.dist;
        c.target = [...goal.target];
        pan(dx / 2, dy / 2);
        pinch = apart;
        moved = 99;
        return;
      }
      if (moved < 4) return; // (a press isn't a drag until it moves)
      touched();
      point({ thing: -1, subject: -1 });
      if (panning || e.shiftKey) pan(dx, dy);
      else orbit(dx, dy);
    };
    const up = (e: PointerEvent) => {
      const p = fingers.get(e.pointerId);
      fingers.delete(e.pointerId);
      pinch = apartNow();
      if (!p || moved >= 6 || e.type === "pointercancel" || e.button === 2) return;
      const touch = e.pointerType === "touch";
      const t = performance.now();
      if (touch && t - tap.t < 320 && Math.hypot(p.x - tap.x, p.y - tap.y) < 30) {
        tap = { t: 0, x: 0, y: 0 };
        return flyThere(p);
      }
      tap = { t, ...p };
      const w = what(p, touch ? 24 : 13);
      if (touch) point(w);
      live.current.onPick?.(w.thing, w.subject);
    };
    const leave = () => {
      mouse = null;
      point({ thing: -1, subject: -1 });
    };
    const twice = (e: MouseEvent) => flyThere(local(e));
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      touched();
      const p = local(e);
      const by = e.deltaY * (e.deltaMode === 1 ? 16 : 1) * (e.ctrlKey ? 3 : 1); // (a pinch on a trackpad comes as small steps, with ctrl)
      zoom(Math.exp(clamp(by, -90, 90) * 0.0022), p.x, p.y);
    };
    const held = new Set<string>();
    const ARROWS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];
    const press = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (ARROWS.includes(e.key)) held.add(e.key);
      else if (e.key === "+" || e.key === "=") zoom(0.8);
      else if (e.key === "-" || e.key === "_") zoom(1.25);
      else if (e.key === "0" || e.key === "Home") goHome();
      else return;
      e.preventDefault();
      if (e.key !== "0" && e.key !== "Home") touched();
      slow = e.shiftKey;
    };
    let slow = false; // (shift: the arrows pan)
    const release = (e: KeyboardEvent) => held.delete(e.key);
    const blur = () => held.clear();
    const menu = (e: Event) => e.preventDefault(); // (a right drag pans)
    const on: [string, (e: never) => void, AddEventListenerOptions?][] = [["pointerdown", down], ["pointermove", move], ["pointerup", up], ["pointercancel", up], ["pointerleave", leave], ["dblclick", twice], ["wheel", wheel, { passive: false }], ["keydown", press], ["keyup", release], ["blur", blur], ["contextmenu", menu]];
    if (!quiet) for (const [type, f, how] of on) el.addEventListener(type, f as EventListener, how);
    let dropped = 0;
    const lost = (e: Event) => {
      e.preventDefault();
      dropped = window.setTimeout(again, 400);
    };
    el.addEventListener("webglcontextlost", lost);

    // ---- the names ----
    const naming = namer(scene, live.current.name, face);
    const newOnes = new Map<number, string>();
    if (had && !intro)
      world.subjects.forEach((s, i) => {
        const more = s.lines - (had[s.key] ?? 0);
        if (more > 0) newOnes.set(i, s.key in had ? `% ${s.name}: ${more} more ${more === 1 ? "line" : "lines"}` : `% new: ${s.name}`);
      });
    let sayNew = newOnes.size ? 5 : 0; // seconds left of saying what's new
    const sumSizes = new Map<number, [number, number]>(); // how big each subject's equation is, set
    const say = (dt: number, shown: number) => {
      const { w, h, dpr } = size;
      const l = live.current;
      const px = !phone ? 10.5 : quiet ? 8.5 : 9.5;
      for (const [k, { i }] of equations.entries()) {
        const node = sums.current?.children[k] as HTMLElement | undefined;
        if (node?.offsetWidth && !sumSizes.has(i)) sumSizes.set(i, [node.offsetWidth, node.offsetHeight]);
      }
      const how: Naming = { w, h, dpr, px, to: at.to, go: at.go, shown, hang: sumSizes, few: phone, labels: l.labels, lit: pointed.subject >= 0 && pointed.thing < 0 ? pointed.subject : l.lit, thing: pointed.thing, open: l.open, fresh: sayNew > 0 && drawn > 0 ? newOnes : undefined };
      pen.setTransform(dpr, 0, 0, dpr, 0, 0);
      pen.clearRect(0, 0, w, h);
      naming.wall(pen, how);
      names.draw(pen, naming.tags(how), { w, h, px, dt: still.matches ? Infinity : dt, out: l.keepOut?.(), rounds: naming.rounds(how), shy: quiet });
      // each equation, under its name
      for (const [k, { i }] of equations.entries()) {
        const node = sums.current?.children[k] as HTMLElement | undefined;
        if (!node) continue;
        const corner = names.hangOf(`s${i}`);
        node.style.opacity = corner ? String(shown) : "0";
        if (corner) node.style.transform = `translate(${corner[0].toFixed(1)}px, ${corner[1].toFixed(1)}px)`;
      }
    };

    // ---- the loop ----
    let raf = 0;
    let last = 0;
    let swaying = 0; // how long it has swayed
    let settling = 0;
    let wanted = "";
    let seen = true;
    let working = true; // there was more of it to make, the last time round
    let drawn = still.matches ? 1 : 0; // how much of the new lines is drawn
    let [lit, lift] = [-1, 0]; // the subject the rest have stepped back from, and how far
    let framed = live.current.edges;
    let shown = intro && !introduced.current && !still.matches ? 0 : 1; // how much the names show
    const start = () => {
      measure();
      if (intro && !introduced.current && !still.matches) {
        // from far off, all of it; then in toward the core
        const home = homeNow();
        land({ yaw: home.yaw - 1.15, pitch: home.pitch - 0.35, dist: home.dist * 3.4, target: [...home.target] });
        fly(home, 3);
        atHome = true;
      }
    };
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (!seen) return void (last = now);
      const gap = last ? now - last : 16;
      const dt = Math.min(0.05, gap / 1000);
      last = now;
      const calm = still.matches;
      idle += dt;

      // a new arrangement, or flat, or links: gone to, not jumped to
      const want = live.current;
      if (want.arrangement !== at.to && at.go >= 1) {
        [at.from, at.to, at.go] = [at.to, want.arrangement, calm ? 1 : 0];
        bounds = boundsOf(world, at.to, homeNow());
        goHome();
        if (flight) flight.long = 1.7;
      } else if (want.arrangement === at.from && want.arrangement !== at.to) {
        [at.from, at.to, at.go] = [at.to, at.from, 1 - at.go]; // (back again, from wherever it had got to)
        bounds = boundsOf(world, at.to, homeNow());
        goHome();
      }
      if (at.go < 1) at.go = Math.min(1, at.go + dt / 1.9);
      if (framed !== want.edges) {
        framed = want.edges;
        if (atHome) goHome(); // (a panel came or went: all of it is still seen clear of them)
      }
      const flatTo = want.flat ? 1 : 0;
      if (flatWas !== want.flat) {
        flatWas = want.flat;
        goHome();
      }
      const soon = (from: number, to: number, k: number) => (calm || Math.abs(to - from) < 0.002 ? to : from + (to - from) * (1 - Math.exp(-dt * k)));
      const before = [at.go, at.flat, at.links].join();
      at.flat = soon(at.flat, flatTo, 5);
      at.links = soon(at.links, want.links ? 1 : 0, 6);
      if (before !== [1, at.flat, at.links].join()) dirty = true;

      // where it's seen from
      if (flight) {
        flight.t = Math.min(1, flight.t + dt / flight.long);
        const k = easeInOut(flight.t);
        const { from, to } = flight;
        c.yaw = mix(from.yaw, to.yaw, k);
        c.pitch = mix(from.pitch, to.pitch, k);
        c.dist = Math.exp(mix(Math.log(from.dist), Math.log(to.dist), k)) * (1 + flight.high * Math.sin(Math.PI * k));
        c.target = between(from.target, to.target, k);
        Object.assign(goal, { ...c, target: [...c.target] });
        if (flight.t >= 1) {
          const { then } = flight;
          flight = null;
          then?.();
        }
        dirty = true;
      } else {
        if (held.size) {
          idle = 0;
          const [x, y] = [(held.has("ArrowRight") ? 1 : 0) - (held.has("ArrowLeft") ? 1 : 0), (held.has("ArrowDown") ? 1 : 0) - (held.has("ArrowUp") ? 1 : 0)];
          if (slow || flatNow()) pan(-x * 620 * dt, -y * 620 * dt);
          else orbit(x * 260 * dt, y * 200 * dt);
          dirty = true;
        }
        const k = calm ? 1 : 1 - Math.exp(-dt * 10);
        if (Math.abs(goal.dist - c.dist) > c.dist * 0.0004 || Math.hypot(...goal.target.map((v, j) => v - c.target[j])) > c.dist * 0.0004) dirty = true;
        c.dist += (goal.dist - c.dist) * k;
        c.pitch += (goal.pitch - c.pitch) * k;
        c.target = between(c.target, goal.target, k);
        // left alone, it sways: a little to one side and back, so every curve keeps its face to you
        const drifting = !calm && (quiet ? idle > 1.5 : idle > DRIFT) && !fingers.size && !flatNow() && at.to !== "shelves";
        quietly += ((drifting ? 1 : 0) - quietly) * (1 - Math.exp(-dt * 0.9));
        if (quietly > 0.01) {
          swaying += dt * quietly;
          c.yaw += (at.to === "timeline" ? 0.02 : 0.04) * Math.cos(swaying * 0.16) * quietly * dt;
          dirty = true;
        }
        goal.yaw = c.yaw;
      }

      // more of it, made and cast
      const busy = scene.work(8);
      if (busy || working) dirty = true; // (and once more after the last of it)
      working = busy;
      if (sayNew > 0 && !flight) [sayNew, dirty] = [sayNew - dt, true];
      if (drawn < 1 && (!flight || flight.t > 0.4)) [drawn, dirty] = [Math.min(1, drawn + dt / 1.6), true];
      const to = quiet ? -1 : pointed.subject >= 0 ? pointed.subject : want.lit;
      if (to >= 0) lit = to;
      const lifted = soon(lift, to >= 0 ? 1 : 0, 10);
      if (lifted !== lift) [lift, dirty] = [lifted, true];
      if (!flight) introduced.current = true; // (it's landed, or someone took over)
      if (shown < 1 && (!flight || flight.t > 0.62)) [shown, dirty] = [Math.min(1, shown + dt * 1.6), true];
      const asks = [want.lit, want.open, want.name, want.labels].join();
      if (asks !== wanted) [wanted, dirty] = [asks, true];
      if (mouse && !fingers.size && !flight) point(what(mouse));
      if (!dirty && settling <= 0) return;
      settling = dirty ? 0.6 : settling - dt; // (the names slide to where they're going a little after the view has stopped)
      dirty = false;

      if (place.current) place.current.home = atHome;
      const { w, h, dpr } = size;
      const points = scene.draw({ eye: c, w: w * dpr, h: h * dpr, dpr, from: at.from, to: at.to, go: at.go, flat: at.flat, links: at.links, hot: pointed.thing >= 0 ? pointed.thing : want.open, lit, lift, drawn });
      say(dt, shown);
      if (process.env.NODE_ENV !== "production") Object.assign(el.dataset, { points: String(points), eye: [c.yaw, c.pitch, c.dist, ...c.target].map((v) => v.toFixed(3)).join(" "), settled: !flight && at.go >= 1 && !busy ? "1" : "", things: world.things.slice(0, 40).map((_, i) => scene.thing(i)).map((q) => `${Math.round(q.x / dpr)},${Math.round(q.y / dpr)}`).join(" "), you: [scene.core()].map((q) => `${Math.round(q.x / dpr)},${Math.round(q.y / dpr)}`)[0], subjects: world.subjects.map((_, i) => scene.subject(i)).map((q) => `${Math.round(q.x / dpr)},${Math.round(q.y / dpr)}`).join(" "), names: names.all().map(([id, b]) => `${id}:${b.map(Math.round).join(",")}`).join(" ") }); // (for the tests)
    };
    let flatWas = live.current.flat;
    start();
    scene.work(30);
    raf = requestAnimationFrame(draw);
    const resized = new ResizeObserver(measure);
    resized.observe(frame);
    const watching = new IntersectionObserver((all) => (seen = all[all.length - 1].isIntersecting)); // (off screen, it rests)
    watching.observe(frame);
    const changed = () => (dirty = true);
    still.addEventListener("change", changed);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(settled);
      window.clearTimeout(dropped);
      resized.disconnect();
      watching.disconnect();
      still.removeEventListener("change", changed);
      for (const [type, f] of on) el.removeEventListener(type, f as EventListener);
      el.removeEventListener("webglcontextlost", lost);
      moves.current = null;
      scene.dispose();
      stage.dispose();
    };
  }, [world, generation, quiet]); // eslint-disable-line react-hooks/exhaustive-deps -- (the rest is read as it changes, through live)
  // Put away (its page left, or kept in the background), the picture is given back at once: a browser only keeps so
  // many. Coming back starts on a fresh canvas.
  useEffect(() => {
    const el = canvas.current;
    return () => el?.getContext("webgl")?.getExtension("WEBGL_lose_context")?.loseContext();
  }, [generation]);

  return (
    <div ref={box} className={`absolute inset-0 overflow-hidden bg-black ${quiet ? "pointer-events-none" : "touch-none"}`}>
      <canvas
        key={generation}
        ref={canvas}
        role="img"
        aria-label={label}
        tabIndex={quiet ? undefined : 0}
        aria-keyshortcuts={quiet ? undefined : "ArrowUp ArrowDown ArrowLeft ArrowRight + - 0"}
        className={`absolute inset-0 h-full w-full cursor-grab outline-none active:cursor-grabbing focus-visible:outline-1 focus-visible:-outline-offset-2 focus-visible:outline-white/60 ${failed ? "hidden" : ""}`}
      />
      <canvas ref={over} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />
      <div ref={sums} aria-hidden="true" className="pointer-events-none absolute inset-0 text-white">
        {equations.map(({ i, html }) => (
          <div key={i} className="absolute left-0 top-0 max-w-[300px] whitespace-nowrap bg-black/80 px-1.5 py-1 text-[12px] opacity-0" dangerouslySetInnerHTML={{ __html: html }} />
        ))}
      </div>
      {failed && <p className="locus-meta absolute inset-0 grid place-items-center px-6 text-center text-soft">% this browser can&rsquo;t draw it (it needs WebGL). everything in it is listed below.</p>}
    </div>
  );
}
