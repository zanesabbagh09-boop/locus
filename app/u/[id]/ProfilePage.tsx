"use client";

import { Suspense, useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { VoteTally } from "@/components/PostActions";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import LevelLine from "@/components/LevelLine";
import LoadError from "@/components/LoadError";
import type { PersonSnapshot } from "@/lib/locus/server";
import SiteHeader from "@/components/SiteHeader";
import Avatar from "@/components/Avatar";
import FollowBar from "@/components/FollowBar";
import MathText from "@/components/MathText";
import TexPreview from "@/components/TexPreview";
import Picks from "@/components/Picks";
import { primeOf } from "@/lib/profile/crest";
import CrestMark from "@/components/Crest";
import { markSeen } from "@/lib/locus/seen";
import Honors from "@/components/Honors";
import WritingCalendar from "@/components/WritingCalendar";
import { useImpressions } from "@/lib/track/useImpressions";
import { journalsEditedBy, type Journal } from "@/lib/social/journals";
import { listSessions, localSessions, type WritingSession } from "@/lib/social/sessions";
import { BUTTON, HINT } from "@/components/panelUi";
import { FIELDS, fieldColor } from "@/lib/fields";
import { citationCounts, getPublicationsByIds, type PublicationSummary } from "@/lib/publications";
import { OPEN_PREFS, muteAccount, publicPrefs, setBlocked, type PublicPrefs } from "@/lib/settings/people";
import { useMuted } from "@/lib/settings/useMuted";
import type { Idea } from "@/lib/ideas";
import { profilesFor, type ProfileDetails, type PublicProfile } from "@/lib/profile/avatar";
import { postKey } from "@/lib/social/endorse";
import { listFollowers, listFollowing } from "@/lib/social/follow";
import { createClient } from "@/lib/supabase/client";
import { FEATURES } from "@/lib/features";
import Rose from "@/components/Rose";
import Waiting from "@/components/Waiting";

// Their own plant, at their level: loaded only here and on \locus (it brings the map and the plant builder).
const OwnPlant = dynamic(() => import("@/components/OwnPlant"), { ssr: false });

// Someone's page. Who they are (photo, name, bio, where they work, where they are, their site and ORCID),
// what they've done here in numbers, the fields they work in (pick one to see just that field), then their
// papers and ideas as blueprint boxes, and the people they follow and are followed by.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LINK = "underline-offset-4 hover:underline";

// "nov 26" this year, "nov 26, 2025" before (the same dates as Discover).

function shortDate(ms: number) {
  const d = new Date(ms);
  const thisYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString("en-US", thisYear ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" }).toLowerCase();
}
const monthYear = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "long", year: "numeric" }).toLowerCase();

