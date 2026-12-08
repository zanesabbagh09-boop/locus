import { seedOf } from "@/lib/profile/crest";
import type { WritingSession } from "@/lib/social/sessions";

// Someone's writing, as the rings of a tree: one ring for each sealed sitting in the scriptorium, the first at
// the heart, the latest under the bark. A long sitting leaves a wide ring. The wobble is theirs (from their id),
// and every ring follows it, the way a real trunk keeps its shape as it grows.

const r2 = (n: number) => Math.round(n * 100) / 100;
const SHOWN = 60; // rings drawn (the most recent)

export default function GrowthRings({ sessions, seed, size = 200, className = "" }: { sessions: WritingSession[]; seed: string; size?: number; className?: string }) {
  const rings = sessions.slice(-SHOWN);
  const h = seedOf(`rings:${seed}`);
  const [a, b, c] = [(h % 628) / 100, ((h >>> 8) % 628) / 100, ((h >>> 16) % 628) / 100];
  // The trunk's outline at radius r: a circle, pushed in and out a little.
  const outline = (r: number) => {
    const points: string[] = [];
    for (let i = 0; i < 48; i++) {
      const t = (i / 48) * 2 * Math.PI;
      const k = r * (1 + 0.045 * Math.sin(2 * t + a) + 0.03 * Math.sin(3 * t + b) + 0.018 * Math.sin(5 * t + c));
      points.push(`${r2(k * Math.cos(t))} ${r2(k * Math.sin(t))}`);
    }
    return `M${points.join("L")}Z`;
  };
  const widths = rings.map((s) => 2.2 + Math.sqrt(s.minutes) * 0.75); // a 25-minute ring ≈ 6, a 50-minute one ≈ 7.5
  const total = 5 + widths.reduce((sum, w) => sum + w, 0);
  const scale = Math.min(1.6, 92 / total); // few rings: a small young trunk, not one stretched to fill the box
  const bounds: number[] = [];
  widths.reduce((sum, w) => {
    bounds.push((sum + w) * scale);
    return sum + w;
  }, 5);
  return (
    <svg width={size} height={size} viewBox="-100 -100 200 200" role="img" aria-label={`${sessions.length} ${sessions.length === 1 ? "ring" : "rings"}: one for each sitting`} className={className} style={{ width: size, height: size }}>
      {/* widest first, so each ring shows as the band between it and the one inside */}
      {[...bounds].reverse().map((r, k) => {
        const i = bounds.length - 1 - k;
        return <path key={i} d={outline(r)} fill={i % 2 ? "var(--color-panel)" : "var(--color-ink)"} stroke="var(--color-accent)" strokeOpacity={i === bounds.length - 1 ? 0.95 : 0.42} strokeWidth={i === bounds.length - 1 ? 1.6 : 0.9} />;
      })}
      <path d={outline(5 * scale)} fill="var(--color-accent)" fillOpacity="0.9" />
    </svg>
  );
}
