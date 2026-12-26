"use client";

import { Suspense, memo, useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import Statement from "@/components/Statement";
import ContentsIndex from "@/components/ContentsIndex";
import DotFrame from "@/components/dots/DotFrame";
import FilterRow from "@/components/FilterRow";
import DotTimeline from "@/components/dots/DotTimeline";
import type { FieldPoint } from "@/components/dots/Field";
import type { Glyph } from "@/lib/dots/glyph";
import type { Room } from "@/lib/dots/fieldModel";
import SiteHeader from "@/components/SiteHeader";
import PostMenu from "@/components/PostMenu";
import { say } from "@/lib/say";
import Writers from "@/components/Writers";
import BuildOnBox from "@/components/BuildOnBox";
import EditBox from "@/components/EditBox";
import Sparked, { type LastSpark } from "@/components/Sparked";
import { ideaOfRef, isQuestion, sparksOf } from "@/lib/ideas/sparks";
import Feed, { type FeedHandle, type FeedPost } from "@/components/Feed";
import { listCitations, listPublications, listPublicationsBySlugs, PUBLICATIONS_PAGE, type PublicationSummary } from "@/lib/publications";
import { getIdeasByIds, listIdeas, deleteIdea, editIdea, ideasCanBeEdited, IDEAS_PAGE, IDEA_MAX_LENGTH, IDEA_ON_IDEA_MAX, type Idea } from "@/lib/ideas";
import { createClient } from "@/lib/supabase/client";
import { FIELDS, fieldColor, fieldMark } from "@/lib/fields";
import PostActions from "@/components/PostActions";
import Discussion from "@/components/Discussion";
import { commentCountsFor } from "@/lib/social/comments";
import { myFollowees } from "@/lib/social/follow";
import { listProblems, type ProblemStatus } from "@/lib/social/problems";
import { endorsementsFor, postKey, setVote, type EndorseState, type PostKind, type Vote } from "@/lib/social/endorse";
import { FEATURES } from "@/lib/features";
import Rose from "@/components/Rose";
import CalmDiscover from "@/components/calm/CalmDiscover";
import QuietActions from "@/components/calm/QuietActions";
import { useCalm } from "@/lib/useCalm";
import { useSettings } from "@/lib/settings/useSettings";
import { useHidden } from "@/lib/settings/useMuted";
import { hiddenAuthors } from "@/lib/settings/hidden";
import { useImpressions } from "@/lib/track/useImpressions";
import { sameDay, tickHere } from "@/lib/date";
import { whatWentWrong } from "@/lib/wrong";

const anyOf = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];

// One feed, two kinds of item.
type FeedItem =
  | { kind: "article"; id: string; date: number; publication: PublicationSummary }
  | { kind: "idea"; id: string; date: number; idea: Idea; linked?: true }; // linked: older than what's loaded, fetched because a link led to it

function fieldOf(item: FeedItem) {
  return item.kind === "article" ? item.publication.field : item.idea.field;
}

type FeedMode = "all" | "top" | "following";
const NO_ENDORSE: EndorseState = { count: 0, mine: false, up: 0, down: 0, vote: 0 };
const MODE_NAME: Record<FeedMode, string> = { all: "newest", top: "top", following: "following" };
const DAY = 24 * 60 * 60 * 1000;

// The headline over the cloud says what the feed is showing, in three short lines: "new / papers / today",
// "top / in / physics". (The plain feed's third line waits for the feed: it depends on how new the newest thing is.)
function headline(mode: FeedMode, field: string, view: { newest: number | null; now: number | null; count: number | null; failed?: boolean }): [string, string, string] {
  const { newest, now, count, failed } = view;
  if (failed) return ["couldn't", "load", "the feed"];
  const where = field === "ALL" ? null : field === "YOURS" ? "your fields" : field.toLowerCase();
  if (where && count === 0) return ["nothing", "in", where];
  if (count === 0 && mode === "following") return ["nothing", "followed", "yet"];
  if (mode === "top") return where ? ["top", "in", where] : ["top", "papers", "all time"];
  if (mode === "following") return where ? ["followed", "in", where] : ["from", "people", "you follow"];
  if (where) return ["new", "in", where];
  if (now === null) return ["new", "papers", "\u00a0"];
  return ["new", "papers", newest === null ? "lately" : new Date(newest).toDateString() === new Date(now).toDateString() ? "today" : now - newest < 7 * DAY ? "this week" : "lately"];
}

// The cloud over the feed (components/dots/Field.tsx): every post in the feed one bright dot, in its field's color.
// It's loaded after the page, and drawn again only when what it shows changes (`sig`), not each time the page does.
const Field = dynamic(() => import("@/components/dots/Field"), { ssr: false });
const ROOM: Room = [0.47, 0.12, 0.955, 0.8]; // the headline has the bottom left: the clusters of "top" keep right of it
const ROOM_NARROW: Room = [0.04, 0.14, 0.96, 0.5]; // …and above it, on a phone
const FRONT: [number, number, number, number] = [0, 0.24, 0.6, 1]; // the calmer page that opens on a paper: it has the bottom left
const BAND = { keepOut: [0.22, 0.52, 0.78, 1] as [number, number, number, number], room: [0.03, 0.12, 0.97, 0.9] as Room }; // the calmer page's low band: the headline is in the middle
type CloudPoint = FieldPoint & { href: string };
type CloudProps = { band?: boolean; front?: boolean; sig: string; things: CloudPoint[]; lit: string[] | null; arrange: "time" | "ranked"; focus: string | null; hot: string | null; onHot: (id: string | null) => void };
const Cloud = memo(
  function Cloud(props: CloudProps) {
    const { band, front, sig, arrange, focus, hot, onHot } = props;
    const router = useRouter();
    // (the page makes its lists anew at every render, so at every row pointed at: the same ones are kept while they say the same)
    const [kept, setKept] = useState(props);
    if (kept.sig !== sig) setKept(props);
    const { things, lit } = kept;
    const shown = useMemo(() => (lit ? new Set(lit) : null), [lit]);
    const papers = things.filter((t) => !t.small).length;
    return (
      <Field
        points={things}
        arrange={arrange}
        lit={shown}
        focus={focus}
        hot={hot}
        onHot={onHot}
        onOpen={(id) => {
          const href = things.find((t) => t.id === id)?.href;
          if (!href) return;
          if (href.startsWith("#")) window.location.hash = href; // an idea: its row, further down this page
          else router.push(href);
        }}
        keepOut={band ? BAND.keepOut : front ? FRONT : [0, 0.3, 0.54, 1]}
        room={band ? BAND.room : ROOM}
        roomNarrow={band ? BAND.room : ROOM_NARROW}
        label={`A cloud of the ${papers} ${papers === 1 ? "paper" : "papers"} and ${things.length - papers} ideas in the feed below, each one a dot in its field's color. Everything in it is also in the list.`}
        className="h-full"
      />
    );
  },
  (a, b) => a.sig === b.sig && a.arrange === b.arrange && a.focus === b.focus && a.hot === b.hot,
);

