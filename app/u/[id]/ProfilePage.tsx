"use client";

import { Suspense, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { VoteTally } from "@/components/PostActions";
import PostMenu from "@/components/PostMenu";
import { copyText, MENU_ITEM } from "@/components/calm/QuietActions";
import { firstLine } from "@/components/calm/CalmRow";
import ListRow, { Fact, fieldOptions, ListBar, Pick, Save } from "@/components/calm/ListRow";
import { useParams, useRouter } from "next/navigation";
import LoadError from "@/components/LoadError";
import type { PersonSnapshot } from "@/lib/locus/server";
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

// Someone's page, down one column: who they are (photo, name, where they work, bio) and the one thing to do about it,
// their papers, ideas and people as one list, then what can be opened: their year, the numbers and small facts, who
// they build on, what they've earned.
//
// Scale: the page holds one page of rows (the newest 100 papers and ideas, 200 followers) and shows ten at a time;
// everything past that is a number. ?demo=N (development) is a made-up person with N papers.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LINK = "underline decoration-current/40 underline-offset-4 hover:decoration-current";
const DAY = 86_400_000;
const STEP = 10; // rows a list shows, and how many more one press adds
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
      <ul className="py-3">
        {ids.slice(0, shown).map((id) => (
          <li key={id}>
            <Link href={`/u/${id}`} className="locus-link-row flex min-h-14 items-center gap-3 py-2">
              <Avatar url={people[id]?.avatarUrl ?? undefined} name={people[id]?.name ?? "?"} size={36} seed={id} />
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
          {Math.min(STEP, loaded - shown)} more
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
  const upvotesCount = made?.upvotesCount ?? (data ? sum(data.upvotes) : 0);
  const facts: [string, ReactNode][] = d
    ? ([
        d.location && ["where", d.location],
        site && [
          "website",
          <a key="w" href={d.website} target="_blank" rel="noopener noreferrer nofollow" className={`text-accent ${LINK}`}>
            {site}
          </a>,
        ],
        d.orcid && [
          "orcid",
          <a key="o" href={`https://orcid.org/${d.orcid}`} target="_blank" rel="noopener noreferrer" className={`text-accent ${LINK}`}>
            {d.orcid}
          </a>,
        ],
        first !== null && whole && ["here since", monthYear(first)],
        latest !== null && ["last post", <When key="l" at={latest} />],
        upvotesCount > 0 && ["upvotes", upvotesCount.toLocaleString()],
        citations > 0 && ["cited here", <span key="ci" title="Times papers on locus cite theirs">{citations}</span>],
        edits.length > 0 && [
          "edits",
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
        ["their prime", <span key="p" title="A prime of their own, from their account: everyone on locus has one.">{primeOf(id).toLocaleString()}</span>],
        [
          "their crest",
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
      <main className="calm-page min-h-dvh flex-1 bg-ink text-paper">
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
            {/* who they are */}
            <header className="locus-wrap pt-10 lg:pt-14">
              <div className="flex items-start justify-between gap-6">
                <h1 className="calm-h1 min-w-0 pt-1 [overflow-wrap:anywhere]">{data.name}</h1>
                <Avatar url={data.avatarUrl ?? undefined} name={data.name} size={88} seed={id} />
              </div>
              {d.affiliation && <p className="calm-sum mt-3">{d.affiliation}</p>}
              {data.bio && <p className="mt-3 whitespace-pre-wrap text-[18px] leading-[1.5] text-paper [overflow-wrap:anywhere]">{data.bio}</p>}
              {/* what they write about, most written first */}
              {theirFields.length > 0 && (
                <p className="mt-3 flex flex-wrap items-center gap-x-4">
                  {theirFields.map((f) => (
                    <Link key={f} href={`/f/${fieldSlug(f)}`} className="inline-flex min-h-8 items-center text-[15px] underline-offset-4 hover:underline" style={{ color: fieldColor(f) }}>
                      {f.toLowerCase()}
                    </Link>
                  ))}
                </p>
              )}
              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
                {!sample && !mine && <FollowButton id={id} me={me} name={data.name} onChange={(on) => {
                          setFollows((c) => c && { ...c, followers: Math.max(0, c.followers + (on ? 1 : -1)) });
                          if (me) setFollowers((list) => list && (on ? [me, ...list.filter((x) => x !== me)] : list.filter((x) => x !== me)));
                        }} className="h-11! min-w-32! text-[15px]!" />}
                {mine && (
                  <Link href="/settings" className="locus-control">
                    edit profile
                  </Link>
                )}
                {/* (its place is kept while the count comes) */}
                <button type="button" onClick={() => showTab("followers")} className="calm-act text-[15px]">
                  <span className="font-bold text-paper">{followersCount === null ? "\u2007" : shortCount(followersCount)}</span> {followersCount === 1 ? "follower" : "followers"}
                </button>
                <PostMenu
                  signedIn={me !== null}
                  extra={(close) => (
                    <>
                      <button type="button" role="menuitem" className={MENU_ITEM} onClick={() => (close(), void copyText(window.location.href, "link"))}>
                        copy link
                      </button>
                      {data.papers.length > 0 && (
                        <a role="menuitem" href={`/feed/${id}`} className={MENU_ITEM}>
                          feed for a reader
                        </a>
                      )}
                      {me && !mine && (
                        <>
                          <button type="button" role="menuitem" className={MENU_ITEM} title="Hide their posts from you. They aren't told." onClick={() => (close(), toggle(() => muteAccount(id, !isMuted)))}>
                            {isMuted ? "unmute" : "mute"}
                          </button>
                          <button type="button" role="menuitem" className={MENU_ITEM} title="They can't comment, reply, vote, follow you or build on your papers, and you don't see them." onClick={() => (close(), toggle(() => setBlocked(id, !isBlocked)))}>
                            {isBlocked ? "unblock" : "block"}
                          </button>
                        </>
                      )}
                    </>
                  )}
                />
              </div>
              {(isMuted || isBlocked) && <p className="calm-small mt-2">{isBlocked ? "you blocked them" : "you muted them"}</p>}
              {missing.length > 0 && (
                <p className="calm-small mt-3">
                  still blank: {missing.join(", ")}.{" "}
                  <Link href="/settings" className={`text-paper ${LINK}`}>
                    add it
                  </Link>
                </p>
              )}
              {safety && <p className="calm-small mt-3 text-error!">{safety}</p>}
            </header>

            {/* everything of theirs, as lists */}
            <section id="posts" aria-label="Their papers, ideas and people" className="locus-wrap mt-8 scroll-mt-20">
              <ListBar label="What to show" role="tablist" chosen={tab} onPick={(t) => pickTab(t as Tab)} tabs={tabs.map(([key, n]) => ({ key, name: key, count: n === null ? "" : shortCount(n) }))}>
                {(tab === "papers" || tab === "ideas") && all.length > 1 && (
                  <>
                    {theirFields.length > 1 && <Pick label="Field" value={field ?? ""} onPick={(f) => (setField(f || null), setShown(STEP))} options={fieldOptions((f) => (field === f ? inTab(f) || null : inTab(f)))} />}
                    <Pick label="Sort" value={sort} onPick={(x) => setSort(x as typeof sort)} options={[["newest", "newest"], ["endorsed", "most upvoted"]]} />
                  </>
                )}
              </ListBar>
              <div>
                {tab === "papers" &&
                  (papers.length ? (
                    <>
                      <ol ref={paperRows}>
                        {papers.slice(0, shown).map((x) => {
                          const line = x.abstract || x.excerpt;
                          const talk = talkOf("paper", x.id);
                          return (
                            <ListRow key={x.id} kind="paper" id={x.id} href={sample ? undefined : `/p/${x.slug}`} title={x.title} at={x.publishedAt} field={x.field} note={best?.id === x.id && papers.length > 1 && "their most upvoted"} line={line && <TexPreview text={firstLine(line)} />} picture={x} shown={x.authorId}>
                              <VoteTally up={upvotesOf("paper", x.id)} down={downvotesOf("paper", x.id)} />
                              {talk > 0 && <Fact>{talk} {talk === 1 ? "comment" : "comments"}</Fact>}
                              <Save kind="paper" id={x.id} />
                            </ListRow>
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
                      <ol>
                        {ideas.slice(0, shown).map((i) => {
                          const on = i.buildsOn ? data.titles.get(i.buildsOn) : undefined;
                          const talk = talkOf("idea", i.id);
                          return (
                            <ListRow
                              key={i.id}
                              kind="idea"
                              id={i.id}
                              href={sample ? undefined : `/#post-${i.id}`}
                              title={i.body}
                              at={i.createdAt}
                              field={i.field}
                              line={
                                on && (
                                  <span className="calm-small">
                                    on{" "}
                                    {sample ? (
                                      <MathText inline text={on.title} />
                                    ) : (
                                      <Link href={`/p/${on.slug}`} className={`text-soft ${LINK}`}>
                                        <MathText inline text={on.title} />
                                      </Link>
                                    )}
                                  </span>
                                )
                              }
                            >
                              <VoteTally up={upvotesOf("idea", i.id)} down={downvotesOf("idea", i.id)} />
                              {talk > 0 && <Fact>{talk} {talk === 1 ? "comment" : "comments"}</Fact>}
                              <Save kind="idea" id={i.id} />
                            </ListRow>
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
                      <ul>
                        {upvoted.slice(0, shown).map((x) => (
                          <ListRow key={x.id} kind="paper" id={x.id} href={`/p/${x.slug}`} title={x.title} by={{ id: x.authorId, name: x.authorName }} at={x.publishedAt} field={x.field} picture={x} />
                        ))}
                      </ul>
                      <More shown={Math.min(shown, upvoted.length)} loaded={upvoted.length} total={upvoted.length} onMore={() => setShown(shown + STEP)} what="papers" />
                    </>
                  ))}
                {tab === "followers" && (sample ? <p className="locus-meta py-6 text-muted">% {shortCount(followersCount ?? 0)} followers (sample): no one is listed</p> : <People ids={followers} total={followersCount ?? 0} />)}
                {tab === "following" && (sample ? <p className="locus-meta py-6 text-muted">% {shortCount(followingCount ?? 0)} followed (sample): no one is listed</p> : <People ids={following} total={followingCount ?? 0} />)}
              </div>
            </section>

            {/* the rest of it, each opened when it's wanted */}
            <section aria-label="More about them" className="locus-wrap mb-24 mt-16">
              <div className="divide-y divide-rule border-y border-rule">
                <details className="calm-fold" open>
                  <summary>
                    <span>{mine ? "your" : "their"} year</span>
                  </summary>
                  <div>
                    {theirYear}
                    {/* what they did, day by day */}
                    {(mine || prefs.showCalendar) && !sample && <WritingCalendar userId={id} own={mine} className="mt-8" />}
                  </div>
                </details>
                <details className="calm-fold">
                  <summary>
                    <span>about {mine ? "you" : "them"}</span>
                  </summary>
                  <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-8 pb-8 text-[15px]">
                    {facts.map(([k, v]) => (
                      <div key={k} className="col-span-2 grid min-h-10 grid-cols-subgrid items-center">
                        <dt className="text-muted">{k}</dt>
                        <dd className="min-w-0 truncate text-soft">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
                {builtEntries.length > 0 && (
                  <details className="calm-fold">
                    <summary>
                      <span>who {mine ? "you" : "they"} build on{sample && " (sample)"}</span>
                      <span className="calm-small tabular-nums">{buildsOnCount > built.length ? `the newest ${built.length} of ${buildsOnCount.toLocaleString()}` : built.length}</span>
                    </summary>
                    <div>
                      <ArcList label={`Papers ${data.name}'s ideas build on, each joined to the idea`} entries={builtEntries} arcs={builtArcs} />
                    </div>
                  </details>
                )}
              </div>
              {/* what they've earned here */}
              {!sample && <Honors userId={id} name={data.name} papers={data.papers} votes={data.votes} sittings={sittings?.length ?? 0} citations={citations} mine={mine} />}
            </section>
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
          <main className="calm-page min-h-dvh flex-1 bg-ink text-paper">
            <Rose size="page" className="mt-24" />
          </main>
        </>
      }
    >
      <ProfileContent person={person} id={id} />
    </Suspense>
  );
}
