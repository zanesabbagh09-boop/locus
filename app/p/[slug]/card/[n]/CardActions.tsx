"use client";

import { useState } from "react";
import Link from "next/link";

// Under a statement's card: read the paper (solid), copy its link or a snippet, save its picture, \\replay (outlined).
const ACTION = "locus-control"; // (DESIGN.md, controls: outlined; the one that reads the paper is solid)

export default function CardActions({ slug, n, fileName, proof }: { slug: string; n: number; fileName: string; proof: boolean }) {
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
    <div className="mt-7 flex flex-wrap items-center gap-2">
      <Link href={`/p/${slug}`} className={`${ACTION} locus-primary`}>
        {proof ? "read the proof" : "read the paper"}
      </Link>
      <button type="button" onClick={copy} className={ACTION} aria-live="polite">
        {copied === "link" ? "✓ link copied" : "copy the link"}
      </button>
      <button type="button" onClick={embed} title="Copy a snippet that shows this card on another site" className={ACTION} aria-live="polite">
        {copied === "embed" ? "✓ snippet copied" : "embed </>"}
      </button>
      <a href={`/p/${slug}/card/${n}/opengraph-image`} download={`${fileName}.png`} className={ACTION}>
        download the image
      </a>
      <Link href={`/p/${slug}?replay`} className={ACTION}>
        ▶ {"\\replay"}
      </Link>
    </div>
  );
}
