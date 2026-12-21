import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense, type CSSProperties } from "react";
import MathText from "@/components/MathText";
import CrestMark from "@/components/Crest";
import { getPaper } from "@/lib/publications/server";
import { fieldColor } from "@/lib/fields";
import TexPreview from "@/components/TexPreview";
import { SITE_URL } from "@/lib/site";
import Rose from "@/components/Rose";

// A paper, for other sites: its title, who wrote it and how it opens, to sit inside an <iframe>.
export const metadata: Metadata = { robots: { index: false } };
type Params = { params: Promise<{ slug: string }> };

export default function Page({ params }: Params) {
  return (
    <Suspense fallback={<Rose size="page" className="text-paper" />}>
      <Embed params={params} />
    </Suspense>
  );
}

async function Embed({ params }: Params) {
  const { slug } = await params;
  const p = await getPaper(slug).catch(() => null);
  if (!p) notFound();
  const link = `${SITE_URL}/p/${p.slug}`;
  const date = new Date(p.publishedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).toLowerCase();
  return (
    <main className="min-h-screen bg-ink p-0 text-paper">
      <a href={link} target="_blank" rel="noopener" className="block h-full border border-rule px-5 py-4 transition-colors hover:border-accent" style={{ "--field": fieldColor(p.field) } as CSSProperties}>
        <p className="flex justify-between gap-4 font-mono text-[12px] text-muted">
          <span>
            <span className="text-muted">{"\\paper"}</span>[<span className="text-[var(--field)]">{p.field.toLowerCase()}</span>]
          </span>
          <span>{date}</span>
        </p>
        <h1 className="mt-2.5 line-clamp-2 text-[26px] font-normal leading-[1.15] text-paper">
          <MathText inline text={p.title || "Untitled"} />
        </h1>
        <p className="mt-2.5 flex items-center gap-2.5 text-[15.5px] text-soft">
          <CrestMark seed={p.authorId} size={22} />
          {p.authorName}
        </p>
        {(p.abstract || p.excerpt) && <TexPreview text={p.abstract || p.excerpt} className="mt-2.5 line-clamp-3 block text-[15px] leading-6 text-soft" />}
        <p className="mt-3 flex items-center justify-between font-mono text-[12px]">
          <span className="text-accent">read it on locus</span>
          <span className="text-muted">locus.pub</span>
        </p>
      </a>
    </main>
  );
}
