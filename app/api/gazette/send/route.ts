import { createAdminClient } from "@/lib/supabase/admin";
import { gazetteEmail, gazetteOf, weekBefore, weekOf } from "@/lib/gazette";
import { loadLocus } from "@/lib/locus/data";
import { SITE_URL } from "@/lib/site";
import { isTheTimer } from "@/lib/http/guard";
import { FEATURES } from "@/lib/features";

// The Monday timer (vercel.json) calls this: it writes last week's issue of the gazette and emails it to
// everyone on the list (supabase/migrations/20261205000000_gazette.sql), once. A quiet week isn't sent. Each email ends with that
// person's own unsubscribe link. It needs RESEND_API_KEY, SUPABASE_SERVICE_ROLE_KEY and CRON_SECRET set on
// the host; without them it says what's missing and sends nothing.
// ?dry=1 does everything but send (and doesn't mark the week as sent): it answers with what it would do.
const FROM = process.env.GAZETTE_FROM || "The Locus Gazette <gazette@locus.pub>";
const say = (status: number, body: Record<string, unknown>) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

export async function GET(request: Request) {
  // Paused while the gazette is switched off (lib/features.ts): nobody is emailed about a page they can't open.
  if (!FEATURES.gazette) return say(200, { sent: 0, why: "the gazette is switched off (lib/features.ts)" });
  const secret = process.env.CRON_SECRET;
  const missing = [!process.env.RESEND_API_KEY && "RESEND_API_KEY", !process.env.SUPABASE_SERVICE_ROLE_KEY && "SUPABASE_SERVICE_ROLE_KEY", !secret && "CRON_SECRET"].filter(Boolean);
  if (missing.length > 0) {
    console.error(`${new URL(request.url).pathname}: not set up, ${missing.join(", ")} missing on the host`); // (for the host's log: a stranger isn't told which)
    return say(503, { sent: 0, why: "not set up" });
  }
  if (!isTheTimer(request, secret!)) return say(401, { sent: 0, why: "not the timer" });
  const dry = new URL(request.url).searchParams.get("dry") === "1";

  const week = weekBefore(weekOf(Date.now())); // the week that just ended
  const issue = gazetteOf(await loadLocus(true), week);
  if (issue.quiet) return say(200, { sent: 0, week: week.key, why: "nothing happened this week, so there is nothing to send" });

  const db = createAdminClient()!; // (the key was checked above)
  const { data: already, error: asked } = await db.from("gazette_sent").select("week").eq("week", week.key).maybeSingle();
  if (asked) return say(503, { sent: 0, why: "the list isn't set up (run supabase/migrations/20261205000000_gazette.sql)" });
  if (already) return say(200, { sent: 0, week: week.key, why: "already sent" });
  const { data: people, error } = await db.from("gazette_subscribers").select("user_id, email, token").limit(5000);
  if (error) return say(503, { sent: 0, why: "the list couldn't be read" });
  if (!people || people.length === 0) return say(200, { sent: 0, week: week.key, why: "nobody is subscribed" });

  const dated = `week of ${new Date(week.start).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" })}`;
  const plainMail = gazetteEmail(issue, SITE_URL, dated);
  const writers = [...new Set([...issue.papers, ...issue.ideas].map((x) => x.authorId))].slice(0, 300);
  if (dry) return say(200, { sent: 0, week: week.key, would: people.length, subject: plainMail.subject });
  // marked as sent first: if the timer fires twice, the second one stops above instead of sending again
  const { error: mark } = await db.from("gazette_sent").insert({ week: week.key, recipients: people.length });
  if (mark) return say(200, { sent: 0, week: week.key, why: "already being sent" });

  let sent = 0;
  for (let i = 0; i < people.length; i += 100) {
    const some = people.slice(i, i + 100);
    // who each of them follows, of the people in this issue: they come first in their copy (without it: the plain issue)
    const follows = new Map<string, Set<string>>();
    if (writers.length > 0) {
      const { data: rows } = await db.from("follows").select("follower_id, followee_id").in("follower_id", some.map((p) => p.user_id)).in("followee_id", writers).limit(20000);
      for (const f of rows ?? []) follows.set(f.follower_id, (follows.get(f.follower_id) ?? new Set()).add(f.followee_id));
    }
    const batch = some.map((p) => {
      const mine = follows.get(p.user_id);
      const mail = mine ? gazetteEmail(issue, SITE_URL, dated, mine) : plainMail;
      const leave = `${SITE_URL}/gazette/unsubscribe?t=${p.token}`;
      return {
        from: FROM,
        to: [String(p.email)],
        subject: mail.subject,
        text: `${mail.text}\n\n--\nYou asked for the gazette by email on locus. To stop: ${leave}`,
        html: `${mail.html}<p style="max-width:620px;margin:0 auto;padding:0 20px 24px;font-family:Georgia,serif;font-size:12px;color:#888">You asked for the gazette by email on locus. <a href="${esc(leave)}" style="color:#888">Stop getting it</a>.</p>`,
        // One click in the mail app (RFC 8058) POSTs to the API; the link in the email opens the page.
        headers: { "List-Unsubscribe": `<${SITE_URL}/api/gazette/unsubscribe?t=${p.token}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
      };
    });
    const got = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json", "idempotency-key": `gazette-${week.key}-${i}` },
      body: JSON.stringify(batch),
    }).catch(() => null);
    if (got?.ok) sent += batch.length;
  }
  await db.from("gazette_sent").update({ recipients: sent }).eq("week", week.key);
  return say(200, { sent, of: people.length, week: week.key });
}
