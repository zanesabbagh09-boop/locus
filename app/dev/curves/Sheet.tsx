"use client";

import { useEffect, useRef } from "react";
import { fieldHex } from "@/lib/fields";
import { FOCAL } from "@/lib/locus/gl";
import { CURVE_KEYS, curveOf, type CurveKey } from "@/lib/locus/map/curves";
import { SUBJECTS } from "@/lib/locus/map/dictionary";
import { plotOf } from "@/lib/locus/map/equation";
import { growthOf } from "@/lib/locus/map/growth";
import { stageOn } from "@/lib/locus/worldGl";
import { parseHex } from "@/lib/oklch";

const SHOTS: [papers: number, yaw: number][] = [[1, 0], [3, 0], [6, 0], [12, 0], [24, 0], [24, 0.8]];
const SIZE = 360;
const fieldOf = (key: CurveKey) => SUBJECTS.find((s) => s.is === key)?.field ?? (key === "plot" ? "Mathematics" : "Other");

// Every curve, one after another, drawn as stills by one canvas that is never shown.
export default function Sheet() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const stage = stageOn(document.createElement("canvas"));
    if (!stage) return;
    let next = 0;
    let frame = requestAnimationFrame(function draw() {
      const key = CURVE_KEYS[next++];
      const curve = curveOf(key, key === "plot" ? plotOf(String.raw`y = e^{-x/4} \cos(2x)`) : null);
      const ink = parseHex(fieldHex(fieldOf(key)));
      SHOTS.forEach(([papers, yaw], i) => {
        const { lines, size } = growthOf({ papers, ideas: 0, drafts: 0 });
        const dots = stage.dots(Float32Array.from(curve.lines.slice(0, lines).flatMap((l, k) => Array.from({ length: l.length / 4 }, (_, d) => [l[d * 4], l[d * 4 + 1], l[d * 4 + 2], k, -1]).flat())));
        const place = { at: [0, 0, 0] as [number, number, number], r: size / 2.5 };
        const still = stage.still(SIZE, SIZE, (w, h) => {
          stage.begin({ yaw, pitch: -0.2, dist: FOCAL * 1.25, target: [0, 0, 0] }, w, h, 1, 1, 0);
          stage.show({ dots, from: place, to: place, ink });
        });
        const to = box.current?.querySelector<HTMLCanvasElement>(`[data-of="${key}-${i}"]`);
        if (still && to) to.getContext("2d")?.drawImage(still, 0, 0);
        stage.drop(dots);
      });
      if (next < CURVE_KEYS.length) frame = requestAnimationFrame(draw);
      else stage.dispose();
    });
    return () => {
      cancelAnimationFrame(frame);
      stage.dispose();
    };
  }, []);
  return (
    <div ref={box} className="mt-10">
      {CURVE_KEYS.map((key) => (
        <section key={key} className="border-t border-rule py-4">
          <h2 className="font-mono text-[13px]">
            {key} <span className="text-muted">{SUBJECTS.filter((s) => s.is === key).map((s) => s.name).join(", ") || (key === "plot" ? "an equation from someone's own papers" : "anything the dictionary hasn't got")}</span>
          </h2>
          <div className="mt-3 grid grid-cols-3 gap-px md:grid-cols-6">
            {SHOTS.map(([papers], i) => (
              <canvas key={i} data-of={`${key}-${i}`} width={SIZE} height={SIZE} className="w-full bg-black" role="img" aria-label={`${key}, ${papers} papers`} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
