"use client";

import { useEffect, useRef } from "react";
import { fieldHex } from "@/lib/fields";
import { plotOf } from "@/lib/locus/map/equation";
import { emptyCast } from "@/lib/locus/map/sculpt";
import { sculpt, SCULPTURES, SUBJECTS, type SculptureKey } from "@/lib/locus/map/sculptures";
import { coverOf, familyOf, patchOf, sizeOf, stageOn, turnOf } from "@/lib/locus/worldGl";
import { FOCAL } from "@/lib/locus/gl";

const KEYS = Object.keys(SCULPTURES) as SculptureKey[];
const SIDES = [[0, -0.18], [2.1, -0.18], [4.2, 0.35]]; // how it's turned, and from how high it's seen
const SIZE = 440;
const POINTS = 120_000;

// Every sculpture, one after another, drawn as three stills by one canvas that is never shown.
export default function Sheet() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const stage = stageOn(document.createElement("canvas"));
    if (!stage) return;
    let next = 0;
    let frame = requestAnimationFrame(function draw() {
      const key = KEYS[next++];
      const made = sculpt(key, { parts: Array.from({ length: 10 }, (_, i) => `part ${i + 1}`), plot: key === "plot" ? plotOf(String.raw`y = e^{-x/4} \cos(2x)`) : null }, 7);
      const cast = emptyCast(POINTS);
      made.draw(cast, POINTS);
      const body = stage.body(POINTS);
      stage.fill(body, cast);
      const hues = familyOf(fieldHex(SUBJECTS.find((s) => s.is === key)?.field ?? (key === "plot" ? "Mathematics" : "Other")));
      const place = { at: [0, 0, 0] as [number, number, number], r: 1, box: null };
      SIDES.forEach(([yaw, pitch], i) => {
        const still = stage.still(SIZE, SIZE, (w, h) => {
          const dist = FOCAL * 1.32;
          const turn = turnOf(yaw);
          const px = ((h / 2) * FOCAL) / dist;
          const drawn = { body, count: POINTS, from: place, to: place, turnFrom: turn, turnTo: turn, hues, light: 1.2, deep: dist, size: sizeOf(px, coverOf(0.7), POINTS, 1), patch: patchOf(px, POINTS) };
          stage.begin({ yaw: 0, pitch, dist, target: [0, 0, 0] }, w, h, 1, 1);
          stage.solid(drawn);
          stage.points(drawn);
        });
        const to = box.current?.querySelector<HTMLCanvasElement>(`[data-of="${key}-${i}"]`);
        if (still && to) to.getContext("2d")?.drawImage(still, 0, 0);
      });
      stage.drop(body);
      if (next < KEYS.length) frame = requestAnimationFrame(draw);
      else stage.dispose();
    });
    return () => {
      cancelAnimationFrame(frame);
      stage.dispose();
    };
  }, []);
  return (
    <div ref={box} className="mt-10">
      {KEYS.map((key) => (
        <section key={key} className="border-t border-rule py-6">
          <h2 className="font-mono text-[13px]">{key}</h2>
          <p className="mt-1 font-mono text-[12px] text-muted">{SUBJECTS.filter((s) => s.is === key).map((s) => s.name).join(", ") || (key === "plot" ? "an equation from someone's own papers" : "anything the dictionary hasn't got")}</p>
          <div className="mt-3 grid grid-cols-3 gap-px">
            {SIDES.map((_, i) => (
              <canvas key={i} data-of={`${key}-${i}`} width={SIZE} height={SIZE} className="w-full bg-black" role="img" aria-label={`${key}, side ${i + 1}`} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
