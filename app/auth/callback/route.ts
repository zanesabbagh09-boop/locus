import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { NEXT_COOKIE, safeNext, welcomeFirst } from "@/lib/auth/next";

const read = (cookie: string) => {
  try {
    return decodeURIComponent(cookie);
  } catch {
    return ""; // (cut off or made up: the usual page)
  }
};

// Google → Supabase → here with a one-time ?code=…
// We trade the code for a signed-in session (saved as a cookie), then go back to the page the reader
// was on (the sign-in page left it in a short-lived cookie), or to the library.
export async function GET(request: NextRequest) {
  const { origin, searchParams } = request.nextUrl;
  const code = searchParams.get("code");

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const next = safeNext(read(request.cookies.get(NEXT_COOKIE)?.value ?? ""));
      const back = NextResponse.redirect(`${origin}${welcomeFirst(next, data.user?.created_at)}`);
      back.cookies.delete(NEXT_COOKIE);
      return back;
    }
  }

  return NextResponse.redirect(`${origin}/sign-in?error=1`);
}