// The order and the field live in the address (?sort=top&field=physics): a view can be linked to, and a reload keeps it.
const addressReaders = new Set<() => void>(); // told too when the router changes the address (AddressWatch): that fires no event
function onAddressChange(change: () => void) {
  addressReaders.add(change);
  window.addEventListener("popstate", change);
  return () => {
    addressReaders.delete(change);
    window.removeEventListener("popstate", change);
  };
}
const SKIP_FEED = [{ href: "#feed", label: "skip to the feed" }];
const SKIPS = [...SKIP_FEED, { href: "#contents", label: "skip past the feed" }];
const sortInAddress = () => new URLSearchParams(window.location.search).get("sort") ?? "";
const fieldInAddress = () => new URLSearchParams(window.location.search).get("field") ?? "";
// Tells when the address's query changes by the router's doing (the wordmark's link home, Back, a link to a view).
function AddressWatch({ onChange }: { onChange: () => void }) {
  const query = useSearchParams().toString();
  useEffect(() => {
    addressReaders.forEach((read) => read());
    onChange();
  }, [query, onChange]);
  return null;
}
function keepInAddress(key: "sort" | "field", value: string | null) {
  const url = new URL(window.location.href);
  if (value) url.searchParams.set(key, value);
  else url.searchParams.delete(key);
  window.history.replaceState(null, "", url);
}

