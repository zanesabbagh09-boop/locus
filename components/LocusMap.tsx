"use client";

import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from "react";
import { FORM, PLACES, sapRoute, type Layout, type LocusModel, type V3 } from "@/lib/locus/build";
import type { FieldForm, FormShape } from "@/lib/locus/shape";
import { dayInk, dayText } from "@/lib/locus/dayColor";
import { isDay, useTheme } from "@/lib/useTheme";

// A locus, drawn: every point of the model as a soft dot of light (WebGL, one draw call), on black.
// Drag to turn it, scroll or pinch to move in and out, press a point to pick the thing it belongs to.
// Changing the arrangement moves every point to its new place; the time cursor (`now`) shows only what
// existed by then. Words on the map, the ring round the picked thing and the name under the pointer are
// ordinary elements, moved to follow their points each frame. Sparks that travel up the stem are drawn on a
// second, flat canvas.
// The same map is used small (`mode`): "embed" turns when dragged but leaves the page's scrolling alone (it zooms
// only to a pinch, or a scroll with ctrl or ⌘ held, which is what a trackpad's pinch sends), "still" just turns by itself.
// Besides the plant the model is built as, it takes another arrangement (lib/locus/shape.ts: only the dot kit's Field
// has one): a FormShape says where each point goes, how it looks and moves there, and what color the dust is; the
// points travel to it and back. Each point carries where it's coming from and going to (place, look, motion, color), mixed in the shader.
// "field" is the dot kit's cloud (components/dots/Field.tsx): seen flat from the front, it doesn't turn or zoom and
// leaves the page's scrolling alone; it leans a little toward the pointer, the dust near the pointer stirs, and a
// few points (and the one pointed at) are named at the end of a thin leader line.
// "world" is a person's \locus (lib/locus/scene.ts): the plant in the middle of the world it grew, all of it points on
// black (in both themes), moved through in 3D. Drag orbits round what's looked at, scroll zooms toward the pointer,
// a right or shift drag (or two fingers) pans, a double click flies to what's there; w a s d or the arrows move, q and
// e go down and up, + and - zoom, 0 goes home. Left alone for 10 seconds it slowly circles. It can't go under the
// ground or off into the black. What's pointed at lights up as a whole and is named on a leader line, as a field
// names a dot.
type Shown = Layout | FieldForm; // what the map can be asked to show
const isLayout = (form: string): form is Layout => form === "plant";
export type LocusCallout = { i: number; text: string }; // a point named at the end of a leader line
const CALLOUTS = 8; // at most this many, besides the one pointed at

const FOCAL = 2.4;
type Camera = { target: V3; dist: number; pitch: number };
const CAMERA: Record<Layout, Camera> = {
  plant: { target: [0, -0.05, 0], dist: 8.7, pitch: 0.16 },
};
// Half the width the plant needs: on a narrow screen the view stands further back so all of it fits.
const WIDE: Record<Layout, number> = { plant: 2.25 };
const FAR = 24; // as far back as the view goes
const VERTEX = `
attribute vec3 aFrom, aTo, aColorFrom, aColorTo;
attribute vec3 aLookFrom, aLookTo; // size, alpha, born (in the arrangement it's leaving, and the one it's going to)
attribute float aState;
attribute vec2 aAux; // spin, only
attribute vec4 aMoveFrom, aMoveTo; // how a point moves there (a person's plant: lib/locus/levels.ts; the world round it: lib/locus/scene.ts; Discover's field: lib/dots/fieldModel.ts); xyz a direction (or a centre), w kind + phase
uniform vec2 uYaw, uPitch;
uniform vec3 uTarget;
uniform float uDist, uAspect, uFocal, uPoint, uMix, uNow, uSpinFrom, uSpinTo, uPlantFrom, uPlantTo, uGain, uDay, uTime, uFlare, uBurst, uWorld, uHot;
attribute float aGroup; // a world: which thing a point belongs to (uHot: the one pointed at)
uniform vec3 uCursor; // the pointer, where the picture is drawn (-1…1), and how much it stirs the points near it (0: not at all)
varying vec3 vColor;
varying float vAlpha;
vec3 round(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x); }
// Where a moving point is now, and how bright (all of it from uTime: no work in JavaScript per frame).
// 1 rises and fades (the aura, sparks): longer and brighter in a flare; 2 a firefly drifting and blinking;
// 3 a burst that only shows in a flare; 4 a ring widening from the centre it carries, in a flare;
// 5 a ripple going out and fading; 6 a slow fall to the soil; 7 a pulse of light passing along a thread (d.x: how
// far along it this point is, d.y: how fast); 8 carried off on the wind, fading in and out; 9 swaying; 10 a slow
// ring going out and fading; 11 flying round a centre (\locus's butterflies, bees and birds: d.x how far out, d.y how
// much it bobs, d.z how fast and which way; every point of one creature moves alike, so it keeps its shape; a few
// a little behind make its trail; |d.z| packs more: speed + 10 · flap + 1000 · beat, where a point flap steps out
// along a wing rises and falls flap · 0.004 at 4 + 3 · beat radians a second, so wings beat and the body holds);
// 12 turning round a centre d in the plane the world is first seen across (a windmill's sails); 13 water rising and
// falling in rings round (d.x, d.y) (model x and z), d.z high, phase how fast, the crests a little brighter.
// swell: how much bigger it's drawn just now.
float swell;
vec4 moved(vec3 at, vec4 mv) {
  float kind = floor(mv.w + 0.0005);
  float phase = mv.w - kind;
  vec3 d = mv.xyz;
  swell = 1.0;
  if (kind < 0.5) return vec4(at, 1.0);
  if (kind < 1.5) {
    float t = fract(uTime * 0.32 + phase);
    return vec4(at + d * t * (1.0 + 1.4 * uFlare), smoothstep(0.0, 0.12, t) * (1.0 - t) * (1.0 + 1.5 * uFlare));
  }
  if (kind < 2.5) {
    float a = uTime * 0.35 + phase * 6.2832;
    vec3 drift = d * vec3(sin(a), sin(a * 0.77 + phase * 9.0), cos(a * 1.13));
    float blink = 0.4 + 0.6 * pow(max(0.0, sin(uTime * 1.6 + phase * 40.0)), 4.0);
    return vec4(at + drift, blink);
  }
  if (kind < 3.5) return vec4(at + d * (1.0 - (1.0 - uBurst) * (1.0 - uBurst)), (1.0 - uBurst) * smoothstep(0.0, 0.04, uBurst) * (0.5 + 0.5 * phase));
  if (kind < 4.5) return vec4(d + (at - d) * (1.0 + 0.7 * uFlare), 1.0 + 1.5 * uFlare);
  if (kind < 5.5) {
    float t = fract(uTime * 0.45 + phase);
    return vec4(at + d * t, (1.0 - t) * smoothstep(0.0, 0.08, t));
  }
  if (kind < 6.5) {
    float t = fract(uTime * 0.05 + phase);
    return vec4(at + d * vec3(t, t * t, t), 1.0 - smoothstep(0.85, 1.0, t));
  }
  if (kind < 7.5) {
    float gap = fract(uTime * 0.16 * d.y + phase) * 1.5 - 0.25 - d.x;
    float lit = exp(-gap * gap * 260.0);
    swell = 1.0 + 1.3 * lit;
    return vec4(at, 1.0 + 3.2 * lit);
  }
  if (kind < 8.5) {
    float t = fract(uTime * 0.035 + phase);
    float e = t * t * (3.0 - 2.0 * t);
    return vec4(at + d * e + vec3(0.0, 0.05 * sin(t * 25.0 + phase * 40.0), 0.0), smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.7, 1.0, t)));
  }
  if (kind < 9.5) return vec4(at + d * sin(uTime * 0.9 + phase * 6.2832), 1.0);
  if (kind < 10.5) {
    float t = fract(uTime * 0.14 + phase);
    return vec4(at + d * t, (1.0 - t) * smoothstep(0.0, 0.06, t));
  }
  if (kind < 11.5) {
    float code = abs(d.z);
    float beat = floor(code / 1000.0);
    code -= beat * 1000.0;
    float flap = floor(code / 10.0);
    float speed = sign(d.z) * (code - flap * 10.0);
    float a = uTime * speed + phase * 6.2832;
    float wing = flap * 0.004 * sin(uTime * (4.0 + 3.0 * beat) + phase * 40.0);
    return vec4(at + vec3(d.x * cos(a), d.y * sin(a * 2.3 + phase * 7.0) + wing, d.x * sin(a)), 1.0);
  }
  if (kind > 12.5) {
    float rr = length(at.xz - d.xy);
    float w = sin(rr * 13.0 - uTime * (1.2 + 2.5 * phase));
    return vec4(at + vec3(0.0, d.z * w, 0.0), 0.8 + 0.35 * w);
  }
  vec3 across = vec3(0.8253356, 0.0, 0.5646425); // (the world's right, as it's first seen: yaw 0.6)
  vec3 o = at - d;
  float u = dot(o, across);
  vec3 rest = o - across * u - vec3(0.0, o.y, 0.0);
  float a = uTime * (0.15 + phase);
  float cu = cos(a), su = sin(a);
  return vec4(d + rest + across * (cu * u - su * o.y) + vec3(0.0, su * u + cu * o.y, 0.0), 1.0);
}
void main() {
  float seed = fract(sin(dot(aFrom.xy + aTo.zx, vec2(12.9898, 78.233))) * 43758.5453);
  float m = smoothstep(0.0, 1.0, clamp(uMix * 1.5 - seed * 0.5, 0.0, 1.0));
  vec4 go = moved(aTo, aMoveTo);
  float swellTo = swell;
  vec4 gone = moved(aFrom, aMoveFrom);
  vec3 look = mix(aLookFrom, aLookTo, m);
  float lit = mix(gone.w, go.w, m);
  vec3 p = mix(round(gone.xyz, aAux.x * uSpinFrom), round(go.xyz, aAux.x * uSpinTo), m) - uTarget;
  vec3 q = vec3(uYaw.y * p.x + uYaw.x * p.z, p.y, uYaw.y * p.z - uYaw.x * p.x);
  vec3 r = vec3(q.x, uPitch.y * q.y - uPitch.x * q.z, uPitch.x * q.y + uPitch.y * q.z);
  float z = r.z + uDist;
  float s = uFocal / max(z, 0.05);
  float alive = step(look.z, uNow) * step(0.2, z);
  float fresh = uNow < 0.9995 ? smoothstep(0.05, 0.0, uNow - look.z) : 0.0;
  // dust that is only the plant's shape is there in the plant, and nowhere else
  float here = mix(max(uPlantFrom, 1.0 - aAux.y), max(uPlantTo, 1.0 - aAux.y), m);
  // Near the pointer (a field): the drifting dust is pushed a little away from it, and everything there swells and brightens.
  vec2 clip = vec2(r.x * s / uAspect, r.y * s);
  vec2 away = (clip - uCursor.xy) * vec2(uAspect, 1.0);
  float near = uCursor.z * exp(-dot(away, away) * 22.0);
  clip += normalize(away + vec2(1e-5)) * near * 0.04 * step(8.5, aMoveTo.w) / vec2(uAspect, 1.0);
  gl_Position = here * alive * aState < 0.004 || look.y < 0.002 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(clip, 0.0, 1.0);
  float hot = uWorld * (1.0 - step(0.5, abs(aGroup - uHot))); // a world: the thing pointed at, all of it
  gl_PointSize = max(1.0, look.x * mix(swell, swellTo, m) * uPoint * s * (1.0 - 0.2 * uWorld * smoothstep(uDist - 4.0, uDist + 30.0, z)) * (1.0 + 1.6 * fresh) * mix(1.0, 1.2, uDay) * (1.0 + 0.7 * near) * (1.0 + 0.45 * hot)); // day: a little bigger
  float far = uWorld > 0.5 ? mix(1.0, 0.3, smoothstep(uDist - 4.0, uDist + 40.0, z)) : mix(1.0, 0.45, smoothstep(uDist - 1.0, uDist + 3.5, z)); // (a world goes on far past what's looked at)
  vAlpha = uGain * look.y * aState * alive * here * far * (1.0 + 1.2 * fresh) * lit * (1.0 + 1.1 * near) * (1.0 + 1.6 * hot);
  vAlpha = mix(vAlpha, min(1.0, vAlpha * 1.6), uDay); // …and more opaque: on white nothing adds up to bright
  // Day: ink on paper, not light. Each color deepened and capped in lightness (lib/locus/dayColor.ts does the same
  // sums), so the light stem, roots and dust come out dark and the field hues keep their color.
  vec3 color = mix(aColorFrom, aColorTo, m);
  vec3 ink = pow(color, vec3(1.4)) * 0.95;
  float light = dot(ink, vec3(0.2126, 0.7152, 0.0722));
  ink *= light > 0.3 ? 0.3 / light : 1.0;
  vColor = mix(mix(color, vec3(1.0), 0.5 * fresh + 0.3 * hot), mix(ink, vec3(0.0), 0.5 * fresh), uDay);
}`;
const FRAGMENT = `
precision mediump float;
varying vec3 vColor;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.12, d) * vAlpha;
  gl_FragColor = vec4(vColor * a, a);
}`;

