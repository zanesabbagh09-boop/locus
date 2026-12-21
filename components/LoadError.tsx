"use client";

// Something couldn't be read. Says what, in one lowercase % line on a hairline, and offers \retry: the one way every
// page tells a reader a load failed. The hairline is the error color; the words stay readable.
export default function LoadError({ what, onRetry, className = "" }: { what: string; onRetry?: () => void; className?: string }) {
  return (
    <div role="alert" className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-error/70 pt-4 ${className}`}>
      <p className="locus-meta text-soft">
        <span className="text-error">%</span> {what} couldn&apos;t be read just now.
      </p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="locus-arrow locus-meta min-h-10 text-paper">
          {"\\retry"} <span className="locus-arr">→</span>
        </button>
      )}
    </div>
  );
}
