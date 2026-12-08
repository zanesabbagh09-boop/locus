"use client";

import { useState } from "react";
import Link from "next/link";

// Under a statement's card: copy its link, save its picture, go and read the paper.
const ACTION = "border border-rule px-3.5 py-2 font-mono text-[13px] text-soft transition-colors hover:border-accent hover:text-accent";

export default function CardActions({ slug, n, fileName }: { slug: string; n: number; fileName: string }) {
  const [copied, setCopied] = useState<"link" | "embed" | null>(null);
  const put = (what: "link" | "embed", text: string) => {
    navigator.clipboard
      ?.writeText(text)
      .then(() => {
        setCopied(what);
        setTimeout(() => setCopied(null), 1600);
      })
      .catch(() => {});
  };
  const copy = () => put("link", `${window.location.origin}/p/${slug}/card/${n}`);
  // The card for another site: a frame around /embed/card/…
  const embed = () => put("embed", `<iframe src="${window.location.origin}/embed/card/${slug}/${n}" width="600" height="340" style="border:0;max-width:100%" loading="lazy" title="A result on locus"></iframe>`);
  return (
    <div className="mt-7 flex flex-wrap items-center gap-3">
      <button type="button" onClick={copy} className={`${ACTION} ${copied === "link" ? "border-accent text-accent" : ""}`}>
        {copied === "link" ? "✓ link copied" : "copy the link"}
      </button>
      <button type="button" onClick={embed} title="Copy a snippet that shows this card on another site" className={`${ACTION} ${copied === "embed" ? "border-accent text-accent" : ""}`}>
        {copied === "embed" ? "✓ snippet copied" : "embed </>"}
      </button>
      <a href={`/p/${slug}/card/${n}/opengraph-image`} download={`${fileName}.png`} className={ACTION}>
        download the image ↓
      </a>
      <Link href={`/p/${slug}`} className={`${ACTION} border-accent text-accent`}>
        read the proof →
      </Link>
      <Link href={`/p/${slug}?replay`} className={ACTION}>
        ▶ {"\\replay"}
      </Link>
    </div>
  );
}
