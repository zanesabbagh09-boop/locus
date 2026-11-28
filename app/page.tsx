"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import MathText from "@/components/MathText";
import ReportLink from "@/components/ReportLink";
import { IdeaPost, PaperCard, PaperQuote } from "@/components/FeedCards";
import BuildOnBox from "@/components/BuildOnBox";
import DiscoverSidebar, { type SidebarPost } from "@/components/DiscoverSidebar";
import PointCloud, { type CloudItem } from "@/components/PointCloud";
import { listPublications, type PublicationSummary } from "@/lib/publications";
import { listIdeas, deleteIdea, type Idea } from "@/lib/ideas";
import { createClient } from "@/lib/supabase/client";
import { FIELDS, fieldColor } from "@/lib/fields";
import { avatarsFor } from "@/lib/profile/avatar";
import PostActions, { Icon, IconButton } from "@/components/PostActions";
import Discussion from "@/components/Discussion";
import { commentCountsFor } from "@/lib/social/comments";
import { myFollowees } from "@/lib/social/follow";
import { endorsementsFor, postKey, setEndorsed, type EndorseState, type PostKind } from "@/lib/social/endorse";

// One feed, two kinds of item.
type FeedItem =
  | { kind: "article"; id: string; date: number; publication: PublicationSummary }
  | { kind: "idea"; id: string; date: number; idea: Idea };

function fieldOf(item: FeedItem) {
  return item.kind === "article" ? item.publication.field : item.idea.field;
}

