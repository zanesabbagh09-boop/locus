import Rose from "@/components/Rose";

// A page or section is being read: the rose drawing itself (components/Rose.tsx, 48px), centered, with a % line
// under it saying what's coming. The line waits 300ms like the rose, so a quick read doesn't flash it.
export default function Waiting({ children, className = "" }: { children: string; className?: string }) {
  return (
    <div role="status" className={`flex flex-col items-center gap-4 py-10 ${className}`}>
      <Rose size="page" label={null} pad={false} className="text-accent" />
      <p className="locus-rose-delay font-mono text-[12px] text-muted">{children}</p>
    </div>
  );
}
