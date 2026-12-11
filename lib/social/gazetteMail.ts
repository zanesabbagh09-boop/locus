import { createClient } from "@/lib/supabase/client";
import { knownMissing, noTable, rememberMissing } from "@/lib/supabase/missing";

// The gazette by email: are you on the list, and getting on and off it. The list is one table
// (supabase/migrations/20261205000000_gazette.sql); until it exists this is off and the gazette page doesn't mention email.
// You subscribe with the address your account signed in with, so nobody can sign someone else up.

export type GazetteMail = "off" | "signed-out" | "no" | "yes";
const off = (error: { code?: string; message?: string } | null) => (noTable(error) ? (rememberMissing("gazette_subscribers"), true) : false);

export async function gazetteMail(): Promise<GazetteMail> {
  if (knownMissing("gazette_subscribers")) return "off";
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) {
    // signed out: no rows can be seen, but asking still says whether the list exists
    const { error } = await supabase.from("gazette_subscribers").select("user_id").limit(1);
    return error ? (off(error), "off") : "signed-out";
  }
  const { data, error } = await supabase.from("gazette_subscribers").select("user_id").eq("user_id", auth.user.id).maybeSingle();
  if (error) return off(error) ? "off" : "no";
  return data ? "yes" : "no";
}

export async function subscribeToGazette(): Promise<void> {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user?.email) throw new Error("Sign in first: it's sent to the address you sign in with.");
  const { error } = await supabase.from("gazette_subscribers").insert({ user_id: auth.user.id, email: auth.user.email });
  if (error && error.code !== "23505") throw new Error(off(error) ? "The gazette isn't sent by email on this site yet." : "That didn't work. Try again in a moment.");
}

export async function unsubscribeFromGazette(): Promise<void> {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return;
  const { error } = await supabase.from("gazette_subscribers").delete().eq("user_id", auth.user.id);
  if (error) throw new Error("That didn't work. Try again in a moment.");
}

// From the link in an email (no need to be signed in): true when that link was someone's.
export async function unsubscribeByToken(token: string): Promise<boolean> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token)) return false;
  const { data, error } = await createClient().rpc("gazette_unsubscribe", { t: token });
  if (error) throw new Error("That didn't work. Try again in a moment.");
  return data === true;
}