// Where the view should go (the dot kit's Field): onto a thing, or to a place; how far back, how high.
export type LocusPose = { n: number; entity?: number; target?: V3; dist?: number; pitch?: number };
export type LocusHandle = {
  reset: () => void;
  spark: (to: number | V3, color?: string) => void; // a point of light that climbs the stem and goes to a thing
  poster: (width: number, height: number) => { canvas: HTMLCanvasElement; az: number; el: number } | null; // the view, drawn large
  flare?: () => void; // a person's plant levelling up: the aura flares, then settles (not with reduced motion)
  flyTo?: (at: V3, r: number) => void; // a world: fly to a place, near enough that something `r` across fills a good part of the frame
  home?: () => void; // a world: back to where it's first seen from
};
// A world (mode "world", lib/locus/scene.ts): where it's first seen from, how far you may go, what's on it to name,
// and the ghosts of what opens next.
export type WorldCamera = { target: V3; dist: number; pitch: number; yaw: number; wide: number }; // wide: half the width it must show
export type WorldSpot = { group: number; at: V3; r: number; text: string };
export type WorldView = {
  home: WorldCamera;
  bounds: { r: number; y: [number, number]; dist: [number, number] }; // how far from the plant, how low and high, how near and far
  spots: WorldSpot[];
  ghosts: { at: V3; text: string }[];
  onSpot?: (spot: WorldSpot | null) => void; // something on it was pressed (or let go of)
  onMove?: () => void; // the view was moved by hand (whatever was flying it stops)
};
// Where a world is seen from in a frame this wide (over its height): back far enough for all of `wide` to show.
function worldHomeOf(home: WorldCamera, aspect: number): Camera & { yaw: number } {
  return { target: [...home.target], dist: Math.max(home.dist, Math.min(home.dist * 1.45, (home.wide * FOCAL) / aspect)) /* (a phone: closer in, the plant first) */, pitch: home.pitch, yaw: home.yaw };
}
const turnTo = (from: number, to: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)); // the same direction, the short way round

