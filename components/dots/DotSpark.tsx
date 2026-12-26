// A tiny trend, one dot a value, left to right. The last dot is the big one. No line, no fill.
export default function DotSpark({
  values,
  label,
  width = 120,
  height = 28,
  color = "var(--color-bright)",
  className = "",
}: {
  values: number[];
  label: string; // what a screen reader hears: "opened, last 14 days: 3 to 9"
  width?: number;
  height?: number;
  color?: string;
  className?: string;
}) {
  const top = Math.max(1, ...values);
  const pad = 3;
  const x = (i: number) => (values.length < 2 ? width / 2 : pad + (i * (width - pad * 2)) / (values.length - 1));
  const y = (v: number) => height - pad - (Math.max(0, v) / top) * (height - pad * 2);
  return (
    <svg role="img" aria-label={label} width={width} height={height} viewBox={`0 0 ${width} ${height}`} className={`block overflow-visible ${className}`}>
      <line x1={pad} x2={width - pad} y1={height - pad} y2={height - pad} stroke="var(--color-rule)" strokeWidth="1" />
      {values.map((v, i) => {
        const last = i === values.length - 1;
        return <circle key={i} cx={x(i)} cy={y(v)} r={last ? 2.6 : 1.5} fill={color} opacity={last ? 1 : v > 0 ? 0.75 : 0.3} />;
      })}
    </svg>
  );
}
