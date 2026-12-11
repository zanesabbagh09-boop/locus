import LocusMark from "@/components/LocusMark";

// Something is being read: the locus mark turns, beside a % line saying what's coming.
export default function Waiting({ children, className = "" }: { children: string; className?: string }) {
  return (
    <p role="status" className={`flex items-center gap-3 font-mono text-[12px] text-muted ${className}`}>
      <LocusMark size={16} className="shrink-0 text-accent opacity-70 motion-safe:animate-[spin_5s_linear_infinite]" />
      {children}
    </p>
  );
}
