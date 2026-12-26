// The name somebody signs with in public: ideas, margin notes, reports, comments. It's the one they chose
// (\settings → \account), else the full name their sign-in came with. Never any part of their email address: with
// neither, whatever they were posting asks for a name first (components/NameFirst.tsx).
import { createClient } from "@/lib/supabase/client";

export async function myPublicName(): Promise<string> {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return "";
  const { data, error } = await supabase.from("profiles").select("display_name").eq("id", user.id).maybeSingle();
  if (error) throw error; // (not knowing isn't the same as having none)
  return (data?.display_name as string | null | undefined)?.trim() || (user.user_metadata?.full_name as string | undefined)?.trim() || "";
}

// The name on their newest paper: what to offer somebody who has published but never chose a public name.
export async function nameOnPapers(): Promise<string> {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getSession();
  if (!auth.session) return "";
  const { data } = await supabase.from("publications").select("author_name").eq("author_id", auth.session.user.id).order("published_at", { ascending: false }).limit(1);
  return ((data?.[0]?.author_name as string | undefined) ?? "").trim();
}

export class NeedsName extends Error {
  constructor() {
    super("Choose the name people will see first.");
    this.name = "NeedsName";
  }
}
// The name to put on something being posted now.
export async function nameToSign(): Promise<string> {
  const name = await myPublicName();
  if (!name) throw new NeedsName();
  return name.slice(0, 80);
}
