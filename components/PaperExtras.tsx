import Link from "next/link";

// Another way into a paper, in one quiet row on its page: its family tree.
export default function PaperExtras({ paper, className = "" }: { paper: { slug: string }; className?: string }) {
  return (
    <div className={`flex flex-wrap items-center gap-x-6 gap-y-1 ${className}`}>
      <Link href={`/p/${paper.slug}/tree`} className="locus-link locus-meta" title="What this paper stands on, and what has grown from it">
        {"\\lineage"}
      </Link>
    </div>
  );
}
