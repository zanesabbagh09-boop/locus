"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import LocusMap, { type LocusCallout, type LocusPose } from "@/components/LocusMap";
import { buildField, FIELD_DIST, type FieldPoint, type Room } from "@/lib/dots/fieldModel";
import { FIELDS, fieldColor, fieldHex } from "@/lib/fields";
import { useFieldColors } from "@/lib/fieldColors";
import { useTheme } from "@/lib/useTheme";

// The dot kit's big point cloud: every real thing one bright dot in its field's color, in a faint dust that gives
// the cloud its body. It's drawn by the locus's own renderer (WebGL, one canvas; lib/dots/fieldModel.ts makes the
// model). It drifts slowly, leans toward the pointer, and stops when it's off screen. Pointing at a dot names it
// at the end of a thin line; pressing it opens it. A few dots are named without being asked.
// It is an extra: everything in it is also in the page as an ordinary link. One of these a page, at most.
export type { FieldPoint };

const HOME = { target: [0, 0, 0] as [number, number, number], dist: FIELD_DIST, pitch: 0 };

export default function Field({
  points,
  arrange = "time",
  lit = null,
  focus = null,
  hot = null,
  onHot,
  onOpen,
  named = 6,
  keepOut = null,
  room,
  roomNarrow,
  label,
  className = "",
}: {
  points: FieldPoint[];
  arrange?: "time" | "ranked"; // spread along time, or gathered by field with the best received biggest
  lit?: Set<string> | null; // the things to show at full brightness (the rest dim); null: all of them
  focus?: string | null; // a field: the others dim, and the view goes to it
  hot?: string | null; // a thing lit from outside (its row is pointed at)
  onHot?: (id: string | null) => void; // the thing under the pointer
  onOpen?: (id: string) => void;
  named?: number; // how many things are named unasked (the newest, or the best received)
  keepOut?: [number, number, number, number] | null; // where no name may go (a headline lies there): x0, y0, x1, y1 as parts of the frame
  room?: Room; // where the ranked clusters go, and where a chosen field is brought to (x0, y0, x1, y1 as parts of the frame): clear of a headline
  roomNarrow?: Room; // …on a phone
  label: string; // what the picture is, for a screen reader
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState<{ aspect: number; narrow: boolean } | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const [w, h] = [el.clientWidth, el.clientHeight];
      if (w < 2 || h < 2) return;
      const aspect = Math.round((w / h) * 8) / 8; // (in steps, so a small resize doesn't rebuild the cloud)
      const narrow = w < 640;
      setFrame((was) => (was && was.aspect === aspect && was.narrow === narrow ? was : { aspect, narrow }));
    };
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(el);
    return () => watcher.disconnect();
  }, []);

  const day = useTheme() === "white";
  const colors = useFieldColors(); // (someone's own field colors: the cloud is rebuilt in them)
  const built = useMemo(() => {
    void colors;
    return frame ? buildField(points, { aspect: frame.aspect, dust: frame.narrow ? 13_000 : 26_000, colorOf: (f) => fieldHex(f), textOf: (f) => fieldColor(f), day, room: frame.narrow ? roomNarrow : room, names: !frame.narrow }) : null;
  }, [points, frame, colors, day, room, roomNarrow]);

  const focusAt = focus ? (FIELDS as readonly string[]).indexOf(focus) : -1;
  // How bright each point is: what's outside the set, or outside the chosen field, is dimmed.
  const state = useMemo(() => {
    if (!built) return new Float32Array(0);
    const { model, fieldOf } = built;
    const out = new Float32Array(model.count);
    for (let i = 0; i < model.count; i++) {
      const owner = model.owner[i];
      const inFocus = focusAt < 0 || fieldOf[i] === focusAt;
      if (owner < 0) out[i] = focusAt < 0 ? 1 : inFocus ? 2 : fieldOf[i] < 0 ? 0.55 : 0.16; // (a chosen field's dust is all the body the cloud has: it's drawn stronger)
      else out[i] = !lit || lit.has(model.entities[owner].id) ? 1 : 0.1;
    }
    return out;
  }, [built, lit, focusAt]);

  // Choosing a field brings it to the middle of the room (the frame's own middle, with no room given) and nearer.
  const pose = useMemo<LocusPose | null>(() => {
    if (!built || !frame) return null;
    const n = focusAt + 2 + (arrange === "ranked" ? 100 : 0);
    if (focusAt < 0) return { n, target: HOME.target, dist: HOME.dist, pitch: 0 };
    const dist = arrange === "ranked" ? FIELD_DIST * 0.62 : FIELD_DIST * 0.8;
    const box = (frame.narrow ? roomNarrow : room) ?? [0, 0, 1, 1];
    const [halfH, halfW] = [dist / 2.4, (dist / 2.4) * frame.aspect]; // (2.4: the renderer's focal length)
    const at = built.center[arrange][focusAt];
    const dx = arrange === "ranked" ? (box[0] + box[2] - 1) * halfW : 0; // (by time a field runs the whole width: only its height is set)
    return { n, target: [at[0] - dx, at[1] + (box[1] + box[3] - 1) * halfH, at[2]], dist, pitch: 0 };
  }, [built, frame, focusAt, arrange, room, roomNarrow]);

  // The few that are named unasked: the newest (by time) or the best received (ranked), among what's lit.
  const callouts = useMemo<LocusCallout[]>(() => {
    if (!built || named <= 0) return [];
    const shown = points.map((p, i) => ({ p, i })).filter(({ p }) => !p.small && !/^untitled\b/i.test(p.title.trim()) && (!lit || lit.has(p.id)) && (focusAt < 0 || p.field === focus)); // (a paper nobody named isn't one to point out)
    shown.sort((a, b) => (arrange === "ranked" ? (b.p.weight ?? 0) - (a.p.weight ?? 0) : 0) || b.p.when - a.p.when);
    return shown.slice(0, frame?.narrow ? Math.min(named, 2) : points.length <= 8 ? 8 : named).map(({ p, i }) => {
      const text = p.title.replace(/\$+/g, "");
      return { i, text: text.length > 36 ? `${text.slice(0, 35)}…` : text };
    });
  }, [built, points, lit, focus, focusAt, arrange, named, frame]);

  return (
    <div ref={box} className={`relative ${className}`}>
      {built && (
        <LocusMap
          mode="field"
          model={built.model}
          layout={arrange === "ranked" ? "ranked" : "plant"}
          shapes={{ ranked: built.ranked }}
          home={HOME}
          colors={built.model.base}
          state={state}
          now={1}
          turning={false}
          speed={0}
          labels
          selected={null}
          focus={null}
          onPick={(i) => i !== null && built.model.entities[i] && onOpen?.(built.model.entities[i].id)}
          pose={pose}
          callouts={callouts}
          hot={hot ? (built.index.get(hot) ?? null) : null}
          onHover={(i) => onHot?.(i === null ? null : (built.model.entities[i]?.id ?? null))}
          keepOut={keepOut}
          label={label}
        />
      )}
    </div>
  );
}
