import { crestOf } from "@/lib/profile/crest";

// A person's crest, small: their flower seen from straight above, on a dark roundel. Drawn from their id
// (lib/profile/crest.ts), so it's the same wherever their name appears. It stands in where there's no photo.

const r2 = (n: number) => Math.round(n * 100) / 100; // the server and the browser must print the same numbers
const petal = (length: number, width: number) =>
  `M0 0C${r2(width)} ${r2(-length * 0.3)} ${r2(width)} ${r2(-length * 0.78)} 0 ${r2(-length)}C${r2(-width)} ${r2(-length * 0.78)} ${r2(-width)} ${r2(-length * 0.3)} 0 0Z`;

export default function CrestMark({ seed, size = 32, className = "" }: { seed: string; size?: number; className?: string }) {
  const c = crestOf(seed);
  const wide = Math.min(13, (95 / c.petals) * c.slim);
  return (
    <svg width={size} height={size} viewBox="-50 -50 100 100" aria-hidden="true" className={`shrink-0 rounded-full ${className}`} style={{ width: size, height: size }}>
      <circle r="50" fill="var(--color-panel)" />
      <circle r="47" fill="none" stroke={c.outer} strokeOpacity="0.55" strokeWidth="2" />
      <g transform={`rotate(${c.turn})`}>
        {Array.from({ length: c.petals }, (_, i) => (
          <path key={i} d={petal(40, wide)} transform={`rotate(${r2((i * 360) / c.petals)})`} fill={c.outer} fillOpacity="0.85" stroke={c.outer} strokeWidth="1" />
        ))}
        {Array.from({ length: c.inner }, (_, i) => (
          <path key={i} d={petal(23, wide * 0.72)} transform={`rotate(${r2(((i + 0.5) * 360) / c.inner)})`} fill={c.core} fillOpacity="0.95" />
        ))}
        {Array.from({ length: c.dots }, (_, i) => {
          const a = (i * 2 * Math.PI) / c.dots;
          return <circle key={i} cx={r2(Math.cos(a) * 8)} cy={r2(Math.sin(a) * 8)} r="1.9" fill="var(--color-accent)" />;
        })}
        <circle r="2.6" fill="var(--color-accent)" />
      </g>
    </svg>
  );
}
