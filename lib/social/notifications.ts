// Notifications: what happened to your work. Comments on your posts, replies to your comments, upvotes
// (counted, never named: votes on locus are anonymous), ideas built on your papers, new followers.
// Worked out from the activity itself, so there's no notifications table to keep in step. When you last
// looked is kept on your account (auth user metadata), so it follows you from device to device.
import { createClient } from "@/lib/supabase/client";
import { profilesFor } from "@/lib/profile/avatar";
import { texToPlain } from "@/lib/tex/plain";
import { noFunction } from "@/lib/supabase/missing";

export type PostRef = { kind: "paper" | "idea"; id: string; title: string; href: string };
export type Person = { id: string; name: string; avatarUrl: string | null };

export type Note =
  | { kind: "comment" | "reply"; key: string; at: number; who: Person; post: PostRef; text: string }
  | { kind: "upvotes"; key: string; at: number; count: number; fresh: number; post: PostRef }
  | { kind: "buildon"; key: string; at: number; who: Person; paper: PostRef; text: string; href: string }
  | { kind: "follow"; key: string; at: number; who: Person };

// Before names are looked up (and, for replies, before the post they're under is).
type Raw =
  | { kind: "comment" | "reply"; key: string; at: number; whoId: string; postKind: string; postId: string; text: string }
  | { kind: "upvotes"; key: string; at: number; count: number; fresh: number; post: PostRef }
  | { kind: "buildon"; key: string; at: number; whoId: string; whoName: string; paper: PostRef; text: string; href: string }
  | { kind: "follow"; key: string; at: number; whoId: string };

const SEEN = "notifications_seen_at";

const shorten = (text: string, max: number) => {
  const plain = texToPlain(text).replace(/\s+/g, " ").trim();
  return plain.length > max ? `${plain.slice(0, max - 1).trimEnd()}…` : plain;
};
const paperRef = (p: { id: string; slug: string; title: string }): PostRef => ({ kind: "paper", id: p.id, title: shorten(p.title, 90) || "Untitled", href: `/p/${p.slug}` });
const ideaRef = (i: { id: string; body: string }): PostRef => ({ kind: "idea", id: i.id, title: shorten(i.body, 70) || "an idea", href: `/#post-${i.id}` });

// When you last opened your notifications, and who you are. The first time ever the clock starts now
// (so you don't open to a wall of old news), and that's saved.
export async function seenAt(): Promise<{ me: string; at: number } | null> {
  const supabase = createClient();
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  if (!user) return null;
  const saved = Date.parse(String(user.user_metadata?.[SEEN] ?? ""));
  if (Number.isFinite(saved)) return { me: user.id, at: saved };
  const now = Date.now();
  await supabase.auth.updateUser({ data: { [SEEN]: new Date(now).toISOString() } });
  return { me: user.id, at: now };
}

// You've looked: everything up to now is read. The number on the bell goes back to 0.
export async function markSeen(at = Date.now()) {
  await createClient().auth.updateUser({ data: { [SEEN]: new Date(at).toISOString() } });
  cached = { ...(cached ?? { me: "" }), count: 0, at: Date.now() };
  window.dispatchEvent(new Event("locus:notifications"));
}

