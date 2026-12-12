// "1640/2000": how much of a box's limit is used, shown only once it's past 80% (before that it's noise).
export const nearLimit = (length: number, max: number) => length > max * 0.8;

export default function CharCount({ length, max, className = "", sep = "/" }: { length: number; max: number; className?: string; sep?: string }) {
  if (!nearLimit(length, max)) return null;
  return (
    <span aria-live="polite" className={`font-mono tabular-nums ${length >= max ? "text-error" : ""} ${className}`}>
      {length}
      {sep}
      {max}
    </span>
  );
}
