// Notifications: what happened to your work. Comments on your posts, replies to your comments, upvotes
// (counted, never named: votes on locus are anonymous), ideas built on your papers, new followers, referee reports
// on your papers, notes in their margins, authors' answers to your reports, and papers citing yours. Which kinds show is yours to choose (\settings → \notifications), and
// people you've muted or blocked never show.
// Worked out from the activity itself, so there's no notifications table to keep in step. When you last
// looked is kept on your account (auth user metadata), so it follows you from device to device.
import { createClient } from "@/lib/supabase/client";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadSettings, type NoteKind } from "@/lib/settings";
import { loadMuted } from "@/lib/settings/people";
import { profilesFor } from "@/lib/profile/avatar";
import { texToPlain } from "@/lib/tex/plain";
import { noFunction, noTable } from "@/lib/supabase/missing";
import { splitIdea } from "@/lib/ideas";
import { ideaOfRef, isQuestion, postRef } from "@/lib/ideas/sparks";

export type PostRef = { kind: "paper" | "idea"; id: string; title: string; href: string; question?: boolean };
// What a paper that names your post in its references did with it.
export const citedHow = (post: PostRef) => (post.question ? "answered" : post.kind === "idea" ? "built on" : "cited");
export type Person = { id: string; name: string; avatarUrl: string | null };

export type Note =
  | { kind: "comment" | "reply"; key: string; at: number; who: Person; post: PostRef; text: string }
  | { kind: "upvotes"; key: string; at: number; count: number; fresh: number; post: PostRef }
  | { kind: "buildon"; key: string; at: number; who: Person; paper: PostRef; text: string; href: string }
  | { kind: "follow"; key: string; at: number; who: Person }
  | { kind: "referee"; key: string; at: number; who: Person; paper: PostRef; verdict: string }
  | { kind: "margin"; key: string; at: number; who: Person; paper: PostRef; text: string }
  | { kind: "answer"; key: string; at: number; who: Person; paper: PostRef; text: string }
  | { kind: "cite"; key: string; at: number; who: Person; paper: PostRef; by: PostRef };

// Before names are looked up (and, for replies, before the post they're under is).
type Raw =
  | { kind: "comment" | "reply"; key: string; at: number; whoId: string; postKind: string; postId: string; text: string }
  | { kind: "upvotes"; key: string; at: number; count: number; fresh: number; post: PostRef }
  | { kind: "buildon"; key: string; at: number; whoId: string; whoName: string; paper: PostRef; text: string; href: string }
  | { kind: "follow"; key: string; at: number; whoId: string }
  | { kind: "referee"; key: string; at: number; whoId: string; whoName: string; paper: PostRef; verdict: string }
  | { kind: "margin" | "answer"; key: string; at: number; whoId: string; whoName: string; paper: PostRef; text: string }
  | { kind: "cite"; key: string; at: number; whoId: string; whoName: string; paper: PostRef; by: PostRef };

const SEEN = "notifications_seen_at";

