import { createClient } from "@supabase/supabase-js";

// One-click unsubscribe (RFC 8058): mail apps show "unsubscribe" next to the gazette and POST here, with the
// reader's private token from the email's List-Unsubscribe header. It takes the address off the list at once
// (gazette_unsubscribe, a database function anyone holding the token may call). The link inside the email goes to
// /gazette/unsubscribe instead, a page that says it's done.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const token = new URL(request.url).searchParams.get("t") ?? "";
  if (!UUID.test(token)) return new Response("That unsubscribe link isn't one of ours.", { status: 400 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return new Response("Unsubscribing isn't set up here.", { status: 503 });
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await db.rpc("gazette_unsubscribe", { t: token });
  if (error) return new Response("Couldn't unsubscribe just now. Try the link in the email.", { status: 502 });
  return new Response("Unsubscribed. You won't get the gazette by email any more.", { status: 200 });
}
