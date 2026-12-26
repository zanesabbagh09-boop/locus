import { ImageResponse } from "next/og";
import { OG_SIZE, PageImage, SiteImage, ogFonts } from "@/lib/og/card";
import { getAuthor, resolveAuthor } from "@/lib/publications/server";
import { plainSummary } from "@/lib/tex/plain";
import { SITE_URL } from "@/lib/site";

// The picture someone's page shows when it's shared: their name, and their bio or what they've made.
export const alt = "Someone's page on locus";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id: param } = await params;
  const id = await resolveAuthor(param).catch(() => null);
  const author = id ? await getAuthor(id).catch(() => null) : null;
  const fonts = await ogFonts();
  if (!author) return new ImageResponse(<SiteImage />, { ...size, fonts });
  const made = [author.papers && `${author.papers} ${author.papers === 1 ? "paper" : "papers"}`, author.ideas && `${author.ideas} ${author.ideas === 1 ? "idea" : "ideas"}`].filter(Boolean).join(", ");
  return new ImageResponse(<PageImage word={"\\author"} title={author.name} line={author.bio ? plainSummary(author.bio, 130) : made} path={`${SITE_URL.replace(/^https?:\/\//, "")}/u/${param.length > 30 ? "" : param}`.replace(/\/u\/$/, "")} />, { ...size, fonts });
}