type Loaded = {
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
function People({ ids }: { ids: string[] | null }) {
  const [people, setPeople] = useState<Record<string, PublicProfile> | null>(null);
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
  if (ids.length === 0) return <p className={`py-6 ${HINT}`}>% no one yet</p>;
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {ids.map((id) => (
        <li key={id}>
          <Link href={`/u/${id}`} className="locus-box flex items-center gap-3 px-4 py-3">
            <Avatar url={people[id]?.avatarUrl ?? undefined} name={people[id]?.name ?? "?"} size={34} seed={id} />
            <span className="min-w-0 truncate text-[17px] text-paper">{people[id]?.name ?? "someone"}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

// person: who they are and what they've made, read on the server (lib/locus/server.ts). undefined: on its way.
// null: no one here. "failed": the database didn't answer.
function ProfileContent({ person, id: resolved }: { person: PersonSnapshot | null | "failed" | undefined; id: string | null }) {
  const params = useParams<{ id: string }>();
  const id = resolved ?? params.id; // (the account's id: the address may say their username)
  const router = useRouter();
  // In development: ?demo=<papers> shows a made-up person's plant and level; ?mood= one mood (components/OwnPlant.tsx).
  const query = useSearchParams();
  const dev = process.env.NODE_ENV !== "production";
  const demo = dev ? Math.max(0, Math.min(400, Number(query.get("demo")) || 0)) : 0;
  const mood = dev ? query.get("mood") : null;
  const loaded = useMemo<Loaded | null | undefined | "failed">(() => {
    if (person === undefined || person === null || person === "failed") return person;
    const { profile, papers, ideas, builtOn, votes, upvotes, downvotes, talk } = person;
    const name = profile.name || papers[0]?.authorName || ideas[0]?.authorName || "";
    return { name: name || "Anonymous", bio: profile.bio, avatarUrl: profile.avatarUrl, details: profile, papers, ideas, titles: new Map([...builtOn, ...papers].map((p) => [p.id, p])), votes, upvotes: upvotes ?? {}, downvotes: downvotes ?? {}, talk };
  }, [person]);
  const valid = UUID.test(id);
  const failed = valid && loaded === "failed";
  // not a real id: no one here (and the database isn't even asked). Still on its way: wait, whatever the address says.
  const data = loaded === undefined ? undefined : valid && loaded !== "failed" ? loaded : failed ? undefined : null;
  const [picked, setTab] = useState<Tab | null>(null);
  const tab: Tab = picked ?? (data && data.papers.length === 0 && data.ideas.length > 0 ? "ideas" : "papers"); // (someone with only ideas opens on those)
  useEffect(() => {
    if (data) markSeen(`person:${id}`);
  }, [data, id]);
  const [field, setField] = useState<string | null>(null); // the field picked to filter by
    const [sort, setSort] = useState<"newest" | "endorsed">("newest");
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
    job().catch((e) => setSafety(e instanceof Error ? e.message : "That didn't save."));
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

  // Their rings: one for each sitting sealed in the editor's scriptorium (yours fall back to this browser's).
  const [rings, setRings] = useState<WritingSession[] | null>(null); // null: nothing to show
  useEffect(() => {
    let cancelled = false;
    listSessions(id)
      .catch(() => null)
      .then((kept) => {
        if (cancelled) return;
        const here = me === id ? localSessions() : [];
        setRings(kept?.length ? kept : here.length ? here : kept ? [] : null);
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
  const first = all.length ? Math.min(...all.map((x) => x.date)) : null;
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
        d.affiliation && ["\\affiliation", d.affiliation],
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
        first !== null && ["\\since", monthYear(first)],
        latest !== null && ["\\lastpost", shortDate(latest)],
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
  const missing = mine && d ? [!data?.bio && "a bio", !d.affiliation && "where you work or study", !d.website && "a website", !data?.avatarUrl && "a photo"].filter(Boolean) : [];
  const tabs: [Tab, number | null][] = [
    ["papers", data?.papers.length ?? 0],
    ["ideas", data?.ideas.length ?? 0],
    ...((prefs.showUpvotes ? [["upvoted", upvoted?.length ?? null]] : []) as [Tab, number | null][]),
    ["followers", followers?.length ?? null],
    ["following", following?.length ?? null],
  ];

  return (
    <main className="flex-1 bg-ink text-paper">
      <SiteHeader active={mine ? "profile" : undefined} />
      <section className="mx-auto max-w-[1180px] px-6 pb-24 pt-12 lg:px-12 lg:pt-16">
        {data === undefined && !failed && <Waiting>% loading the profile…</Waiting>}
        {failed && <LoadError what="this profile" onRetry={() => router.refresh()} />}

        {data === null && (
          <div>
            <h1 className="text-[44px] leading-tight text-paper">no one here.</h1>
            <p className="mt-4 max-w-xl text-[17px] leading-8 text-soft">a mistyped link, or nothing public yet.</p>
            <Link href="/" className="mt-6 inline-block font-mono text-[13px] text-accent underline-offset-4 hover:underline">
              {"\\discover"}
            </Link>
          </div>
        )}

        {data && d && (
          <>
            {/* who they are */}
            <header>
              <div className="min-w-0">
                <div className="flex flex-wrap items-start gap-6">
                  <Avatar url={data.avatarUrl ?? undefined} name={data.name} size={104} seed={id} />
                  <div className="min-w-0 flex-1">
                    <h1 className="text-4xl leading-none md:text-6xl">{data.name}</h1>
                    <LevelLine papers={demo || data.papers.length} fields={demo ? [] : data.papers.map((p) => p.field)} className="mt-3" />
                    {d.affiliation && <p className="mt-3 text-[18px] text-soft">{d.affiliation}</p>}
                    <FollowBar userId={id} me={me} />
                  </div>
                </div>
                {data.bio && <p className="mt-6 max-w-2xl whitespace-pre-wrap text-[18px] leading-8 text-soft">{data.bio}</p>}
                {facts.length > 0 && (
                  <dl className="mt-6 grid max-w-2xl grid-cols-[auto_1fr] gap-x-5 gap-y-1.5 font-mono text-[13px]">
                    {facts.map(([k, v]) => (
                      <div key={k} className="contents">
                        <dt className="text-muted">{k}</dt>
                        <dd className="min-w-0 truncate text-soft">{v}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                <div className="mt-6 flex flex-wrap items-center gap-2">
                  <button type="button" onClick={share} className={BUTTON} title="Copy a link to this profile">
                    {copied ? "copied ✓" : "\\share"}
                  </button>
                  <Link prefetch={false} href={`/locus?who=${id}`} className={BUTTON} title="Everything of theirs, lit on the map of everything">
                    {"\\locus"}
                  </Link>
                  {data.papers.length > 0 && (
                    <a href={`/feed/${id}`} className={BUTTON} title="Their new papers, for a feed reader">
                      {"\\feed"}
                    </a>
                  )}
                  {mine && (
                    <Link href="/settings" className={BUTTON}>
                      edit profile
                    </Link>
                  )}
                  {me && !mine && (
                    <>
                      <button type="button" className={BUTTON} aria-pressed={isMuted} title="Hide their posts from you. They aren't told." onClick={() => toggle(() => muteAccount(id, !isMuted))}>
                        {isMuted ? "muted" : "mute"}
                      </button>
                      <button
                        type="button"
                        className={BUTTON}
                        aria-pressed={isBlocked}
                        title="They can't comment, reply, vote, follow you or build on your papers, and you don't see them."
                        onClick={() => toggle(() => setBlocked(id, !isBlocked))}
                      >
                        {isBlocked ? "blocked" : "block"}
                      </button>
                    </>
                  )}
                </div>
                {safety && <p className="mt-3 font-mono text-[12px] text-error">{safety}</p>}
                {missing.length > 0 && (
                  <p className={`mt-3 ${HINT}`}>
                    % no {missing.join(", ")} yet.{" "}
                    <Link href="/settings" className={`text-accent ${LINK}`}>
                      add in \settings
                    </Link>
                  </p>
                )}
              </div>
              {all.length > 0 && (
                <Picks label="Field" items={FIELDS.map((f) => ({ key: f, label: f.toLowerCase(), color: fieldColor(f), count: counts[f] ?? 0 }))} active={field} onPick={setField} className="mt-8" />
              )}
            </header>

            {/* in numbers */}
            <dl className="mt-10 flex flex-wrap gap-x-10 gap-y-4">
              {[
                [data.papers.length, data.papers.length === 1 ? "paper" : "papers"],
                [data.ideas.length, data.ideas.length === 1 ? "idea" : "ideas"],
                [sum(data.upvotes), "upvotes"],
                [sum(data.talk), "comments received"],
                [followers?.length ?? <Rose key="r" />, "followers"],
                [following?.length ?? <Rose key="r" />, "following"],
              ].map(([n, label]) => (
                <div key={String(label)}>
                  <dd className="text-[28px] leading-none text-paper">{n}</dd>
                  <dt className="mt-1.5 font-mono text-[12px] text-muted">{label}</dt>
                </div>
              ))}
            </dl>

            {/* their plant, at their level */}
            {(data.papers.length > 0 || demo > 0) && (
              <div className="mt-12">
                <OwnPlant who={id} name={data.name} mine={mine} calendar={mine || prefs.showCalendar} demo={demo} mood={mood} />
              </div>
            )}

            {/* what they did, day by day, this past year */}
            {(mine || prefs.showCalendar) && <WritingCalendar userId={id} own={mine} className="mt-12" />}

            {/* what they've earned here */}
            <Honors userId={id} name={data.name} papers={data.papers} votes={data.votes} rings={rings?.length ?? 0} citations={citations} mine={mine} />

            <div className="sticky top-0 z-20 mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 border-y border-rule bg-ink py-2.5" role="tablist" aria-label="What to show">
              <div className="locus-tabs">
                {tabs.map(([t, n]) => (
                  <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className="locus-control">
                    {t} {n !== null && <span className="tabular-nums">{n}</span>}
                  </button>
                ))}
              </div>
              {(tab === "papers" || tab === "ideas") && (
                <span className="ml-auto flex shrink-0 items-center gap-3 font-mono text-[12.5px] text-muted">
                  sort
                  <span role="group" aria-label="Sort" className="locus-tabs flex-nowrap">
                    {(["newest", "endorsed"] as const).map((s) => (
                      <button key={s} type="button" aria-pressed={sort === s} onClick={() => setSort(s)} className="locus-control shrink-0">
                        {s === "endorsed" ? "most upvoted" : s}
                      </button>
                    ))}
                  </span>
                </span>
              )}
            </div>

            <div className="mt-5">
              {tab === "papers" &&
                (papers.length ? (
                  <div ref={paperRows} className="grid items-stretch gap-4 md:grid-cols-2">
                    {papers.map((p) => (
                      <article key={p.id} data-shown-paper={p.id} data-shown-author={p.authorId} className="locus-box flex flex-col px-5 pb-3.5 pt-4" style={{ "--field": fieldColor(p.field) } as CSSProperties}>
                        <p className="flex items-baseline justify-between gap-4 font-mono text-[13px]">
                          <span>
                            <span className="text-muted">\paper</span>
                            <span className="text-muted">[</span>
                            <span style={{ color: fieldColor(p.field) }}>{p.field.toLowerCase()}</span>
                            <span className="text-muted">]</span>
                            {best?.id === p.id && <span className="ml-3 text-accent">★ most upvoted</span>}
                          </span>
                          <span className="shrink-0 text-muted">{shortDate(p.publishedAt)}</span>
                        </p>
                        <h2 className="mt-3 text-[24px] leading-tight text-paper">
                          <Link href={`/p/${p.slug}`} className="underline-offset-[5px] hover:underline">
                            <MathText inline text={p.title} />
                          </Link>
                        </h2>
                        {(p.abstract || p.excerpt) && <TexPreview text={p.abstract || p.excerpt} className="mt-2 line-clamp-3 block text-[15.5px] leading-7 text-soft" />}
                        <p className="mt-auto flex flex-wrap items-center gap-x-5 pt-3.5 font-mono text-[12.5px] text-muted">
                          <VoteTally up={upvotesOf("paper", p.id)} down={downvotesOf("paper", p.id)} />
                          <span>{talkOf("paper", p.id)} comments</span>
                          <Link href={`/p/${p.slug}`} className="locus-control ml-auto">
                            read
                          </Link>
                        </p>
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className={`py-6 ${HINT}`}>% no papers{field ? ` in ${field.toLowerCase()}` : ""} yet</p>
                ))}

              {tab === "ideas" &&
                (ideas.length ? (
                  <div className="grid items-stretch gap-4 md:grid-cols-2">
                    {ideas.map((i) => {
                      const question = i.body.trim().endsWith("?");
                      const on = i.buildsOn ? data.titles.get(i.buildsOn) : undefined;
                      return (
                        <article key={i.id} className={`locus-box flex flex-col px-5 pb-3.5 pt-4 ${question ? "border-dashed" : ""}`} style={{ "--field": fieldColor(i.field) } as CSSProperties}>
                          <p className="flex items-baseline justify-between gap-4 font-mono text-[13px]">
                            <span>
                              <span className="text-muted">{question ? "\\question" : "\\idea"}</span>
                              <span className="text-muted">[</span>
                              <span style={{ color: fieldColor(i.field) }}>{i.field.toLowerCase()}</span>
                              <span className="text-muted">]</span>
                            </span>
                            <span className="shrink-0 text-muted">{shortDate(i.createdAt)}</span>
                          </p>
                          <MathText text={i.body} className="mt-3 text-[18.5px] leading-[1.5] text-paper" />
                          {on && (
                            <p className="mt-2.5 truncate font-mono text-[12px] text-muted">
                              ↳ builds on{" "}
                              <Link href={`/p/${on.slug}`} className={`text-[15px] italic text-soft ${LINK}`}>
                                <MathText inline text={on.title} />
                              </Link>
                            </p>
                          )}
                          <p className="mt-auto flex flex-wrap items-center gap-x-5 pt-3.5 font-mono text-[12.5px] text-muted">
                            <VoteTally up={upvotesOf("idea", i.id)} down={downvotesOf("idea", i.id)} />
                            <span>{talkOf("idea", i.id)} comments</span>
                            <Link href={`/#post-${i.id}`} className="locus-control ml-auto">
                              see it in the feed
                            </Link>
                          </p>
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <p className={`py-6 ${HINT}`}>% no ideas{field ? ` in ${field.toLowerCase()}` : ""} yet</p>
                ))}

              {tab === "upvoted" &&
                (upvoted === null ? (
                  <Rose size="page" />
                ) : upvoted.length === 0 ? (
                  <p className={`py-6 ${HINT}`}>% no upvotes yet</p>
                ) : (
                  <ul className="flex flex-col">
                    {upvoted.map((p) => (
                      <li key={p.id} className="border-b border-rule py-4">
                        <Link href={`/p/${p.slug}`} className="text-[20px] leading-tight text-paper underline-offset-4 hover:underline">
                          <MathText inline text={p.title} />
                        </Link>
                        <p className="mt-1.5 flex items-center gap-2 font-mono text-[12.5px] text-muted">
                          <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: fieldColor(p.field) }} />
                          {p.authorName}
                        </p>
                      </li>
                    ))}
                  </ul>
                ))}
              {tab === "followers" && <People ids={followers} />}
              {tab === "following" && <People ids={following} />}
            </div>
          </>
        )}
      </section>
    </main>
  );
}

// The id is only known when someone visits, so the profile waits inside Suspense (required with cacheComponents).
export default function ProfilePage({ person, id }: { person: PersonSnapshot | null | "failed" | undefined; id: string | null }) {
  return (
    <Suspense fallback={<main className="flex-1 bg-ink text-paper"><Rose size="page" className="mt-24" /></main>}>
      <ProfileContent person={person} id={id} />
    </Suspense>
  );
}
