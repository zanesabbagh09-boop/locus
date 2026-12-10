"use client";

// Something couldn't be read. Says what, in plain words, and offers to try again: the one way every page
// tells a reader a load failed. The red marks the box; the words stay readable.
export default function LoadError({ what, onRetry, className = "" }: { what: string; onRetry?: () => void; className?: string }) {
  return (
    <div role="alert" className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border border-error/70 px-4 py-3 ${className}`}>
      <p className="font-mono text-[13px] text-soft">
        <span className="text-error">\error</span> {what} couldn&apos;t be read just now.
      </p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="border border-rule px-3 py-1.5 font-mono text-[12.5px] text-paper transition-colors hover:border-accent hover:text-accent focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-accent"
        >
          \retry
        </button>
      )}
    </div>
  );
}
