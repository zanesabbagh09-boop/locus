// Usernames: /u/<username> as well as /u/<id>. Lowercase letters, digits and _, 3 to 30, one per name
// (profiles.username, supabase/migrations/20261213000000_settings.sql). Changing yours breaks links to the old one;
// links by id keep working.
import { createClient } from "@/lib/supabase/client";
import { markStale } from "@/lib/locus/stale";

export const USERNAME = /^[a-z0-9_]{3,30}$/;
// (names somebody could take for the site itself, or for one of its pages)
const RESERVED = new Set("about admin administrator api auth comments contact copyright create dashboard discover documents editor embed feed gazette graph help home journals later legal library license licenses locus mod moderator new notifications null official privacy problems publish root search security seminars settings sign_in signin signup staff support system team templates terms undefined welcome write you".split(" "));
const missing = (error: { code?: string; message?: string } | null) => !!error && (error.code === "42703" || /username/.test(error.message ?? ""));

// What's wrong with a name as typed, or "" when it's fine to ask about.
export function usernameProblem(name: string): string {
  if (!name) return "";
  if (name.length < 3) return "at least 3 characters.";
  if (name.length > 30) return "at most 30 characters.";
  if (!USERNAME.test(name)) return "lowercase letters, digits and _ only.";
  if (RESERVED.has(name)) return "that one is taken by the site.";
  return "";
}

export async function getMyUsername(me: string): Promise<string | null | "unavailable"> {
  const { data, error } = await createClient().from("profiles").select("username").eq("id", me).maybeSingle();
  if (missing(error)) return "unavailable";
  return (data?.username as string | null) ?? null;
}

// Is it free (or already yours)?
export async function usernameFree(name: string, me: string): Promise<boolean> {
  const { data, error } = await createClient().from("profiles").select("id").eq("username", name).maybeSingle();
  if (error) throw new Error(missing(error) ? "Usernames aren't set up on this server yet." : error.message);
  return !data || data.id === me;
}

export async function setMyUsername(me: string, name: string | null) {
  const { error } = await createClient().from("profiles").upsert({ id: me, username: name, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.code === "23505" ? "That one's taken." : missing(error) ? "Usernames aren't set up on this server yet." : error.message);
  markStale();
}

// A profile's address, by username when they have one.
export const profileHref = (id: string, username?: string | null) => `/u/${username || id}`;