// What happened to your work, newest first (at most `limit`). With `since`: only what came after it.
// `seen` (when you last looked) decides which upvotes count as new; it defaults to `since`.
export async function loadNotifications(me: string, { since, seen = since, limit = 60 }: { since?: number; seen?: number; limit?: number } = {}): Promise<Note[]> {
  const supabase = createClient();
  const after = since ? new Date(since).toISOString() : null;

  // 1) What's yours: papers, ideas, comments.
  const [papers, ideas, mine] = await Promise.all([
    supabase.from("publications").select("id, slug, title").eq("author_id", me).limit(500),
    supabase.from("ideas").select("id, body").eq("author_id", me).limit(500),
    supabase.from("comments").select("id").eq("author_id", me).order("created_at", { ascending: false }).limit(500),
  ]);
  const posts = new Map<string, PostRef>();
  for (const p of papers.data ?? []) posts.set(p.id, paperRef(p));
  for (const i of ideas.data ?? []) posts.set(i.id, ideaRef(i));
  const postIds = [...posts.keys()];
  const paperIds = (papers.data ?? []).map((p) => p.id);
  const commentIds = (mine.data ?? []).map((c) => c.id);

  // 2) What others did with it.
  const columns = "id, kind, target_id, author_id, body, created_at";
  const commentsOnPosts = () => {
    let q = supabase.from("comments").select(columns).in("target_id", postIds).neq("author_id", me);
    if (after) q = q.gt("created_at", after);
    return q.order("created_at", { ascending: false }).limit(100);
  };
  const repliesToMe = () => {
    let q = supabase.from("comments").select(columns).in("reply_to", commentIds).neq("author_id", me);
    if (after) q = q.gt("created_at", after);
    return q.order("created_at", { ascending: false }).limit(100);
  };
  // Upvotes on your posts: when and on what, never by whom (my_upvotes, in the votes migration). Before that
  // migration has run, the rows are read directly.
  const upvotes = async () => {
    const counted = await supabase.rpc("my_upvotes");
    if (!counted.error || !noFunction(counted.error)) return counted as { data: { target_id: string; created_at: string }[] | null };
    return supabase.from("endorsements").select("target_id, created_at").in("target_id", postIds).neq("user_id", me).eq("value", 1).order("created_at", { ascending: false }).limit(1000);
  };
  const buildOns = () => {
    let q = supabase.from("ideas").select("id, author_id, author_name, body, created_at, builds_on").in("builds_on", paperIds).neq("author_id", me);
    if (after) q = q.gt("created_at", after);
    return q.order("created_at", { ascending: false }).limit(100);
  };
  const followers = () => {
    let q = supabase.from("follows").select("follower_id, created_at").eq("followee_id", me);
    if (after) q = q.gt("created_at", after);
    return q.order("created_at", { ascending: false }).limit(100);
  };
  const [onPosts, replies, votes, builds, follows] = await Promise.all([
    postIds.length ? commentsOnPosts() : null,
    commentIds.length ? repliesToMe() : null,
    postIds.length ? upvotes() : null,
    paperIds.length ? buildOns() : null,
    followers(),
  ]);

  const raw: Raw[] = [];
  // A reply to you that's also on your post counts once, as a reply.
  const counted = new Set<string>();
  for (const c of replies?.data ?? []) {
    counted.add(c.id);
    raw.push({ kind: "reply", key: `c:${c.id}`, at: Date.parse(c.created_at), whoId: c.author_id, postKind: c.kind, postId: c.target_id, text: shorten(c.body, 140) });
  }
  for (const c of onPosts?.data ?? []) {
    if (counted.has(c.id)) continue;
    raw.push({ kind: "comment", key: `c:${c.id}`, at: Date.parse(c.created_at), whoId: c.author_id, postKind: c.kind, postId: c.target_id, text: shorten(c.body, 140) });
  }
  // Upvotes: one line per post, with how many in all and how many are new.
  const tally = new Map<string, { count: number; fresh: number; at: number }>();
  for (const v of votes?.data ?? []) {
    const at = Date.parse(v.created_at);
    const t = tally.get(v.target_id) ?? { count: 0, fresh: 0, at: 0 };
    t.count++;
    if (!seen || at > seen) t.fresh++;
    t.at = Math.max(t.at, at);
    tally.set(v.target_id, t);
  }
  for (const [id, t] of tally) {
    const post = posts.get(id);
    if (post && (!since || t.fresh > 0)) raw.push({ kind: "upvotes", key: `v:${id}`, at: t.at, count: t.count, fresh: t.fresh, post });
  }
  for (const i of builds?.data ?? []) {
    const paper = posts.get(i.builds_on);
    if (paper) raw.push({ kind: "buildon", key: `b:${i.id}`, at: Date.parse(i.created_at), whoId: i.author_id, whoName: i.author_name, paper, text: shorten(i.body, 140), href: `/#post-${i.id}` });
  }
  for (const f of follows.data ?? []) raw.push({ kind: "follow", key: `f:${f.follower_id}`, at: Date.parse(f.created_at), whoId: f.follower_id });

  raw.sort((a, b) => b.at - a.at);
  const kept = raw.slice(0, limit);

  // 3) Replies can sit under someone else's post: look those posts up too. And everyone's name and photo.
  const elsewhere = kept.flatMap((r) => (r.kind === "comment" || r.kind === "reply") && !posts.has(r.postId) ? [r] : []);
  const otherPapers = elsewhere.filter((r) => r.postKind === "paper").map((r) => r.postId);
  const otherIdeas = elsewhere.filter((r) => r.postKind === "idea").map((r) => r.postId);
  const whoIds = kept.flatMap((r) => ("whoId" in r ? [r.whoId] : []));
  const [morePapers, moreIdeas, people] = await Promise.all([
    otherPapers.length ? supabase.from("publications").select("id, slug, title").in("id", otherPapers) : null,
    otherIdeas.length ? supabase.from("ideas").select("id, body").in("id", otherIdeas) : null,
    profilesFor(whoIds).catch(() => ({}) as Awaited<ReturnType<typeof profilesFor>>),
  ]);
  for (const p of morePapers?.data ?? []) posts.set(p.id, paperRef(p));
  for (const i of moreIdeas?.data ?? []) posts.set(i.id, ideaRef(i));
  const person = (id: string, fallback = "Someone"): Person => ({ id, name: people[id]?.name || fallback, avatarUrl: people[id]?.avatarUrl ?? null });

  return kept.flatMap((r): Note[] => {
    switch (r.kind) {
      case "comment":
      case "reply": {
        const post = posts.get(r.postId);
        return post ? [{ kind: r.kind, key: r.key, at: r.at, who: person(r.whoId), post, text: r.text }] : []; // the post is gone
      }
      case "upvotes":
        return [r];
      case "buildon":
        return [{ kind: "buildon", key: r.key, at: r.at, who: person(r.whoId, r.whoName), paper: r.paper, text: r.text, href: r.href }];
      case "follow":
        return [{ kind: "follow", key: r.key, at: r.at, who: person(r.whoId) }];
    }
  });
}

