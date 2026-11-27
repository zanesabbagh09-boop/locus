// The locus mark: twelve points the same distance from a center point.
// Every 30°, one dot on a circle of radius 36 around (50, 50).
const DOTS = Array.from({ length: 12 }, (_, i) => {
  const angle = (i * Math.PI) / 6;
  // Rounded to 2 decimals so server and browser print the exact same numbers.
  const round = (n: number) => Math.round(n * 100) / 100;
  return { cx: round(50 + 36 * Math.cos(angle)), cy: round(50 + 36 * Math.sin(angle)) };
});

// Takes its color from the text color around it (e.g. className="text-accent").
export default function LogoMark({ size = 36, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} role="img" aria-label="locus">
      <g fill="currentColor">
        <circle cx="50" cy="50" r="9" />
        {DOTS.map((d, i) => (
          <circle key={i} cx={d.cx} cy={d.cy} r="7.5" />
        ))}
      </g>
    </svg>
  );
}
