"use client";

import { useDeferredValue, useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import ReportLink from "@/components/ReportLink";
import Avatar from "@/components/Avatar";
import SearchBox from "@/components/SearchBox";
import { FeedGrid, FeedSkeleton, FragmentCard, IdeaPost, LeadStory, PaperCard, PaperQuote, type LeadPost } from "@/components/FeedCards";
import BuildOnBox from "@/components/BuildOnBox";
import { type CloudItem } from "@/components/PointCloud";
import LocusMachine from "@/components/LocusMachine";
import Nebula from "@/components/Nebula";
import { listPublications, searchPublications, PUBLICATIONS_PAGE, type PublicationSummary } from "@/lib/publications";
import type { Fragment } from "@/lib/publications/fragments";
import { listIdeas, deleteIdea, searchIdeas, IDEAS_PAGE, type Idea } from "@/lib/ideas";
import { fold, searchable, searchScore, searchTerms, serverTerm } from "@/lib/search";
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

// The mosaic also has pieces from inside papers: after a paper, one of its theorems (or an equation).
type Tile = FeedItem | { kind: "fragment"; id: string; date: number; publication: PublicationSummary; fragment: Fragment };
const pieceOf = (p: PublicationSummary) => p.fragments?.find((f) => f.kind === "theorem") ?? p.fragments?.[0];

function fieldOf(item: FeedItem) {
  return item.kind === "article" ? item.publication.field : item.idea.field;
}

// "nov 26" for this year, "nov 26, 2025" for older posts.
function shortDate(ms: number) {
  const d = new Date(ms);
  const thisYear = d.getFullYear() === new Date().getFullYear();
  return d
    .toLocaleDateString("en-US", thisYear ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" })
    .toLowerCase();
}

const NO_ENDORSE: EndorseState = { count: 0, mine: false, up: 0, down: 0, vote: 0 };
const FILTER = "shrink-0 whitespace-nowrap py-1 text-base font-semibold lowercase underline-offset-[6px] transition-colors";
const FILTER_ON = "text-paper underline decoration-2";
const FILTER_OFF = "text-faint hover:text-paper";
const DAY = 24 * 60 * 60 * 1000;

// Big screens open with the map showing; phones start with it folded (no hover on touch). Read after hydration.
const bigScreenQuery = "(min-width: 1024px)";
function onScreenChange(change: () => void) {
  const media = window.matchMedia(bigScreenQuery);
  media.addEventListener("change", change);
  return () => media.removeEventListener("change", change);
}

// A search lives in the address (?q=…), so it can be shared and Back comes back to it.
function onAddressChange(change: () => void) {
  window.addEventListener("popstate", change);
  return () => window.removeEventListener("popstate", change);
}
const queryInAddress = () => new URLSearchParams(window.location.search).get("q") ?? "";

export default function Home() {
  const [activeField, setActiveField] = useState<string>("ALL");
  const [all, setAll] = useState<FeedItem[] | null>(null); // everything, newest first; null = loading
  const [failed, setFailed] = useState(false);
  const [myUserId, setMyUserId] = useState<string | null>(null); // to show Delete on your own ideas
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);
  const [avatars, setAvatars] = useState<Record<string, string>>({}); // author id → photo link
  const bigScreen = useSyncExternalStore(onScreenChange, () => window.matchMedia(bigScreenQuery).matches, () => false);
  const [chosenMap, setShowMap] = useState<boolean | null>(null); // null = you haven't opened or closed it
  const showMap = chosenMap ?? bigScreen;
  const [mapView, setMapView] = useState<"locus" | "nebula">("locus");
  const [loadedAt, setLoadedAt] = useState<number | null>(null); // when the feed arrived: "this week" counts back from here

  // Search: what you type (or what the address says), looked for a moment later so typing stays quick.
  const [typed, setTyped] = useState<string | null>(null); // null = take it from the address
  const linkedQuery = useSyncExternalStore(onAddressChange, queryInAddress, () => "");
  const query = typed ?? linkedQuery;
  const deferredQuery = useDeferredValue(query);
  const terms = useMemo(() => searchTerms(deferredQuery), [deferredQuery]);
  const searching = terms.length > 0;
  const [found, setFound] = useState<FeedItem[]>([]); // older posts the server found for a search (past the first page)
  function search(value: string) {
    setTyped(value);
    const url = new URL(window.location.href);
    if (value.trim()) url.searchParams.set("q", value.trim());
    else url.searchParams.delete("q");
    window.history.replaceState(null, "", url);
  }

  // Everything there is to show: the feed, plus whatever a search found further back.
  const everything = useMemo(() => {
    if (!all) return null;
    const have = new Set(all.map((item) => item.id));
    return [...all, ...found.filter((item) => !have.has(item.id))];
  }, [all, found]);

  // Once the feed is in: every author's photo, in one query.
  useEffect(() => {
    if (!everything) return;
    const ids = everything.map((item) => ("publication" in item ? item.publication.authorId : item.idea.authorId));
    avatarsFor(ids).then(setAvatars).catch(() => {});
  }, [everything]);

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
    if (!everything) return;
    const posts = everything.map((item) => ({ kind: item.kind === "article" ? ("paper" as const) : ("idea" as const), id: item.id }));
    endorsementsFor(posts, myUserId).then(setEndorsements).catch(() => {});
    commentCountsFor(posts).then(setCommentCounts).catch(() => {});
  }, [everything, myUserId]);

  // Discover loads the newest posts (one page of each). When there may be older ones, a search asks the server too.
  const capped =
    !!all && (all.filter((item) => item.kind === "article").length >= PUBLICATIONS_PAGE || all.filter((item) => item.kind === "idea").length >= IDEAS_PAGE);
  const term = serverTerm(terms);
  useEffect(() => {
    if (!capped || term.length < 2) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      Promise.all([searchPublications(term), searchIdeas(term)])
        .then(([publications, ideas]) => {
          if (cancelled) return;
          const more: FeedItem[] = [
            ...publications.map((p) => ({ kind: "article" as const, id: p.id, date: p.publishedAt, publication: p })),
            ...ideas.map((i) => ({ kind: "idea" as const, id: i.id, date: i.createdAt, idea: i })),
          ];
          setFound((before) => {
            const seen = new Set(before.map((item) => item.id));
            const fresh = more.filter((item) => !seen.has(item.id));
            return fresh.length ? [...before, ...fresh] : before;
          });
        })
        .catch(() => {});
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [capped, term]);

  // Each post's words, ready to search (titles, abstracts, contents, pieces, ideas, names).
  const index = useMemo(
    () =>
      new Map(
        (everything ?? []).map((item) => [
          item.id,
          item.kind === "article"
            ? searchable({
                title: item.publication.title,
                author: item.publication.authorName,
                field: item.publication.field,
                contents: item.publication.sections,
                body: [item.publication.abstract, item.publication.excerpt, ...(item.publication.fragments ?? []).map((f) => f.tex)].join(" "),
              })
            : searchable({ author: item.idea.authorName, field: item.idea.field, body: item.idea.body }),
        ]),
      ),
    [everything],
  );
  // People whose name has every word you typed: shown above the results. (Someone can sign posts with
  // different names; any of them counts, and the matching one is shown.)
  const people = useMemo(() => {
    if (!searching || !everything) return [];
    const matches = new Map<string, string>();
    for (const item of everything) {
      const [id, name] = item.kind === "article" ? [item.publication.authorId, item.publication.authorName] : [item.idea.authorId, item.idea.authorName];
      if (!matches.has(id) && terms.every((t) => fold(name).includes(t))) matches.set(id, name);
    }
    return [...matches].slice(0, 6);
  }, [searching, everything, terms]);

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

  // The post you're pointing at in the feed: the map lights it. Kept out of React state, because re-rendering
  // the whole feed on every move would re-run KaTeX on every tile; the maps read it as they draw.
  const feedFocus = useRef<string | null>(null);
  const pendingFocus = useRef<string | null>(null);
  const focusTimer = useRef<number | undefined>(undefined);
  function focusOn(id: string | null) {
    if (id === pendingFocus.current) return; // already on its way
    pendingFocus.current = id;
    window.clearTimeout(focusTimer.current);
    // A moment's wait, so sweeping the pointer across the mosaic doesn't send the pen everywhere.
    focusTimer.current = window.setTimeout(() => {
      if (feedFocus.current === id) return;
      feedFocus.current = id;
      window.dispatchEvent(new Event("locus-focus"));
    }, 120);
  }
  const pointAt = (e: ReactPointerEvent) => {
    if (e.pointerType !== "mouse") return; // touch can't point: a tap is a click
    focusOn((e.target as Element).closest("[data-post]")?.getAttribute("data-post") ?? null);
  };
  // New filters, new tiles: let go of whatever was pointed at.
  useEffect(() => {
    window.clearTimeout(focusTimer.current);
    pendingFocus.current = null;
    feedFocus.current = null;
    window.dispatchEvent(new Event("locus-focus"));
  }, [activeField, feedMode]);

  // A click on a post on the map: find it in the feed (showing everything first if the filters hide it),
  // bring it to the middle of the screen and light it up. False when the feed doesn't have it.
  function pickPost(id: string) {
    let el = document.getElementById(`post-${id}`);
    if (!el && (feedMode !== "all" || activeField !== "ALL")) {
      flushSync(() => {
        setFeedMode("all");
        setActiveField("ALL");
      });
      el = document.getElementById(`post-${id}`);
    }
    if (!el) return false;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "center" }); // center: the sticky filters would cover a tile scrolled to the top
    if (!still) {
      const c = getComputedStyle(el).getPropertyValue("--field").trim() || "currentColor";
      el.animate(
        [
          { boxShadow: `0 0 0 2px ${c}, 0 0 32px color-mix(in oklab, ${c} 40%, transparent)` },
          { boxShadow: "0 0 0 2px transparent, 0 0 32px transparent" },
        ],
        { duration: 1800, delay: 250, easing: "ease-out" },
      );
    }
    return true;
  }

  // A link to one post (/#post-<id>, from your notifications): once the feed is in, bring it into view and light it up.
  // (Also when you come back to Discover by such a link: the page stays loaded in the background.)
  const showLinkedPost = useEffectEvent(() => {
    const id = /^#post-(.+)$/.exec(window.location.hash)?.[1];
    if (id) requestAnimationFrame(() => pickPost(decodeURIComponent(id)));
  });
  const loaded = all !== null;
  useEffect(() => {
    if (!loaded) return;
    showLinkedPost();
    window.addEventListener("hashchange", showLinkedPost);
    return () => window.removeEventListener("hashchange", showLinkedPost);
  }, [loaded]);

  // Papers by id (for quote cards), and how many ideas build on each one.
  const papersById = useMemo(() => new Map((all ?? []).flatMap((it) => (it.kind === "article" ? [[it.id, it.publication] as const] : []))), [all]);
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
        setLoadedAt(Date.now());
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
  const source = searching ? everything : all;
  const pool =
    source === null
      ? null
      : feedMode === "following"
        ? source.filter((item) => followees.has(authorOf(item)))
        : feedMode === "controversial"
          ? source.filter((item) => rankOf(item) !== null).sort((a, b) => rankOf(b)! - rankOf(a)!)
          : source;
  const inField = pool === null ? null : activeField === "ALL" ? pool : pool.filter((item) => fieldOf(item) === activeField);
  // Searching: only the posts that match, best first (then newest).
  const feed =
    inField === null || !searching
      ? inField
      : inField
          .map((item) => ({ item, score: index.get(item.id) ? searchScore(index.get(item.id)!, terms) : 0 }))
          .filter((m) => m.score > 0)
          .sort((a, b) => b.score - a.score || b.item.date - a.item.date)
          .map((m) => m.item);
  // "in biology · following": what else the results are narrowed to.
  const scope = [activeField !== "ALL" ? `in ${activeField.toLowerCase()}` : "", feedMode !== "all" ? feedMode : ""].filter(Boolean).join(" · ");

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

  // Each post's row of actions and its open thread: the same for the lead story and the mosaic.
  const paperBar = (p: PublicationSummary) => (
    <PostActions
      endorse={endorsements[postKey("paper", p.id)] ?? NO_ENDORSE}
      signedIn={myUserId !== null}
      isMine={myUserId === p.authorId}
      onVote={(v) => castVote("paper", p.id, v)}
      discuss={{ count: commentCounts[postKey("paper", p.id)] ?? 0, open: openThread === postKey("paper", p.id), onToggle: () => toggleThread(postKey("paper", p.id)) }}
      buildOn={{ count: buildCounts[p.id] ?? 0, open: openThread === `build:${p.id}`, onToggle: () => toggleThread(`build:${p.id}`) }}
      cite={p}
      small
    />
  );
  const paperThread = (p: PublicationSummary) =>
    openThread === postKey("paper", p.id) ? (
      <Discussion kind="paper" targetId={p.id} me={myUserId} postAuthorId={p.authorId} onCount={(n) => setCommentCounts((c) => ({ ...c, [postKey("paper", p.id)]: n }))} />
    ) : openThread === `build:${p.id}` ? (
      <BuildOnBox
        paper={p}
        signedIn={myUserId !== null}
        onPosted={(idea) => {
          setAll((items) => [{ kind: "idea" as const, id: idea.id, date: idea.createdAt, idea }, ...(items ?? [])]); // new idea at the top
          setOpenThread(null);
        }}
      />
    ) : null;
  const ideaActions = (idea: Idea) => (
    <div className="flex flex-wrap items-center gap-1" style={{ "--tone": fieldColor(idea.field) } as CSSProperties}>
      <PostActions
        endorse={endorsements[postKey("idea", idea.id)] ?? NO_ENDORSE}
        signedIn={myUserId !== null}
        isMine={myUserId === idea.authorId}
        onVote={(v) => castVote("idea", idea.id, v)}
        discuss={{ count: commentCounts[postKey("idea", idea.id)] ?? 0, open: openThread === postKey("idea", idea.id), onToggle: () => toggleThread(postKey("idea", idea.id)) }}
        small
      />
      {myUserId === idea.authorId ? (
        <div className="flex gap-1">
          {confirmingDeleteId === idea.id ? (
            <>
              <IconButton small label="Delete permanently" danger onClick={() => removeIdea(idea.id)}>
                <Icon.trash />
              </IconButton>
              <IconButton small label="Keep it" onClick={() => setConfirmingDeleteId(null)}>
                <Icon.close />
              </IconButton>
            </>
          ) : (
            <IconButton small label="Delete" onClick={() => setConfirmingDeleteId(idea.id)}>
              <Icon.trash />
            </IconButton>
          )}
        </div>
      ) : (
        <ReportLink small kind="idea" targetId={idea.id} />
      )}
    </div>
  );
  const ideaThread = (idea: Idea) =>
    openThread === postKey("idea", idea.id) ? (
      <Discussion kind="idea" targetId={idea.id} me={myUserId} postAuthorId={idea.authorId} onCount={(n) => setCommentCounts((c) => ({ ...c, [postKey("idea", idea.id)]: n }))} />
    ) : null;
  // A question's answers are its discussion: the count, and the same toggle.
  const ideaAnswers = (idea: Idea) => ({
    count: commentCounts[postKey("idea", idea.id)] ?? 0,
    open: openThread === postKey("idea", idea.id),
    onToggle: () => toggleThread(postKey("idea", idea.id)),
  });

  // The lead story: the best-received post of the last week (an endorsement counts 3, a comment 2),
  // or of the month when the week was quiet. Not in "controversial", which has its own order.
  const keyOf = (item: FeedItem) => postKey(item.kind === "article" ? "paper" : "idea", item.id);
  const scoreOf = (item: FeedItem) => (endorsements[keyOf(item)]?.count ?? 0) * 3 + (commentCounts[keyOf(item)] ?? 0) * 2;
  let lead: { item: FeedItem; badge: string } | null = null;
  if (feed && loadedAt !== null && feedMode !== "controversial" && !searching) {
    for (const [days, label] of [[7, "week"], [30, "month"]] as const) {
      const recent = feed.filter((item) => loadedAt - item.date <= days * DAY && scoreOf(item) > 0);
      if (recent.length === 0) continue;
      const best = recent.reduce((a, b) => (scoreOf(b) > scoreOf(a) ? b : a)); // a tie goes to the newer one
      const n = endorsements[keyOf(best)]?.count ?? 0;
      lead = { item: best, badge: `best of the ${label}${n > 0 ? ` · ${n} endorsement${n === 1 ? "" : "s"}` : ""}` };
      break;
    }
  }
  const leadPost: LeadPost | null = lead ? (lead.item.kind === "article" ? { kind: "paper", publication: lead.item.publication } : { kind: "idea", idea: lead.item.idea }) : null;
  const mosaic = feed?.filter((item) => item !== lead?.item) ?? null;
  // The tiles: every post, and after each paper one piece from inside it (the lead's piece opens the mosaic).
  // Not in "controversial", which ranks posts.
  const tiles: Tile[] = [];
  const addPiece = (item: FeedItem) => {
    if (feedMode === "controversial" || item.kind !== "article") return;
    const fragment = pieceOf(item.publication);
    if (fragment) tiles.push({ kind: "fragment", id: `${item.id}:piece`, date: item.date, publication: item.publication, fragment });
  };
  if (mosaic) {
    if (lead) addPiece(lead.item);
    for (const item of mosaic) {
      tiles.push(item);
      addPiece(item);
    }
  }

  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader active="discover" />

      <div className="mx-auto max-w-[1180px] px-6 pt-8 lg:pt-10">
        <h1 className="text-5xl font-normal leading-none text-accent transition-colors duration-300 md:text-6xl lg:text-7xl" style={activeField === "ALL" ? undefined : { color: fieldColor(activeField) }}>discover</h1>
        <p className="mt-4 max-w-2xl text-lg leading-7 text-paper">
          every paper and idea, written on its field&apos;s line as time goes on. the pen reads them back one by one: point at a post, on the map or in the feed, to send it there; click one on the map to find it below.
        </p>
      </div>

      <div className="mx-auto flex max-w-[1180px] gap-12 px-6">
      <section className="min-w-0 flex-1 pb-24">
        {all !== null && all.length > 0 && (
          <div className="pt-6">
            <button
              onClick={() => setShowMap(!showMap)}
              aria-expanded={showMap}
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
                  <LocusMachine items={cloudItems} activeField={activeField} onPickField={setActiveField} focus={feedFocus} onPickPost={pickPost} />
                ) : (
                  <Nebula items={cloudItems} activeField={activeField} onPickField={setActiveField} focus={feedFocus} onPickPost={pickPost} />
                )}
              </div>
            )}
          </div>
        )}

        {/* Search, then the filters (one row that scrolls sideways); the bar sticks to the top while you scroll */}
        <div className="sticky top-0 z-20 mt-6 border-y border-rule bg-ink/95 backdrop-blur">
          <div className="flex flex-col sm:flex-row sm:items-center">
            <div className="flex items-center border-b border-rule py-3 sm:w-60 sm:shrink-0 sm:self-stretch sm:border-b-0 sm:border-r sm:py-0 sm:pr-5">
              <SearchBox value={query} onChange={search} />
            </div>
            <div className="flex min-w-0 flex-1 items-center gap-5 overflow-x-auto py-4 [scrollbar-width:none] sm:pl-5 [&::-webkit-scrollbar]:hidden">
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
        </div>

        {/* What a search found: how many, and anyone whose name matches */}
        {searching && feed !== null && feed.length > 0 && (
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[12.5px]">
            <span className="text-faint">
              % {feed.length} {feed.length === 1 ? "result" : "results"} for “{deferredQuery.trim()}”{scope && ` ${scope}`}
            </span>
            {people.map(([id, name]) => (
              <Link key={id} href={`/u/${id}`} className="inline-flex items-center gap-1.5 text-soft transition-colors hover:text-paper">
                <Avatar url={avatars[id]} name={name} size={18} />
                <span className="font-serif text-[15px]">{name}</span>
              </Link>
            ))}
          </div>
        )}

        {feed === null && (
          <div className="mt-6">
            <p className="sr-only">loading…</p>
            <FeedSkeleton />
          </div>
        )}

        {searching && feed !== null && feed.length === 0 && (
          <div className="py-16">
            <p className="text-base leading-7 text-paper">
              Nothing matches “{deferredQuery.trim()}”{scope && ` ${scope}`}.
            </p>
            <p className="mt-2 font-mono text-[12.5px] text-faint">% every word has to appear in a title, an abstract, its contents, an idea, or a name</p>
            <div className="mt-4 flex flex-wrap gap-5 font-mono text-[13px]">
              {scope && (
                <button
                  type="button"
                  onClick={() => {
                    setFeedMode("all");
                    setActiveField("ALL");
                  }}
                  className="text-accent underline-offset-4 hover:underline"
                >
                  search everything →
                </button>
              )}
              <button type="button" onClick={() => search("")} className="text-accent underline-offset-4 hover:underline">
                clear the search
              </button>
            </div>
          </div>
        )}

        {!searching && feed !== null && feed.length === 0 && (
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

        {/* Pointing at a post lights it on the map. */}
        <div onPointerOver={pointAt} onPointerLeave={(e) => e.pointerType === "mouse" && focusOn(null)}>
          {lead && leadPost && (
            <div className="mt-6">
              <LeadStory
                post={leadPost}
                badge={lead.badge}
                date={shortDate(lead.item.date)}
                avatarUrl={avatars[lead.item.kind === "article" ? lead.item.publication.authorId : lead.item.idea.authorId]}
                bar={lead.item.kind === "article" ? paperBar(lead.item.publication) : ideaActions(lead.item.idea)}
                report={lead.item.kind === "article" && myUserId !== lead.item.publication.authorId ? <ReportLink small kind="publication" targetId={lead.item.id} /> : null}
                thread={lead.item.kind === "article" ? paperThread(lead.item.publication) : ideaThread(lead.item.idea)}
              />
            </div>
          )}

          {tiles.length > 0 && (
            <div className={lead ? "mt-3" : "mt-6"}>
              <FeedGrid>
                {tiles.map((item) =>
                  item.kind === "fragment" ? (
                    <FragmentCard key={item.id} publication={item.publication} fragment={item.fragment} date={shortDate(item.date)} />
                  ) : item.kind === "article" ? (
                    <PaperCard
                      key={item.id}
                      publication={item.publication}
                      avatarUrl={avatars[item.publication.authorId]}
                      date={shortDate(item.date)}
                      bar={paperBar(item.publication)}
                      report={myUserId !== item.publication.authorId ? <ReportLink small kind="publication" targetId={item.id} /> : null}
                      thread={paperThread(item.publication)}
                    />
                  ) : (
                    <IdeaPost
                      key={item.id}
                      idea={item.idea}
                      avatarUrl={avatars[item.idea.authorId]}
                      date={shortDate(item.date)}
                      quote={item.idea.buildsOn && papersById.get(item.idea.buildsOn) ? <PaperQuote publication={papersById.get(item.idea.buildsOn)!} /> : null}
                      answers={ideaAnswers(item.idea)}
                      thread={ideaThread(item.idea)}
                      actions={ideaActions(item.idea)}
                    />
                  ),
                )}
              </FeedGrid>
            </div>
          )}
        </div>
      </section>
      </div>

      <SiteFooter />
    </main>
  );
}
