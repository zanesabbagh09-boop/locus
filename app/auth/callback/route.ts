import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Google → Supabase → here with a one-time ?code=…
// We trade the code for a signed-in session (saved as a cookie), then go to My Library.
export async function GET(request: NextRequest) {
  const { origin, searchParams } = request.nextUrl;
  const code = searchParams.get("code");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}/library`);
  }

  return NextResponse.redirect(`${origin}/sign-in?error=1`);
}