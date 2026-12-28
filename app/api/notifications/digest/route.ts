import { createAdminClient } from "@/lib/supabase/admin";
import { citedHow, loadNotifications, type Note } from "@/lib/social/notifications";
import { NOTE_KINDS, type NoteKind } from "@/lib/settings";
import { SITE_URL } from "@/lib/site";
import { isTheTimer } from "@/lib/http/guard";

// The daily email (vercel.json's timer): for everyone who turned on email for some kind of notification
// (\settings → \notifications), what happened to their work since the last one, those kinds only, leaving out people
// they muted or blocked. Nobody gets an email on a day nothing happened. Sent through Resend, as the gazette is.
// It needs RESEND_API_KEY, SUPABASE_SERVICE_ROLE_KEY and CRON_SECRET on the host; without them it says what's
// missing and sends nothing. ?dry=1 does everything but send (and doesn't move anyone's mark): it answers with counts.
const FROM = process.env.NOTIFY_FROM || process.env.GAZETTE_FROM || "locus <notifications@locus.pub>";
const say = (status: number, body: Record<string, unknown>) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const DAY = 24 * 60 * 60 * 1000;

// One line per note, as the notifications page says it.
function lineOf(n: Note): { text: string; href: string } {
  const at = (href: string) => (href.startsWith("http") ? href : `${SITE_URL}${href}`);
  switch (n.kind) {
    case "comment":
      return { text: `${n.who.name} commented on your ${n.post.kind} "${n.post.title}": ${n.text}`, href: at(n.post.href) };
    case "reply":
      return { text: `${n.who.name} replied to your comment on "${n.post.title}": ${n.text}`, href: at(n.post.href) };
    case "upvotes":
      return { text: `${n.fresh || n.count} new upvote${(n.fresh || n.count) === 1 ? "" : "s"} on "${n.post.title}"`, href: at(n.post.href) };
    case "buildon":
      return { text: `${n.who.name} built on "${n.paper.title}": ${n.text}`, href: at(n.href) };
    case "follow":
      return { text: `${n.who.name} followed you`, href: at(`/u/${n.who.id}`) };
    case "referee":
      return { text: `${n.who.name} refereed "${n.paper.title}"`, href: at(`${n.paper.href}#referee`) };
    case "margin":
      return { text: `${n.who.name} wrote in the margin of "${n.paper.title}": ${n.text}`, href: at(`${n.paper.href}#note-${n.key.slice(2)}`) };
    case "answer":
      return { text: `${n.who.name} answered your report on "${n.paper.title}": ${n.text}`, href: at(`${n.paper.href}#referee`) };
    case "cite":
      return { text: `${n.who.name} ${citedHow(n.paper)} "${n.paper.title}" in "${n.by.title}"`, href: at(n.by.href) };
  }
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const missing = [!process.env.RESEND_API_KEY && "RESEND_API_KEY", !process.env.SUPABASE_SERVICE_ROLE_KEY && "SUPABASE_SERVICE_ROLE_KEY", !secret && "CRON_SECRET"].filter(Boolean);
  if (missing.length > 0) {
    console.error(`${new URL(request.url).pathname}: not set up, ${missing.join(", ")} missing on the host`); // (for the host's log: a stranger isn't told which)
    return say(503, { sent: 0, why: "not set up" });
  }
  if (!isTheTimer(request, secret!)) return say(401, { sent: 0, why: "not the timer" });
  const dry = new URL(request.url).searchParams.get("dry") === "1";
  const db = createAdminClient()!; // (the key was checked above)

  const anyEmail = NOTE_KINDS.map((k) => `email_${k}.eq.true`).join(",");
  const { data: rows, error } = await db.from("user_settings").select(`user_id, emailed_until, ${NOTE_KINDS.map((k) => `email_${k}`).join(", ")}`).or(anyEmail).limit(5000);
  if (error) return say(503, { sent: 0, why: "settings aren't set up (supabase/migrations/20261213000000_settings.sql)" });
  const { data: leaving } = await db.from("account_deletions").select("user_id");
  const gone = new Set((leaving ?? []).map((r) => r.user_id as string));

  const now = Date.now();
  const day = new Date(now).toISOString().slice(0, 10);
  let sent = 0;
  let quiet = 0;
  for (const raw of (rows ?? []) as unknown as Record<string, unknown>[]) {
    const uid = String(raw.user_id);
    if (gone.has(uid)) continue;
    const kinds = Object.fromEntries(NOTE_KINDS.map((k) => [k, raw[`email_${k}`] === true])) as Record<NoteKind, boolean>;
    const since = Math.max(Date.parse(String(raw.emailed_until ?? "")) || 0, now - DAY);
    try {
      const [{ data: user }, mutes, blocks] = await Promise.all([
        db.auth.admin.getUserById(uid),
        db.from("mutes").select("account_id").eq("owner_id", uid).not("account_id", "is", null),
        db.from("blocks").select("blocked_id").eq("blocker_id", uid),
      ]);
      const email = user?.user?.email;
      if (!email) continue;
      // (and anyone whose account is being deleted: the site's key reads past the rule that hides them)
      const hidden = new Set([...(mutes.data ?? []).map((r) => r.account_id as string), ...(blocks.data ?? []).map((r) => r.blocked_id as string), ...gone]);
      const notes = await loadNotifications(uid, { since, seen: since, limit: 50, kinds, hidden, client: db });
      if (notes.length === 0) {
        quiet++;
        if (!dry) await db.from("user_settings").update({ emailed_until: new Date(now).toISOString() }).eq("user_id", uid);
        continue;
      }
      if (dry) {
        sent++;
        continue;
      }
      const lines = notes.map(lineOf);
      const subject = notes.length === 1 ? lines[0].text.slice(0, 90) : `${notes.length} things happened to your work on locus`;
      const settings = `${SITE_URL}/settings#notifications`;
      const got = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json", "idempotency-key": `digest-${uid}-${day}` },
        body: JSON.stringify({
          from: FROM,
          to: [email],
          subject,
          text: `${lines.map((l) => `- ${l.text}\n  ${l.href}`).join("\n\n")}\n\nAll of it: ${SITE_URL}/notifications\n\n--\nYou turned these emails on in locus. To change or stop them: ${settings}`,
          html: `<div style="max-width:620px;margin:0 auto;padding:24px 20px;font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:#111">${lines
            .map((l) => `<p style="margin:0 0 14px"><a href="${esc(l.href)}" style="color:#111">${esc(l.text)}</a></p>`)
            .join("")}<p style="margin:20px 0 0"><a href="${SITE_URL}/notifications" style="color:#111">all of it on locus</a></p><p style="margin:24px 0 0;font-size:12px;color:#888">You turned these emails on in locus. <a href="${esc(settings)}" style="color:#888">Change or stop them</a>.</p></div>`,
        }),
      }).catch(() => null);
      if (!got?.ok) continue; // (tried again tomorrow: the mark didn't move)
      sent++;
      await db.from("user_settings").update({ emailed_until: new Date(now).toISOString() }).eq("user_id", uid);
    } catch {
      // this person is tried again tomorrow
    }
  }
  return say(200, { sent, quiet, of: rows?.length ?? 0, ...(dry ? { dry: true } : {}) });
}