export default function Home() {
  // The field picked; null: yours (\settings → \feed) when you've chosen some, else all of them.
  const [pickedField, setPickedField] = useState<string | null>(null);
  const { settings } = useSettings();
  const yourFields = settings.feedFields;
  const linkedField = useSyncExternalStore(onAddressChange, fieldInAddress, () => "");
  const fieldLinked = linkedField === "all" ? "ALL" : (FIELDS.find((f) => f.toLowerCase().replace(/ /g, "-") === linkedField) ?? null);
  const activeField = pickedField ?? fieldLinked ?? (yourFields.length ? "YOURS" : "ALL");
  function setActiveField(field: string) {
    setPickedField(field);
    keepInAddress("field", field === "YOURS" ? null : field === "ALL" ? (yourFields.length ? "all" : null) : field.toLowerCase().replace(/ /g, "-"));
  }
  // Left out: people who asked not to be on Discover, and whoever and whatever you muted or blocked.
  const hidden = useHidden();
  const [offDiscover, setOffDiscover] = useState<Set<string>>(new Set());
  useEffect(() => {
    hiddenAuthors().then(setOffDiscover).catch(() => {});
  }, []);
  const [all, setAll] = useState<FeedItem[] | null>(null); // everything, newest first; null = loading
  const [failed, setFailed] = useState(false);
  const [myUserId, setMyUserId] = useState<string | null>(null); // to show Delete on your own ideas
  const [sessionRead, setSessionRead] = useState(false); // whether we know yet if anyone is signed in
  // ?demo=<papers>, in development only: the feed filled with made-up papers (lib/dots/demoFeed.ts). Nothing is read
  // from or written to the database while it's on: votes and saves change on screen only, discussions don't open.
  const [demo, setDemo] = useState<{ n: number; glyphs: Record<string, Glyph> } | null>(null);
  const [rowHot, setRowHot] = useState<string | null>(null); // the row pointed at: its dot lights in the cloud
  const [dotHot, setDotHot] = useState<string | null>(null); // the dot pointed at: its row's hairline lights
  const [loadedAt, setLoadedAt] = useState<number | null>(null); // when the feed arrived: "this week" counts back from here

  const [endorsements, setEndorsements] = useState<Record<string, EndorseState>>({});
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});
  const [openThread, setOpenThread] = useState<string | null>(null); // one discussion open at a time
  const [pickedMode, setPickedMode] = useState<FeedMode | null>(null);
  const linkedSort = useSyncExternalStore(onAddressChange, sortInAddress, () => "");
  const feedMode: FeedMode = pickedMode ?? (linkedSort === "top" || linkedSort === "following" ? linkedSort : "all"); // (any other ?sort=, an old link: newest)
  const [meeting, setMeeting] = useState(false); // picking people to follow, in an empty \following
  function setFeedMode(mode: FeedMode) {
    setMeeting(false);
    setPickedMode(mode);
    keepInAddress("sort", mode === "all" ? null : mode);
  }
  // (a pick shows at once; once the address has it, or has moved on, the address is what's believed)
  const addressMoved = useCallback(() => {
    setPickedMode(null);
    setPickedField(null);
  }, []);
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
  useEffect(() => {
    if (myUserId) myFollowees(myUserId).then(setFollowees).catch(() => {});
  }, [myUserId]);
  // Every upvote count on the feed (and which are yours), in one query. Runs again once we know who you are.
  useEffect(() => {
    if (!all || demo) return;
    const posts = all.map((item) => ({ kind: item.kind === "article" ? ("paper" as const) : ("idea" as const), id: item.id }));
    endorsementsFor(posts, myUserId).then(setEndorsements).catch(() => {});
    commentCountsFor(posts).then(setCommentCounts).catch(() => {});
  }, [all, myUserId, demo]);

  // Vote: the arrows change at once; if saving fails, they change back. Same arrow again = take it back.
  async function castVote(kind: PostKind, id: string, want: Vote) {
    const key = postKey(kind, id);
    const before = endorsements[key] ?? NO_ENDORSE;
    const vote: Vote = before.vote === want ? 0 : want;
    const up = before.up - (before.vote === 1 ? 1 : 0) + (vote === 1 ? 1 : 0);
    const down = before.down - (before.vote === -1 ? 1 : 0) + (vote === -1 ? 1 : 0);
    const after: EndorseState = { up, down, count: up - down, vote, mine: vote === 1 };
    setEndorsements((e) => ({ ...e, [key]: after }));
    if (demo) return;
    try {
      await setVote(kind, id, vote);
    } catch (e) {
      say(whatWentWrong(e, "that vote didn't go through", "you can't vote on this"), undefined, true);
      setEndorsements((e) => ({ ...e, [key]: before }));
    }
  }
  const shutBuild = (id: string) => {
    setOpenThread((k) => (k === `build:${id}` ? null : k));
    requestAnimationFrame(() => document.getElementById(`post-${id}`)?.querySelector<HTMLElement>('[data-action="build on"]')?.focus());
  };
  const toggleThread = (key: string) => {
    if (demo) return; // (made-up posts have no discussion to read)
    setOpenThread((k) => (k === key ? null : key));
  };


  // A post linked to (/#post-<id>): find it in the feed (showing everything first if the filters hide it),
  // bring it to the middle of the screen and light it up. False when the feed doesn't have it.
  function pickPost(id: string) {
    let el = document.getElementById(`post-${id}`);
    if (!el) {
      feedRef.current?.showAll(); // it may be further down than the feed has drawn yet
      feedRef.current?.unfold(id); // or tucked under the paper it builds on
      el = document.getElementById(`post-${id}`);
    }
    if (!el && (feedMode !== "all" || activeField !== "ALL")) {
      flushSync(() => {
        setFeedMode("all");
        setActiveField("ALL");
      });
      feedRef.current?.showAll();
      feedRef.current?.unfold(id);
      el = document.getElementById(`post-${id}`);
    }
    if (!el) return false;
    if (!el.contains(document.activeElement)) el.focus({ preventScroll: true }); // (keys and screen readers follow it there)
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "center" }); // center: the sticky filters would cover a tile scrolled to the top
    if (!still) {
      el.animate([{ outline: "1px solid currentColor", outlineOffset: "12px" }, { outline: "1px solid transparent", outlineOffset: "12px" }], { duration: 1800, delay: 250, easing: "ease-out" });
    }
    return true;
  }

  // A link to one post (/#post-<id>, from your notifications): once the feed is in, bring it into view and light it up.
  // (Also when you come back to Discover by such a link: the page stays loaded in the background.)
  const showLinkedPost = useEffectEvent(() => {
    // ("skip past the feed": draw all of it first, or rows drawn as the end comes near push the end away again)
    if (window.location.hash === "#contents") {
      feedRef.current?.showAll();
      const end = document.getElementById("contents");
      end?.scrollIntoView();
      end?.focus({ preventScroll: true });
      return;
    }
    const link = /^#post-([^/]+)(\/comments)?$/.exec(decodeURIComponent(window.location.hash)); // (…/comments: with its discussion open)
    if (!link) return;
    const [, id, talk] = link;
    const show = () => {
      const kind = (all ?? []).find((item) => item.id === id)?.kind === "article" ? "paper" : "idea";
      if (talk) setOpenThread(postKey(kind, id));
      return pickPost(id);
    };
    requestAnimationFrame(async () => {
      if (show() || !/^[0-9a-f-]{36}$/.test(id)) return;
      // an idea from before the posts that are loaded
      const [idea] = await getIdeasByIds([id]).catch(() => []);
      if (!idea) return say("that idea isn't here any more", undefined, true);
      flushSync(() => setAll((items) => (items?.some((item) => item.id === id) ? items : [...(items ?? []), { kind: "idea" as const, id, date: idea.createdAt, idea, linked: true as const }].sort((a, b) => b.date - a.date))));
      show();
    });
  });
  const loaded = all !== null;
  useEffect(() => {
    if (!loaded) return;
    showLinkedPost();
    window.addEventListener("hashchange", showLinkedPost);
    return () => window.removeEventListener("hashchange", showLinkedPost);
  }, [loaded]);

  // Papers by id (for quote cards), and how many ideas build on each one.
  const ideasById = useMemo(() => new Map((all ?? []).flatMap((it) => (it.kind === "idea" ? [[it.id, it.idea] as const] : []))), [all]);
  const papersById = useMemo(() => new Map((all ?? []).flatMap((it) => (it.kind === "article" ? [[it.id, it.publication] as const] : []))), [all]);
  // What leads to what: which paper cites which (a paper may also cite a question it answers), and the papers and
  // ideas at the other end of a link that the feed hasn't loaded. (lib/ideas/sparks.ts)
  const [cites, setCites] = useState<Record<string, string[]>>({});
  const [beyond, setBeyond] = useState<{ papers: PublicationSummary[]; ideas: Idea[] }>({ papers: [], ideas: [] });
  const asked = useRef(new Set<string>());
  useEffect(() => {
    if (!all || demo) return;
    const slugs = new Set([...papersById.values()].map((p) => p.slug));
    const refs = Object.entries(cites).flatMap(([slug, list]) => (slugs.has(slug) ? list : list.some((ref) => slugs.has(ref) || ideasById.has(ideaOfRef(ref) ?? "")) ? [slug] : []));
    const missing = [...new Set(refs)].filter((ref) => !slugs.has(ref) && !ideasById.has(ideaOfRef(ref) ?? "") && !asked.current.has(ref));
    if (missing.length === 0) return;
    missing.forEach((ref) => asked.current.add(ref));
    Promise.all([listPublicationsBySlugs(missing.filter((ref) => !ideaOfRef(ref))).catch(() => []), getIdeasByIds(missing.flatMap((ref) => ideaOfRef(ref) ?? [])).catch(() => [])]).then(([papers, ideas]) => setBeyond((b) => ({ papers: [...b.papers, ...papers], ideas: [...b.ideas, ...ideas] })));
  }, [all, cites, demo, papersById, ideasById]);
  const sparks = useMemo(() => {
    const have = <T extends { id: string }>(mine: Map<string, T>, more: T[]) => [...mine.values(), ...more.filter((x) => !mine.has(x.id))];
    return sparksOf(have(papersById, beyond.papers), have(ideasById, beyond.ideas), cites);
  }, [papersById, ideasById, beyond, cites]);
  const buildCounts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const it of all ?? []) {
      const on = it.kind === "idea" ? (it.idea.buildsOn ?? it.idea.buildsOnIdea) : null;
      if (on) m[on] = (m[on] ?? 0) + 1;
    }
    return m;
  }, [all]);

  useEffect(() => {
    createClient()
      .auth.getSession()
      .then(({ data }) => {
        setMyUserId(data.session?.user.id ?? null);
        setSessionRead(true);
      });
  }, []);

  // Load everything once (the point cloud needs it all); the field filter then works instantly.
  useEffect(() => {
    let cancelled = false;
    const wanted = process.env.NODE_ENV !== "production" ? Number(new URLSearchParams(window.location.search).get("demo")) : 0;
    if (process.env.NODE_ENV !== "production" && wanted > 0) {
      import("@/lib/dots/demoFeed").then(({ demoFeed }) => {
        if (cancelled) return;
        const now = Date.now();
        const made = demoFeed(wanted, now);
        const items: FeedItem[] = [
          ...made.publications.map((p) => ({ kind: "article" as const, id: p.id, date: p.publishedAt, publication: p })),
          ...made.ideas.map((i) => ({ kind: "idea" as const, id: i.id, date: i.createdAt, idea: i })),
        ];
        setDemo({ n: made.publications.length, glyphs: made.glyphs });
        setEndorsements(Object.fromEntries(Object.keys(made.up).map((key) => [key, { up: made.up[key], down: made.down[key] ?? 0, count: made.up[key] - (made.down[key] ?? 0), vote: 0 as const, mine: false }])));
        setCommentCounts(made.talk);
        setAll(items.sort((a, b) => b.date - a.date));
        setLoadedAt(now);
      });
      return () => {
        cancelled = true;
      };
    }
    Promise.all([listPublications(), listIdeas(), listCitations().catch(() => ({}))])
      .then(([publications, ideas, citations]) => {
        if (cancelled) return;
        setCites(citations);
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
          setLoadedAt(Date.now());
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // The next page of each kind, going back in time from the oldest one loaded.
  async function loadOlder() {
    if (!all || loadingOlder || demo) return;
    setLoadingOlder(true);
    const oldest = (kind: FeedItem["kind"]) => Math.min(...all.filter((item) => item.kind === kind && !("linked" in item)).map((item) => item.date));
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
  const shownAtAll = (item: FeedItem) => {
    const author = authorOf(item);
    if (offDiscover.has(author) || hidden.person(author)) return false;
    if (!hidden.any) return true;
    const text = item.kind === "article" ? `${item.publication.title}\n${item.publication.abstract}\n${item.publication.excerpt}` : item.idea.body;
    return !hidden.words(text);
  };
  const source = all === null ? null : all.filter(shownAtAll);
  const pool =
    source === null
      ? null
      : feedMode === "following"
        ? source
            .filter((item) => followees.has(authorOf(item)))
            .sort((a, b) => b.date - a.date)
        : feedMode === "top"
          ? [...source].sort((a, b) => scoreOf(b) - scoreOf(a) || b.date - a.date) // best received first, then newest
          : source;
  const feed =
    pool === null
      ? null
      : activeField === "ALL"
        ? pool
        : activeField === "YOURS"
          ? pool.filter((item) => yourFields.includes(fieldOf(item)))
          : pool.filter((item) => fieldOf(item) === activeField);
  async function removeIdea(id: string) {
    if (demo) return;
    await deleteIdea(id);
    setAll((items) => items?.filter((item) => item.id !== id) ?? null);
  }

  const calm = useCalm(); // ?v=a, ?v=b in development: the calmer page (components/calm/)
  const [editing, setEditing] = useState<string | null>(null); // the idea of yours whose words you're changing
  const editIdeaBox = (idea: Idea) =>
    editing === idea.id && (
      <EditBox
        text={idea.body}
        max={idea.buildsOnIdea ? IDEA_ON_IDEA_MAX : IDEA_MAX_LENGTH}
        label="Your idea"
        onSave={async (text) => {
          const next = await editIdea(idea, text);
          setAll((items) => items?.map((item) => (item.kind === "idea" && item.id === next.id ? { ...item, idea: next } : item)) ?? null);
        }}
        onClose={() => setEditing(null)}
      />
    );
  const builtOn = (idea: Idea) => {
    setAll((items) => [{ kind: "idea" as const, id: idea.id, date: idea.createdAt, idea }, ...(items ?? [])]); // new idea at the top
    setOpenThread(null);
    say("shared", { label: "see it", run: () => requestAnimationFrame(() => pickPost(idea.id)) });
  };

  // Each post's row of actions and its open thread: the same for the lead story and the mosaic.
  const quiet = (kind: PostKind, x: { id: string; authorId: string }, rest: Pick<React.ComponentProps<typeof QuietActions>, "cite" | "link" | "report" | "onEdit" | "onDelete">) => {
    const key = postKey(kind, x.id);
    return (
      <QuietActions
        words={calm === "b"}
        endorse={endorsements[key] ?? NO_ENDORSE}
        signedIn={myUserId !== null}
        isMine={myUserId === x.authorId}
        onVote={(v) => castVote(kind, x.id, v)}
        discuss={{ count: commentCounts[key] ?? 0, open: openThread === key, onToggle: () => toggleThread(key) }}
        buildOn={{ count: buildCounts[x.id] ?? 0, open: openThread === `build:${x.id}`, onToggle: () => toggleThread(`build:${x.id}`) }}
        later={{ kind, id: x.id }}
        {...rest}
      />
    );
  };
  const paperBar = (p: PublicationSummary) => calm ? quiet("paper", p, { cite: p, link: `/p/${p.slug}`, report: myUserId === p.authorId || demo ? undefined : { kind: "publication", targetId: p.id } }) : (
    <PostActions
      bare
      endorse={endorsements[postKey("paper", p.id)] ?? NO_ENDORSE}
      signedIn={myUserId !== null}
      isMine={myUserId === p.authorId}
      onVote={(v) => castVote("paper", p.id, v)}
      discuss={{ count: commentCounts[postKey("paper", p.id)] ?? 0, open: openThread === postKey("paper", p.id), onToggle: () => toggleThread(postKey("paper", p.id)) }}
      buildOn={{ count: buildCounts[p.id] ?? 0, open: openThread === `build:${p.id}`, onToggle: () => toggleThread(`build:${p.id}`) }}
      cite={p}
      later={{ kind: "paper", id: p.id }}
      field={p.field}
    />
  );
  const paperThread = (p: PublicationSummary) =>
    openThread === postKey("paper", p.id) ? (
      <Discussion opened kind="paper" targetId={p.id} me={myUserId} postAuthorId={p.authorId} onCount={(n) => setCommentCounts((c) => ({ ...c, [postKey("paper", p.id)]: n }))} />
    ) : openThread === `build:${p.id}` ? (
      <BuildOnBox
        onClose={() => shutBuild(p.id)}
        paper={p}
        signedIn={myUserId !== null}
        onPosted={builtOn}
      />
    ) : null;
  const ideaActions = (idea: Idea) => calm ? quiet("idea", idea, { link: `/#post-${idea.id}`, ...(demo ? {} : myUserId === idea.authorId ? { onEdit: ideasCanBeEdited() ? () => setEditing(idea.id) : undefined, onDelete: () => removeIdea(idea.id) } : { report: { kind: "idea" as const, targetId: idea.id } }) }) : (
    <PostActions
      bare
      endorse={endorsements[postKey("idea", idea.id)] ?? NO_ENDORSE}
      signedIn={myUserId !== null}
      isMine={myUserId === idea.authorId}
      onVote={(v) => castVote("idea", idea.id, v)}
      discuss={{ count: commentCounts[postKey("idea", idea.id)] ?? 0, open: openThread === postKey("idea", idea.id), onToggle: () => toggleThread(postKey("idea", idea.id)) }}
      buildOn={{ count: buildCounts[idea.id] ?? 0, open: openThread === `build:${idea.id}`, onToggle: () => toggleThread(`build:${idea.id}`) }}
      later={{ kind: "idea", id: idea.id }}
      field={idea.field}
    />
  );
  // The ⋯ at an idea's top right: delete it (yours), or report it (anyone else's).
  const ideaMenu = (idea: Idea) =>
    myUserId === idea.authorId ? <PostMenu signedIn onEdit={ideasCanBeEdited() ? () => setEditing(idea.id) : undefined} onDelete={() => removeIdea(idea.id)} /> : <PostMenu signedIn={myUserId !== null} report={{ kind: "idea", targetId: idea.id }} />;

  const ideaThread = (idea: Idea) =>
    openThread === `build:${idea.id}` ? (
      <BuildOnBox idea={idea} signedIn={myUserId !== null} onPosted={builtOn} onClose={() => shutBuild(idea.id)} />
    ) : openThread === postKey("idea", idea.id) ? (
      <Discussion opened kind="idea" targetId={idea.id} me={myUserId} postAuthorId={idea.authorId} onCount={(n) => setCommentCounts((c) => ({ ...c, [postKey("idea", idea.id)]: n }))} />
    ) : null;
  // The lead story: the best-received post of the last week, or of the month when the week was quiet.
  // Not in "top", which has its own order.
  let lead: { item: FeedItem; badge: string } | null = null;
  if (feed && loadedAt !== null && feedMode !== "top") {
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
  const feedSection = useImpressions("discover", notMine);
  // ---------- the pieces of the page ----------

  // The cloud: everything the feed could show, each a dot; what the filters leave out is dimmed. A paper's weight is
  // its upvotes ("top" draws the best received bigger and brighter).
  const things: CloudPoint[] = (source ?? []).map((item) =>
    item.kind === "article"
      ? { id: item.id, title: item.publication.title, field: item.publication.field, when: item.date, weight: endorsements[keyOf(item)]?.up ?? 0, href: `/p/${item.publication.slug}` }
      : { id: item.id, title: item.idea.body.length > 60 ? `${item.idea.body.slice(0, 59)}…` : item.idea.body, field: item.idea.field, when: item.date, weight: endorsements[keyOf(item)]?.up ?? 0, small: true, kind: "idea" as const, href: `#post-${item.id}` },
  );
  const lit = feed && source && feed.length < source.length ? feed.map((item) => item.id) : null;
  const sig = `${things.map((t) => `${t.id}:${t.weight}`).join("|")}/${lit ? lit.join("|") : "*"}`;
  const oneField = activeField !== "ALL" && activeField !== "YOURS" ? activeField : null;
  // (the newest row of its own: an idea tucked under the paper it builds on doesn't make the feed "today")
  const ownRow = (item: FeedItem) => {
    const paper = item.kind === "idea" && item.idea.buildsOn ? papersById.get(item.idea.buildsOn) : undefined;
    return !paper || !sameDay(paper.publishedAt, item.date);
  };
  const lines = headline(feedMode, activeField, { newest: feed?.find(ownRow)?.date ?? null, now: feed === null ? null : loadedAt, count: feed?.length ?? null, failed });
  const longest = Math.max(...lines.flatMap((line) => line.split(" ").map((word) => word.length)));
  const tally = feed === null || feed.length === 0 ? null : { papers: feed.filter((item) => item.kind === "article").length, ideas: feed.filter((item) => item.kind === "idea").length };
  const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

  const hero = (
    <section className="locus-cloud" data-short="">
      <div className="locus-cloud-field">
        {source === null ? (
          <div className="flex h-full items-center justify-center">
            <Rose size="page" pad={false} />
          </div>
        ) : (
          <Cloud sig={sig} things={things} lit={lit} arrange={feedMode === "top" ? "ranked" : "time"} focus={oneField} hot={rowHot} onHot={setDotHot} />
        )}
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0">
        <div className="locus-wrap pb-5 lg:pb-7">
          <p role="status" className="mb-3 min-h-[1.5em]">
            {tally && (
              <span className="locus-eyebrow -ml-1 bg-ink px-1 text-soft">
                {demo && "(sample) "}
                {[tally.papers && count(tally.papers, "paper"), tally.ideas && count(tally.ideas, "idea")].filter(Boolean).join(", ")}
                {!demo && (older.papers || older.ideas) && " so far"}
              </span>
            )}
          </p>
          <h1 className="locus-hero" style={{ "--word": longest } as React.CSSProperties}>
            {lines.map((line, i) => (
              <span key={i} className="block">
                {line}{" "}
              </span>
            ))}
          </h1>
          {/* what this is, for someone who has just come (someone signed in knows) */}
          <p className="locus-if-out pointer-events-auto mt-4 max-w-[46ch] text-[17px] leading-[1.4] text-soft lg:text-[20px]">
            <span className="bg-ink">papers and ideas, open to anyone. write one here, or build on someone else&apos;s.</span>
          </p>
        </div>
      </div>
    </section>
  );

  // Under the hero, on hairlines: how the feed is ordered; then the fields. Each line scrolls sideways
  // on a narrow screen rather than wrapping.
  const modes = (myUserId ? ["all", "top", "following"] : ["all", "top"]) as FeedMode[];
  const bar = (
    <div>
      <div className="border-y border-rule">
      <div role="group" aria-label="Order the feed" className="locus-filter">
        {modes.map((m) => (
          <button key={m} type="button" aria-pressed={feedMode === m} onClick={() => setFeedMode(m)}>
            {m === "following" ? `following (${followees.size})` : MODE_NAME[m]}
          </button>
        ))}
      </div>
      </div>
      <div className="border-b border-rule">
      <FilterRow label="Field" chosen={activeField} className="locus-fields">
        {[...(yourFields.length ? ["YOURS"] : []), "ALL", ...FIELDS].map((field) => (
          <button key={field} type="button" aria-pressed={activeField === field} onClick={() => setActiveField(field)} style={field === "ALL" || field === "YOURS" ? undefined : ({ "--on": fieldColor(field) } as React.CSSProperties)} title={field === "YOURS" ? "the fields you picked in \\settings" : undefined}>
            {field !== "ALL" && field !== "YOURS" && <span aria-hidden="true" className="h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: fieldMark(field) }} />}
            {field === "ALL" ? "all" : field === "YOURS" ? "yours" : field.toLowerCase()}
          </button>
        ))}
      </FilterRow>
      </div>
    </div>
  );

  // The loading shape and the empty states: one line each.
  const nothing = failed
    ? "discover couldn't load"
    : feedMode === "following"
      ? "nothing from people you follow yet"
      : activeField === "ALL"
        ? "nothing shared yet"
        : activeField === "YOURS"
          ? "nothing in your fields yet"
          : `nothing in ${activeField.toLowerCase()} yet`;
  const notices = (
    <>
      {/* loading: the rose draws in the hero; here, only the hairlines the rows will sit between */}
      {feed === null && (
        <div aria-hidden="true" className="pt-16">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-44 border-t border-rule" />
          ))}
        </div>
      )}

      {/* \following with nobody in it yet: people to follow, kept on screen while they're being picked */}
      {feed !== null && feedMode === "following" && !demo && (meeting || (feed.length === 0 && followees.size === 0)) && (
        <Writers
          me={myUserId}
          fields={yourFields}
          className="mt-10 max-w-3xl"
          onFollow={(id, on) => {
            setMeeting(true);
            setFollowees((s) => {
              const next = new Set(s);
              if (on) next.add(id);
              else next.delete(id);
              return next;
            });
          }}
        />
      )}
      {feed !== null && feed.length === 0 && !(feedMode === "following" && (meeting || followees.size === 0)) && (
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-b border-rule py-10">
          <p role="status" className="locus-meta text-soft">% {nothing}</p>
          {failed ? (
            <button type="button" onClick={() => window.location.reload()} className="locus-link locus-meta">
              {"\\retry"}
            </button>
          ) : (
            <Link href="/create" className="locus-link locus-meta">
              {"\\create"}
            </Link>
          )}
        </div>
      )}
    </>
  );

  // After the newest day's rows, when there's enough to draw: the last fourteen days, a row for each field
  // and a dot for each paper.
  let week: React.ReactNode = null;
  let fortnight: React.ReactNode = null;
  if (feed && loadedAt !== null) {
    const end = new Date(loadedAt);
    end.setHours(24, 0, 0, 0);
    const [from, to] = [end.getTime() - 14 * DAY, end.getTime()];
    const recent = feed.filter((item) => item.kind === "article" && item.date >= from);
    if (recent.length >= 5) {
      fortnight = (
            <DotTimeline
              rows={FIELDS.map((f) => ({ key: f, label: f.toLowerCase(), color: fieldMark(f), text: fieldColor(f) }))}
              items={recent.flatMap((item) => (item.kind === "article" ? [{ id: item.id, row: item.publication.field, at: item.date, title: item.publication.title, href: `/p/${item.publication.slug}` }] : []))}
              from={from}
              to={to}
              ticks={[
                { at: from + DAY / 2, label: tickHere(from) },
                { at: from + 7.5 * DAY, label: tickHere(from + 7 * DAY) },
                { at: to - DAY / 2, label: "today" },
              ]}
              label={`Papers in the last fourteen days, by field: ${recent.length}`}
            />
      );
      week = (
        <div className="locus-grid border-t border-rule py-14">
          <DotFrame className="col-span-12 lg:col-span-8" caption={`papers by field, the last 14 days${demo ? " (sample)" : ""}`} word="week" line={`${count(recent.length, "paper")}, this week and last.`}>
            {fortnight}
          </DotFrame>
        </div>
      );
    }
  }

  // Over the feed: the last thing somebody built on somebody else's work, and the questions nobody has answered.
  const seen = (person: string) => !offDiscover.has(person) && !hidden.person(person);
  const sparksFor = (id: string) => {
    const all = sparks.get(id);
    return all && { on: all.on.filter((s) => seen(s.who)), grew: all.grew.filter((s) => seen(s.who)) }; // (nobody you've muted)
  };
  const inField = (item: FeedItem) => activeField === "ALL" || (activeField === "YOURS" ? yourFields.includes(fieldOf(item)) : fieldOf(item) === activeField);
  let last: LastSpark | null = null;
  const heard = (spark: LastSpark, authors: string[]) => {
    if (authors[0] !== authors[1] && authors.every(seen) && (!last || spark.at > last.at)) last = spark;
  };
  const bySlug = new Map([...papersById.values(), ...beyond.papers].map((p) => [p.slug, p]));
  for (const item of (source ?? []).filter(inField)) {
    if (item.kind === "idea") {
      const { idea } = item;
      const [paper, on] = [idea.buildsOn ? papersById.get(idea.buildsOn) : undefined, idea.buildsOnIdea ? ideasById.get(idea.buildsOnIdea) : undefined];
      const from = paper ?? on;
      if (from) heard({ by: idea.authorName, on: from.authorName, what: paper ? "paper" : isQuestion(on!.body) ? "question" : "idea", how: on && isQuestion(on.body) && !isQuestion(idea.body) ? "answered" : "built on", title: idea.body, at: idea.createdAt, href: `#post-${idea.id}` }, [idea.authorId, from.authorId]);
    } else
      for (const ref of cites[item.publication.slug] ?? []) {
        const p = item.publication;
        const [paper, on] = [bySlug.get(ref), ideasById.get(ideaOfRef(ref) ?? "")];
        const from = paper ?? on;
        if (from) heard({ by: p.authorName, on: from.authorName, what: paper ? "paper" : isQuestion(on!.body) ? "question" : "idea", how: paper ? "cited" : isQuestion(on!.body) ? "answered" : "built on", title: p.title, at: p.publishedAt, href: `/p/${p.slug}` }, [p.authorId, from.authorId]);
      }
  }
  const thoughts = (source ?? []).flatMap((item) => (item.kind === "idea" && inField(item) ? [item.idea] : []));
  // (an idea that only asks something back isn't an answer)
  const questions = thoughts.filter((idea) => isQuestion(idea.body) && !sparks.get(idea.id)?.grew.some((s) => s.kind === "paper" || !isQuestion(s.title)));
  const about = (idea: Idea) => (idea.buildsOn && papersById.get(idea.buildsOn)?.title) || (idea.buildsOnIdea && ideasById.get(idea.buildsOnIdea)?.body) || null;
  // \spark: one of them at random (or, when every question has its answer, an idea), with the box to build on it open.
  const spark = () => {
    const others = (list: Idea[]) => list.filter((idea) => idea.authorId !== myUserId && openThread !== `build:${idea.id}`);
    const from = [others(questions), others(thoughts)].find((list) => list.length > 0);
    if (!from) return say("nothing to spark from yet");
    const one = anyOf(from);
    flushSync(() => setOpenThread(`build:${one.id}`));
    pickPost(one.id);
  };
  const sparkLinked = useEffectEvent(() => {
    if (window.location.hash !== "#spark") return;
    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    requestAnimationFrame(spark);
  });
  useEffect(() => {
    if (!loaded) return;
    sparkLinked();
    window.addEventListener("hashchange", sparkLinked);
    return () => window.removeEventListener("hashchange", sparkLinked);
  }, [loaded]);
  const sparked = feedMode === "all" && feed !== null && feed.length > 0 && loadedAt !== null && (
    <Sparked last={last} questions={questions.slice(0, 10).map((idea) => ({ idea, about: about(idea) }))} now={loadedAt} onSpark={thoughts.length > 0 ? spark : undefined} onOpen={pickPost} />
  );

  // The posts as plain records, for the feed (components/Feed.tsx).
  const posts: FeedPost[] = (feed ?? []).map((item) => {
    if (item.kind === "article") {
      const p = item.publication;
      const menu = myUserId !== p.authorId ? <PostMenu signedIn={myUserId !== null} report={{ kind: "publication", targetId: item.id }} /> : null;
      return { kind: "paper", id: item.id, when: item.date, field: p.field, author: p.authorName, authorId: p.authorId, p, sparks: sparksFor(p.id), bar: paperBar(p), menu: demo ? null : menu, thread: paperThread(p) };
    }
    const idea = item.idea;
    return { kind: "idea", id: item.id, when: item.date, field: idea.field, author: idea.authorName, authorId: idea.authorId, idea, parent: (idea.buildsOn && papersById.get(idea.buildsOn)) || null, from: idea.buildsOnIdea ? { id: idea.buildsOnIdea, body: ideasById.get(idea.buildsOnIdea)?.body ?? null } : null, editing: editIdeaBox(idea), problem: problems[idea.id] ?? null, sparks: sparksFor(idea.id), bar: ideaActions(idea), menu: demo ? null : ideaMenu(idea), thread: ideaThread(idea) };
  });

  if (calm) {
    // what the page opens with: the week's best paper, or the newest (a paper, so there's something to read at once)
    const opening = (lead && posts.find((post) => post.id === lead!.item.id && post.kind === "paper")) || posts.find((post) => post.kind === "paper") || null;
    const ordered = calm === "a" && opening && feedMode !== "top" ? [opening, ...posts.filter((post) => post.id !== opening.id)] : posts;
    return (
      <main className="calm calm-home flex-1 bg-ink text-paper">
        <SiteHeader active="discover" over skips={feed === null ? SKIP_FEED : SKIPS} />
        <Suspense fallback={null}>
          <AddressWatch onChange={addressMoved} />
        </Suspense>
        <CalmDiscover
          v={calm}
          heading={lines.join(" ").trim()}
          cloud={source === null ? <div className="flex h-full items-center justify-center"><Rose size="page" pad={false} /></div> : <Cloud key={calm} band={calm === "a"} front={calm === "b"} sig={sig} things={things} lit={lit} arrange={feedMode === "top" ? "ranked" : "time"} focus={oneField} hot={rowHot} onHot={setDotHot} />}
          filters={{ modes: modes.map((m) => ({ key: m, label: m === "following" ? "following" : MODE_NAME[m] })), mode: feedMode, onMode: (m) => setFeedMode(m as FeedMode), field: activeField, yours: yourFields.length > 0, onField: setActiveField }}
          sectionRef={feedSection}
          questions={feedMode === "all" ? questions.slice(0, 10).map((idea) => ({ idea, about: about(idea) })) : []}
          last={feedMode === "all" ? last : null}
          onSpark={feedMode === "all" && thoughts.length > 0 ? spark : undefined}
          onOpen={pickPost}
          notices={notices}
          lead={opening && { post: opening, note: lead?.item.id === opening.id ? lead.badge : null }}
          between={
            feedMode !== "top" && fortnight ? (
              <section aria-label="The last two weeks">
                <h2 className="calm-h2 mb-5">the last two weeks, a dot a paper</h2>
                {fortnight}
              </section>
            ) : null
          }
          signedOut={sessionRead && myUserId === null}
          feed={(after, skip) =>
            posts.length > 0 && (
              <Feed
                ref={feedRef}
                key={`${feedMode}|${activeField}`}
                calm={calm}
                after={after}
                posts={skip ? ordered.filter((post) => post.id !== skip) : ordered}
                leadId={lead?.item.id ?? null}
                badge={lead?.badge ?? null}
                byDate={feedMode !== "top"}
                glyphs={demo?.glyphs}
                hot={dotHot}
                onHot={setRowHot}
                footer={
                  !demo && (older.papers || older.ideas) ? (
                    <button type="button" onClick={loadOlder} disabled={loadingOlder} className="locus-control my-8 w-full">
                      {loadingOlder ? <><Rose label={null} /> loading</> : "show older"}
                    </button>
                  ) : null
                }
              />
            )
          }
        />
      </main>
    );
  }

  return (
    <main className="flex-1 bg-ink text-paper">
      <SiteHeader
        active="discover"
        over
        skips={feed === null ? SKIP_FEED : SKIPS}
      />
      <Suspense fallback={null}>
        <AddressWatch onChange={addressMoved} />
      </Suspense>
      {hero}

      <section ref={feedSection} id="feed" tabIndex={-1} className="locus-feed locus-wrap overflow-x-clip pb-10 outline-none">
        {bar}
        {sparked}
        {notices}
        {posts.length > 0 && (
          <Feed
            ref={feedRef}
            key={`${feedMode}|${activeField}`} // new filters: back to the first few
            posts={posts}
            leadId={lead?.item.id ?? null}
            badge={lead?.badge ?? null}
            byDate={feedMode !== "top"}
            between={week}
            glyphs={demo?.glyphs}
            hot={dotHot}
            onHot={setRowHot}
            footer={
              demo ? null : older.papers || older.ideas ? (
                <div className="flex items-center justify-between gap-6 border-b border-rule py-4">
                  <span className="locus-eyebrow">{posts.length} so far</span>
                  <button type="button" onClick={loadOlder} disabled={loadingOlder} className="locus-link locus-title disabled:opacity-60">
                    {loadingOlder ? (
                      <>
                        <Rose label={null} /> loading
                      </>
                    ) : (
                      <>
                        older
                      </>
                    )}
                  </button>
                </div>
              ) : null
            }
          />
        )}
      </section>

      {/* the end of the feed: a statement for someone new, then where else to go */}
      {feed !== null && sessionRead && myUserId === null && (
        <Statement label="start here" href="/create" action={"\\create"}>
          every idea starts as a <span className="locus-gradient">point.</span>
        </Statement>
      )}
      {feed !== null && (
        <ContentsIndex
          items={[
            { title: "\\write", line: "latex in the browser, compiled as you type.", href: "/library" },
            { title: "\\about", line: "what locus is and how it works.", href: "/about" },
          ]}
        />
      )}
    </main>
  );
}
