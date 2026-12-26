"use client";

import { Suspense, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { VoteTally } from "@/components/PostActions";
import ReadLater from "@/components/ReadLater";
import { useParams, useRouter } from "next/navigation";
import LoadError from "@/components/LoadError";
import type { PersonSnapshot } from "@/lib/locus/server";
import FilterRow from "@/components/FilterRow";
import SiteHeader from "@/components/SiteHeader";
import Avatar from "@/components/Avatar";
import FollowButton from "@/components/FollowButton";
import MathText from "@/components/MathText";
import TexPreview from "@/components/TexPreview";
import { primeOf } from "@/lib/profile/crest";
import CrestMark from "@/components/Crest";
import Honors from "@/components/Honors";
import WritingCalendar from "@/components/WritingCalendar";
import { useImpressions } from "@/lib/track/useImpressions";
import { journalsEditedBy, type Journal } from "@/lib/social/journals";
import { listSessions, localSessions, type WritingSession } from "@/lib/social/sessions";
import DotFrame from "@/components/dots/DotFrame";
import DotTimeline from "@/components/dots/DotTimeline";
import DotCount from "@/components/dots/DotCount";
import ArcList, { type ArcEntry } from "@/components/dots/ArcList";
import { useDemo } from "@/lib/dots/useDemo";
import type { SampleProfile } from "@/lib/dots/demo";
import { shortCount } from "@/lib/count";
import { FIELDS, fieldColor, fieldMark, fieldSlug } from "@/lib/fields";
import { citationCounts, getPublicationsByIds, type PublicationSummary } from "@/lib/publications";
import { OPEN_PREFS, muteAccount, publicPrefs, setBlocked, type PublicPrefs } from "@/lib/settings/people";
import { useMuted } from "@/lib/settings/useMuted";
import type { Idea } from "@/lib/ideas";
import { profilesFor, type ProfileDetails, type PublicProfile } from "@/lib/profile/avatar";
import { postKey } from "@/lib/social/endorse";
import { followCounts, listFollowers, listFollowing } from "@/lib/social/follow";
import { createClient } from "@/lib/supabase/client";
import { FEATURES } from "@/lib/features";
import Rose from "@/components/Rose";
import Waiting from "@/components/Waiting";
import { monthYear } from "@/lib/date";
import When from "@/components/When";
import { whatWentWrong } from "@/lib/wrong";

// Someone's page. Who they are (photo, name, bio, where they work, their site and ORCID) beside their year: a dot
// for each paper and idea, in its field's row. Then what they've done in numbers (dots, while they can be counted),
// who they build on, and their papers, ideas and people as hairline lists.
//
// Scale: the page holds one page of rows (the newest 100 papers and ideas, 200 followers) and shows ten at a time;
// everything past that is a number. ?demo=N (development) is a made-up person with N papers.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LINK = "underline decoration-current/40 underline-offset-4 hover:decoration-current";
const DAY = 86_400_000;
const STEP = 10; // rows a list shows, and how many more one press adds
const COUNTED = 30; // a count this small is drawn as dots
const YEAR_DOTS = 240; // the most dots their year is drawn with


type Loaded = {
  papersCount: number; // all of theirs: `papers` and `ideas` hold one page each, the newest
  ideasCount: number;
  name: string;
  bio: string | null;
  avatarUrl: string | null;
  details: ProfileDetails;
  papers: PublicationSummary[];
  ideas: Idea[];
  titles: Map<string, PublicationSummary>; // any paper by id, for "builds on"
  votes: Record<string, number>; // post → score (ups − downs): orders "most upvoted", never shown
  upvotes: Record<string, number>; // post → upvotes: what the page shows
  downvotes: Record<string, number>; // post → downvotes, shown beside them
  talk: Record<string, number>; // post → comments
};
type Tab = "papers" | "ideas" | "upvoted" | "followers" | "following";

// The people behind a list of ids, as rows.
function People({ ids, total }: { ids: string[] | null; total: number }) {
  const [people, setPeople] = useState<Record<string, PublicProfile> | null>(null);
  const [shown, setShown] = useState(STEP);
  useEffect(() => {
    if (!ids) return;
    let cancelled = false;
    profilesFor(ids)
      .then((p) => !cancelled && setPeople(p))
      .catch(() => !cancelled && setPeople({}));
    return () => {
      cancelled = true;
    };
  }, [ids]);
  if (!ids || !people) return <Rose size="page" />;
  if (ids.length === 0) return <p className="locus-meta py-6 text-muted">% no one yet</p>;
  return (
    <>
      <ul className="grid gap-x-6 border-b border-rule sm:grid-cols-2">
        {ids.slice(0, shown).map((id) => (
          <li key={id} className="border-t border-rule">
            <Link href={`/u/${id}`} className="locus-link-row flex min-h-14 items-center gap-3 py-2">
              <Avatar url={people[id]?.avatarUrl ?? undefined} name={people[id]?.name ?? "?"} size={30} seed={id} />
              <span className="min-w-0 flex-1 truncate text-[17px] font-bold tracking-[-0.02em] text-paper">{people[id]?.name ?? "someone"}</span>
            </Link>
          </li>
        ))}
      </ul>
      <More shown={Math.min(shown, ids.length)} loaded={ids.length} total={Math.max(total, ids.length)} onMore={() => setShown(shown + STEP)} what="people" />
    </>
  );
}

// Under a list: the next ten, and how much of the whole is here.
function More({ shown, loaded, total, onMore, what }: { shown: number; loaded: number; total: number; onMore: () => void; what: string }) {
  if (shown >= total) return null;
  return (
    <p className="locus-meta mt-1 flex flex-wrap items-center gap-x-6 text-muted">
      {shown < loaded && (
        <button type="button" onClick={onMore} className="locus-link">
          {Math.min(STEP, loaded - shown)} more <span aria-hidden="true">↓</span>
        </button>
      )}
      <span>
        % {shown.toLocaleString()} of {total.toLocaleString()} {what}
        {loaded < total && shown >= loaded && ": the newest"}
      </span>
    </p>
  );
}

// person: who they are and what they've made, read on the server (lib/locus/server.ts). undefined: on its way.
// null: no one here. "failed": the database didn't answer.
function ProfileContent({ person, id: resolved }: { person: PersonSnapshot | null | "failed" | undefined; id: string | null }) {
  const params = useParams<{ id: string }>();
  const id = resolved ?? params.id; // (the account's id: the address may say their username)
  const router = useRouter();
  // In development: ?demo=<papers> shows a made-up person.
  const asked = useDemo(); // ?demo=N: a made-up person with N papers (null: the real one)
  const [now] = useState(() => Math.ceil(Date.now() / DAY) * DAY); // (the end of today: the same on the server and here)
  const [made, setMade] = useState<SampleProfile | null>(null);
  useEffect(() => {
    // (the NODE_ENV test is written out here so a production build drops the made-up data altogether)
    if (process.env.NODE_ENV !== "production" && asked !== null) import("@/lib/dots/demo").then((m) => setMade(m.sampleProfile(asked, now))).catch(() => {});
  }, [asked, now]);
  const sample = made !== null;
  const loaded = useMemo<Loaded | null | undefined | "failed">(() => {
    if (person === undefined || person === null || person === "failed") return person;
    const { profile, papers, ideas, builtOn, votes, upvotes, downvotes, talk } = person;
    const name = profile.name || papers[0]?.authorName || ideas[0]?.authorName || "";
    return { papersCount: Math.max(person.papersCount ?? 0, papers.length), ideasCount: Math.max(person.ideasCount ?? 0, ideas.length), name: name || "Anonymous", bio: profile.bio, avatarUrl: profile.avatarUrl, details: profile, papers, ideas, titles: new Map([...builtOn, ...papers].map((p) => [p.id, p])), votes, upvotes: upvotes ?? {}, downvotes: downvotes ?? {}, talk };
  }, [person]);
  const valid = UUID.test(id);
  const failed = valid && loaded === "failed";
  // not a real id: no one here (and the database isn't even asked). Still on its way: wait, whatever the address says.
  const real = loaded === undefined ? undefined : valid && loaded !== "failed" ? loaded : failed ? undefined : null;
  const data = useMemo<Loaded | null | undefined>(
    () => (real && made ? { ...real, name: made.name, papers: made.papers, ideas: made.ideas, titles: new Map(made.builtOn.map((x) => [x.id, x])), votes: made.upvotes, upvotes: made.upvotes, downvotes: {}, talk: {} } : real),
    [real, made],
  );
  const [picked, setTab] = useState<Tab | null>(null);
  const tab: Tab = picked ?? (data && data.papers.length === 0 && data.ideas.length > 0 ? "ideas" : "papers"); // (someone with only ideas opens on those)
  const [field, setField] = useState<string | null>(null); // the field picked to filter by
  const [sort, setSort] = useState<"newest" | "endorsed">("newest");
  const [shown, setShown] = useState(STEP); // rows of the list on screen
  const [follows, setFollows] = useState<{ followers: number; following: number } | null>(null);
  const [me, setMe] = useState<string | null>(null);
  const [followers, setFollowers] = useState<string[] | null>(null);
  const [following, setFollowing] = useState<string[] | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    createClient()
      .auth.getSession()
      .then(({ data: s }) => setMe(s.session?.user.id ?? null));
  }, []);

  useEffect(() => {
    if (!valid) return;
    let cancelled = false;
    followCounts(id)
      .then((c) => !cancelled && setFollows(c))
      .catch(() => {});
    listFollowers(id)
      .then((l) => !cancelled && setFollowers(l))
      .catch(() => !cancelled && setFollowers([]));
    listFollowing(id)
      .then((l) => !cancelled && setFollowing(l))
      .catch(() => !cancelled && setFollowing([]));
    return () => {
      cancelled = true;
    };
  }, [id, valid]);

  const mine = me !== null && me === id;

  // What they chose to show (\settings → \privacy): their upvotes, their calendar.
  const [prefs, setPrefs] = useState<PublicPrefs>(OPEN_PREFS);
  const [upvoted, setUpvoted] = useState<PublicationSummary[] | null>(null);
  useEffect(() => {
    if (!valid) return;
    let cancelled = false;
    publicPrefs(id).then(async (p) => {
      if (cancelled) return;
      setPrefs(p);
      if (!p.showUpvotes) return;
      const { data: rows } = await createClient().rpc("shown_upvotes", { uid: id });
      const order = ((rows ?? []) as { paper_id: string }[]).map((r) => r.paper_id);
      const papers = order.length ? await getPublicationsByIds(order).catch(() => []) : [];
      const byId = new Map(papers.map((p) => [p.id, p]));
      if (!cancelled) setUpvoted(order.flatMap((pid) => (byId.has(pid) ? [byId.get(pid)!] : [])));
    });
    return () => {
      cancelled = true;
    };
  }, [id, valid]);
  // Their papers on screen count as "shown" on their dashboard (not when it's your own page).
  const ownRow = useCallback((author: string) => author === me, [me]);
  const paperRows = useImpressions("profile", ownRow);
  // Muting and blocking them (yours, private: \settings → \feed, \blocked).
  const { muted } = useMuted();
  const isMuted = muted.accounts.some((a) => a.accountId === id);
  const isBlocked = muted.blocked.includes(id);
  const [safety, setSafety] = useState("");
  const toggle = (job: () => Promise<void>) => {
    setSafety("");
    job().catch((e) => setSafety(whatWentWrong(e, "That didn't save.")));
  };

  // The journals they edit.
  const [edits, setEdits] = useState<Journal[]>([]);
  useEffect(() => {
    if (!valid || !FEATURES.journals) return;
    let cancelled = false;
    journalsEditedBy(id)
      .then((list) => !cancelled && setEdits(list))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [id, valid]);
  // How many times papers here cite theirs.
  const [citations, setCitations] = useState(0);
  const slugs = data?.papers.map((p) => p.slug).join(",") ?? "";
  useEffect(() => {
    if (!slugs) return;
    let cancelled = false;
    citationCounts(slugs.split(","))
      .then((counts) => !cancelled && setCitations(Object.values(counts).reduce((sum, n) => sum + n, 0)))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [slugs]);

  // Their sittings, sealed in the editor's scriptorium (yours fall back to this browser's).
  const [sittings, setSittings] = useState<WritingSession[] | null>(null); // null: nothing to show
  useEffect(() => {
    let cancelled = false;
    listSessions(id)
      .catch(() => null)
      .then((kept) => {
        if (cancelled) return;
        const here = me === id ? localSessions() : [];
        setSittings(kept?.length ? kept : here.length ? here : kept ? [] : null);
      });
    return () => {
      cancelled = true;
    };
  }, [id, me]);
  // Save your crest as a picture (its colors written in, so it looks the same anywhere).
  const saveCrest = () => {
    const svg = document.querySelector<SVGSVGElement>("[data-crest] svg");
    if (!svg) return;
    const theme = getComputedStyle(document.documentElement);
    const text = new XMLSerializer().serializeToString(svg).replace(/var\((--[\w-]+)\)/g, (_, name: string) => theme.getPropertyValue(name).trim() || "#000");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([text.replace(/width="\d+" height="\d+"/, 'width="512" height="512"')], { type: "image/svg+xml" }));
    link.download = "crest.svg";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 2000);
  };
  const share = () =>
    navigator.clipboard
      ?.writeText(window.location.href)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1600);
      })
      .catch(() => {});

  // Everything worked out from their posts.
  const all = data ? [...data.papers.map((p) => ({ field: p.field, date: p.publishedAt })), ...data.ideas.map((i) => ({ field: i.field, date: i.createdAt }))] : [];
  const counts: Record<string, number> = {};
  for (const x of all) counts[x.field] = (counts[x.field] ?? 0) + 1;
  const inTab = (f: string) => (tab === "ideas" ? data?.ideas : data?.papers)?.filter((x) => x.field === f).length ?? 0; // (the chips count the list they filter)
  const first = all.length ? Math.min(...all.map((x) => x.date)) : null;
  const whole = (made?.papersCount ?? data?.papersCount ?? 0) + (made?.ideasCount ?? data?.ideasCount ?? 0) <= all.length; // every post of theirs is here
  const latest = all.length ? Math.max(...all.map((x) => x.date)) : null;
  const sum = (m: Record<string, number>) => Object.values(m).reduce((a, b) => a + b, 0);
  const voteOf = (kind: "paper" | "idea", pid: string) => data?.votes[postKey(kind, pid)] ?? 0; // for ordering
  const upvotesOf = (kind: "paper" | "idea", pid: string) => data?.upvotes[postKey(kind, pid)] ?? 0; // for showing
  const downvotesOf = (kind: "paper" | "idea", pid: string) => data?.downvotes[postKey(kind, pid)] ?? 0;
  const talkOf = (kind: "paper" | "idea", pid: string) => data?.talk[postKey(kind, pid)] ?? 0;
  const papers = (data?.papers ?? []).filter((p) => !field || p.field === field).sort((a, b) => (sort === "endorsed" ? voteOf("paper", b.id) - voteOf("paper", a.id) || b.publishedAt - a.publishedAt : b.publishedAt - a.publishedAt));
  const ideas = (data?.ideas ?? []).filter((i) => !field || i.field === field).sort((a, b) => (sort === "endorsed" ? voteOf("idea", b.id) - voteOf("idea", a.id) || b.createdAt - a.createdAt : b.createdAt - a.createdAt));
  const best = data?.papers.reduce<PublicationSummary | null>((top, p) => (voteOf("paper", p.id) > (top ? voteOf("paper", top.id) : 0) ? p : top), null);
  const d = data?.details;
  const site = d?.website ? d.website.replace(/^https?:\/\//, "").replace(/\/$/, "") : "";
  const facts: [string, ReactNode][] = d
    ? ([
        d.location && ["\\location", d.location],
        site && [
          "\\website",
          <a key="w" href={d.website} target="_blank" rel="noopener noreferrer nofollow" className={`text-accent ${LINK}`}>
            {site}
          </a>,
        ],
        d.orcid && [
          "\\orcid",
          <a key="o" href={`https://orcid.org/${d.orcid}`} target="_blank" rel="noopener noreferrer" className={`text-accent ${LINK}`}>
            {d.orcid}
          </a>,
        ],
        first !== null && whole && ["\\since", monthYear(first)],
        latest !== null && ["\\lastpost", <When key="l" at={latest} />],
        citations > 0 && ["\\citations", <span key="ci" title="Times papers on locus cite theirs">{citations}</span>],
        edits.length > 0 && [
          "\\editor",
          <span key="ed">
            {edits.map((j, i) => (
              <span key={j.id}>
                {i > 0 && ", "}
                <Link href={`/j/${j.slug}`} className={`italic text-accent ${LINK}`}>
                  {j.name}
                </Link>
              </span>
            ))}
          </span>,
        ],
        ["\\prime", <span key="p" title="A prime of their own, from their account: everyone on locus has one.">{primeOf(id).toLocaleString()}</span>],
        [
          "\\crest",
          <span key="c" data-crest className="flex items-center gap-2.5" title="Their crest: drawn from their account, the same wherever their name appears.">
            <CrestMark seed={id} size={24} />
            {mine && (
              <button type="button" onClick={saveCrest} className="locus-control">
                save it
              </button>
            )}
          </span>,
        ],
      ].filter(Boolean) as [string, ReactNode][])
    : [];
  const missing = mine && d ? [!data?.bio && "your bio", !d.affiliation && "where you work or study", !d.website && "your website", !data?.avatarUrl && "your photo"].filter(Boolean) : [];
  // The numbers: what's loaded is one page, so a count is the page's own unless a larger one is known.
  const papersCount = made?.papersCount ?? data?.papersCount ?? 0;
  const ideasCount = made?.ideasCount ?? data?.ideasCount ?? 0;
  const followersCount = made?.followers ?? follows?.followers ?? followers?.length ?? null;
  const followingCount = made?.following ?? follows?.following ?? following?.length ?? null;
  const upvotesCount = made?.upvotesCount ?? (data ? sum(data.upvotes) : 0);
  const tabs: [Tab, number | null][] = [
    ["papers", papersCount],
    ["ideas", ideasCount],
    ...((prefs.showUpvotes && !sample ? [["upvoted", upvoted?.length ?? null]] : []) as [Tab, number | null][]),
    ["followers", followersCount],
    ["following", followingCount],
  ];
  const theirFields = FIELDS.filter((f) => counts[f]).sort((a, b) => counts[b] - counts[a]);
  const showTab = (t: Tab) => {
    pickTab(t);
    document.getElementById("posts")?.scrollIntoView({ block: "start" });
  };
  const pickTab = (t: Tab) => {
    setTab(t);
    setShown(STEP);
  };

  // Their year: a dot for each paper and idea of the last twelve months, in its field's row. When they've posted
  // more than a page holds, it's the newest of them and the line starts where those do.
  const posts = useMemo(
    () =>
      data
        ? [
            ...data.papers.map((x) => ({ id: `p:${x.id}`, row: x.field, at: x.publishedAt, title: `${x.title || "Untitled"} (paper)`, href: sample ? undefined : `/p/${x.slug}` })),
            ...data.ideas.map((x) => ({ id: `i:${x.id}`, row: x.field, at: x.createdAt, title: "an idea", href: sample ? undefined : `/#post-${x.id}` })),
          ].sort((x, y) => y.at - x.at)
        : [],
    [data, sample],
  );
  const total = papersCount + ideasCount;
  const capped = total > posts.length;
  const oldest = posts.length ? posts[posts.length - 1].at : now;
  const yearFrom = capped ? Math.max(now - 365 * DAY, oldest - (now - oldest) * 0.06) : now - 365 * DAY;
  const inYear = posts.filter((x) => x.at >= yearFrom).slice(0, YEAR_DOTS);
  const yearRows = FIELDS.filter((f) => inYear.some((x) => x.row === f)).map((f) => ({ key: f, label: f.toLowerCase(), color: fieldMark(f), text: fieldColor(f) }));
  const tick = (ms: number) => new Date(ms).toLocaleDateString("en-US", yearFrom < now - 60 * DAY ? { month: "short", year: "2-digit", timeZone: "UTC" } : { month: "short", day: "numeric", timeZone: "UTC" }).toLowerCase();
  // (a short span names its start and its end; a long one, two dates between as well)
  const yearTicks = (now - yearFrom > 4 * DAY ? [0, 1 / 3, 2 / 3] : [0]).map((k) => ({ at: yearFrom + (now - yearFrom) * k, label: tick(yearFrom + (now - yearFrom) * k) })).concat({ at: now, label: "today" });

  // Who they build on: their newest ideas that build on a paper, each joined to it.
  const built = (data?.ideas ?? []).filter((i) => i.buildsOn && data?.titles.has(i.buildsOn)).slice(0, 5);
  const builtEntries: (ArcEntry & { at: number })[] = [];
  for (const i of built) {
    const on = data!.titles.get(i.buildsOn!)!;
    if (!builtEntries.some((e) => e.id === `on:${on.id}`))
      builtEntries.push({ id: `on:${on.id}`, at: on.publishedAt, date: <When at={on.publishedAt} />, title: <MathText inline text={on.title || "Untitled"} />, href: sample ? undefined : `/p/${on.slug}`, note: `a paper by ${on.authorName}`, color: fieldMark(on.field) });
    builtEntries.push({ id: `idea:${i.id}`, at: i.createdAt, date: <When at={i.createdAt} />, title: <MathText inline text={i.body} />, href: sample ? undefined : `/#post-${i.id}`, note: "their idea" });
  }
  builtEntries.sort((x, y) => x.at - y.at);
  const builtArcs = built.map((i) => ({ from: `idea:${i.id}`, to: `on:${i.buildsOn}` }));
  const buildsOnCount = sample ? Math.round(ideasCount * 0.66) : (data?.ideas ?? []).filter((i) => i.buildsOn).length;

  const theirYear = (
    <DotFrame caption={capped ? `${mine ? "your" : "their"} newest ${inYear.length} of ${shortCount(total)} posts` : `${mine ? "your" : "their"} year: a dot for each paper and idea`}>
      {inYear.length > 0 ? (
        <DotTimeline rows={yearRows} items={inYear} from={yearFrom} to={now} ticks={yearTicks} label={`${data?.name}'s papers and ideas by field, ${tick(yearFrom)} to today: ${inYear.length} of them`} />
      ) : (
        <p className="locus-meta flex min-h-28 items-center text-muted">% nothing in the last year</p>
      )}
    </DotFrame>
  );

  return (
    <>
      <SiteHeader active={mine ? "profile" : undefined} />
      {/* a screen tall while it loads: the footer waits below the fold instead of jumping down when the page comes */}
      <main className="min-h-dvh flex-1 bg-ink text-paper">
        {data === undefined && !failed && (
          <section className="locus-wrap py-24">
            <Waiting>% loading the profile…</Waiting>
          </section>
        )}
        {failed && (
          <section className="locus-wrap py-24">
            <LoadError what="this profile" onRetry={() => router.refresh()} />
          </section>
        )}

        {data === null && (
          <section className="locus-wrap locus-section">
            <h1 className="locus-head mt-4">{me === id ? "nothing here yet." : "no one here."}</h1>
            <p className="locus-copy mt-4">{me === id ? "this is your page. it opens with your first paper or idea, or a name in \\settings." : "a mistyped link, or nothing public yet."}</p>
            <p className="mt-4">
              <Link href={me === id ? "/create" : "/"} className="locus-link locus-meta">
                {me === id ? "\\create" : "\\discover"}
              </Link>
            </p>
          </section>
        )}

        {data && d && (
          <>
            {/* who they are, beside their year */}
            <header className="locus-wrap pt-8 lg:pt-12">
              <div className="locus-grid gap-y-10">
                <div className="col-span-12 min-w-0 lg:col-span-7">
                  <div className="mt-4 flex items-center gap-4 sm:gap-5">
                    <Avatar url={data.avatarUrl ?? undefined} name={data.name} size={64} seed={id} />
                    <h1 className="locus-head min-w-0 [overflow-wrap:anywhere]">{data.name}</h1>
                  </div>
                  {d.affiliation && <p className="locus-copy mt-4">{d.affiliation}</p>}
                  {data.bio && <p className="locus-copy mt-3 whitespace-pre-wrap [overflow-wrap:anywhere]">{data.bio}</p>}
                  {/* what they write about: a dot and a name a field, most written first */}
                  {theirFields.length > 0 && (
                    <p className="locus-meta mt-4 flex flex-wrap items-center gap-x-4 gap-y-1">
                      {theirFields.map((f) => (
                        <Link key={f} href={`/f/${fieldSlug(f)}`} className="inline-flex min-h-6 items-center gap-2 text-soft hover:text-paper">
                          <span aria-hidden="true" className="h-[7px] w-[7px] rounded-full" style={{ background: fieldMark(f) }} />
                          {f.toLowerCase()}
                        </Link>
                      ))}
                    </p>
                  )}
                  <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
                    {!sample && !mine && <FollowButton id={id} me={me} name={data.name} onChange={(on) => {
                          setFollows((c) => c && { ...c, followers: Math.max(0, c.followers + (on ? 1 : -1)) });
                          if (me) setFollowers((list) => list && (on ? [me, ...list.filter((x) => x !== me)] : list.filter((x) => x !== me)));
                        }} className="h-12! min-w-36! text-[15px]!" />}
                    {mine && (
                      <Link href="/settings" className="locus-control">
                        edit profile
                      </Link>
                    )}
                    {/* (its place is kept while the count comes) */}
                    <button type="button" onClick={() => showTab("followers")} className="locus-link min-h-10 text-[17px] text-soft">
                      <span className="font-bold tabular-nums text-paper">{followersCount === null ? "\u2007" : shortCount(followersCount)}</span> {followersCount === 1 ? "follower" : "followers"}
                    </button>
                  </div>
                  {missing.length > 0 && (
                    <p className="locus-meta mt-4 text-muted">
                      % still blank: {missing.join(", ")}.{" "}
                      <Link href="/settings" className={`text-paper ${LINK}`}>
                        add in \settings
                      </Link>
                    </p>
                  )}
                  <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
                    <button type="button" onClick={share} className="locus-link locus-meta" title="Copy a link to this profile">
                      {copied ? "copied ✓" : "\\share"}
                    </button>
                    {data.papers.length > 0 && (
                      <a href={`/feed/${id}`} className="locus-link locus-meta font-mono" title="Their new papers, for a feed reader">
                        {"\\feed"}
                      </a>
                    )}
                    {me && !mine && (
                      <>
                        <button type="button" className="locus-link locus-meta" aria-pressed={isMuted} title="Hide their posts from you. They aren't told." onClick={() => toggle(() => muteAccount(id, !isMuted))}>
                          {isMuted ? "muted" : "mute"}
                        </button>
                        <button
                          type="button"
                          className="locus-link locus-meta"
                          aria-pressed={isBlocked}
                          title="They can't comment, reply, vote, follow you or build on your papers, and you don't see them."
                          onClick={() => toggle(() => setBlocked(id, !isBlocked))}
                        >
                          {isBlocked ? "blocked" : "block"}
                        </button>
                      </>
                    )}
                  </div>
                  {safety && <p className="locus-meta mt-3 text-error">{safety}</p>}
                </div>

                <div className="col-span-5 max-lg:hidden">{theirYear}</div>
              </div>
            </header>

            {/* everything of theirs, as lists */}
            <section id="posts" aria-label="Their papers, ideas and people" className="locus-wrap mt-10 scroll-mt-20 lg:mt-14">
              <div className="sticky top-[var(--bar-h)] z-20 flex flex-wrap items-center gap-x-6 border-y border-rule bg-ink">
                <FilterRow label="What to show" role="tablist" chosen={tab} className="min-w-0">
                  {tabs.map(([t, n]) => (
                    <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => pickTab(t)}>
                      {t} {n !== null && <span className="tabular-nums text-muted">{shortCount(n)}</span>}
                    </button>
                  ))}
                </FilterRow>
                {(tab === "papers" || tab === "ideas") && (
                  <div role="group" aria-label="Sort" className="locus-filter ml-auto">
                    {(["newest", "endorsed"] as const).map((x) => (
                      <button key={x} type="button" aria-pressed={sort === x} onClick={() => setSort(x)}>
                        {x === "endorsed" ? "most upvoted" : x}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {/* their fields: pick one to see just that field */}
              {(tab === "papers" || tab === "ideas") && all.length > 0 && (
                <FilterRow label="Field" chosen={field} className="border-b border-rule">
                  <button type="button" aria-pressed={field === null} onClick={() => setField(null)}>
                    all fields
                  </button>
                  {FIELDS.filter((f) => inTab(f) || field === f).map((f) => (
                    <button key={f} type="button" aria-pressed={field === f} onClick={() => setField(field === f ? null : f)}>
                      <span aria-hidden="true" className="h-[7px] w-[7px] rounded-full" style={{ background: fieldMark(f) }} />
                      {f.toLowerCase()} {!capped && <span className="tabular-nums text-muted">{inTab(f)}</span>}
                    </button>
                  ))}
                </FilterRow>
              )}

              <div>
                {tab === "papers" &&
                  (papers.length ? (
                    <>
                      <ol ref={paperRows} className="border-b border-rule">
                        {papers.slice(0, shown).map((x) => {
                          const row = (
                            <>
                              <span className="locus-meta font-mono block" style={{ color: fieldColor(x.field) }}>
                                {"\\paper"}
                                <span aria-hidden="true" className="mx-2 inline-block h-[7px] w-[7px] rounded-full align-[0.08em]" style={{ background: fieldMark(x.field) }} />
                                {x.field.toLowerCase()}, <When at={x.publishedAt} />
                                {best?.id === x.id && <span className="text-paper">, ★ most upvoted</span>}
                              </span>
                              <span className="locus-title mt-2 block">
                                <MathText inline text={x.title || "Untitled"} />
                              </span>
                              {(x.abstract || x.excerpt) && <TexPreview text={x.abstract || x.excerpt} className="mt-2 line-clamp-2 block max-w-[72ch] text-[16px] leading-[1.5] text-soft" />}
                            </>
                          );
                          return (
                            <li key={x.id} data-post-key={`paper:${x.id}`} tabIndex={-1} data-shown-paper={x.id} data-shown-author={x.authorId} className="border-t border-rule py-5">
                              {sample ? <div>{row}</div> : <Link data-open href={`/p/${x.slug}`} className="block">{row}</Link>}
                              <div className="locus-meta mt-2 flex flex-wrap items-center gap-x-5 text-muted">
                                <VoteTally up={upvotesOf("paper", x.id)} down={downvotesOf("paper", x.id)} />
                                <span>
                                  {talkOf("paper", x.id)} {talkOf("paper", x.id) === 1 ? "comment" : "comments"}
                                </span>
                                <ReadLater bare kind="paper" id={x.id} />
                              </div>
                            </li>
                          );
                        })}
                      </ol>
                      <More shown={Math.min(shown, papers.length)} loaded={papers.length} total={field ? papers.length : Math.max(papersCount, papers.length)} onMore={() => setShown(shown + STEP)} what="papers" />
                    </>
                  ) : (
                    <Empty mine={mine} href="/create" action={"\\create"}>
                      % no papers{field ? ` in ${field.toLowerCase()}` : ""} yet
                    </Empty>
                  ))}

                {tab === "ideas" &&
                  (ideas.length ? (
                    <>
                      <ol className="border-b border-rule">
                        {ideas.slice(0, shown).map((i) => {
                          const question = i.body.trim().endsWith("?");
                          const on = i.buildsOn ? data.titles.get(i.buildsOn) : undefined;
                          return (
                            <li key={i.id} data-post-key={`idea:${i.id}`} tabIndex={-1} className="border-t border-rule py-5">
                              <p className="locus-meta" style={{ color: fieldColor(i.field) }}>
                                {question ? "\\question" : "\\idea"}
                                <span aria-hidden="true" className="mx-2 inline-block h-[7px] w-[7px] rounded-full align-[0.08em]" style={{ background: fieldMark(i.field) }} />
                                {i.field.toLowerCase()}, <When at={i.createdAt} />
                              </p>
                              <MathText text={i.body} className="mt-2 max-w-[72ch] text-[19px] leading-[1.45] text-paper" />
                              {on && (
                                <p className="locus-meta mt-2 truncate text-muted">
                                  ↳ builds on{" "}
                                  {sample ? (
                                    <span className="text-soft">
                                      <MathText inline text={on.title} />
                                    </span>
                                  ) : (
                                    <Link href={`/p/${on.slug}`} className={`text-soft ${LINK}`}>
                                      <MathText inline text={on.title} />
                                    </Link>
                                  )}
                                </p>
                              )}
                              <div className="locus-meta mt-1 flex flex-wrap items-center gap-x-5 text-muted">
                                <VoteTally up={upvotesOf("idea", i.id)} down={downvotesOf("idea", i.id)} />
                                <span>
                                  {talkOf("idea", i.id)} {talkOf("idea", i.id) === 1 ? "comment" : "comments"}
                                </span>
                                <ReadLater bare kind="idea" id={i.id} />
                                {!sample && (
                                  <Link data-open href={`/#post-${i.id}`} className="locus-link">
                                    see it in the feed
                                  </Link>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ol>
                      <More shown={Math.min(shown, ideas.length)} loaded={ideas.length} total={field ? ideas.length : Math.max(ideasCount, ideas.length)} onMore={() => setShown(shown + STEP)} what="ideas" />
                    </>
                  ) : (
                    <Empty mine={mine} href="/publish#idea" action={"\\idea"}>
                      % no ideas{field ? ` in ${field.toLowerCase()}` : ""} yet
                    </Empty>
                  ))}

                {tab === "upvoted" &&
                  (upvoted === null ? (
                    <Rose size="page" />
                  ) : upvoted.length === 0 ? (
                    <p className="locus-meta py-6 text-muted">% no upvotes yet</p>
                  ) : (
                    <>
                      <ul className="border-b border-rule">
                        {upvoted.slice(0, shown).map((x) => (
                          <li key={x.id} className="border-t border-rule">
                            <Link href={`/p/${x.slug}`} className="locus-link-row flex items-baseline justify-between gap-4 py-3.5">
                              <span className="min-w-0">
                                <span className="block truncate text-[17px] font-bold tracking-[-0.02em] text-paper">
                                  <MathText inline text={x.title || "Untitled"} />
                                </span>
                                <span className="locus-meta block text-muted">
                                  <span aria-hidden="true" className="mr-2 inline-block h-[7px] w-[7px] rounded-full align-[0.08em]" style={{ background: fieldMark(x.field) }} />
                                  {x.field.toLowerCase()}, {x.authorName}
                                </span>
                              </span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                      <More shown={Math.min(shown, upvoted.length)} loaded={upvoted.length} total={upvoted.length} onMore={() => setShown(shown + STEP)} what="papers" />
                    </>
                  ))}
                {tab === "followers" && (sample ? <p className="locus-meta py-6 text-muted">% {shortCount(followersCount ?? 0)} followers (sample): no one is listed</p> : <People ids={followers} total={followersCount ?? 0} />)}
                {tab === "following" && (sample ? <p className="locus-meta py-6 text-muted">% {shortCount(followingCount ?? 0)} followed (sample): no one is listed</p> : <People ids={following} total={followingCount ?? 0} />)}
              </div>
            </section>

            {/* the rest of it: the numbers, and the small facts */}
            <section aria-label="More about them" className="locus-wrap mt-[72px] lg:mt-[104px]">
              <div className="locus-grid gap-y-10">
                {/* (on a phone their papers come before their year) */}
                <div className="col-span-12 lg:hidden">{theirYear}</div>
                <div className="col-span-12 lg:col-span-7">
                  {/* in numbers: dots while they can be counted */}
                  <dl className="grid grid-cols-4 gap-x-4">
                    {(
                      [
                        [papersCount, "paper", "papers"],
                        [ideasCount, "idea", "ideas"],
                        [followersCount, "follower", "followers"],
                        [upvotesCount, "upvote", "upvotes"],
                      ] as [number | null, string, string][]
                    ).map(([n, one, many]) => (
                      <div key={one} className="flex flex-col-reverse justify-end gap-3">
                        <dt className="locus-eyebrow">
                          {n !== null && n <= COUNTED && <span className="text-paper">{n} </span>}
                          {n === 1 ? one : many}
                        </dt>
                        <dd className="flex h-12 items-end">{n === null ? <Rose /> : <DotCount n={n} label={one} max={COUNTED} cols={8} dot={6} gap={4} className="[&]:text-[clamp(24px,0.9rem+1vw,34px)]" />}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
                {facts.length > 0 && (
                  <dl className="locus-meta col-span-12 grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 border-b border-rule lg:col-span-5">
                    {facts.map(([k, v]) => (
                      <div key={k} className="col-span-2 grid min-h-10 grid-cols-subgrid items-center border-t border-rule">
                        <dt className="text-muted">{k}</dt>
                        <dd className="min-w-0 truncate text-soft">{v}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            </section>

            <div className="pb-[72px] lg:pb-[136px]">
            {/* what they did, day by day, this past year */}
            {(mine || prefs.showCalendar) && !sample && (
              <div className="locus-wrap">
                <WritingCalendar userId={id} own={mine} className="mt-12" />
              </div>
            )}

            {/* who they build on */}
            {builtEntries.length > 0 && (
              <section aria-labelledby="builds-head" className="locus-wrap mt-[72px] lg:mt-[104px]">
                <div className="locus-hair pt-10">
                  <h2 id="builds-head" className="locus-eyebrow">
                    who they build on{sample && " (sample)"}
                  </h2>
                  <ArcList className="mt-6" label={`Papers ${data.name}'s ideas build on, each joined to the idea`} entries={builtEntries} arcs={builtArcs} />
                  {buildsOnCount > built.length && (
                    <p className="locus-meta mt-4 text-muted">
                      % the newest {built.length} of {buildsOnCount.toLocaleString()} ideas that build on a paper
                    </p>
                  )}
                </div>
              </section>
            )}

            {/* what they've earned here */}
            {!sample && (
              <div className="locus-wrap">
                <Honors userId={id} name={data.name} papers={data.papers} votes={data.votes} sittings={sittings?.length ?? 0} citations={citations} mine={mine} />
              </div>
            )}
            </div>
          </>
        )}
      </main>
    </>
  );
}

// The id is only known when someone visits, so the profile waits inside Suspense (required with cacheComponents).
// Nothing in a list yet: one line, and on your own page the way to change that.
function Empty({ mine, href, action, children }: { mine: boolean; href: string; action: string; children: React.ReactNode }) {
  return (
    <p className="locus-meta flex items-center justify-between gap-6 py-6 text-muted">
      <span>{children}</span>
      {mine && (
        <Link href={href} className="locus-link text-paper">
          {action}
        </Link>
      )}
    </p>
  );
}

export default function ProfilePage({ person, id }: { person: PersonSnapshot | null | "failed" | undefined; id: string | null }) {
  return (
    <Suspense
      fallback={
        <>
          <SiteHeader />
          <main className="min-h-dvh flex-1 bg-ink text-paper">
            <Rose size="page" className="mt-24" />
          </main>
        </>
      }
    >
      <ProfileContent person={person} id={id} />
    </Suspense>
  );
}
