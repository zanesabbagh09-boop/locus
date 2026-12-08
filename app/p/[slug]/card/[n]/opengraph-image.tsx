import { ImageResponse } from "next/og";
import { OG_SIZE, SiteImage, TheoremImage, ogFonts } from "@/lib/og/card";
import { texToPlain } from "@/lib/tex/plain";
import { SITE_URL } from "@/lib/site";
import { loadCard } from "./load";

// The picture a statement's card shows when its link is shared (and what "download the image" saves).
export const alt = "A result published on locus";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ slug: string; n: string }> }) {
  const { slug, n } = await params;
  const card = await loadCard(slug, n).catch(() => null);
  const fonts = await ogFonts();
  if (!card) return new ImageResponse(<SiteImage />, { ...size, fonts });
  const { paper, fragment } = card;
  const title = fragment.kind === "theorem" && fragment.title ? ` (${texToPlain(fragment.title)})` : "";
  return new ImageResponse(
    <TheoremImage
      label={card.label ? `${card.label}${title}.` : ""}
      statement={texToPlain(fragment.kind === "theorem" ? fragment.tex : `$${fragment.tex}$`)}
      display={fragment.kind === "equation"}
      field={paper.field}
      author={paper.authorName}
      paper={texToPlain(paper.title) || "Untitled"}
      year={String(new Date(paper.publishedAt).getUTCFullYear())}
      path={`${SITE_URL.replace(/^https?:\/\//, "")}/p/${paper.slug}`}
    />,
    { ...size, fonts },
  );
}