export default function LocusMap({
  model,
  layout,
  shapes = null,
  home = null,
  colors,
  state,
  now,
  turning,
  speed,
  labels,
  selected,
  focus,
  onPick,
  pose,
  mode = "full",
  callouts = null,
  hot = null,
  onHover,
  keepOut = null,
  label,
  world = null,
  dark = false,
  ref,
}: {
  model: LocusModel;
  layout: Shown;
  shapes?: Partial<Record<FieldForm, FormShape>> | null; // an arrangement besides the plant, once it's worked out (one with no shape yet isn't gone to)
  home?: Camera | null; // where the plant is seen from, when it isn't the site's (a person's own, at any level)
  colors: Float32Array;
  state: Float32Array; // each point's brightness right now (0: hidden, 1: as built), from the filters and what's picked
  now: number; // 0…1: show what existed by then
  turning: boolean;
  speed: number;
  labels: boolean;
  selected: number | null;
  focus: { i: number; n: number } | null; // fly to this thing
  onPick: (i: number | null) => void;
  pose?: LocusPose | null;
  mode?: "full" | "embed" | "still" | "field" | "world";
  callouts?: LocusCallout[] | null; // a field: points named at the end of a leader line
  hot?: number | null; // a field: the thing lit from outside (its row in a list is pointed at)
  onHover?: (i: number | null) => void; // a field: the thing under the pointer, as it changes
  keepOut?: [number, number, number, number] | null; // a field: where no name may be put (x0, y0, x1, y1 as parts of the frame: a headline lies there)
  label?: string; // what the picture is, for a screen reader (a plant, unless said)
  world?: WorldView | null; // mode "world": the world round a person's plant
  dark?: boolean; // light on black whatever the theme (a world is always: DESIGN.md, The Locus World)
  ref?: Ref<LocusHandle>;
}) {
  const night = mode === "world" || dark;
  const day = useTheme() === "white" && !night; // (the words on the map; the canvases ask dayHere() as they draw)
  const nightRef = useRef(night);
  useEffect(() => {
    nightRef.current = night;
  }, [night]);
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const flat = useRef<HTMLCanvasElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const calls = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLSpanElement>(null);
  const readout = useRef<HTMLSpanElement>(null);
  const [failed, setFailed] = useState(false);
  const [generation, setGeneration] = useState(0); // goes up when the drawing has to be set up again, on a fresh canvas
  const tries = useRef(0);
  const live = useRef({ layout, now, turning, speed, labels, selected, onPick, shapes, home, colors, callouts, hot, onHover, keepOut, world });
  useEffect(() => {
    live.current = { layout, now, turning, speed, labels, selected, onPick, shapes, home, colors, callouts, hot, onHover, keepOut, world };
  });
  // A form's shape, if it has one that fits this model (a built-in arrangement has none: the model holds it).
  const fit = (form: Shown, from: typeof shapes): FormShape | null => {
    const shape = isLayout(form) ? null : (from?.[form] ?? null);
    return shape && shape.pos.length === model.count * 3 && shape.at.length === model.entities.length * 3 ? shape : null;
  };
  const shapeFor = (form: Shown) => fit(form, live.current.shapes); // (as the drawing loop and the effects ask: whatever was last given)
  const known = (form: Shown): Shown => (isLayout(form) || shapeFor(form) ? form : "plant");
  // Each point's size, alpha and birth, as the model has them; and nothing moving.
  const plain = useMemo(() => {
    const look = new Float32Array(model.count * 3);
    const aux = new Float32Array(model.count * 2);
    for (let i = 0; i < model.count; i++) {
      look[3 * i] = model.size[i];
      look[3 * i + 1] = model.alpha[i];
      look[3 * i + 2] = model.born[i];
      aux[2 * i] = model.spin[i];
      aux[2 * i + 1] = model.only[i];
    }
    return { look, aux, still: new Float32Array(model.count * 4) };
  }, [model]);
  const tinted = useRef<{ colors: Float32Array; tint: Float32Array; out: Float32Array } | null>(null);
  // What the buffers are given for an arrangement.
  const partsOf = (form: Shown) => {
    const shape = shapeFor(form);
    const base = plain;
    const colorsNow = live.current.colors.length === model.count * 3 ? live.current.colors : model.base;
    let color = colorsNow;
    if (shape?.tint) {
      // the form's own dust colors over the colors asked for
      const had = tinted.current;
      if (had && had.colors === colorsNow && had.tint === shape.tint) color = had.out;
      else {
        color = new Float32Array(colorsNow);
        for (let i = 0; i < model.count; i++) if (model.kindOf[i] === FORM) color.set(shape.tint.subarray(i * 3, i * 3 + 3), i * 3);
        tinted.current = { colors: colorsNow, tint: shape.tint, out: color };
      }
    }
    return {
      pos: shape ? shape.pos : model.pos[isLayout(form) ? form : "plant"],
      look: shape ? shape.look : base.look,
      move: shape ? (shape.move ?? base.still) : form === "plant" && model.move ? model.move : base.still,
      color,
    };
  };
  const cameraOf = (form: Shown): Camera => shapeFor(form)?.camera ?? CAMERA[isLayout(form) ? form : "plant"];
  const wideOf = (form: Shown) => shapeFor(form)?.wide ?? WIDE[isLayout(form) ? form : "plant"];
  const labelsOf = (form: Shown, from: typeof shapes) => fit(form, from)?.labels ?? model.labels[isLayout(form) ? form : "plant"];
  // What the drawing loop shares with the effects below.
  const gl = useRef<{ context: WebGLRenderingContext; buffers: Record<string, WebGLBuffer>; set: (name: string, data: Float32Array) => void } | null>(null);
  const cam = useRef({ yaw: mode === "field" ? 0 : 0.6, yawTo: NaN, pitch: CAMERA.plant.pitch, dist: CAMERA.plant.dist, target: [...CAMERA.plant.target] as V3, pitchTo: CAMERA.plant.pitch, distTo: CAMERA.plant.dist, targetTo: [...CAMERA.plant.target] as V3, follow: -1 }); // (yawTo: a world's flight; NaN: none)
  const morph = useRef<{ from: Shown; to: Shown; mix: number }>({ from: isLayout(layout) ? layout : "plant", to: isLayout(layout) ? layout : "plant", mix: 1 }); // (it opens on a built-in arrangement as it is; a form is travelled to from the plant, once its shape is here)
  const shape = useRef({ wide: 1.3, settled: false }); // the frame's width over its height; whether the first view has been set
  // Where an arrangement is seen from: far enough back that all of it fits this frame. (A person's own plant: the
  // view it asks for, stood back by as much as the site's plant would be.)
  const homeOf = (which: Shown): Camera => {
    const wv = mode === "world" ? live.current.world : null;
    if (wv) return worldHomeOf(wv.home, shape.current.wide);
    const camera = cameraOf(which);
    const back = Math.max(1, (wideOf(which) * FOCAL) / shape.current.wide / camera.dist);
    const own = which === "plant" ? live.current.home : null;
    return own ? { ...own, dist: Math.min(FAR - 2, own.dist * back) } : { ...camera, dist: Math.min(FAR - 2, camera.dist * back) };
  };
  const lit = useRef<Float32Array>(new Float32Array(0)); // how lit each thing is (0: filtered out)
  const tools = useRef<Pick<LocusHandle, "spark" | "poster" | "flare"> | null>(null); // made by the loop below
  const flight = useRef<Pick<LocusHandle, "flyTo" | "home"> | null>(null); // a world's (made by the loop below)
  useImperativeHandle(ref, () => ({
    reset: () => {
      if (flight.current?.home) return flight.current.home();
      const home = homeOf(live.current.layout);
      Object.assign(cam.current, { pitchTo: home.pitch, distTo: home.dist, targetTo: [...home.target], follow: -1 });
    },
    home: () => flight.current?.home?.(),
    flyTo: (at, r) => flight.current?.flyTo?.(at, r),
    spark: (to, color) => tools.current?.spark(to, color),
    poster: (width, height) => tools.current?.poster(width, height) ?? null,
    flare: () => tools.current?.flare?.(),
  }));

  // Set up: the program, the points, the loop.
  useEffect(() => {
    const el = canvas.current;
    const box = frame.current;
    if (!el || !box) return;
    // A fresh canvas (this one's picture is gone). If fresh ones keep failing, give up.
    const fresh = () => setGeneration((n) => n + 1);
    const again = () => (tries.current++ < 4 ? fresh() : setFailed(true));
    const context = el.getContext("webgl", { antialias: false, alpha: true, premultipliedAlpha: true });
    if (!context || context.isContextLost()) {
      // (a canvas this map let go of itself, when its page was put away, isn't a failure)
      const retry = requestAnimationFrame(!context ? () => setFailed(true) : el.dataset.released ? fresh : again);
      return () => cancelAnimationFrame(retry);
    }
    const shader = (type: number, source: string) => {
      const s = context.createShader(type) as WebGLShader;
      context.shaderSource(s, source);
      context.compileShader(s);
      return s;
    };
    const program = context.createProgram() as WebGLProgram;
    context.attachShader(program, shader(context.VERTEX_SHADER, VERTEX));
    context.attachShader(program, shader(context.FRAGMENT_SHADER, FRAGMENT));
    context.linkProgram(program);
    if (!context.getProgramParameter(program, context.LINK_STATUS)) {
      if (process.env.NODE_ENV !== "production") console.error("locus map: the shaders didn't build", context.getProgramInfoLog(program), ...context.getAttachedShaders(program)!.map((s) => context.getShaderInfoLog(s)));
      const fail = requestAnimationFrame(() => setFailed(true));
      return () => cancelAnimationFrame(fail);
    }
    context.useProgram(program);
    const settled = window.setTimeout(() => (tries.current = 0), 3000); // it held: forget earlier failures
    const buffers: Record<string, WebGLBuffer> = {};
    const set = (name: string, data: Float32Array) => {
      buffers[name] ??= context.createBuffer() as WebGLBuffer;
      context.bindBuffer(context.ARRAY_BUFFER, buffers[name]);
      context.bufferData(context.ARRAY_BUFFER, data, context.DYNAMIC_DRAW);
    };
    const point = (name: string, attribute: string, width: number) => {
      const at = context.getAttribLocation(program, attribute);
      if (at < 0) return;
      context.bindBuffer(context.ARRAY_BUFFER, buffers[name]);
      context.enableVertexAttribArray(at);
      context.vertexAttribPointer(at, width, context.FLOAT, false, 0, 0);
    };
    // (a form whose shape isn't here for this model: the plant, until it is)
    morph.current.from = known(morph.current.from);
    morph.current.to = known(morph.current.to);
    for (const end of ["from", "to"] as const) {
      const parts = partsOf(morph.current[end]);
      set(end, parts.pos);
      set(`${end}Look`, parts.look);
      set(`${end}Move`, parts.move);
      set(`${end}Color`, parts.color);
    }
    set("aux", plain.aux);
    set("group", model.group?.length === model.count ? model.group : new Float32Array(model.count).fill(-1));
    set("state", new Float32Array(model.count).fill(1));
    gl.current = { context, buffers, set };
    const uniform = (name: string) => context.getUniformLocation(program, name);
    const U = Object.fromEntries(["uYaw", "uPitch", "uTarget", "uDist", "uAspect", "uFocal", "uPoint", "uMix", "uNow", "uSpinFrom", "uSpinTo", "uPlantFrom", "uPlantTo", "uGain", "uDay", "uTime", "uFlare", "uBurst", "uCursor", "uWorld", "uHot"].map((n) => [n, uniform(n)]));
    context.disable(context.DEPTH_TEST);
    context.enable(context.BLEND);
    // Night: light adds up (ONE, ONE). Day: ink lies over ink (premultiplied "over"). Set on every paint (paint()).
    context.clearColor(0, 0, 0, 0);

    const small = mode === "embed" || mode === "still"; // a small map: every other frame
    const field = mode === "field";
    const worldly = mode === "world";
    const dayHere = () => !nightRef.current && isDay(); // (the theme, unless the map is light on black)
    let size = { w: 1, h: 1, dpr: 1 };
    const pen = flat.current?.getContext("2d") ?? null;
    const fit = () => {
      const dpr = Math.min(mode === "full" || mode === "world" ? 2 : 1.5, window.devicePixelRatio || 1);
      size = { w: Math.max(1, box.clientWidth), h: Math.max(1, box.clientHeight), dpr };
      el.width = Math.round(size.w * dpr);
      el.height = Math.round(size.h * dpr);
      if (flat.current) {
        flat.current.width = el.width;
        flat.current.height = el.height;
      }
      context.viewport(0, 0, el.width, el.height);
      shape.current.wide = size.w / size.h;
    };
    fit();
    if (!shape.current.settled) {
      // the first view: far enough back for this screen
      shape.current.settled = true;
      cam.current.dist = cam.current.distTo = homeOf(morph.current.to).dist;
    }
    const resized = new ResizeObserver(fit);
    resized.observe(box);

    // Where a point of the world lands on the screen (the same sums the shader does).
    const c = cam.current;
    const project = (p: V3): [number, number, number] => {
      const [x, y, z] = [p[0] - c.target[0], p[1] - c.target[1], p[2] - c.target[2]];
      const [sy, cy, sp, cp] = [Math.sin(c.yaw), Math.cos(c.yaw), Math.sin(c.pitch), Math.cos(c.pitch)];
      const [qx, qz] = [cy * x + sy * z, cy * z - sy * x];
      const [ry, rz] = [cp * y - sp * qz, sp * y + cp * qz];
      const depth = rz + c.dist;
      const s = FOCAL / Math.max(depth, 0.05);
      return [size.w / 2 + qx * s * (size.h / 2), size.h / 2 - ry * s * (size.h / 2), depth];
    };
    let clock = 0;
    const ease = (t: number) => t * t * (3 - 2 * t);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // a flare: full for a moment, then settling over about three seconds
    let flareAt = -1;
    const flareOf = (t: number) => (t > 3.6 ? 0 : t < 0.5 ? ease(t / 0.5) : 1 - ease(Math.min(1, (t - 0.5) / 3.1)));
    // Where each thing is in an arrangement, three numbers a thing (the model's own four are gathered once).
    const gathered = new Map<Layout, Float32Array>();
    const spots = (form: Shown): Float32Array => {
      const made = shapeFor(form);
      if (made) return made.at;
      const which = isLayout(form) ? form : "plant";
      let flat = gathered.get(which);
      if (!flat) {
        flat = new Float32Array(model.entities.length * 3);
        for (const e of model.entities) flat.set(e.at[which], e.i * 3);
        gathered.set(which, flat);
      }
      return flat;
    };
    const place = (i: number): V3 => {
      const e = model.entities[i];
      const m = morph.current;
      const turn = (from: Float32Array, on: boolean): V3 => {
        const p: V3 = [from[i * 3], from[i * 3 + 1], from[i * 3 + 2]];
        if (!on || !e.spin) return p;
        const [co, si] = [Math.cos(e.spin * clock), Math.sin(e.spin * clock)];
        return [co * p[0] + si * p[2], p[1], co * p[2] - si * p[0]];
      };
      const [a, b, t] = [turn(spots(m.from), m.from === "plant"), turn(spots(m.to), m.to === "plant"), ease(m.mix)];
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    };

    // The pointer: drag turns, pinch and wheel move in and out, a press that doesn't move picks.
    const fingers = new Map<number, { x: number; y: number }>();
    let moved = 0;
    let pinch = 0;
    let over: { x: number; y: number } | null = null;
    let hovered = -1;
    const local = (e: PointerEvent | WheelEvent) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    // The thing under the pointer. It runs every few frames over every thing on the map (tens of thousands on a
    // big site), so it's place() and project() written out without making any arrays: the same sums, no garbage.
    const nearest = (at: { x: number; y: number }) => {
      let best = -1;
      let bestD = 18 * 18;
      const shown = live.current.now;
      const m = morph.current;
      const t = ease(m.mix);
      const [sy, cy, sp, cp] = [Math.sin(c.yaw), Math.cos(c.yaw), Math.sin(c.pitch), Math.cos(c.pitch)];
      const [half, span0, spanW] = [size.h / 2, model.span[0], model.span[1] - model.span[0]];
      const [A, B] = [spots(m.from), spots(m.to)];
      for (const e of model.entities) {
        if (lit.current[e.i] < 0.5 || (e.date - span0) / spanW > shown + 1e-6) continue;
        const o = e.i * 3;
        let [ax, az, bx, bz] = [A[o], A[o + 2], B[o], B[o + 2]];
        if (e.spin) {
          const [co, si] = [Math.cos(e.spin * clock), Math.sin(e.spin * clock)];
          if (m.from === "plant") [ax, az] = [co * ax + si * az, co * az - si * ax];
          if (m.to === "plant") [bx, bz] = [co * bx + si * bz, co * bz - si * bx];
        }
        const x = ax + (bx - ax) * t - c.target[0];
        const y = A[o + 1] + (B[o + 1] - A[o + 1]) * t - c.target[1];
        const z = az + (bz - az) * t - c.target[2];
        const qz = cy * z - sy * x;
        const depth = sp * y + cp * qz + c.dist;
        if (depth < 0.3) continue;
        const k = (FOCAL / Math.max(depth, 0.05)) * half;
        const dx = size.w / 2 + (cy * x + sy * z) * k - at.x;
        const dy = half - (cp * y - sp * qz) * k - at.y;
        const d = dx * dx + dy * dy;
        if (d < bestD) {
          best = e.i;
          bestD = d;
        }
      }
      return best;
    };
    // ---- a world: moved through in 3D -----------------------------------------------------------------------------
    // (here pitch < 0 looks down from above: the eye is over what's looked at)
    let idle = 0; // seconds since the view was last moved by hand
    const touched = () => {
      idle = 0;
      c.yawTo = NaN;
      live.current.world?.onMove?.();
    };
    // the view, kept where there's something to see: not under the ground, not off into the black
    const keepIn = (now = false) => {
      const b = live.current.world?.bounds;
      if (!b) return;
      c.distTo = Math.min(b.dist[1], Math.max(b.dist[0], c.distTo));
      const t = c.targetTo;
      const out = Math.hypot(t[0], t[2]);
      if (out > b.r) [t[0], t[2]] = [(t[0] * b.r) / out, (t[2] * b.r) / out];
      t[1] = Math.min(b.y[1], Math.max(b.y[0], t[1]));
      // the eye stays above the ground: eye height = target + dist · sin(-pitch)
      const lowest = -Math.asin(Math.max(-0.99, Math.min(0.99, (PLACES.soil + 0.12 - t[1]) / c.distTo)));
      c.pitchTo = Math.max(-1.4, Math.min(Math.min(lowest, -0.03), c.pitchTo));
      if (now) Object.assign(c, { pitch: c.pitchTo, dist: c.distTo, target: [...c.targetTo] });
    };
    // Which way the camera faces, across the ground: its right and its forward.
    const facing = () => {
      const [sy, cy] = [Math.sin(c.yaw), Math.cos(c.yaw)];
      return { right: [cy, 0, sy] as V3, ahead: [-sy, 0, cy] as V3 };
    };
    // The line from the eye through a point of the screen, and where it meets the level `y`.
    const groundUnder = (sx: number, sy2: number, y: number): V3 | null => {
      const [sy, cy, sp, cp] = [Math.sin(c.yaw), Math.cos(c.yaw), Math.sin(c.pitch), Math.cos(c.pitch)];
      const [rx, ry] = [(sx - size.w / 2) / (size.h / 2), -(sy2 - size.h / 2) / (size.h / 2)];
      const [qx, qy, qz] = [rx, cp * ry + sp * FOCAL, -sp * ry + cp * FOCAL];
      const dir: V3 = [cy * qx - sy * qz, qy, sy * qx + cy * qz];
      const eye: V3 = [c.target[0] + sy * cp * c.dist, c.target[1] - sp * c.dist, c.target[2] - cy * cp * c.dist];
      if (dir[1] > -1e-4 && eye[1] > y) return null;
      const t = (y - eye[1]) / dir[1];
      return t > 0 ? [eye[0] + dir[0] * t, y, eye[2] + dir[2] * t] : null;
    };
    const orbit = (dx: number, dy: number) => {
      c.yaw += dx * 0.0055;
      c.pitchTo = c.pitch = Math.max(-1.4, Math.min(-0.03, c.pitch + dy * 0.0042));
      keepIn();
      c.pitch = c.pitchTo;
    };
    const slide = (dx: number, dy: number) => {
      const { right, ahead } = facing();
      const k = c.dist / (FOCAL * (size.h / 2));
      const t = c.targetTo;
      c.targetTo = [t[0] - right[0] * dx * k + ahead[0] * dy * k * 1.6, t[1], t[2] - right[2] * dx * k + ahead[2] * dy * k * 1.6];
      keepIn();
      c.target = [...c.targetTo];
    };
    const zoomAt = (factor: number, sx = size.w / 2, sy2 = size.h / 2) => {
      const d0 = c.distTo;
      const b = live.current.world?.bounds;
      const d1 = Math.min(b?.dist[1] ?? FAR, Math.max(b?.dist[0] ?? 1.3, d0 * factor));
      const to = groundUnder(sx, sy2, c.targetTo[1]);
      if (to && factor < 1) {
        const k = 1 - d1 / d0;
        c.targetTo = [c.targetTo[0] + (to[0] - c.targetTo[0]) * k, c.targetTo[1], c.targetTo[2] + (to[2] - c.targetTo[2]) * k];
      }
      c.distTo = d1;
      keepIn(still);
    };
    const flyTo = (at: V3, r: number) => {
      c.follow = -1;
      c.targetTo = [...at];
      c.distTo = Math.max(1.8, r * 3.8 + 2);
      c.pitchTo = Math.min(c.pitchTo, -0.3);
      keepIn(still);
    };
    const goHome = () => {
      const view = homeOf(live.current.layout) as Camera & { yaw?: number };
      Object.assign(c, { pitchTo: view.pitch, distTo: view.dist, targetTo: [...view.target], follow: -1, yawTo: view.yaw === undefined ? NaN : turnTo(c.yaw, view.yaw) });
      if (still) Object.assign(c, { pitch: view.pitch, dist: view.dist, target: [...view.target], yaw: view.yaw ?? c.yaw, yawTo: NaN });
      idle = 0;
    };
    if (worldly) flight.current = { flyTo, home: goHome };
    // what's on a world under a point of the screen: the nearest spot whose reach takes it in
    let pinned: WorldSpot | null = null; // (pressed: it stays named until the next press)
    let aimed: WorldSpot | null = null;
    const spotAt = (at: { x: number; y: number }): WorldSpot | null => {
      let best: WorldSpot | null = null;
      let bestD = Infinity;
      for (const spot of live.current.world?.spots ?? []) {
        const [x, y, depth] = project(spot.at);
        if (depth < 0.3) continue;
        const reach = Math.max(14, (spot.r * FOCAL * (size.h / 2)) / depth);
        const d = Math.hypot(x - at.x, y - at.y) / reach;
        if (d < 1 && d + depth * 0.002 < bestD) [best, bestD] = [spot, d + depth * 0.002];
      }
      return best;
    };
    let lastTap = { t: 0, x: 0, y: 0 };
    let panning = false;
    const flyThere = (at: { x: number; y: number }) => {
      const spot = spotAt(at);
      if (spot) return flyTo(spot.at, spot.r);
      const ground = groundUnder(at.x, at.y, PLACES.soil);
      if (ground) flyTo([ground[0], PLACES.soil + 0.6, ground[2]], 1);
    };
    const twice = (e: MouseEvent) => {
      touched();
      flyThere(local(e as PointerEvent));
    };
    const held = new Set<string>(); // keys held down: moving goes on while they are
    const keyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const moves = ["w", "a", "s", "d", "q", "e", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];
      if (moves.includes(key)) held.add(key);
      else if (key === "+" || key === "=") zoomAt(0.8);
      else if (key === "-" || key === "_") zoomAt(1.25);
      else if (key === "0" || key === "Home") goHome();
      else return;
      e.preventDefault();
      touched();
    };
    const keyUp = (e: KeyboardEvent) => held.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    const blur = () => held.clear();
    const menu = (e: Event) => e.preventDefault(); // (a right drag pans)
    const down = (e: PointerEvent) => {
      if (worldly) {
        touched();
        panning = e.button === 2 || e.shiftKey;
      }
      if (!field) el.setPointerCapture(e.pointerId); // (a field is never dragged: a finger on it scrolls the page)
      fingers.set(e.pointerId, local(e));
      moved = 0;
      pinch = 0;
    };
    const move = (e: PointerEvent) => {
      const at = local(e);
      const was = fingers.get(e.pointerId);
      if (!was || field) {
        if (was) moved += Math.abs(at.x - was.x) + Math.abs(at.y - was.y);
        if (was) fingers.set(e.pointerId, at);
        return void (over = e.pointerType === "touch" ? null : at);
      }
      fingers.set(e.pointerId, at);
      if (fingers.size === 2) {
        const [a, b] = [...fingers.values()];
        const apart = Math.hypot(a.x - b.x, a.y - b.y);
        if (worldly) {
          // pinch zooms; the two fingers moving together pan
          touched();
          if (pinch) zoomAt(pinch / apart, (a.x + b.x) / 2, (a.y + b.y) / 2);
          slide((at.x - was.x) / 2, (at.y - was.y) / 2);
        } else if (pinch) c.distTo = Math.min(FAR, Math.max(1.3, c.distTo * (pinch / apart)));
        pinch = apart;
        moved = 99;
        return;
      }
      moved += Math.abs(at.x - was.x) + Math.abs(at.y - was.y);
      if (worldly) {
        touched();
        return panning || e.shiftKey ? slide(at.x - was.x, at.y - was.y) : orbit(at.x - was.x, at.y - was.y);
      }
      c.yaw += (at.x - was.x) * 0.006;
      if (mode === "full") c.pitch = c.pitchTo = Math.min(1.5, Math.max(-1.2, c.pitch + (at.y - was.y) * 0.005));
    };
    const up = (e: PointerEvent) => {
      const at = fingers.get(e.pointerId);
      fingers.delete(e.pointerId);
      pinch = 0;
      if (at && moved < 6) {
        const i = nearest(at);
        if (worldly) {
          // a double tap flies there; a tap names what's there (a paper on the plant is picked)
          const t = performance.now();
          if (e.pointerType === "touch" && t - lastTap.t < 320 && Math.hypot(at.x - lastTap.x, at.y - lastTap.y) < 30) {
            lastTap = { t: 0, x: 0, y: 0 };
            return flyThere(at);
          }
          lastTap = { t, ...at };
          const spot = i < 0 ? spotAt(at) : null;
          pinned = spot && spot !== pinned ? spot : null;
          live.current.world?.onSpot?.(pinned);
          if (i >= 0 || live.current.selected !== null) live.current.onPick(i < 0 ? null : i);
          return;
        }
        live.current.onPick(i < 0 ? null : i);
      }
    };
    const wheel = (e: WheelEvent) => {
      if (worldly) {
        e.preventDefault();
        touched();
        const at = local(e);
        return zoomAt(Math.exp(Math.max(-80, Math.min(80, e.deltaY * (e.deltaMode === 1 ? 16 : 1))) * 0.0022), at.x, at.y);
      }
      if (mode !== "full" && !e.ctrlKey && !e.metaKey) return; // (embedded, a plain scroll scrolls the page)
      e.preventDefault();
      c.distTo = Math.min(FAR, Math.max(1.3, c.distTo * Math.exp(e.deltaY * 0.0012)));
    };
    const leave = () => (over = null);
    // (a press the browser took over, to scroll: let go of it without picking anything)
    const cancel = (e: PointerEvent) => {
      if (!field) return up(e);
      fingers.delete(e.pointerId);
    };
    if (mode !== "still") {
      el.addEventListener("pointerdown", down);
      el.addEventListener("pointermove", move);
      el.addEventListener("pointerup", up);
      el.addEventListener("pointercancel", cancel);
      el.addEventListener("pointerleave", leave);
    }
    if (mode !== "still" && !field) el.addEventListener("wheel", wheel, { passive: false });
    if (worldly) {
      el.addEventListener("dblclick", twice);
      el.addEventListener("keydown", keyDown);
      el.addEventListener("keyup", keyUp);
      el.addEventListener("blur", blur);
      el.addEventListener("contextmenu", menu);
    }
    // If the graphics card drops the picture, start again on a fresh canvas.
    let dropped = 0;
    const lost = (e: Event) => {
      e.preventDefault();
      dropped = window.setTimeout(again, 400);
    };
    el.addEventListener("webglcontextlost", lost);

    // The pointer over a field: where it is in the picture, and how strongly the points there answer (eased in and out).
    const stir = { x: 0, y: 0, k: 0 };
    let hotGroup = -9; // a world: the thing lit up (pointed at, pressed, or flown to)
    // One picture of the points: on the screen, or (for a poster) into a picture of another size.
    const paint = (height: number, aspect: number) => {
      const m = morph.current;
      const shown = live.current.now;
      const day = dayHere(); // (a world is black in both themes: light on black)
      context.uniform1f(U.uWorld, worldly ? 1 : 0);
      context.uniform1f(U.uHot, hotGroup);
      if (day) context.blendFunc(context.ONE, context.ONE_MINUS_SRC_ALPHA);
      else context.blendFunc(context.ONE, context.ONE);
      context.uniform1f(U.uDay, day ? 1 : 0);
      context.clear(context.COLOR_BUFFER_BIT);
      context.uniform2f(U.uYaw, Math.sin(c.yaw), Math.cos(c.yaw));
      context.uniform2f(U.uPitch, Math.sin(c.pitch), Math.cos(c.pitch));
      context.uniform3f(U.uTarget, c.target[0], c.target[1], c.target[2]);
      context.uniform1f(U.uDist, c.dist);
      context.uniform1f(U.uAspect, aspect);
      context.uniform1f(U.uFocal, FOCAL);
      // (a field is often a wide, low band: its points are sized by its width too, so they don't shrink with it)
      context.uniform1f(U.uPoint, (field ? Math.max(height, height * aspect * 0.42) : height) * 0.0034);
      context.uniform3f(U.uCursor, stir.x, stir.y, field ? stir.k : 0);
      // a small picture crowds the same points into less room: each gives less light, so it doesn't wash out white
      // (on white nothing washes out, so day doesn't need to give less)
      context.uniform1f(U.uGain, day || field ? 1 : Math.min(1, Math.max(0.22, height / size.dpr / 640)));
      context.uniform1f(U.uMix, m.mix);
      context.uniform1f(U.uNow, shown >= 1 ? 2 : shown);
      context.uniform1f(U.uSpinFrom, m.from === "plant" ? clock : 0);
      context.uniform1f(U.uSpinTo, m.to === "plant" ? clock : 0);
      // (the dust that is the plant's own shape: there in the plant, and in a form, which gives all of it a place)
      context.uniform1f(U.uPlantFrom, m.from === "plant" || !isLayout(m.from) ? 1 : 0);
      context.uniform1f(U.uPlantTo, m.to === "plant" || !isLayout(m.to) ? 1 : 0);
      // what moves on a person's plant: held still with reduced motion (at a moment where the streaks show)
      context.uniform1f(U.uTime, still ? 1.7 : clock % 4000);
      context.uniform1f(U.uFlare, flareAt < 0 ? 0 : flareOf(clock - flareAt));
      context.uniform1f(U.uBurst, flareAt < 0 ? 1 : Math.min(1, (clock - flareAt) / 2.2)); // the sparks: out, and gone
      for (const [name, attribute, width] of [
        ["from", "aFrom", 3],
        ["to", "aTo", 3],
        ["fromColor", "aColorFrom", 3],
        ["toColor", "aColorTo", 3],
        ["fromLook", "aLookFrom", 3],
        ["toLook", "aLookTo", 3],
        ["fromMove", "aMoveFrom", 4],
        ["toMove", "aMoveTo", 4],
        ["state", "aState", 1],
        ["aux", "aAux", 2],
        ["group", "aGroup", 1],
      ] as [string, string, number][])
        point(name, attribute, width);
      context.drawArrays(context.POINTS, 0, model.count);
    };

    // Sparks: a point of light climbs the stem and goes out to a thing (in the other arrangements, straight to it).
    type Spark = { route: (t: number) => V3; t: number; color: string; trail: [number, number][] };
    const sparks: Spark[] = [];
    tools.current = {
      flare: () => {
        if (!still) flareAt = clock;
      },
      spark: (to, color = "#ffc53d") => {
        if (sparks.length > 24) return;
        const end = typeof to === "number" ? (model.entities[to] ? place(to) : null) : to;
        if (!end) return;
        const start: V3 = [...c.target];
        sparks.push({ route: morph.current.to === "plant" ? sapRoute(end) : (t) => [start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t, start[2] + (end[2] - start[2]) * t], t: 0, color, trail: [] });
      },
      poster: (width, height) => {
        const most = Math.min(4096, context.getParameter(context.MAX_RENDERBUFFER_SIZE) as number);
        const scale = Math.min(1, most / width, most / height);
        const [w, h] = [Math.round(width * scale), Math.round(height * scale)];
        const target = context.createFramebuffer();
        const picture = context.createTexture();
        context.bindTexture(context.TEXTURE_2D, picture);
        context.texImage2D(context.TEXTURE_2D, 0, context.RGBA, w, h, 0, context.RGBA, context.UNSIGNED_BYTE, null);
        context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MIN_FILTER, context.LINEAR);
        context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_S, context.CLAMP_TO_EDGE);
        context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_T, context.CLAMP_TO_EDGE);
        context.bindFramebuffer(context.FRAMEBUFFER, target);
        context.framebufferTexture2D(context.FRAMEBUFFER, context.COLOR_ATTACHMENT0, context.TEXTURE_2D, picture, 0);
        let out: HTMLCanvasElement | null = null;
        if (context.checkFramebufferStatus(context.FRAMEBUFFER) === context.FRAMEBUFFER_COMPLETE) {
          context.viewport(0, 0, w, h);
          const keep = c.dist;
          const kept = { target: [...c.target] as V3, pitch: c.pitch, yaw: c.yaw };
          const wv = worldly ? live.current.world : null;
          const own = morph.current.to === "plant" ? live.current.home : null;
          // A person's own locus (its world composed for the screen): as on the screen, stood back as the picture is
          // narrower, so a tall one still holds the world round the plant. Otherwise as close as on the screen,
          // counted from where this arrangement fits a picture of this shape.
          // a world: from where it's first seen, framed for a picture of this shape
          const framing = wv ? worldHomeOf(wv.home, w / h) : null;
          if (framing) Object.assign(c, { target: framing.target, pitch: framing.pitch, yaw: framing.yaw });
          c.dist = framing
            ? framing.dist
            : own
            ? keep * Math.pow(Math.min(3, Math.max(1, shape.current.wide / (w / h))), 0.6)
            : keep * (Math.max(cameraOf(morph.current.to).dist, (wideOf(morph.current.to) * FOCAL) / (w / h)) / homeOf(morph.current.to).dist);
          paint(h, w / h);
          c.dist = keep;
          Object.assign(c, kept);
          const raw = new Uint8Array(w * h * 4);
          context.readPixels(0, 0, w, h, context.RGBA, context.UNSIGNED_BYTE, raw);
          out = document.createElement("canvas");
          out.width = w;
          out.height = h;
          const image = new ImageData(w, h);
          for (let y = 0; y < h; y++) {
            // (the picture comes back bottom row first, as light on black: turn it over and make it solid)
            const from = (h - 1 - y) * w * 4;
            image.data.set(raw.subarray(from, from + w * 4), y * w * 4);
          }
          for (let i = 3; i < image.data.length; i += 4) image.data[i] = 255;
          out.getContext("2d")?.putImageData(image, 0, 0);
        }
        context.bindFramebuffer(context.FRAMEBUFFER, null);
        context.deleteFramebuffer(target);
        context.deleteTexture(picture);
        context.viewport(0, 0, el.width, el.height);
        return out ? { canvas: out, az: ((((c.yaw * 180) / Math.PI) % 360) + 360) % 360, el: (c.pitch * 180) / Math.PI } : null;
      },
    };

    // The loop (only while the map is on screen).
    let raf = 0;
    let seen = true;
    let before = performance.now();
    let ticks = 0;
    let inked = false; // is anything on the flat canvas?
    const draw = (time: number) => {
      raf = requestAnimationFrame(draw);
      if (small && ticks++ % 2 === 1 && fingers.size === 0) return; // a small map draws every other frame
      const dt = Math.max(0, Math.min(0.07, (time - before) / 1000)); // (a frame stamped before the loop began counts as none: a negative step would push the view away)
      before = time;
      if (!seen || document.hidden) return;
      clock += dt;
      const now2 = live.current;
      const m = morph.current;
      if (m.mix < 1) m.mix = Math.min(1, m.mix + dt / 1.7);
      if (now2.turning && !still && fingers.size === 0) c.yaw += dt * 0.11 * now2.speed;
      if (field) {
        // it leans a little toward the pointer, and the points near the pointer stir
        const lean = over && !still ? { x: over.x / size.w - 0.5, y: over.y / size.h - 0.5 } : { x: 0, y: 0 };
        const slow = 1 - Math.exp(-dt * 2.2);
        c.yaw += (lean.x * 0.14 - c.yaw) * slow;
        c.pitchTo = lean.y * 0.07;
        if (over) {
          stir.x = (over.x / size.w) * 2 - 1;
          stir.y = 1 - (over.y / size.h) * 2;
        }
        stir.k += ((over && !still ? 1 : 0) - stir.k) * (1 - Math.exp(-dt * 5)); // (reduced motion: the pointer names a dot, but stirs nothing)
      }
      if (c.follow >= 0 && model.entities[c.follow]) c.targetTo = place(c.follow);
      if (worldly) {
        idle += dt;
        // keys held: move across the ground (w a s d, the arrows), down and up (q, e)
        if (held.size) {
          idle = 0;
          const { right, ahead } = facing();
          const has = (...keys: string[]) => (keys.some((key) => held.has(key)) ? 1 : 0);
          const [mx, mz, my] = [has("d", "ArrowRight") - has("a", "ArrowLeft"), has("w", "ArrowUp") - has("s", "ArrowDown"), has("e") - has("q")];
          const v = c.distTo * 0.65 * dt;
          const t = c.targetTo;
          c.targetTo = [t[0] + (right[0] * mx + ahead[0] * mz) * v, t[1] + my * v * 0.6, t[2] + (right[2] * mx + ahead[2] * mz) * v];
          keepIn(still);
        }
        // a flight turns the view the short way round; left alone for 10 seconds, it slowly circles
        if (!Number.isNaN(c.yawTo)) {
          c.yaw += (c.yawTo - c.yaw) * (still ? 1 : 1 - Math.exp(-dt * 3));
          if (Math.abs(c.yawTo - c.yaw) < 1e-3) c.yawTo = NaN;
        } else if (idle > 10 && !still && fingers.size === 0) c.yaw += dt * 0.045 * Math.min(1, (idle - 10) / 3);
      }
      const k = still && (field || worldly) ? 1 : 1 - Math.exp(-dt * 4.5); // (a field or a world with reduced motion: the view is simply at its new place)
      c.pitch += (c.pitchTo - c.pitch) * k;
      c.dist += (c.distTo - c.dist) * k;
      for (let i = 0; i < 3; i++) c.target[i] += (c.targetTo[i] - c.target[i]) * k;

      paint(el.height, size.w / size.h);
      if (!el.dataset.ready) el.dataset.ready = "1";

      // the flat canvas: sparks
      const busy = sparks.length > 0;
      if (pen && (busy || inked || field || worldly)) {
        pen.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
        pen.clearRect(0, 0, size.w, size.h);
        inked = busy;
        // Day: ink on white, so nothing adds up (source-over), colors are deepened, the markers are black.
        const day = dayHere();
        const ink = (color: string) => (day ? dayInk(color) : color);
        const glow = day ? "source-over" : "lighter";
        if (busy && m.mix > 0.6) {
          pen.globalCompositeOperation = glow;
          for (let i = sparks.length - 1; i >= 0; i--) {
            const spark = sparks[i];
            spark.t += dt / 2.6;
            if (spark.t >= 1.25) {
              sparks.splice(i, 1);
              continue;
            }
            const [x, y] = project(spark.route(Math.min(1, ease(Math.min(1, spark.t)))));
            if (spark.t < 1) spark.trail.push([x, y]);
            if (spark.trail.length > 16 || spark.t >= 1) spark.trail.shift();
            pen.fillStyle = ink(spark.color);
            spark.trail.forEach(([tx, ty], n) => {
              pen.globalAlpha = (0.5 * (n + 1)) / spark.trail.length;
              pen.beginPath();
              pen.arc(tx, ty, 1 + (1.6 * (n + 1)) / spark.trail.length, 0, Math.PI * 2);
              pen.fill();
            });
            if (spark.t < 1) {
              const halo = pen.createRadialGradient(x, y, 0, x, y, day ? 9 : 14);
              halo.addColorStop(0, day ? ink(spark.color) : "#ffffff"); // (day: a dark bead, not a white-hot one)
              halo.addColorStop(day ? 0.45 : 0.25, ink(spark.color));
              halo.addColorStop(1, day ? "rgba(255,255,255,0)" : "rgba(0,0,0,0)");
              pen.globalAlpha = 1;
              pen.fillStyle = halo;
              pen.beginPath();
              pen.arc(x, y, 14, 0, Math.PI * 2);
              pen.fill();
            } else {
              // it lands: a ring opens
              const open = (spark.t - 1) / 0.25;
              pen.globalAlpha = 1 - open;
              pen.strokeStyle = ink(spark.color);
              pen.lineWidth = 1.5;
              pen.beginPath();
              pen.arc(x, y, 4 + 26 * open, 0, Math.PI * 2);
              pen.stroke();
            }
          }
          pen.globalAlpha = 1;
          pen.globalCompositeOperation = "source-over";
        }
      }

      // the words, the ring round what's picked, the name under the pointer
      const spans = words.current?.children;
      const shownLabels = labelsOf(m.mix > 0.5 ? m.to : m.from, live.current.shapes);
      if (spans) {
        const placing: { span: HTMLElement; x: number; y: number; depth: number; w: number; small: boolean }[] = [];
        for (let i = 0; i < spans.length; i++) {
          const span = spans[i] as HTMLElement;
          const label = shownLabels[i];
          if (!label || !now2.labels || m.mix <= 0.85) {
            span.style.opacity = "0";
            continue;
          }
          const [x, y, depth] = project(label.at);
          if (depth <= 0.5) {
            span.style.opacity = "0";
            continue;
          }
          const w = label.text.length * (label.small ? 6.5 : 7.4) + 10;
          const at = x + (label.aside ? label.aside + w / 2 - 5 : 0); // (some words stand to the right of their place)
          span.style.transform = `translate3d(${Math.round(at)}px, ${Math.round(y)}px, 0) translate(-50%, -50%)`;
          placing.push({ span, x: at, y, depth, w, small: !!label.small });
        }
        // words don't sit on top of each other: the bigger, then the nearer, keeps its place; the other waits its turn
        placing.sort((a, b) => Number(a.small) - Number(b.small) || a.depth - b.depth);
        const placed: typeof placing = [];
        for (const word of placing) {
          const clear = placed.every((other) => Math.abs(word.x - other.x) > (word.w + other.w) / 2 || Math.abs(word.y - other.y) > 15);
          word.span.style.opacity = !clear ? "0" : field ? "1" : String(Math.min(1, Math.max(word.small ? 0.3 : dayHere() ? 0.85 : 0.6, 1.5 - word.depth / (c.dist + 2)))); // (day: a faded hue on white stops reading)
          if (clear) placed.push(word);
        }
      }
      if (ring.current) {
        const i = now2.selected;
        if (i === null || !model.entities[i]) ring.current.style.opacity = "0";
        else {
          const [x, y, depth] = project(place(i));
          ring.current.style.opacity = depth > 0.3 ? "1" : "0";
          ring.current.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0) translate(-50%, -50%)`;
        }
      }
      if (mode === "still") return;
      const pointed = hovered;
      if (over && fingers.size === 0 && ticks % 3 === 0) hovered = nearest(over);
      if (!over) hovered = -1;
      if (field) {
        if (hovered !== pointed) now2.onHover?.(hovered < 0 ? null : hovered);
        // The names: a thin line from a point to its name. The one pointed at (here, or from its row in the list)
        // first, then the others wherever there's room: not on each other, not on the headline, not off the edge.
        const spans = calls.current?.children;
        if (pen && spans) {
          const ink = dayHere() ? "0,0,0" : "255,255,255";
          const out = now2.keepOut;
          const taken: number[][] = [];
          const name = (slot: number, i: number, text: string, strong: boolean) => {
            const span = spans[slot] as HTMLElement | undefined;
            if (!span) return;
            const hide = () => void (span.style.opacity = "0");
            if (i < 0 || !model.entities[i] || (!strong && (lit.current[i] < 0.5 || m.mix < 0.9))) return hide();
            const [x, y, depth] = project(place(i));
            if (depth < 0.3) return hide();
            const side = x > size.w * 0.68 ? -1 : 1;
            const reach = strong ? 30 : 20 + ((i * 7) % 4) * 11;
            const [ex, ey] = [x + side * reach, y - reach * 0.62];
            const w = Math.min(300, text.length * 6.75) + 6;
            const lx = side > 0 ? ex + 8 : ex - 8 - w;
            const box = [lx - 4, ey - 11, lx + w + 4, ey + 11];
            if (!strong) {
              const hits = (o: number[]) => box[0] < o[2] && box[2] > o[0] && box[1] < o[3] && box[3] > o[1];
              if (box[0] < 8 || box[2] > size.w - 8 || box[1] < 72 || box[3] > size.h - 24) return hide();
              if (out && hits([out[0] * size.w, out[1] * size.h, out[2] * size.w, out[3] * size.h])) return hide();
              if (taken.some(hits)) return hide();
            }
            taken.push(box);
            pen.globalAlpha = 1;
            pen.strokeStyle = `rgba(${ink},${strong ? 0.95 : 0.5})`;
            pen.lineWidth = 1;
            pen.beginPath();
            pen.moveTo(Math.round(x) + 0.5, Math.round(y) + 0.5);
            pen.lineTo(Math.round(ex) + 0.5, Math.round(ey) + 0.5);
            pen.lineTo(Math.round(ex + side * 5) + 0.5, Math.round(ey) + 0.5);
            pen.stroke();
            if (strong) {
              pen.beginPath();
              pen.arc(x, y, 8, 0, Math.PI * 2);
              pen.stroke();
            }
            if (span.dataset.text !== text) {
              span.dataset.text = text;
              span.textContent = text;
            }
            span.style.opacity = strong ? "1" : "0.82";
            span.style.transform = `translate3d(${Math.round(lx)}px, ${Math.round(ey - 8)}px, 0)`;
          };
          const lit2 = hovered >= 0 ? hovered : (now2.hot ?? -1);
          const title = (i: number) => {
            const t = (model.entities[i]?.title ?? "").replace(/\$+/g, "");
            return t.length > 44 ? `${t.slice(0, 43)}…` : t;
          };
          name(CALLOUTS, lit2, lit2 >= 0 ? title(lit2) : "", true);
          const named = now2.callouts ?? [];
          for (let n = 0; n < CALLOUTS; n++) {
            const call = named[n];
            name(n, call && call.i !== lit2 ? call.i : -1, call?.text ?? "", false);
          }
        }
        el.style.cursor = hovered >= 0 ? "pointer" : "default";
      }
      if (worldly) {
        // what's pointed at (or was pressed) lights up as a whole, and is named on a leader line, as a field names a
        // dot; the ghosts of what opens next are named more quietly
        if (ticks % 3 === 0) aimed = over && fingers.size === 0 && hovered < 0 ? spotAt(over) : null;
        const named = hovered < 0 ? (aimed ?? pinned) : null;
        hotGroup = named ? named.group : -9;
        const spans = calls.current?.children;
        if (pen && spans) {
          const taken: number[][] = [];
          const name = (slot: number, p: V3 | null, text: string, strong: boolean) => {
            const span = spans[slot] as HTMLElement | undefined;
            if (!span) return;
            const hide = () => void (span.style.opacity = "0");
            if (!p || !text) return hide();
            const [x, y, depth] = project(p);
            if (depth < 0.3 || x < -20 || x > size.w + 20 || y < -20 || y > size.h + 20) return hide();
            const side = x > size.w * 0.62 ? -1 : 1;
            const reach = strong ? 34 : 24;
            const [ex, ey] = [x + side * reach, y - reach * 0.7];
            const w = Math.min(340, text.length * 6.6) + 6;
            const lx = side > 0 ? ex + 8 : ex - 8 - w;
            const box = [lx - 4, ey - 11, lx + w + 4, ey + 11];
            if (!strong) {
              const hits = (o: number[]) => box[0] < o[2] && box[2] > o[0] && box[1] < o[3] && box[3] > o[1];
              if (box[0] < 8 || box[2] > size.w - 8 || box[1] < 8 || box[3] > size.h - 8 || taken.some(hits)) return hide();
            }
            taken.push(box);
            pen.globalAlpha = 1;
            pen.strokeStyle = `rgba(255,255,255,${strong ? 0.9 : 0.35})`;
            pen.lineWidth = 1;
            pen.beginPath();
            pen.moveTo(Math.round(x) + 0.5, Math.round(y) + 0.5);
            pen.lineTo(Math.round(ex) + 0.5, Math.round(ey) + 0.5);
            pen.lineTo(Math.round(ex + side * 5) + 0.5, Math.round(ey) + 0.5);
            pen.stroke();
            if (span.dataset.text !== text) {
              span.dataset.text = text;
              span.textContent = text;
            }
            span.style.opacity = strong ? "1" : "0.6";
            span.style.transform = `translate3d(${Math.round(lx)}px, ${Math.round(ey - 8)}px, 0)`;
          };
          const e = model.entities[hovered];
          const title = e ? e.title.replace(/\$+/g, "") : "";
          name(CALLOUTS, e ? place(hovered) : (named?.at ?? null), e ? `${e.kind} · ${title.length > 48 ? `${title.slice(0, 47)}…` : title}` : (named?.text ?? ""), true);
          const ghosts = now2.world?.ghosts ?? [];
          for (let n = 0; n < CALLOUTS; n++) name(n, ghosts[n]?.at ?? null, ghosts[n]?.text ?? "", false);
        }
        el.style.cursor = fingers.size ? (panning ? "move" : "grabbing") : hovered >= 0 || named ? "pointer" : "grab";
      } else if (tip.current) {
        const e = model.entities[hovered];
        if (!e) tip.current.style.opacity = "0";
        else {
          const [x, y] = project(place(hovered));
          tip.current.style.opacity = "1";
          tip.current.style.transform = `translate3d(${Math.round(x + 14)}px, ${Math.round(y - 10)}px, 0)`;
          if (tip.current.dataset.i !== String(hovered)) {
            tip.current.dataset.i = String(hovered);
            tip.current.textContent = `${e.kind}, ${e.title.replace(/\$+/g, "").slice(0, 70)}${e.title.length > 70 ? "…" : ""}`;
          }
        }
        if (!field) el.style.cursor = e ? "pointer" : fingers.size ? "grabbing" : "grab";
      }
      if (!small) ticks++;
      if (readout.current && ticks % 8 === 0) {
        const az = ((((c.yaw * 180) / Math.PI) % 360) + 360) % 360;
        readout.current.textContent = `az ${az.toFixed(0).padStart(3, "0")}°  el ${((c.pitch * 180) / Math.PI).toFixed(0)}°  ×${(homeOf(m.to).dist / c.dist).toFixed(2)}, ${model.count.toLocaleString()} points`;
      }
    };
    raf = requestAnimationFrame(draw);
    const watching = new IntersectionObserver(([entry]) => (seen = entry.isIntersecting));
    watching.observe(box);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(dropped);
      window.clearTimeout(settled);
      watching.disconnect();
      resized.disconnect();
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", cancel);
      el.removeEventListener("pointerleave", leave);
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("dblclick", twice);
      el.removeEventListener("keydown", keyDown);
      el.removeEventListener("keyup", keyUp);
      el.removeEventListener("blur", blur);
      el.removeEventListener("contextmenu", menu);
      flight.current = null;
      el.removeEventListener("webglcontextlost", lost);
      gl.current = null;
      tools.current = null;
      for (const buffer of Object.values(buffers)) context.deleteBuffer(buffer);
      context.deleteProgram(program);
    };
  }, [model, generation, mode]); // eslint-disable-line react-hooks/exhaustive-deps -- (the helpers above read only the model and what's kept in refs)
  // When the map is put away (its page left, or kept in the background), give the picture back at once: a
  // browser only keeps so many. Coming back starts on a fresh canvas. (A new model keeps the same one.)
  useEffect(() => {
    const el = canvas.current;
    return () => {
      if (!el) return;
      el.dataset.released = "1";
      el.getContext("webgl")?.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, [generation]);

  // Which points are lit. (The loop's picking reads which things that leaves: a thing is there if its own points are lit.)
  useEffect(() => {
    const things = new Float32Array(model.entities.length);
    for (let i = 0; i < model.count; i++) {
      const owner = model.owner[i];
      if (owner >= 0 && model.owner2[i] < 0 && state[i] > things[owner]) things[owner] = state[i];
    }
    lit.current = things;
    gl.current?.set("state", state.length === model.count ? state : new Float32Array(model.count).fill(1));
  }, [model, state, generation]);
  useEffect(() => {
    if (colors.length !== model.count * 3) return;
    gl.current?.set("fromColor", partsOf(morph.current.from).color);
    gl.current?.set("toColor", partsOf(morph.current.to).color);
  }, [model, colors, generation]); // eslint-disable-line react-hooks/exhaustive-deps
  // A new arrangement: every point sets off for its new place, and the view goes to that arrangement's. (A form
  // whose shape hasn't come yet waits for it. With reduced motion nothing travels: it's simply there.)
  useEffect(() => {
    const m = morph.current;
    if (m.to === layout || known(layout) !== layout) return;
    m.from = m.to;
    m.to = layout;
    m.mix = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 0;
    for (const end of ["from", "to"] as const) {
      const parts = partsOf(m[end]);
      gl.current?.set(end, parts.pos);
      gl.current?.set(`${end}Look`, parts.look);
      gl.current?.set(`${end}Move`, parts.move);
      gl.current?.set(`${end}Color`, parts.color);
    }
    const view = homeOf(layout);
    Object.assign(cam.current, { pitchTo: view.pitch, distTo: view.dist, targetTo: [...view.target], follow: -1 });
  }, [model, layout, shapes]); // eslint-disable-line react-hooks/exhaustive-deps
  // A person's own plant says where it's seen from (and says again when it has grown): go there. The first time, be there.
  const framed = useRef(false);
  useEffect(() => {
    if (!home || morph.current.to !== "plant") return;
    const view = homeOf("plant");
    Object.assign(cam.current, { pitchTo: view.pitch, distTo: view.dist, targetTo: [...view.target], follow: -1 });
    if (!framed.current) Object.assign(cam.current, { pitch: view.pitch, dist: view.dist, target: [...view.target] });
    framed.current = true;
  }, [home]); // eslint-disable-line react-hooks/exhaustive-deps
  // A world says where it's first seen from (and says again as it grows): go there. The first time, be there.
  const worldFramed = useRef(false);
  const worldHome = world?.home;
  useEffect(() => {
    if (mode !== "world" || !worldHome) return;
    const view = worldHomeOf(worldHome, shape.current.wide);
    const c = cam.current;
    if (!worldFramed.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) Object.assign(c, { pitch: view.pitch, dist: view.dist, target: [...view.target], yaw: view.yaw, yawTo: NaN });
    Object.assign(c, { pitchTo: view.pitch, distTo: view.dist, targetTo: [...view.target], follow: -1 });
    if (worldFramed.current) c.yawTo = turnTo(c.yaw, view.yaw);
    worldFramed.current = true;
  }, [worldHome, mode]);
  // Fly to a thing.
  useEffect(() => {
    if (!focus || !model.entities[focus.i]) return;
    Object.assign(cam.current, { follow: focus.i, distTo: Math.min(cam.current.distTo, 3.4) });
  }, [model, focus]);
  // Take up a pose (the dot kit's Field): onto a thing or to a place, so far back, so high.
  useEffect(() => {
    if (!pose) return;
    const c = cam.current;
    const wider = Math.max(1, (wideOf(morph.current.to) * FOCAL) / shape.current.wide / cameraOf(morph.current.to).dist); // a narrow screen stands further back
    if (pose.entity !== undefined && model.entities[pose.entity]) c.follow = pose.entity;
    else {
      c.follow = -1;
      if (pose.target) c.targetTo = [...pose.target];
    }
    if (pose.dist !== undefined) c.distTo = Math.min(FAR, pose.dist * wider);
    if (pose.pitch !== undefined) c.pitchTo = pose.pitch;
  }, [model, pose]); // eslint-disable-line react-hooks/exhaustive-deps -- (as above)

  return (
    <div ref={frame} className={`absolute inset-0 overflow-hidden ${night ? "bg-black" : "bg-ink"} ${mode === "full" || mode === "world" ? "touch-none" : mode === "embed" || mode === "field" ? "touch-pan-y" : "pointer-events-none"}`}>
      <canvas
        key={generation}
        ref={canvas}
        aria-label={label ?? "A locus: a plant drawn in points of light, grown from papers, ideas and what was built on them"}
        role="img"
        tabIndex={mode === "world" ? 0 : undefined}
        aria-keyshortcuts={mode === "world" ? "W A S D Q E ArrowUp ArrowDown ArrowLeft ArrowRight + - 0" : undefined}
        className={`h-full w-full ${mode === "still" || mode === "field" ? "" : "cursor-grab"} ${mode === "field" ? "locus-field-canvas" : ""} ${mode === "world" ? "outline-none focus-visible:outline-1 focus-visible:-outline-offset-2 focus-visible:outline-white/60" : ""} ${failed ? "hidden" : "block"}`}
      />
      <canvas ref={flat} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />
      {failed && mode === "full" && <p className="absolute inset-0 flex items-center justify-center px-6 text-center font-mono text-[13px] text-soft">this browser can&apos;t draw the map (it needs WebGL). the list on the left still has everything.</p>}
      <div ref={words} aria-hidden="true" className="pointer-events-none absolute left-0 top-0">
        {Array.from({ length: Math.max(...Object.values(model.labels).map((l) => l.length), ...Object.values(shapes ?? {}).map((s) => s?.labels.length ?? 0), 0) }, (_, i) => {
          const label = labelsOf(layout, shapes)[i];
          return (
            <span key={i} className={`absolute left-0 top-0 whitespace-nowrap px-1 font-mono opacity-0 transition-opacity duration-300 motion-reduce:transition-none ${mode === "field" ? "bg-ink" : "bg-ink/60"} ${label?.small ? "text-[10.5px]" : "text-[12px]"}`} style={{ color: label?.color ? (mode === "field" ? label.color : day ? dayText(label.color) : label.color) : "var(--color-soft)", textShadow: mode === "field" ? undefined : "0 0 3px var(--color-ink), 0 0 6px var(--color-ink)" }}>
              {label?.text}
            </span>
          );
        })}
      </div>
      <span ref={ring} aria-hidden="true" className="pointer-events-none absolute left-0 top-0 h-7 w-7 rounded-full border border-accent opacity-0" />
      {(mode === "field" || mode === "world") && (
        <div ref={calls} aria-hidden="true" className="pointer-events-none absolute left-0 top-0">
          {Array.from({ length: CALLOUTS + 1 }, (_, i) => (
            <span key={i} className={`absolute left-0 top-0 -ml-1 whitespace-nowrap px-1 font-mono text-[11px] leading-4 opacity-0 transition-opacity duration-200 motion-reduce:transition-none ${mode === "world" ? `bg-black ${i === CALLOUTS ? "text-white" : "text-white/70"}` : `bg-ink ${i === CALLOUTS ? "text-paper" : "text-soft"}`}`} />
          ))}
        </div>
      )}
      {mode !== "still" && mode !== "field" && mode !== "world" && <div ref={tip} aria-hidden="true" className="pointer-events-none absolute left-0 top-0 max-w-[320px] truncate border border-rule-strong bg-ink/85 px-2 py-1 font-mono text-[11.5px] text-paper opacity-0" />}
      {mode === "full" && <span ref={readout} aria-hidden="true" className="pointer-events-none absolute bottom-2 left-1/2 hidden -translate-x-1/2 whitespace-pre font-mono text-[11px] text-muted sm:block" />}
    </div>
  );
}
