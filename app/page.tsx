"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import MathText from "@/components/MathText";
import ReportLink from "@/components/ReportLink";
import { FeedGrid, IdeaPost, PaperCard, PaperQuote } from "@/components/FeedCards";
import BuildOnBox from "@/components/BuildOnBox";
import DiscoverSidebar, { type SidebarPost } from "@/components/DiscoverSidebar";
import { type CloudItem } from "@/components/PointCloud";
import LocusMachine from "@/components/LocusMachine";
import Nebula from "@/components/Nebula";
import { listPublications, type PublicationSummary } from "@/lib/publications";
import { listIdeas, deleteIdea, type Idea } from "@/lib/ideas";
import { createClient } from "@/lib/supabase/client";
import { FIELDS, fieldColor } from "@/lib/fields";
import { avatarsFor } from "@/lib/profile/avatar";
import PostActions, { Icon, IconButton } from "@/components/PostActions";
import Discussion from "@/components/Discussion";
import { commentCountsFor } from "@/lib/social/comments";
import { myFollowees } from "@/lib/social/follow";
import { controversy, endorsementsFor, postKey, setVote, type EndorseState, type PostKind, type Vote } from "@/lib/social/endorse";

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
    .toLowerCase();
}

const SMALL_LINK = "text-xs text-paper underline underline-offset-4 transition-colors hover:text-paper";
const NO_ENDORSE: EndorseState = { count: 0, mine: false, up: 0, down: 0, vote: 0 };
const FILTER = "shrink-0 whitespace-nowrap py-1 text-base font-semibold lowercase underline-offset-[6px] transition-colors";
const FILTER_ON = "text-paper underline decoration-2";
const FILTER_OFF = "text-faint hover:text-paper";

