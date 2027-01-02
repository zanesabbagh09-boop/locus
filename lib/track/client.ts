// What the author's dashboard counts, sent from the reader's browser (app/api/track, which writes paper_events:
// supabase/migrations/20261213000100_paper_stats.sql). Nothing identifies the reader: a random id lives in this
// tab's sessionStorage (not a cookie) only so the server can count each paper once per tab, and the server keeps a
// hash of it with the paper's id, never the id itself. Events wait in a queue and go out together with
// navigator.sendBeacon when the page is idle, or as the tab is hidden: nothing here slows a page down.
//
//   shown     a paper's row was on screen for a second (Discover, a profile, search)
//   opened    its page loaded (sent once the reader leaves or after 20 seconds, with how far down they got)
//   read      they reached "% the end", or scrolled 75% with 20 seconds of reading
//   download  they downloaded its PDF
//   followed  not an event: a follow carries the paper it came from (followSource, below)

import { onDiscover } from "@/lib/home";

export type Source = "discover" | "profile" | "search" | "other" | "direct";
type Event = { p: string; k: "shown" | "opened" | "read" | "download"; s?: Source; r?: string; d?: number };

const SID = "locus-reader";
const SENT = "locus-reader-sent"; // what this tab already sent (each paper once per kind; downloads every time)
const OPENED = "locus-reader-opened"; // author id → { paper, at }: for "followed within 30 minutes"
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const storage = () => {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null; // storage blocked: nothing is counted
  }
};

function sessionId(): string | null {
  const s = storage();
  if (!s) return null;
  let id = s.getItem(SID);
  if (!id || !/^[0-9a-f]{32}$/.test(id)) {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    id = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    s.setItem(SID, id);
  }
  return id;
}

function alreadySent(e: Event): boolean {
  if (e.k === "download") return false;
  const s = storage();
  if (!s) return true;
  const key = `${e.k}:${e.p}`;
  const sent = new Set((s.getItem(SENT) ?? "").split(",").filter(Boolean));
  if (sent.has(key)) return true;
  sent.add(key);
  s.setItem(SENT, [...sent].slice(-2000).join(","));
  return false;
}

// ---------- the queue ----------

const queue: Event[] = [];
let scheduled = false;
let hooked = false;

function flush() {
  scheduled = false;
  if (queue.length === 0) return;
  const sid = sessionId();
  const events = queue.splice(0, 50);
  if (sid) {
    const body = JSON.stringify({ sid, events });
    const ok = typeof navigator.sendBeacon === "function" && navigator.sendBeacon("/api/track", new Blob([body], { type: "application/json" }));
    if (!ok) fetch("/api/track", { method: "POST", body, keepalive: true, headers: { "content-type": "application/json" } }).catch(() => {});
  }
  if (queue.length) schedule();
}

function schedule() {
  if (scheduled) return;
  scheduled = true;
  const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
  if (idle) idle(flush, { timeout: 4000 });
  else window.setTimeout(flush, 2000);
}

function send(e: Event) {
  if (typeof window === "undefined" || !UUID.test(e.p) || alreadySent(e)) return;
  queue.push(e);
  if (!hooked) {
    hooked = true;
    // leaving or hiding the tab: send what's waiting now (a beacon survives the page going away)
    document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && flush());
    window.addEventListener("pagehide", flush);
  }
  schedule();
}

// ---------- where a reader came from ----------

// The page a reader was on when they followed a link here. Next moves between pages without loading them, so
// document.referrer only knows how the tab first arrived: a click anywhere on a link notes the page it was on
// (components/PageTrail.tsx), and an open a few seconds later reads it.
const FROM = "locus-reader-from";
export function noteLeaving() {
  storage()?.setItem(FROM, `${Date.now()}\n${window.location.pathname}${window.location.search}`);
}