// "NOV 26" for this year, "NOV 26, 2025" for older posts.
function shortDate(ms: number) {
  const d = new Date(ms);
  const thisYear = d.getFullYear() === new Date().getFullYear();
  return d
    .toLocaleDateString("en-US", thisYear ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" })
    .toUpperCase();
}

const SMALL_LINK = "text-xs text-paper/55 underline underline-offset-4 transition-colors hover:text-paper";
const NO_ENDORSE: EndorseState = { count: 0, mine: false };
const FILTER = "border px-4 py-2.5 text-xs transition-colors duration-200";
const FILTER_ON = "border-accent bg-accent text-ink";
const FILTER_OFF = "border-accent/50 text-accent hover:bg-accent hover:text-ink";

export default function Home() {
  const [activeField, setActiveField] = useState<string>("ALL");
  const [all, setAll] = useState<FeedItem[] | null>(null); // everything, newest first; null = loading
  const [failed, setFailed] = useState(false);
  const [myUserId, setMyUserId] = useState<string | null>(null); // to show Delete on your own ideas
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);
  const [avatars, setAvatars] = useState<Record<string, string>>({}); // author id → photo link

  // Once the feed is in: every author's photo, in one query.
  useEffect(() => {
    if (!all) return;
    const ids = all.map((item) => ("publication" in item ? item.publication.authorId : item.idea.authorId));
    avatarsFor(ids).then(setAvatars).catch(() => {});
  }, [all]);

  const [endorsements, setEndorsements] = useState<Record<string, EndorseState>>({});
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});
  const [openThread, setOpenThread] = useState<string | null>(null); // one discussion open at a time
  const [feedMode, setFeedMode] = useState<"all" | "following">("all");
  const [followees, setFollowees] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (myUserId) myFollowees(myUserId).then(setFollowees).catch(() => {});
  }, [myUserId]);
  // Every endorsement count on the feed (and which are yours), in one query. Runs again once we know who you are.
  useEffect(() => {
    if (!all) return;
    const posts = all.map((item) => ({ kind: item.kind === "article" ? ("paper" as const) : ("idea" as const), id: item.id }));
    endorsementsFor(posts, myUserId).then(setEndorsements).catch(() => {});
    commentCountsFor(posts).then(setCommentCounts).catch(() => {});
  }, [all, myUserId]);

  // Endorse / un-endorse: the button changes at once; if saving fails, it changes back.
  async function toggleEndorse(kind: PostKind, id: string) {
    const key = postKey(kind, id);
    const before = endorsements[key] ?? NO_ENDORSE;
    const after = { count: before.count + (before.mine ? -1 : 1), mine: !before.mine };
    setEndorsements((e) => ({ ...e, [key]: after }));
    try {
      await setEndorsed(kind, id, after.mine);
    } catch {
      setEndorsements((e) => ({ ...e, [key]: before }));
    }
  }
  const toggleThread = (key: string) => setOpenThread((k) => (k === key ? null : key));

  // Papers by id (for quote cards), and how many ideas build on each one.
  const papersById = useMemo(() => new Map((all ?? []).flatMap((it) => (it.kind === "article" ? [[it.id, it.publication] as const] : []))), [all]);
  // Everything the sidebar needs, in one simple shape.
  const sidebarPosts = useMemo<SidebarPost[]>(
    () =>
      (all ?? []).map((it) =>
        it.kind === "article"
          ? { kind: "paper", id: it.id, authorId: it.publication.authorId, authorName: it.publication.authorName, field: it.publication.field, date: it.date, title: it.publication.title }
          : { kind: "idea", id: it.id, authorId: it.idea.authorId, authorName: it.idea.authorName, field: it.idea.field, date: it.date, title: it.idea.body.replace(/\$/g, "").slice(0, 140) },
      ),
    [all],
  );
  const buildCounts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const it of all ?? []) if (it.kind === "idea" && it.idea.buildsOn) m[it.idea.buildsOn] = (m[it.idea.buildsOn] ?? 0) + 1;
    return m;
  }, [all]);

  useEffect(() => {
    createClient()
      .auth.getSession()
      .then(({ data }) => setMyUserId(data.session?.user.id ?? null));
  }, []);

  // Load everything once (the point cloud needs it all); the field filter then works instantly.
  useEffect(() => {
    let cancelled = false;
    Promise.all([listPublications(), listIdeas()])
      .then(([publications, ideas]) => {
        if (cancelled) return;
        const items: FeedItem[] = [
          ...publications.map((p) => ({ kind: "article" as const, id: p.id, date: p.publishedAt, publication: p })),
          ...ideas.map((i) => ({ kind: "idea" as const, id: i.id, date: i.createdAt, idea: i })),
        ];
        setAll(items.sort((a, b) => b.date - a.date)); // newest first
      })
      .catch(() => {
        if (!cancelled) {
          setFailed(true);
          setAll([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const authorOf = (item: FeedItem) => (item.kind === "article" ? item.publication.authorId : item.idea.authorId);
  const pool = all === null ? null : feedMode === "following" ? all.filter((item) => followees.has(authorOf(item))) : all; // FOR YOU / FOLLOWING
  const feed = pool === null ? null : activeField === "ALL" ? pool : pool.filter((item) => fieldOf(item) === activeField);

  // What the point cloud draws: papers with their sections, ideas as single dots.
  const cloudItems = useMemo<CloudItem[]>(
    () =>
      (all ?? []).map((item) =>
        item.kind === "article"
          ? {
              id: item.id,
              field: item.publication.field,
              title: item.publication.title,
              sections: item.publication.sections,
              href: `/p/${item.publication.slug}`,
            }
          : {
              id: item.id,
              field: item.idea.field,
              title: item.idea.body.replace(/\$/g, "").slice(0, 80) + (item.idea.body.length > 80 ? "…" : ""),
              sections: [],
            },
      ),
    [all],
  );

  async function removeIdea(id: string) {
    await deleteIdea(id);
    setConfirmingDeleteId(null);
    setAll((items) => items?.filter((item) => item.id !== id) ?? null);
  }

  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader active="discover" />

      <div className="mx-auto flex max-w-[1240px] gap-12 px-6">
      <section className="min-w-0 max-w-[860px] flex-1 pb-24 pt-10 lg:pt-14">
        <h1 className="text-6xl font-semibold leading-none tracking-[-0.045em] text-accent md:text-8xl lg:text-9xl">DISCOVER</h1>
        <p className="mt-6 max-w-xl text-xs uppercase leading-6 text-accent">
          Every dot is a section of a paper or an idea shared on locus. Hover to see it, click to read.
        </p>

        {all !== null && all.length > 0 && (
          <div className="mt-8 border-b border-paper/10 pb-8">
            <PointCloud items={cloudItems} activeField={activeField} onPickField={setActiveField} />
          </div>
        )}

        {myUserId && (
          <div className="flex gap-2 pt-6">
            {(["all", "following"] as const).map((m) => (
              <button key={m} aria-pressed={feedMode === m} onClick={() => setFeedMode(m)} className={`${FILTER} ${feedMode === m ? FILTER_ON : FILTER_OFF}`}>
                {m === "all" ? "FOR YOU" : `FOLLOWING (${followees.size})`}
              </button>
            ))}
          </div>
        )}

        {/* Fields */}
        <div className="flex flex-wrap gap-2 border-b border-paper/10 py-6">
          {["ALL", ...FIELDS].map((field) => (
            <button
              key={field}
              aria-pressed={activeField === field}
              onClick={() => setActiveField(field)}
              className={`${FILTER} ${activeField === field ? FILTER_ON : FILTER_OFF}`}
            >
              {field.toUpperCase()}
            </button>
          ))}
        </div>

        {feed === null && <p className="py-10 text-xs text-paper/50">LOADING…</p>}

        {feed !== null && feed.length === 0 && (
          <div className="py-16">
            <p className="text-base leading-7 text-paper/70">
              {failed
                ? "Discover could not be loaded. Please try again."
                : feedMode === "following"
                  ? "Nothing from people you follow yet. Visit a profile and press Follow."
                  : activeField === "ALL"
                  ? "Nothing has been shared yet."
                  : `Nothing has been shared in ${activeField} yet.`}
            </p>
            {!failed && (
              <Link href="/publish" className="mt-4 inline-block text-sm font-medium text-accent underline underline-offset-4 hover:opacity-80">
                Share the first one →
              </Link>
            )}
          </div>
        )}

        {feed?.map((item) =>
          item.kind === "article" ? (
            <PaperCard
              key={item.id}
              publication={item.publication}
              avatarUrl={avatars[item.publication.authorId]}
              date={shortDate(item.date)}
              bar={
                <PostActions
                  endorse={endorsements[postKey("paper", item.id)] ?? NO_ENDORSE}
                  signedIn={myUserId !== null}
                  isMine={myUserId === item.publication.authorId}
                  onToggle={() => toggleEndorse("paper", item.id)}
                  discuss={{ count: commentCounts[postKey("paper", item.id)] ?? 0, open: openThread === postKey("paper", item.id), onToggle: () => toggleThread(postKey("paper", item.id)) }}
                  buildOn={{ count: buildCounts[item.id] ?? 0, open: openThread === `build:${item.id}`, onToggle: () => toggleThread(`build:${item.id}`) }}
                  cite={item.publication}
                />
              }
              report={myUserId !== item.publication.authorId ? <ReportLink kind="publication" targetId={item.id} /> : null}
              thread={
                openThread === postKey("paper", item.id) ? (
                  <Discussion kind="paper" targetId={item.id} me={myUserId} postAuthorId={item.publication.authorId} onCount={(n) => setCommentCounts((c) => ({ ...c, [postKey("paper", item.id)]: n }))} />
                ) : openThread === `build:${item.id}` ? (
                  <BuildOnBox
                    paper={item.publication}
                    signedIn={myUserId !== null}
                    onPosted={(idea) => {
                      setAll((items) => [{ kind: "idea" as const, id: idea.id, date: idea.createdAt, idea }, ...(items ?? [])]); // new idea at the top
                      setOpenThread(null);
                    }}
                  />
                ) : null
              }
            />
          ) : (
            <IdeaPost
              key={item.id}
              idea={item.idea}
              avatarUrl={avatars[item.idea.authorId]}
              date={shortDate(item.date)}
              quote={item.idea.buildsOn && papersById.get(item.idea.buildsOn) ? <PaperQuote publication={papersById.get(item.idea.buildsOn)!} /> : null}
              thread={
                openThread === postKey("idea", item.id) ? (
                  <Discussion kind="idea" targetId={item.id} me={myUserId} postAuthorId={item.idea.authorId} onCount={(n) => setCommentCounts((c) => ({ ...c, [postKey("idea", item.id)]: n }))} />
                ) : null
              }
              actions={
                <div className="flex flex-wrap items-center gap-4">
                  <PostActions
                    endorse={endorsements[postKey("idea", item.id)] ?? NO_ENDORSE}
                    signedIn={myUserId !== null}
                    isMine={myUserId === item.idea.authorId}
                    onToggle={() => toggleEndorse("idea", item.id)}
                    discuss={{ count: commentCounts[postKey("idea", item.id)] ?? 0, open: openThread === postKey("idea", item.id), onToggle: () => toggleThread(postKey("idea", item.id)) }}
                  />
                  {myUserId === item.idea.authorId ? (
                  <div className="flex gap-3">
                    {confirmingDeleteId === item.id ? (
                      <>
                        <IconButton label="Delete permanently" danger onClick={() => removeIdea(item.id)}>
                          <Icon.trash />
                        </IconButton>
                        <IconButton label="Keep it" onClick={() => setConfirmingDeleteId(null)}>
                          <Icon.close />
                        </IconButton>
                      </>
                    ) : (
                      <IconButton label="Delete" onClick={() => setConfirmingDeleteId(item.id)}>
                        <Icon.trash />
                      </IconButton>
                    )}
                  </div>
                ) : (
                  <ReportLink kind="idea" targetId={item.id} />
                )}
                </div>
              }
            />
          ),
        )}
      </section>
      <DiscoverSidebar
        posts={sidebarPosts}
        endorsements={endorsements}
        comments={commentCounts}
        avatars={avatars}
        me={myUserId}
        followees={followees}
        onFollowees={setFollowees}
      />
      </div>

      <SiteFooter />
    </main>
  );
}
