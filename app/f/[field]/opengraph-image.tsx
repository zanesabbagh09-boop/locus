import { ImageResponse } from "next/og";
import { OG_SIZE, PageImage, SiteImage, ogFonts } from "@/lib/og/card";
import { FIELD_SAYS, fieldFromSlug } from "@/lib/fields";
import { SITE_URL } from "@/lib/site";

// The picture a field's link shows when it's shared: its name and what's in it.
export const alt = "A field on locus";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ field: string }> }) {
  const { field: slug } = await params;
  const field = fieldFromSlug(slug);
  const fonts = await ogFonts();
  return new ImageResponse(field ? <PageImage word={"\\field"} title={`${field.toLowerCase()}.`} line={FIELD_SAYS[field] ?? ""} field={field} path={`${SITE_URL.replace(/^https?:\/\//, "")}/f/${slug}`} /> : <SiteImage />, { ...size, fonts });
}
