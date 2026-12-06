import { ImageResponse } from "next/og";
import { OG_SIZE, SiteImage, ogFonts } from "@/lib/og/card";

// The picture any locus link shows when its page has none of its own (Discover, about, profiles…).
export const alt = "locus: write, publish, and discover mathematical and academic work";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image() {
  return new ImageResponse(<SiteImage />, { ...size, fonts: await ogFonts() });
}
