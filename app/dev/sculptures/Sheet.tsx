"use client";

import { useEffect, useRef } from "react";
import { fieldHex } from "@/lib/fields";
import { FOCAL } from "@/lib/locus/gl";
import { plotOf } from "@/lib/locus/map/equation";
import { emptyCast } from "@/lib/locus/map/sculpt";
import { sculpt, SCULPTURES, SUBJECTS, type SculptureKey } from "@/lib/locus/map/sculptures";
import { DOT, inksOf, stageOn } from "@/lib/locus/worldGl";

const KEYS = Object.keys(SCULPTURES) as SculptureKey[];
const SIDES = [[0, -0.18], [2.1, -0.18], [4.2, 0.35]]; // how it's turned, and from how high it's seen
const SIZE = 440;
const POINTS = 2400;

// Every sculpture, one after another, drawn as three stills by one canvas that is never shown.
export default function Sheet() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const stage = stageOn(document.createElement("canvas"));
    if (!stage) return;
    let next = 0;
    let frame = requestAnimationFrame(function draw() {
      const key = KEYS[next++];
      const cast = emptyCast(POINTS);
      sculpt(key, { parts: Array.from({ length: 10 }, (_, i) => `part ${i + 1}`), plot: key === "plot" ? plotOf(String.raw`y = e^{-x/4} \cos(2x)`) : null }, 7).draw(cast, POINTS);
      const dots = stage.dots(Float32Array.from({ length: cast.count * DOT }, (_, k) => (k % DOT < 3 ? (cast.pos[Math.floor(k / DOT) * 4 + (k % DOT)] * 1.5) / 32767 : k % DOT === 5 ? -1 : 0)));
      const inks = inksOf(fieldHex(SUBJECTS.find((s) => s.is === key)?.field ?? (key === "plot" ? "Mathematics" : "Other")));
      const place = { at: [0, 0, 0] as [number, number, number], r: 1 };
      SIDES.forEach(([yaw, pitch], i) => {
        const still = stage.still(SIZE, SIZE, (w, h) => {
          stage.begin({ yaw, pitch, dist: FOCAL * 1.32, target: [0, 0, 0] }, w, h, 1, 1, 0);
          stage.show({ dots, from: place, to: place, ...inks });
        });
        const to = box.current?.querySelector<HTMLCanvasElement>(`[data-of="${key}-${i}"]`);
        if (still && to) to.getContext("2d")?.drawImage(still, 0, 0);
      });
      stage.drop(dots);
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
