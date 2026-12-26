import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// The addresses of the \locus page, which is gone. Links to it are still out there, most with a ?… that no longer
// means anything: each opens your profile, or Discover when nobody's signed in.
const GONE = new Set(["/locus", "/garden"]);
const HOME = new Set(["/discover", "/feed", "/home"]); // names people try for the front page

// The Book and the reading lists are gone too: their addresses open what you've saved to read later.
const TO_LATER = /^\/(book|lists|l\/[^/]+)$/;

// Runs before every page load: refreshes the sign-in session cookie if needed.
// Guest mode: signed-out visitors are never asked to sign in here.
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
          Object.entries(headers).forEach(([key, value]) =>
            supabaseResponse.headers.set(key, value)
          );
        },
      },
    }
  );

  // Checking the user is what triggers the session refresh. Don't remove it.
  const { data } = await supabase.auth.getClaims();

  // Two-factor (\settings → \security): someone signed in with only the first step, on an account that has an
  // authenticator app, is sent to give the code before any page. (Read from the session's own token and user: no
  // request to Supabase.) Pages only: API routes, the sign-in pages and files go through.
  const path = request.nextUrl.pathname;
  const sendTo = (address: string) => {
    const redirect = NextResponse.redirect(new URL(address, request.url));
    supabaseResponse.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie)); // keep a refreshed session
    return redirect;
  };
  const page = request.method === "GET" && (request.headers.get("accept") ?? "").includes("text/html");
  if (data?.claims && data.claims.aal === "aal1" && page && !path.startsWith("/sign-in") && !path.startsWith("/auth/") && !path.startsWith("/api/")) {
    const { data: level } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (level?.nextLevel === "aal2" && level.currentLevel !== "aal2") return sendTo(`/sign-in/two-factor?next=${encodeURIComponent(path + request.nextUrl.search)}`);
  }

  if (GONE.has(path)) return sendTo(data?.claims ? `/u/${data.claims.sub}` : "/");
  if (TO_LATER.test(path)) return sendTo("/later");
  if (HOME.has(path)) return sendTo("/");
  if (path === "/" && request.nextUrl.searchParams.get("q")) return sendTo(`/search?q=${encodeURIComponent(request.nextUrl.searchParams.get("q")!)}`); // (search used to be Discover's own)

  // Must return this exact response, or the refreshed cookies get lost.
  return supabaseResponse;
}