export default function Home() {
  const [activeField, setActiveField] = useState<string>("ALL");
  const [all, setAll] = useState<FeedItem[] | null>(null); // everything, newest first; null = loading
  const [failed, setFailed] = useState(false);
  const [myUserId, setMyUserId] = useState<string | null>(null); // to show Delete on your own ideas
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);
  const [avatars, setAvatars] = useState<Record<string, string>>({}); // author id → photo link
  const [showMap, setShowMap] = useState<boolean | null>(null); // null until we know the screen size
  const [mapView, setMapView] = useState<"locus" | "nebula">("locus");
  // Map open on big screens, folded on phones (no hover on touch).
  useEffect(() => {
    setShowMap(window.matchMedia("(min-width: 1024px)").matches);
  }, []);

  // Once the feed is in: every author's photo, in one query.
  useEffect(() => {
    if (!all) return;
    const ids = all.map((item) => ("publication" in item ? item.publication.authorId : item.idea.authorId));
    avatarsFor(ids).then(setAvatars).catch(() => {});
  }, [all]);

  const [endorsements, setEndorsements] = useState<Record<string, EndorseState>>({});
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});
  const [openThread, setOpenThread] = useState<string | null>(null); // one discussion open at a time
  const [feedMode, setFeedMode] = useState<"all" | "following" | "controversial">("all");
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

  // Vote: the arrows change at once; if saving fails, they change back. Same arrow again = take it back.
  async function castVote(kind: PostKind, id: string, want: Vote) {
    const key = postKey(kind, id);
    const before = endorsements[key] ?? NO_ENDORSE;
    const vote: Vote = before.vote === want ? 0 : want;
    const up = before.up - (before.vote === 1 ? 1 : 0) + (vote === 1 ? 1 : 0);
    const down = before.down - (before.vote === -1 ? 1 : 0) + (vote === -1 ? 1 : 0);
    const after: EndorseState = { up, down, count: up - down, vote, mine: vote === 1 };
    setEndorsements((e) => ({ ...e, [key]: after }));
    try {
      await setVote(kind, id, vote);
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
  // Controversial rank C = n^b (lib/social/endorse.ts); null = doesn't qualify.
  const rankOf = (item: FeedItem) => controversy(endorsements[postKey(item.kind === "article" ? "paper" : "idea", item.id)] ?? NO_ENDORSE);
  const pool =
    all === null
      ? null
      : feedMode === "following"
        ? all.filter((item) => followees.has(authorOf(item)))
        : feedMode === "controversial"
          ? all.filter((item) => rankOf(item) !== null).sort((a, b) => rankOf(b)! - rankOf(a)!)
          : all;
  const feed = pool === null ? null : activeField === "ALL" ? pool : pool.filter((item) => fieldOf(item) === activeField);

  // What the point cloud draws: papers with their sections, ideas as single dots.
  const cloudItems = useMemo<CloudItem[]>(
    () =>
      (all ?? []).map((item) =>
        item.kind === "article"
          ? {
              id: item.id,
              kind: "paper" as const,
              date: item.date,
              field: item.publication.field,
              title: item.publication.title,
              sections: item.publication.sections,
              href: `/p/${item.publication.slug}`,
            }
          : {
              id: item.id,
              kind: "idea" as const,
              date: item.date,
              field: item.idea.field,
              href: `#post-${item.id}`, // clicking an idea scrolls to it in the feed
              links: item.idea.buildsOn ? [item.idea.buildsOn] : [],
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

      <div className="mx-auto max-w-[1180px] px-6 pt-8 lg:pt-10">
        <h1 className="text-5xl font-normal leading-none text-accent transition-colors duration-300 md:text-6xl lg:text-7xl" style={activeField === "ALL" ? undefined : { color: fieldColor(activeField) }}>discover</h1>
        <p className="mt-4 max-w-2xl text-lg leading-7 text-paper">
          every paper and idea, written on its field's line as time goes on. the pen reads them back one by one: point at a post to send it there, click to read.
        </p>
      </div>

      <div className="mx-auto flex max-w-[1180px] gap-12 px-6">
      <section className="min-w-0 flex-1 pb-24">
        {all !== null && all.length > 0 && (
          <div className="pt-6">
            <button
              onClick={() => setShowMap((v) => !v)}
              aria-expanded={showMap === true}
              className="text-xs text-accent/70 transition-colors hover:text-accent"
            >
              {showMap ? "▾ hide map" : "▸ show map"}
            </button>
            {showMap && (
              <div className="mt-4">
                {/* two ways to see the same posts */}
                <div className="mb-2 flex gap-5 font-mono text-[13px]">
                  {(["locus", "nebula"] as const).map((v) => (
                    <button key={v} type="button" aria-pressed={mapView === v} onClick={() => setMapView(v)} className={mapView === v ? "text-paper" : "text-faint hover:text-paper"}>
                      {"\\" + v}
                    </button>
                  ))}
                </div>
                {mapView === "locus" ? (
                  <LocusMachine items={cloudItems} activeField={activeField} onPickField={setActiveField} />
                ) : (
                  <Nebula items={cloudItems} activeField={activeField} onPickField={setActiveField} />
                )}
              </div>
            )}
          </div>
        )}

        {/* Filters: one row, scrolls sideways, sticks to the top while you scroll */}
        <div className="sticky top-0 z-20 mt-6 border-y border-rule bg-ink/95 backdrop-blur">
          <div className="flex items-center gap-5 overflow-x-auto py-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {((myUserId ? ["all", "following", "controversial"] : ["all", "controversial"]) as ("all" | "following" | "controversial")[]).map((m) => (
              <button key={m} aria-pressed={feedMode === m} onClick={() => setFeedMode(m)} className={`${FILTER} ${feedMode === m ? FILTER_ON : FILTER_OFF}`}>
                {m === "all" ? "for you" : m === "following" ? `following (${followees.size})` : "controversial"}
              </button>
            ))}
            <span aria-hidden className="mx-1 h-6 w-px shrink-0 bg-rule" />
            {["ALL", ...FIELDS].map((field) => (
              <button key={field} aria-pressed={activeField === field} onClick={() => setActiveField(field)} className={`${FILTER} ${activeField === field ? FILTER_ON : FILTER_OFF}`} style={activeField === field && field !== "ALL" ? { color: fieldColor(field) } : undefined}>
                {field.toLowerCase()}
              </button>
            ))}
          </div>
        </div>

        {feed === null && <p className="py-10 text-xs text-paper">loading…</p>}

        {feed !== null && feed.length === 0 && (
          <div className="py-16">
            <p className="text-base leading-7 text-paper">
              {failed
                ? "Discover could not be loaded. Please try again."
                : feedMode === "following"
                  ? "Nothing from people you follow yet. Visit a profile and press Follow."
                  : feedMode === "controversial"
                  ? "Nothing controversial yet. A post lands here when its votes are close to evenly split."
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

        {feed && feed.length > 0 && (
        <div className="mt-6">
        <FeedGrid>
        {feed.map((item) =>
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
                  onVote={(v) => castVote("paper", item.id, v)}
                  discuss={{ count: commentCounts[postKey("paper", item.id)] ?? 0, open: openThread === postKey("paper", item.id), onToggle: () => toggleThread(postKey("paper", item.id)) }}
                  buildOn={{ count: buildCounts[item.id] ?? 0, open: openThread === `build:${item.id}`, onToggle: () => toggleThread(`build:${item.id}`) }}
                  cite={item.publication}
                  small
                />
              }
              report={myUserId !== item.publication.authorId ? <ReportLink small kind="publication" targetId={item.id} /> : null}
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
                <div className="flex flex-wrap items-center gap-1" style={{ "--tone": fieldColor(item.idea.field) } as CSSProperties}>
                  <PostActions
                    endorse={endorsements[postKey("idea", item.id)] ?? NO_ENDORSE}
                    signedIn={myUserId !== null}
                    isMine={myUserId === item.idea.authorId}
                    onVote={(v) => castVote("idea", item.id, v)}
                    discuss={{ count: commentCounts[postKey("idea", item.id)] ?? 0, open: openThread === postKey("idea", item.id), onToggle: () => toggleThread(postKey("idea", item.id)) }}
                    small
                  />
                  {myUserId === item.idea.authorId ? (
                  <div className="flex gap-1">
                    {confirmingDeleteId === item.id ? (
                      <>
                        <IconButton small label="Delete permanently" danger onClick={() => removeIdea(item.id)}>
                          <Icon.trash />
                        </IconButton>
                        <IconButton small label="Keep it" onClick={() => setConfirmingDeleteId(null)}>
                          <Icon.close />
                        </IconButton>
                      </>
                    ) : (
                      <IconButton small label="Delete" onClick={() => setConfirmingDeleteId(item.id)}>
                        <Icon.trash />
                      </IconButton>
                    )}
                  </div>
                ) : (
                  <ReportLink small kind="idea" targetId={item.id} />
                )}
                </div>
              }
            />
          ),
        )}
        </FeedGrid>
        </div>
        )}
      </section>
      </div>

      <SiteFooter />
    </main>
  );
}
