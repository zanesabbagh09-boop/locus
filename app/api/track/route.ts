import { createHash } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// Where the readers' browsers send what the dashboard counts (lib/track/client.ts). Written with the site's own key
// into paper_events, which nobody can read directly (supabase/migrations/20261213000100_paper_stats.sql).
//
// What's kept: the paper, what happened, where the reader came from (a page on locus, or another site's domain),
// how far down they read, and when. Never an IP address, a browser, an account or the tab's id: only a hash of the
// tab's id together with the paper's, so the same tab counts a paper once. The author's own visits aren't counted;
// nor are obvious robots. The IP is used for one thing, here in memory: to slow down anyone sending too much.
const say = (status: number) => new Response(null, { status, headers: { "cache-control": "no-store" } });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SID = /^[0-9a-f]{32}$/;
const HOST = /^[a-z0-9.-]{1,253}$/i;
const KINDS = new Set(["shown", "opened", "read", "download"]);
const SOURCES = new Set(["discover", "profile", "search", "other", "direct"]);
const BOTS = /bot|crawl|spider|slurp|facebookexternalhit|embedly|preview|headless|lighthouse|pingdom|monitor|curl|wget|python|httpclient|java\/|go-http|node-fetch|axios|scrapy/i;

// At most 120 events a minute from one address (per server instance; kept in memory only, never stored).
const WINDOW = 60_000;
const MOST = 120;
const seen = new Map<string, { n: number; until: number }>();
function tooMany(ip: string, n: number): boolean {
  const now = Date.now();
  if (seen.size > 10_000) for (const [k, v] of seen) if (v.until < now) seen.delete(k);
  const hit = seen.get(ip);
  if (!hit || hit.until < now) {
    seen.set(ip, { n, until: now + WINDOW });
    return n > MOST;
  }
  hit.n += n;
  return hit.n > MOST;
}

type In = { p?: unknown; k?: unknown; s?: unknown; r?: unknown; d?: unknown };

export async function POST(request: Request) {
  const ua = request.headers.get("user-agent") ?? "";
  if (!ua || BOTS.test(ua)) return say(204); // (quietly: a robot learns nothing)
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== new URL(request.url).host) return say(403);
  const text = await request.text().catch(() => "");
  if (text.length > 16_000) return say(413);
  let body: { sid?: unknown; events?: unknown } | null = null;
  try {
    body = JSON.parse(text);
  } catch {
    return say(400);
  }
  const sid = typeof body?.sid === "string" && SID.test(body.sid) ? body.sid : null;
  const events = Array.isArray(body?.events) ? (body.events as In[]).slice(0, 50) : [];
  if (!sid || events.length === 0) return say(400);
  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  if (tooMany(ip, events.length)) return say(429);

  const admin = createAdminClient();
  if (!admin) return say(204); // (a copy of the site without the key counts nothing)

  const rows = events.flatMap((e) => {
    if (typeof e.p !== "string" || !UUID.test(e.p) || typeof e.k !== "string" || !KINDS.has(e.k)) return [];
    const source = typeof e.s === "string" && SOURCES.has(e.s) ? e.s : null;
    const ref = source === "other" && typeof e.r === "string" && HOST.test(e.r) ? e.r.toLowerCase() : null;
    const depth = typeof e.d === "number" && Number.isFinite(e.d) ? Math.max(0, Math.min(100, Math.round(e.d))) : null;
    return [
      {
        paper_id: e.p.toLowerCase(),
        kind: e.k,
        source: e.k === "opened" ? (source ?? "direct") : e.k === "shown" ? source : null,
        ref_domain: e.k === "opened" ? ref : null,
        depth: e.k === "opened" || e.k === "read" ? depth : null,
        session_key: e.k === "download" ? null : createHash("sha256").update(`${sid}:${e.p.toLowerCase()}`).digest("hex"),
      },
    ];
  });
  if (rows.length === 0) return say(400);

  // Only papers that exist, and never the author's own visits. (Who's signed in is read from the cookie, checked
  // locally; nothing about them is stored.)
  const ids = [...new Set(rows.map((r) => r.paper_id))];
  const [{ data: papers }, me] = await Promise.all([
    admin.from("publications").select("id, author_id").in("id", ids),
    createClient()
      .then((c) => c.auth.getClaims())
      .then(({ data }) => (data?.claims?.sub as string | undefined) ?? null)
      .catch(() => null),
  ]);
  const authorOf = new Map((papers ?? []).map((p) => [p.id as string, p.author_id as string]));
  const kept = rows.filter((r) => authorOf.has(r.paper_id) && authorOf.get(r.paper_id) !== me);

  // One at a time: a tab that already counted this paper is turned away by the database (23505), the rest go in.
  await Promise.all(kept.map((row) => admin.from("paper_events").insert(row).then(() => undefined)));
  return say(204);
}
