"use client";

import { useCallback, useDeferredValue, useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import PostMenu from "@/components/PostMenu";
import Avatar from "@/components/Avatar";
import SearchBox from "@/components/SearchBox";
import BuildOnBox from "@/components/BuildOnBox";
import Feed, { type FeedHandle, type FeedPost } from "@/components/Feed";
import { markSeen } from "@/lib/locus/seen";
import { listPublications, searchPublications, PUBLICATIONS_PAGE, type PublicationSummary } from "@/lib/publications";
import { listIdeas, deleteIdea, searchIdeas, IDEAS_PAGE, type Idea } from "@/lib/ideas";
import { fold, searchable, searchScore, searchTerms, serverTerm } from "@/lib/search";
import { createClient } from "@/lib/supabase/client";
import { FIELDS, fieldColor } from "@/lib/fields";
import { avatarsFor } from "@/lib/profile/avatar";
import PostActions from "@/components/PostActions";
import Discussion from "@/components/Discussion";
import { commentCountsFor } from "@/lib/social/comments";
import { myFollowees } from "@/lib/social/follow";
import { mySaves, setSaved } from "@/lib/social/saves";
import { listProblems, type ProblemStatus } from "@/lib/social/problems";
import { controversy, endorsementsFor, postKey, setVote, type EndorseState, type PostKind, type Vote } from "@/lib/social/endorse";
import { FEATURES } from "@/lib/features";
import Rose from "@/components/Rose";
import { useSettings } from "@/lib/settings/useSettings";
import { useHidden } from "@/lib/settings/useMuted";
import { hiddenAuthors } from "@/lib/settings/hidden";
import { useImpressions } from "@/lib/track/useImpressions";

// One feed, two kinds of item.
type FeedItem =
  | { kind: "article"; id: string; date: number; publication: PublicationSummary }
  | { kind: "idea"; id: string; date: number; idea: Idea };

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

type FeedMode = "all" | "top" | "following" | "controversial";
const NO_ENDORSE: EndorseState = { count: 0, mine: false, up: 0, down: 0, vote: 0 };
// The feed's filters: mono words in a line, the chosen one in gold (like the design's "newest · best this week").
const MODE_NAME: Record<FeedMode, string> = { all: "newest", top: "top", following: "following", controversial: "controversial" };
const DAY = 24 * 60 * 60 * 1000;

// A search lives in the address (?q=…), so it can be shared and Back comes back to it.
function onAddressChange(change: () => void) {
  window.addEventListener("popstate", change);
  return () => window.removeEventListener("popstate", change);
}
const queryInAddress = () => new URLSearchParams(window.location.search).get("q") ?? "";

export default function Home() {
  // The field picked; null: yours (\settings → \feed) when you've chosen some, else all of them.
  const [pickedField, setActiveField] = useState<string | null>(null);
  const { settings } = useSettings();
  const yourFields = settings.feedFields;
  const activeField = pickedField ?? (yourFields.length ? "YOURS" : "ALL");
  // Left out: people who asked not to be on Discover, and whoever and whatever you muted or blocked.
  const hidden = useHidden();
  const [offDiscover, setOffDiscover] = useState<Set<string>>(new Set());
  useEffect(() => {
    hiddenAuthors().then(setOffDiscover).catch(() => {});
  }, []);
  const [all, setAll] = useState<FeedItem[] | null>(null); // everything, newest first; null = loading
  const [failed, setFailed] = useState(false);
  const [myUserId, setMyUserId] = useState<string | null>(null); // to show Delete on your own ideas
  const [avatars, setAvatars] = useState<Record<string, string>>({}); // author id → photo link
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
  const [feedMode, setFeedMode] = useState<FeedMode>("all");
  const [older, setOlder] = useState({ papers: false, ideas: false }); // whether the server may have posts older than the ones loaded
  const [loadingOlder, setLoadingOlder] = useState(false);
  const feedRef = useRef<FeedHandle>(null);
  const [followees, setFollowees] = useState<Set<string>>(new Set());
  const [problems, setProblems] = useState<Record<string, { no: number; status: ProblemStatus }>>({}); // ideas posed as open problems, by idea id
  useEffect(() => {
    if (!FEATURES.problems) return; // (switched off: ideas carry no problem stamp)
    listProblems()
      .then((list) => setProblems(Object.fromEntries((list ?? []).map((p) => [p.ideaId, { no: p.no, status: p.status }]))))
      .catch(() => {});
  }, []);
  const [saves, setSaves] = useState<Set<string>>(new Set()); // the posts you've saved, as "paper:<id>"
  useEffect(() => {
    if (myUserId) myFollowees(myUserId).then(setFollowees).catch(() => {});
    if (myUserId) mySaves(myUserId).then(setSaves).catch(() => {});
  }, [myUserId]);
  // Read later, or not: the bookmark changes at once; if saving fails, it changes back.
  async function toggleSave(kind: PostKind, id: string) {
    const key = postKey(kind, id);
    const on = !saves.has(key);
    const flip = (to: boolean) =>
      setSaves((before) => {
        const next = new Set(before);
        if (to) next.add(key);
        else next.delete(key);
        return next;
      });
    flip(on);
    try {
      await setSaved(kind, id, on);
    } catch (e) {
      flip(!on);
      console.warn(e instanceof Error ? e.message : e);
    }
  }
  // Every upvote count on the feed (and which are yours), in one query. Runs again once we know who you are.
  useEffect(() => {
    if (!everything) return;
    const posts = everything.map((item) => ({ kind: item.kind === "article" ? ("paper" as const) : ("idea" as const), id: item.id }));
    endorsementsFor(posts, myUserId).then(setEndorsements).catch(() => {});
    commentCountsFor(posts).then(setCommentCounts).catch(() => {});
  }, [everything, myUserId]);

  // Discover loads the newest posts (one page of each). When there may be older ones, a search asks the server too.
  const capped = older.papers || older.ideas;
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
  const toggleThread = (key: string) => {
    if (key.startsWith("idea:")) markSeen(key); // (an idea whose discussion you've opened is one you've explored, on \locus)
    setOpenThread((k) => (k === key ? null : key));
  };


  // A post linked to (/#post-<id>): find it in the feed (showing everything first if the filters hide it),
  // bring it to the middle of the screen and light it up. False when the feed doesn't have it.
  function pickPost(id: string) {
    let el = document.getElementById(`post-${id}`);
    if (!el) {
      feedRef.current?.showAll(); // it may be further down than the feed has drawn yet
      el = document.getElementById(`post-${id}`);
    }
    if (!el && (feedMode !== "all" || activeField !== "ALL")) {
      flushSync(() => {
        setFeedMode("all");
        setActiveField("ALL");
      });
      feedRef.current?.showAll();
      el = document.getElementById(`post-${id}`);
    }
    if (!el) return false;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "center" }); // center: the sticky filters would cover a tile scrolled to the top
    if (!still) {
      const c = getComputedStyle(el).getPropertyValue("--field").trim() || "currentColor";
      el.animate(
        [
          { boxShadow: `0 0 0 2px ${c}` },
          { boxShadow: "0 0 0 2px transparent" },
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
      .then(({ data }) => {
        setMyUserId(data.session?.user.id ?? null);
      });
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
        setOlder({ papers: publications.length >= PUBLICATIONS_PAGE, ideas: ideas.length >= IDEAS_PAGE }); // a full page: there may be more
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

  // The next page of each kind, going back in time from the oldest one loaded.
  async function loadOlder() {
    if (!all || loadingOlder) return;
    setLoadingOlder(true);
    const oldest = (kind: FeedItem["kind"]) => Math.min(...all.filter((item) => item.kind === kind).map((item) => item.date));
    try {
      const [publications, ideas] = await Promise.all([older.papers ? listPublications(undefined, oldest("article")) : [], older.ideas ? listIdeas(undefined, oldest("idea")) : []]);
      const more: FeedItem[] = [
        ...publications.map((p) => ({ kind: "article" as const, id: p.id, date: p.publishedAt, publication: p })),
        ...ideas.map((i) => ({ kind: "idea" as const, id: i.id, date: i.createdAt, idea: i })),
      ];
      setAll((items) => {
        const have = new Set((items ?? []).map((item) => item.id));
        return [...(items ?? []), ...more.filter((item) => !have.has(item.id))].sort((a, b) => b.date - a.date);
      });
      setOlder({ papers: publications.length >= PUBLICATIONS_PAGE, ideas: ideas.length >= IDEAS_PAGE });
    } catch {
      // nothing changes: the button is still there to try again
    } finally {
      setLoadingOlder(false);
    }
  }

  const authorOf = (item: FeedItem) => (item.kind === "article" ? item.publication.authorId : item.idea.authorId);
  // How well a post was received: an upvote counts 3, a comment 2.
  const keyOf = (item: FeedItem) => postKey(item.kind === "article" ? "paper" : "idea", item.id);
  const scoreOf = (item: FeedItem) => (endorsements[keyOf(item)]?.count ?? 0) * 3 + (commentCounts[keyOf(item)] ?? 0) * 2;
  // Controversial rank C = n^b (lib/social/endorse.ts); null = doesn't qualify.
  const rankOf = (item: FeedItem) => controversy(endorsements[postKey(item.kind === "article" ? "paper" : "idea", item.id)] ?? NO_ENDORSE);
  const shownAtAll = (item: FeedItem) => {
    const author = authorOf(item);
    if (offDiscover.has(author) || hidden.person(author)) return false;
    if (!hidden.any) return true;
    const text = item.kind === "article" ? `${item.publication.title}\n${item.publication.abstract}\n${item.publication.excerpt}` : item.idea.body;
    return !hidden.words(text);
  };
  const unfiltered = searching ? everything : all;
  const source = unfiltered === null ? null : unfiltered.filter(shownAtAll);
  const pool =
    source === null
      ? null
      : feedMode === "following"
        ? source.filter((item) => followees.has(authorOf(item)))
        : feedMode === "controversial"
          ? source.filter((item) => rankOf(item) !== null).sort((a, b) => rankOf(b)! - rankOf(a)!)
          : feedMode === "top"
            ? [...source].sort((a, b) => scoreOf(b) - scoreOf(a) || b.date - a.date) // best received first, then newest
            : source;
  const inField =
    pool === null
      ? null
      : activeField === "ALL"
        ? pool
        : activeField === "YOURS"
          ? pool.filter((item) => yourFields.includes(fieldOf(item)))
          : pool.filter((item) => fieldOf(item) === activeField);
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
  const scope = [activeField === "YOURS" ? "in your fields" : activeField !== "ALL" ? `in ${activeField.toLowerCase()}` : "", feedMode !== "all" ? feedMode : ""].filter(Boolean).join(", ");


  async function removeIdea(id: string) {
    await deleteIdea(id);
    setAll((items) => items?.filter((item) => item.id !== id) ?? null);
  }

  // Each post's row of actions and its open thread: the same for the lead story and the mosaic.
  const paperBar = (p: PublicationSummary) => (
    <PostActions
      bare
      endorse={endorsements[postKey("paper", p.id)] ?? NO_ENDORSE}
      signedIn={myUserId !== null}
      isMine={myUserId === p.authorId}
      onVote={(v) => castVote("paper", p.id, v)}
      discuss={{ count: commentCounts[postKey("paper", p.id)] ?? 0, open: openThread === postKey("paper", p.id), onToggle: () => toggleThread(postKey("paper", p.id)) }}
      buildOn={{ count: buildCounts[p.id] ?? 0, open: openThread === `build:${p.id}`, onToggle: () => toggleThread(`build:${p.id}`) }}
      cite={p}
      save={{ on: saves.has(postKey("paper", p.id)), onToggle: () => toggleSave("paper", p.id) }}
      field={p.field}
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
    <PostActions
      bare
      endorse={endorsements[postKey("idea", idea.id)] ?? NO_ENDORSE}
      signedIn={myUserId !== null}
      isMine={myUserId === idea.authorId}
      onVote={(v) => castVote("idea", idea.id, v)}
      discuss={{ count: commentCounts[postKey("idea", idea.id)] ?? 0, open: openThread === postKey("idea", idea.id), onToggle: () => toggleThread(postKey("idea", idea.id)) }}
      save={{ on: saves.has(postKey("idea", idea.id)), onToggle: () => toggleSave("idea", idea.id) }}
      field={idea.field}
    />
  );
  // The ⋯ at an idea's top right: delete it (yours), or report it (anyone else's).
  const ideaMenu = (idea: Idea) =>
    myUserId === idea.authorId ? <PostMenu signedIn onDelete={() => removeIdea(idea.id)} /> : <PostMenu signedIn={myUserId !== null} report={{ kind: "idea", targetId: idea.id }} />;

  const ideaThread = (idea: Idea) =>
    openThread === postKey("idea", idea.id) ? (
      <Discussion kind="idea" targetId={idea.id} me={myUserId} postAuthorId={idea.authorId} onCount={(n) => setCommentCounts((c) => ({ ...c, [postKey("idea", idea.id)]: n }))} />
    ) : null;
  // The lead story: the best-received post of the last week, or of the month when the week was quiet.
  // Not in "top" or "controversial", which have their own order.
  let lead: { item: FeedItem; badge: string } | null = null;
  if (feed && loadedAt !== null && feedMode !== "controversial" && feedMode !== "top" && !searching) {
    for (const [days, label] of [[7, "week"], [30, "month"]] as const) {
      const recent = feed.filter((item) => loadedAt - item.date <= days * DAY && scoreOf(item) > 0);
      if (recent.length === 0) continue;
      const best = recent.reduce((a, b) => (scoreOf(b) > scoreOf(a) ? b : a)); // a tie goes to the newer one
      const n = endorsements[keyOf(best)]?.up ?? 0; // upvotes alone: the score only picks the lead
      lead = { item: best, badge: `best of the ${label}${n > 0 ? `, ${n} upvote${n === 1 ? "" : "s"}` : ""}` };
      break;
    }
  }
  // Papers on screen for a second count as "shown" on their author's dashboard (not your own).
  const notMine = useCallback((author: string) => author === myUserId, [myUserId]);
  const feedSection = useImpressions(searching ? "search" : "discover", notMine);
  // ---------- the pieces of the page ----------

  // The feed's head: "new papers", how to order it and search; then the fields, on a line that wraps.
  const modes = (myUserId ? ["all", "top", "following", "controversial"] : ["all", "top", "controversial"]) as FeedMode[];
  const bar = (
    <div className="pt-12">
      <header className="locus-bell-clear flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <h2 className="text-[clamp(2.5rem,1.75rem+4vw,4rem)] font-semibold leading-[1.05] text-paper">{searching ? "search" : feedMode === "all" ? "new papers" : MODE_NAME[feedMode]}</h2>
        </div>
        <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:items-end">
          <div role="group" aria-label="Order the feed" className="locus-tabs">
            {modes.map((m) => (
              <button key={m} type="button" aria-pressed={feedMode === m} onClick={() => setFeedMode(m)} className="locus-control">
                {m === "following" ? `following (${followees.size})` : MODE_NAME[m]}
              </button>
            ))}
          </div>
          <SearchBox value={query} onChange={search} />
        </div>
      </header>
      <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-rule pb-4">
        <span id="field-filter" className="font-mono text-[13px] text-muted">
          {"\\field"}
        </span>
        <div role="group" aria-labelledby="field-filter" className="locus-tabs">
          {[...(yourFields.length ? ["YOURS"] : []), "ALL", ...FIELDS].map((field) => (
            <button key={field} type="button" aria-pressed={activeField === field} onClick={() => setActiveField(field)} className="locus-control" title={field === "YOURS" ? "the fields you picked in \\settings" : undefined}>
              {field !== "ALL" && field !== "YOURS" && <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ background: fieldColor(field) }} />}
              {field === "ALL" ? "all" : field === "YOURS" ? "yours" : field.toLowerCase()}
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  // What a search found, the loading shape, and the empty states.
  const notices = (
    <>
      {searching && feed !== null && feed.length > 0 && (
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[12.5px]">
          <span className="text-muted">
            % {feed.length} {feed.length === 1 ? "result" : "results"} for “{deferredQuery.trim()}”{scope && ` ${scope}`}
          </span>
          {people.map(([id, name]) => (
            <Link key={id} href={`/u/${id}`} className="inline-flex items-center gap-1.5 text-soft transition-colors hover:text-paper">
              <Avatar url={avatars[id]} name={name} size={18} seed={id} />
              <span className="text-[15px]">{name}</span>
            </Link>
          ))}
        </div>
      )}

      {feed === null && <Rose size="page" className="mt-6" />}

      {searching && feed !== null && feed.length === 0 && (
        <div className="py-16">
          <p className="text-base leading-7 text-paper">
            nothing matches “{deferredQuery.trim()}”{scope && ` ${scope}`}.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {scope && (
              <button
                type="button"
                onClick={() => {
                  setFeedMode("all");
                  setActiveField("ALL");
                }}
                className="locus-control"
              >
                search everything
              </button>
            )}
            <button type="button" onClick={() => search("")} className="locus-control">
              clear the search
            </button>
          </div>
        </div>
      )}

      {!searching && feed !== null && feed.length === 0 && (
        <div className="py-16">
          <p className="text-base leading-7 text-paper">
            {failed
              ? "discover couldn't load. try again."
              : feedMode === "following"
                ? "nothing from people you follow yet."
                : feedMode === "controversial"
                  ? "nothing controversial yet."
                  : activeField === "ALL"
                    ? "nothing shared yet."
                    : activeField === "YOURS"
                      ? "nothing in your fields yet."
                      : `nothing shared in ${activeField.toLowerCase()} yet.`}
          </p>
          {!failed && (
            <Link href="/publish" className="mt-4 inline-block text-sm font-medium text-accent underline underline-offset-4 hover:opacity-80">
              share the first one
            </Link>
          )}
        </div>
      )}
    </>
  );

  // The posts as plain records, for the feed (components/Feed.tsx).
  const posts: FeedPost[] = (feed ?? []).map((item) => {
    if (item.kind === "article") {
      const p = item.publication;
      const menu = myUserId !== p.authorId ? <PostMenu signedIn={myUserId !== null} report={{ kind: "publication", targetId: item.id }} /> : null;
      return { kind: "paper", id: item.id, when: item.date, date: shortDate(item.date), field: p.field, author: p.authorName, authorId: p.authorId, p, bar: paperBar(p), menu, thread: paperThread(p) };
    }
    const idea = item.idea;
    return { kind: "idea", id: item.id, when: item.date, date: shortDate(item.date), field: idea.field, author: idea.authorName, authorId: idea.authorId, idea, parent: (idea.buildsOn && papersById.get(idea.buildsOn)) || null, problem: problems[idea.id] ?? null, bar: ideaActions(idea), menu: ideaMenu(idea), thread: ideaThread(idea) };
  });

  return (
    <main className="flex-1 bg-ink text-paper">
      <SiteHeader active="discover" />

      <section ref={feedSection} id="feed" className="locus-feed mx-auto max-w-[1180px] overflow-x-clip px-6 pb-24">
        {bar}
        {notices}
        {posts.length > 0 && (
          <Feed
            ref={feedRef}
            key={`${feedMode}|${activeField}|${searching ? deferredQuery.trim() : ""}`} // new filters: back to the first few
            posts={posts}
            leadId={lead?.item.id ?? null}
            badge={lead?.badge ?? null}
            byDay={!searching && (feedMode === "all" || feedMode === "following")}
            footer={
              searching ? null : older.papers || older.ideas ? (
                <div className="flex flex-col items-center gap-2 pt-4">
                  <button type="button" onClick={loadOlder} disabled={loadingOlder} className="border border-rule-strong px-4 py-2 font-mono text-[13px] lowercase text-soft transition-colors hover:border-accent hover:text-accent disabled:opacity-50">
                    {loadingOlder ? <><Rose label={null} /> loading</> : "load older posts"}
                  </button>
                  <p className="font-mono text-[11.5px] text-muted">% {posts.length} so far</p>
                </div>
              ) : posts.length > 10 ? (
                <p className="pt-4 text-center font-mono text-[11.5px] text-muted">% that&apos;s everything: {posts.length} {posts.length === 1 ? "post" : "posts"}.</p>
              ) : null
            }
          />
        )}
      </section>

    </main>
  );
}
