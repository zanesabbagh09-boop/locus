// A reading order as a path: one dot a step, left to right, joined by a thin line. A step whose field is known
// wears its color; one that isn't known yet is a ring. Past the steps drawn, the rest is a number ("+12").
// It says how long a list is and what it's made of at a glance; the steps themselves are links in the page.
export default function DotPath({ steps, total = steps.length, label, className = "" }: { steps: { id: string; color: string | null }[]; total?: number; label: string; className?: string }) {
  const STEP = 16;
  const R = 3.6;
  const more = Math.max(0, total - steps.length);
  const wide = Math.max(1, steps.length) * STEP + (more ? 36 : 0);
  const x = (i: number) => STEP / 2 + i * STEP;
  return (
    <svg role="img" aria-label={label} width={wide} height={16} viewBox={`0 0 ${wide} 16`} className={`block max-w-full shrink-0 ${className}`}>
      {steps.length > 1 && <line x1={x(0)} x2={x(steps.length - 1) + (more ? STEP * 0.6 : 0)} y1={8} y2={8} stroke="var(--color-rule-strong)" strokeWidth="1" />}
      {steps.length === 0 && <circle cx={x(0)} cy={8} r={R - 0.6} fill="none" stroke="var(--color-muted)" strokeWidth="1" />}
      {steps.map((s, i) => (s.color ? <circle key={s.id} cx={x(i)} cy={8} r={R} fill={s.color} /> : <circle key={s.id} cx={x(i)} cy={8} r={R - 0.6} fill="var(--color-ink)" stroke="var(--color-muted)" strokeWidth="1.2" />))}
      {more > 0 && (
        <text x={steps.length * STEP + 6} y={8} dy="0.34em" className="fill-muted font-mono text-[11px] tabular-nums">
          +{more}
        </text>
      )}
    </svg>
  );
}
