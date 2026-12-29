import { fieldsOf } from "@/lib/fields";
import { is3D } from "@/lib/graphs/three";
import { openingOf } from "@/lib/tex/opening";
import { ImageResponse } from "next/og";
import { getPaper, getPaperFragments } from "@/lib/publications/server";
import { OG_SIZE, PaperImage, SiteImage, ogFonts } from "@/lib/og/card";
import { plainSummary, texToPlain } from "@/lib/tex/plain";

// The picture a paper's link shows when it's shared: its title, the line its writer chose or how it opens, and its own graph or equation.
export const alt = "A paper on locus";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = await getPaper(slug).catch(() => null);
  const fonts = await ogFonts();
  if (!p) return new ImageResponse(<SiteImage />, { ...size, fonts }); // no such paper (or no database): the site's card
  // its ★ graph, else one short equation of its own that reads as plain text
  const graph = p.featuredGraph && !is3D(p.featuredGraph) ? p.featuredGraph : null;
  const equation = graph ? undefined : (await getPaperFragments(slug)).flatMap((f) => (f.kind === "equation" ? [texToPlain(`$${f.tex}$`).trim()] : [])).find((t) => t.length > 2 && t.length <= 22 && !/[\\{}^_\n]/.test(t));
  const line = p.hook || plainSummary(openingOf("", p.abstract || p.excerpt), 200);
  return new ImageResponse(<PaperImage title={texToPlain(p.title)} fields={fieldsOf(p)} author={p.authorName} line={line} graph={graph} equation={equation} />, { ...size, fonts });
}