const fromPath = (path: string): Source => {
  if (/[?&]q=/.test(path)) return "search";
  if (/^\/discover(?:[?#]|$)/.test(path) || (path === "/" && onDiscover()) || path.startsWith("/f/")) return "discover";
  if (path.startsWith("/u/")) return "profile";
  return "other";
};

// Where the reader of the page at `here` came from: a page on locus, another site (its domain only), or nowhere.
export function sourceOf(here: string): { s: Source; r?: string } {
  const [at, before] = (storage()?.getItem(FROM) ?? "").split("\n");
  if (before && Date.now() - Number(at) < 15_000 && before.split("?")[0] !== here) {
    const src = fromPath(before);
    return src === "other" ? { s: "other", r: window.location.hostname } : { s: src };
  }
  let ref: URL | null = null;
  try {
    ref = document.referrer ? new URL(document.referrer) : null;
  } catch {
    ref = null;
  }
  if (!ref) return { s: "direct" };
  if (ref.host === window.location.host) {
    const src = fromPath(ref.pathname + ref.search);
    return src === "other" ? { s: "other", r: ref.hostname } : { s: src };
  }
  return { s: "other", r: ref.hostname.replace(/^www\./, "").slice(0, 253) };
}

// ---------- what pages call ----------

export function trackShown(paperId: string, source: Source) {
  send({ p: paperId, k: "shown", s: source });
}

export function trackDownload(paperId: string) {
  send({ p: paperId, k: "download" });
}

// A paper page was opened: counts the open (with how far they read, once they leave or after 20s), the read (the
// end reached, or 75% with 20 seconds of reading), and remembers it for "followed". Returns the stop function.
// `isAuthor`: the author reading their own paper isn't counted at all.
export function trackPaperPage(paperId: string, authorId: string, isAuthor: boolean, endMarker: () => Element | null): () => void {
  if (isAuthor || typeof window === "undefined") return () => {};
  const from = sourceOf(window.location.pathname);
  const s = storage();
  try {
    const opened = JSON.parse(s?.getItem(OPENED) ?? "{}") as Record<string, { p: string; at: number }>;
    opened[authorId] = { p: paperId, at: Date.now() };
    s?.setItem(OPENED, JSON.stringify(opened));
  } catch {
    // nothing to remember it by
  }

  let depth = 0;
  let active = 0; // seconds the tab was in front
  let openSent = false;
  let readSent = false;
  const measure = () => {
    const doc = document.documentElement;
    const seen = window.scrollY + window.innerHeight;
    depth = Math.max(depth, Math.min(100, Math.round((seen / Math.max(1, doc.scrollHeight)) * 100)));
    if (!readSent && depth >= 75 && active >= 20) read();
  };
  const open = () => {
    if (openSent) return;
    openSent = true;
    send({ p: paperId, k: "opened", s: from.s, r: from.r, d: depth });
  };
  const read = () => {
    if (readSent) return;
    readSent = true;
    open();
    send({ p: paperId, k: "read", d: Math.max(depth, 75) });
  };
  const tick = window.setInterval(() => {
    if (document.visibilityState === "visible") active++;
    if (active === 20) open();
    measure();
  }, 1000);
  const onScroll = () => measure();
  const onHide = () => document.visibilityState === "hidden" && open();
  window.addEventListener("scroll", onScroll, { passive: true });
  document.addEventListener("visibilitychange", onHide);
  window.addEventListener("pagehide", open);
  // "% the end" on screen: read
  let watcher: IntersectionObserver | null = null;
  const watch = window.setTimeout(() => {
    const end = endMarker();
    if (!end) return;
    watcher = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && read());
    watcher.observe(end);
  }, 1500);
  return () => {
    open(); // moving to another page counts as leaving this one
    window.clearInterval(tick);
    window.clearTimeout(watch);
    watcher?.disconnect();
    window.removeEventListener("scroll", onScroll);
    document.removeEventListener("visibilitychange", onHide);
    window.removeEventListener("pagehide", open);
  };
}

// The paper a follow came from: the one it was tapped on, or one of theirs opened in this tab in the last 30 minutes.
export function followSource(authorId: string, onPaper?: string | null): string | null {
  if (onPaper) return onPaper;
  try {
    const opened = JSON.parse(storage()?.getItem(OPENED) ?? "{}") as Record<string, { p: string; at: number }>;
    const last = opened[authorId];
    return last && Date.now() - last.at <= 30 * 60 * 1000 ? last.p : null;
  } catch {
    return null;
  }
}