// ---------- the count beside \notifications ----------

// Kept for a minute (the header is drawn on every page); asked again when you come back to the tab.
// (The nav is drawn twice, sidebar and phone menu: both share one count, worked out once.)
let cached: { me: string; count: number; at: number } | null = null;
let working: Promise<number | null> | null = null;

export function unreadCount(): Promise<number | null> {
  working ??= (async () => {
    const seen = await seenAt();
    if (!seen) return null; // signed out
    if (cached && cached.me === seen.me && Date.now() - cached.at < 60_000) return cached.count;
    const notes = await loadNotifications(seen.me, { since: seen.at, limit: 100 });
    cached = { me: seen.me, count: notes.length, at: Date.now() };
    return notes.length;
  })().finally(() => {
    working = null;
  });
  return working;
}

export function forgetUnreadCount() {
  cached = null;
}

// ---------- the bell's number, kept up to date ----------
// Every bell on the page (top right on big screens, in the top bar on phones) listens to one poller: the count is
// asked again every 30 seconds while the tab is in front, at once when you come back to the tab, and the moment the
// notifications page marks everything read. (Supabase realtime can't help here: votes are private rows, so the
// changes that make a notification aren't ones this browser can watch.)
const POLL_MS = 30_000;
type Listener = (count: number | null) => void;
const listeners = new Set<Listener>();
let latest: number | null | undefined; // undefined: not asked yet
let timer: number | undefined;

function refresh(fresh: boolean) {
  if (fresh) forgetUnreadCount();
  unreadCount()
    .then((n) => {
      latest = n;
      listeners.forEach((l) => l(n));
    })
    .catch(() => {});
}
const onVisible = () => {
  if (document.visibilityState === "visible") refresh(true);
};
// markSeen has just marked everything read: every bell shows none at once, without asking again.
const onRead = () => {
  latest = 0;
  listeners.forEach((l) => l(0));
};

export function watchUnread(listener: Listener): () => void {
  listeners.add(listener);
  if (latest !== undefined) listener(latest);
  if (listeners.size === 1) {
    refresh(false);
    timer = window.setInterval(() => document.visibilityState === "visible" && refresh(true), POLL_MS);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("locus:notifications", onRead);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("locus:notifications", onRead);
  };
}
