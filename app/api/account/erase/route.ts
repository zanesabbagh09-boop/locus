import { createAdminClient } from "@/lib/supabase/admin";
import { isTheTimer } from "@/lib/http/guard";
import { eraseAccount } from "@/lib/account/purge";
import { ERASED_AFTER_DAYS } from "@/lib/account/delete";

// Once a day (vercel.json): erases for good the accounts that asked to be deleted ERASED_AFTER_DAYS ago. The database
// checks both again before it lets go of a row (erase_account, supabase/migrations/20261228000000_erase_accounts.sql).
// ?dry=1 only counts. One that fails is left for tomorrow, and doesn't stop the others.
export const maxDuration = 300;
const A_DAY_AT_MOST = 25;
const say = (status: number, body: Record<string, unknown>) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const db = createAdminClient();
  if (!secret || !db) {
    console.error("/api/account/erase: not set up, it needs CRON_SECRET and SUPABASE_SERVICE_ROLE_KEY. Deleted accounts aren't being erased.");
    return say(503, { erased: 0, why: "not set up" });
  }
  if (!isTheTimer(request, secret)) return say(401, { erased: 0, why: "not the timer" });

  const before = new Date(Date.now() - ERASED_AFTER_DAYS * 86_400_000).toISOString();
  const { data, error } = await db.from("account_deletions").select("user_id").lte("requested_at", before).order("requested_at").limit(A_DAY_AT_MOST);
  if (error) return say(503, { erased: 0, why: "the list couldn't be read" });
  const due = (data ?? []).map((r) => String(r.user_id));
  if (new URL(request.url).searchParams.get("dry") === "1") return say(200, { erased: 0, due: due.length });

  let erased = 0;
  for (const uid of due) {
    try {
      await eraseAccount(db, uid);
      erased++;
    } catch (e) {
      console.error(`/api/account/erase: one account wasn't finished, and will be tried again tomorrow. ${(e as Error).message}`);
    }
  }
  return say(erased === due.length ? 200 : 500, { erased, failed: due.length - erased });
}
