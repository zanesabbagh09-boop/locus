import { revalidateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { SITE_TAG } from "@/lib/locus/tag";
import { createAdminClient } from "@/lib/supabase/admin";
import { CONFIRM_DELETE } from "@/lib/account/delete";
import { bodyOf, fromThisSite } from "@/lib/http/guard";

// Delete the signed-in person's account, softly: it's recorded in account_deletions, which hides their profile,
// papers, ideas and comments from everyone at once (restrictive policies in supabase/migrations/
// 20261213000000_settings.sql); their sign-in is banned so they can't come back in; and every session they have is
// signed out. Nothing is erased here: that's the daily timer's, 14 days later (app/api/account/erase).
// Asked for from \settings, which makes them type their username (or, with none, the words) first.
//
// Only a same-site POST with the confirming JSON gets through: a form on another site can't send JSON, and the
// sign-in cookie isn't sent with cross-site POSTs anyway.
const say = (status: number, error?: string) => Response.json(error ? { error } : { ok: true }, { status, headers: { "cache-control": "no-store" } });
const FOREVER = "876000h"; // a hundred years: banned until the timer removes the sign-in

export async function POST(request: Request) {
  if (!fromThisSite(request)) return say(403, "That request came from another site.");
  const text = await bodyOf(request, 2_000);
  if (text === null) return say(413, "That request is too long.");
  let body: { confirm?: unknown } | null = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = null;
  }

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user) return say(401, "Sign in first.");
  // With an authenticator app on, both steps. (proxy.ts sends pages to the second one; routes check for themselves.)
  if (user.factors?.some((f) => f.status === "verified") && (await supabase.auth.getClaims()).data?.claims.aal !== "aal2") return say(403, "Give the code from your authenticator app first.");

  // What they had to type: their username, or the words when they have none.
  const { data: profile } = await supabase.from("profiles").select("username").eq("id", user.id).maybeSingle();
  const word = ((profile as { username?: string | null } | null)?.username || CONFIRM_DELETE).toLowerCase();
  if (typeof body?.confirm !== "string" || body.confirm.trim().toLowerCase() !== word) return say(400, `Type "${word}" to confirm.`);

  const admin = createAdminClient();
  if (!admin) return say(503, "Deleting accounts isn't set up on this server yet (it needs SUPABASE_SERVICE_ROLE_KEY).");

  const { error: marked } = await admin.from("account_deletions").upsert({ user_id: user.id }, { onConflict: "user_id", ignoreDuplicates: true });
  if (marked) return say(500, /account_deletions/.test(marked.message) ? "Deleting accounts isn't set up on this server yet." : "Your account couldn't be deleted just now. Nothing changed; try again.");

  // Can't sign back in. (If this fails, they're still hidden and signed out; asking again finishes it.)
  const { error: banned } = await admin.auth.admin.updateUserById(user.id, { ban_duration: FOREVER });
  // Every device signed out: their refresh tokens are revoked.
  await supabase.auth.signOut({ scope: "global" }).catch(() => {});
  // Their papers, ideas and page are hidden: the readings the server keeps of the site go too.
  revalidateTag(SITE_TAG, { expire: 0 });
  revalidateTag(`person:${user.id}`, { expire: 0 });
  if (banned) return say(500, "Your account is hidden and signed out, but locking it didn't finish. Write to us, or try again.");
  return say(200);
}
