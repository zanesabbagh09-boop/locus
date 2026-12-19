import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  // /p/<slug>.pdf is the paper's PDF, served from locus.pub by app/pdf/[slug] (Google Scholar wants it beside the page).
  const pdf = /^\/p\/([a-z0-9-]+)\.pdf$/.exec(request.nextUrl.pathname);
  if (pdf) return NextResponse.rewrite(new URL(`/pdf/${pdf[1]}`, request.url));
  const old = oldLocus(request);
  if (old) return NextResponse.redirect(old);
  return await updateSession(request);
}

// \locus is one locus now, your own (app/locus/LocusPage.tsx). Links to what it was before (the garden at /garden,
// its tabs ?view=…, the twelve forms, the tour, a day ?on=, a path ?from=&to=, a constellation &stars=, a field's petal
// ?field=) go to /locus, keeping only what it still reads: whose (?who=), a thing on it (?at=, with ?born= from the
// editor), and in development ?demo=, ?mood=, ?world=, ?solo= and ?cam=. (Here and not in next.config.ts: a config redirect hands the query
// on to where it sends you, which for /locus?view=… would be itself.)
// (Next's own, like _rsc on a navigation inside the site, are left alone.)
const KEPT = new Set(["who", "at", "born", "demo", "mood", "world", "solo", "cam"]);
const kept = (key: string) => KEPT.has(key) || key.startsWith("_");
function oldLocus(request: NextRequest): URL | null {
  const { pathname, searchParams } = request.nextUrl;
  if (pathname !== "/garden" && pathname !== "/locus") return null;
  const stale = pathname === "/garden" || [...searchParams.keys()].some((key) => !kept(key));
  if (!stale) return null;
  const to = new URL("/locus", request.url);
  for (const [key, value] of searchParams) if (kept(key)) to.searchParams.append(key, value);
  return to;
}

export const config = {
  // Run on every page EXCEPT static files, images, and the TeX/PDF worker files.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|siglum/|pdfjs/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};