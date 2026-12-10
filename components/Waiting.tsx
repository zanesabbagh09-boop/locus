import LogoMark from "@/components/LogoMark";

// Something is being read: the twelve dots turn, beside a % line saying what's coming.
export default function Waiting({ children, className = "" }: { children: string; className?: string }) {
  return (
    <p role="status" className={`flex items-center gap-3 font-mono text-[12px] text-muted ${className}`}>
      <LogoMark size={16} className="shrink-0 text-accent opacity-70 motion-safe:animate-[spin_5s_linear_infinite]" />
      {children}
    </p>
  );
}