const shorten = (text: string, max: number) => {
  const plain = texToPlain(text).replace(/\s+/g, " ").trim();
  return plain.length > max ? `${plain.slice(0, max - 1).trimEnd()}…` : plain;
};
const paperRef = (p: { id: string; slug: string; title: string }): PostRef => ({ kind: "paper", id: p.id, title: shorten(p.title, 90) || "Untitled", href: `/p/${p.slug}` });
const ideaRef = (i: { id: string; body: string }): PostRef => ({ kind: "idea", id: i.id, title: shorten(splitIdea(i.body).text, 70) || "an idea", href: `/discover#post-${i.id}`, question: isQuestion(splitIdea(i.body).text) });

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
// `kinds`: which kinds to look for (all, when not given). `hidden`: people to leave out (muted, blocked).
// `client`: the server's own (the daily email), instead of this browser's.
export async function loadNotifications(
  me: string,
  { since, seen = since, limit = 60, kinds, hidden, client }: { since?: number; seen?: number; limit?: number; kinds?: Partial<Record<NoteKind, boolean>>; hidden?: Set<string>; client?: SupabaseClient } = {},
): Promise<Note[]> {
  const supabase = client ?? createClient();
  const want = (k: NoteKind) => kinds?.[k] !== false;
  const after = since ? new Date(since).toISOString() : null;

  // 1) What's yours: papers, ideas, comments.
  const [papers, ideas, mine] = await Promise.all([
    supabase.from("publications").select("id, slug, title, published_at").eq("author_id", me).limit(500),
    supabase.from("ideas").select("id, body").eq("author_id", me).order("created_at", { ascending: false }).limit(500),
    supabase.from("comments").select("id").eq("author_id", me).order("created_at", { ascending: false }).limit(500),
  ]);
  // not read is not "nothing yet": the page says so, with \retry
  const unread = papers.error ?? ideas.error ?? mine.error;
  if (unread && !noTable(unread)) throw new Error(unread.message);
  const posts = new Map<string, PostRef>();
  for (const p of papers.data ?? []) posts.set(p.id, paperRef(p));
  for (const i of ideas.data ?? []) posts.set(i.id, ideaRef(i));
  const postIds = [...posts.keys()];
  const paperIds = (papers.data ?? []).map((p) => p.id);
  const ideaIds = (ideas.data ?? []).map((i) => i.id as string);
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
    const counted = client ? { error: { code: "PGRST202" } } : await supabase.rpc("my_upvotes"); // (the server reads the rows: it isn't signed in as you)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the rpc's rows, or the fallback below
    if (!counted.error || !noFunction(counted.error)) return counted as any as { data: { target_id: string; created_at: string }[] | null };
    return supabase.from("endorsements").select("target_id, created_at").in("target_id", postIds).neq("user_id", me).eq("value", 1).order("created_at", { ascending: false }).limit(1000);
  };
  const buildOns = () => {
    let q = supabase.from("ideas").select("id, author_id, author_name, body, created_at, builds_on").in("builds_on", paperIds).neq("author_id", me);
    if (after) q = q.gt("created_at", after);
    return q.order("created_at", { ascending: false }).limit(100);
  };
  // …and on your ideas: those name the idea in their own text (lib/ideas: splitIdea). Your newest sixty, one pattern each.
  const onIdeas = () => {
    const names = ideaIds.slice(0, 60).map((id) => `body.like."*buildson{${id}}*"`);
    let q = supabase.from("ideas").select("id, author_id, author_name, body, created_at").or(names.join(",")).neq("author_id", me);
    if (after) q = q.gt("created_at", after);
    return q.order("created_at", { ascending: false }).limit(100);
  };
  // Notes in your papers' margins (they come with your comments), and authors' answers to your reports (with your replies).
  const inMargins = () => {
    let q = supabase.from("margin_notes").select("id, publication_id, author_id, author_name, body, created_at").in("publication_id", paperIds).neq("author_id", me);
    if (after) q = q.gt("created_at", after);
    return q.order("created_at", { ascending: false }).limit(100);
  };
  const answers = () => {
    let q = supabase.from("referee_reports").select("id, publication_id, reply, replied_at").eq("referee_id", me).not("reply", "is", null).not("replied_at", "is", null);
    if (after) q = q.gt("replied_at", after);
    return q.order("replied_at", { ascending: false }).limit(50);
  };
  const followers = () => {
    let q = supabase.from("follows").select("follower_id, created_at").eq("followee_id", me);
    if (after) q = q.gt("created_at", after);
    return q.order("created_at", { ascending: false }).limit(100);
  };
  // Referee reports on your papers (signed: a report names its referee).
  const reports = () => {
    let q = supabase.from("referee_reports").select("id, publication_id, referee_id, referee_name, verdict, created_at").in("publication_id", paperIds).neq("referee_id", me);
    if (after) q = q.gt("created_at", after);
    return q.order("created_at", { ascending: false }).limit(100);
  };
  // Papers citing yours (a paper's cites are the locus papers it links to), or answering your questions ("post-<id>").
  const mySlugs = (papers.data ?? []).map((p) => p.slug as string);
  const citing = () => {
    let q = supabase.from("publications").select("id, slug, title, author_id, author_name, published_at, cites").overlaps("cites", [...mySlugs, ...ideaIds.slice(0, 60).map(postRef)]).neq("author_id", me);
    if (after) q = q.gt("published_at", after);
    return q.order("published_at", { ascending: false }).limit(100);
  };
  const quiet = <T,>(p: PromiseLike<T>) => Promise.resolve(p).catch(() => null); // (a table not made yet: nothing of that kind)
  const [onPosts, replies, votes, builds, follows, refs, cited, threads, margins, answered] = await Promise.all([
    postIds.length && want("comments") ? commentsOnPosts() : null,
    commentIds.length && want("replies") ? repliesToMe() : null,
    postIds.length && want("upvotes") ? upvotes() : null,
    paperIds.length && want("buildon") ? buildOns() : null,
    want("follows") ? followers() : null,
    paperIds.length && want("referee") ? quiet(reports()) : null,
    mySlugs.length + ideaIds.length && want("cites") ? quiet(citing()) : null,
    ideaIds.length && want("buildon") ? quiet(onIdeas()) : null,
    paperIds.length && want("comments") ? quiet(inMargins()) : null,
    want("replies") ? quiet(answers()) : null,
  ]);
  const gone = (id: string | null | undefined) => !!id && !!hidden?.has(id);

  const raw: Raw[] = [];
  // A reply to you that's also on your post counts once, as a reply.
  const counted = new Set<string>();
  for (const c of replies?.data ?? []) {
    if (gone(c.author_id)) continue;
    counted.add(c.id);
    raw.push({ kind: "reply", key: `c:${c.id}`, at: Date.parse(c.created_at), whoId: c.author_id, postKind: c.kind, postId: c.target_id, text: shorten(c.body, 140) });
  }
  for (const c of onPosts?.data ?? []) {
    if (counted.has(c.id) || gone(c.author_id) || posts.get(c.target_id)?.kind !== c.kind) continue;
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
    if (gone(i.author_id)) continue;
    const paper = posts.get(i.builds_on);
    if (paper) raw.push({ kind: "buildon", key: `b:${i.id}`, at: Date.parse(i.created_at), whoId: i.author_id, whoName: i.author_name, paper, text: shorten(splitIdea(i.body).text, 140), href: `/discover#post-${i.id}` });
  }
  for (const i of threads?.data ?? []) {
    const { text, on } = splitIdea(i.body);
    const idea = on && !gone(i.author_id) ? posts.get(on) : undefined;
    if (idea) raw.push({ kind: "buildon", key: `b:${i.id}`, at: Date.parse(i.created_at), whoId: i.author_id, whoName: i.author_name, paper: idea, text: shorten(text, 140), href: `/discover#post-${i.id}` });
  }
  for (const m of margins?.data ?? []) {
    const paper = posts.get(m.publication_id);
    if (paper && !gone(m.author_id)) raw.push({ kind: "margin", key: `m:${m.id}`, at: Date.parse(m.created_at), whoId: m.author_id, whoName: m.author_name, paper, text: shorten(m.body, 140) });
  }
  // (the paper is somebody else's: looked up here, and its author is who answered)
  const refereed = answered?.data?.length ? await quiet(supabase.from("publications").select("id, slug, title, author_id, author_name").in("id", answered.data.map((a) => a.publication_id))) : null;
  for (const a of answered?.data ?? []) {
    const p = refereed?.data?.find((x) => x.id === a.publication_id);
    if (p && !gone(p.author_id)) raw.push({ kind: "answer", key: `a:${a.id}`, at: Date.parse(a.replied_at), whoId: p.author_id, whoName: p.author_name, paper: paperRef(p), text: shorten(a.reply, 140) });
  }
  for (const f of follows?.data ?? []) if (!gone(f.follower_id)) raw.push({ kind: "follow", key: `f:${f.follower_id}`, at: Date.parse(f.created_at), whoId: f.follower_id });
  for (const r of (refs?.data ?? []) as { id: string; publication_id: string; referee_id: string; referee_name: string; verdict: string; created_at: string }[]) {
    const paper = posts.get(r.publication_id);
    if (paper && !gone(r.referee_id)) raw.push({ kind: "referee", key: `r:${r.id}`, at: Date.parse(r.created_at), whoId: r.referee_id, whoName: r.referee_name, paper, verdict: r.verdict });
  }
  const bySlug = new Map((papers.data ?? []).map((p) => [p.slug as string, posts.get(p.id)!]));
  for (const c of (cited?.data ?? []) as { id: string; slug: string; title: string; author_id: string; author_name: string; published_at: string; cites: string[] }[]) {
    if (gone(c.author_id)) continue;
    const paper = (c.cites ?? []).map((ref) => bySlug.get(ref) ?? posts.get(ideaOfRef(ref) ?? "")).find(Boolean);
    if (paper) raw.push({ kind: "cite", key: `x:${c.id}:${paper.id}`, at: Date.parse(c.published_at), whoId: c.author_id, whoName: c.author_name, paper, by: paperRef(c) });
  }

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
    (client ? namesWith(client, whoIds) : profilesFor(whoIds)).catch(() => ({}) as Awaited<ReturnType<typeof profilesFor>>),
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
      case "referee":
        return [{ kind: "referee", key: r.key, at: r.at, who: person(r.whoId, r.whoName), paper: r.paper, verdict: r.verdict }];
      case "margin":
      case "answer":
        return [{ kind: r.kind, key: r.key, at: r.at, who: person(r.whoId, r.whoName), paper: r.paper, text: r.text }];
      case "cite":
        return [{ kind: "cite", key: r.key, at: r.at, who: person(r.whoId, r.whoName), paper: r.paper, by: r.by }];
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
    const [{ settings }, { muted }] = await Promise.all([loadSettings(), loadMuted()]);
    const hidden = new Set([...muted.accounts.map((a) => a.accountId), ...muted.blocked]);
    const notes = await loadNotifications(seen.me, { since: seen.at, limit: 100, kinds: settings.notify, hidden });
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

// Names and photos, read with the server's client (the daily email).
async function namesWith(client: SupabaseClient, ids: string[]) {
  const unique = [...new Set(ids)].filter(Boolean).slice(0, 200);
  if (unique.length === 0) return {};
  const { data } = await client.from("profiles").select("id, display_name").in("id", unique);
  return Object.fromEntries((data ?? []).map((r) => [r.id as string, { name: (r.display_name as string | null) ?? null, avatarUrl: null }]));
}
