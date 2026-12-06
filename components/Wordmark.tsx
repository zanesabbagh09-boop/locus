type Props = {
  className?: string; // size, e.g. "text-5xl"
  // Old wordmark options. Kept so existing <Wordmark stretch scratch spacing /> calls still compile; they do nothing now.
  stretch?: number;
  scratch?: number;
  spacing?: number;
};

// The "locus" wordmark: lowercase Computer Modern, like a LaTeX title. Takes the accent color.
export default function Wordmark({ className = "" }: Props) {
  return <span className={`inline-block font-serif leading-none text-accent ${className}`}>locus</span>;
}
