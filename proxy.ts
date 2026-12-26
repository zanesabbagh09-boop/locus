import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  // /p/<slug>.pdf is the paper's PDF, served from locus.pub by app/pdf/[slug] (Google Scholar wants it beside the page).
  const pdf = /^\/p\/([a-z0-9-]+)\.pdf$/.exec(request.nextUrl.pathname);
  if (pdf) return NextResponse.rewrite(new URL(`/pdf/${pdf[1]}`, request.url));
  // A link cut off in the middle of a letter (/p/%E0%A4): nothing can be read from it, and Next answers a bare 500.
  try {
    decodeURIComponent(request.nextUrl.pathname);
  } catch {
    return NextResponse.redirect(new URL("/that-link-is-cut-off", request.url));
  }
  return await updateSession(request);
}

export const config = {
  // Run on every page EXCEPT static files, images, and the TeX/PDF worker files.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|siglum/|pdfjs/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};