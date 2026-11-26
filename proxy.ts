import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  // Run on every page EXCEPT static files, images, and the TeX/PDF worker files.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|siglum/|pdfjs/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};