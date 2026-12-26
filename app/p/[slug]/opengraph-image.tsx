import { fullDate } from "@/lib/date";
import { ImageResponse } from "next/og";
import { getPaper } from "@/lib/publications/server";
import { OG_SIZE, PaperImage, SiteImage, ogFonts } from "@/lib/og/card";
import { plainSummary, texToPlain } from "@/lib/tex/plain";
import { SITE_URL } from "@/lib/site";

// The picture a paper's link shows when it's shared: its field, title, author and the start of its abstract.
export const alt = "A paper on locus";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = await getPaper(slug).catch(() => null);
  const fonts = await ogFonts();
  if (!p) return new ImageResponse(<SiteImage />, { ...size, fonts }); // no such paper (or no database): the site's card
  const date = fullDate(p.publishedAt);
  return new ImageResponse(
    <PaperImage
      title={texToPlain(p.title)}
      field={p.field}
      author={p.authorName}
      date={date}
      summary={plainSummary(p.abstract || p.excerpt, 400)}
      path={`${SITE_URL.replace(/^https?:\/\//, "")}/p/${p.slug}`}
    />,
    { ...size, fonts },
  );
}
