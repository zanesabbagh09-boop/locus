import type { ReactNode } from "react";

// The dot kit's frame: a thin border round a graphic made of dots and thin lines, with a tiny mono caption at its
// top left. Under it, when given: one big word, then one line of text. Every chart and illustration on the site
// sits in one of these (DESIGN.md, the dot kit).
export default function DotFrame({
  caption,
  word,
  line,
  children,
  className = "",
  bare = false,
}: {
  caption?: ReactNode; // the mono caption inside the frame, top left
  word?: string; // the big one-word caption under the frame
  line?: ReactNode; // …and the one line under that
  children: ReactNode;
  className?: string;
  bare?: boolean; // no padding: what's inside fills the frame (a canvas)
}) {
  return (
    <figure className={className}>
      <div className="locus-frame">
        {caption && <span className="locus-frame-cap locus-eyebrow">{caption}</span>}
        <div className={bare ? "" : `px-3 pb-3 ${caption ? "pt-9" : "pt-3"}`}>{children}</div>
      </div>
      {(word || line) && (
        <figcaption className="mt-5">
          {word && <p className="locus-head">{word}</p>}
          {line && <p className="locus-copy locus-narrow mt-2">{line}</p>}
        </figcaption>
      )}
    </figure>
  );
}
