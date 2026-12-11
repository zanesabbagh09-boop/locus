"use client";

import { Suspense, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import Avatar from "@/components/Avatar";
import FollowBar from "@/components/FollowBar";
import MathText from "@/components/MathText";
import { FieldRose } from "@/components/Petals";
import { crestOf, primeOf } from "@/lib/profile/crest";
import CrestMark from "@/components/Crest";
import GrowthRings from "@/components/GrowthRings";
import MiniLocus from "@/components/MiniLocus";
import { markSeen } from "@/lib/locus/seen";
import Honors from "@/components/Honors";
import { journalsEditedBy, type Journal } from "@/lib/social/journals";
import { listSessions, localSessions, spanOf, type WritingSession } from "@/lib/social/sessions";
import { BUTTON, HINT } from "@/components/panelUi";
import { fieldColor } from "@/lib/fields";
import { citationCounts, listPublications, type PublicationSummary } from "@/lib/publications";
import { listIdeas, type Idea } from "@/lib/ideas";
import { getPublicProfile, profilesFor, type ProfileDetails, type PublicProfile } from "@/lib/profile/avatar";
import { commentCountsFor } from "@/lib/social/comments";
import { endorsementsFor, postKey } from "@/lib/social/endorse";
import { listFollowers, listFollowing } from "@/lib/social/follow";
import { createClient } from "@/lib/supabase/client";
import { FEATURES } from "@/lib/features";

// Someone's page. Who they are (photo, name, bio, where they work, where they are, their site and ORCID),
// what they've done here in numbers, a flower of the fields they work in (click a petal to see just that
// field), then their papers and ideas as blueprint boxes, and the people they follow and are followed by.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TAB = "shrink-0 whitespace-nowrap py-1 text-base font-semibold lowercase underline-offset-[6px] transition-colors";
const LINK = "underline-offset-4 hover:underline";

// "nov 26" this year, "nov 26, 2025" before (the same dates as Discover).
const PLANT_VIEW = { n: 1, target: [0, 0.35, 0] as [number, number, number], dist: 6.4, pitch: 0.14 }; // the whole of a person's plant, in a wide band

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
  votes: Record<string, number>; // post → endorsements
  talk: Record<string, number>; // post → comments
};
type Tab = "papers" | "ideas" | "followers" | "following";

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
  if (!ids || !people) return <p className={`py-6 ${HINT}`}>% loading…</p>;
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

function ProfileContent() {
  const { id } = useParams<{ id: string }>();
  const [loaded, setData] = useState<Loaded | null | undefined>(undefined); // undefined = loading, null = no one here
  const valid = UUID.test(id);
  const data = valid ? loaded : null; // not a real id: no one here (and the database isn't even asked)
  const [tab, setTab] = useState<Tab>("papers");
  const [field, setField] = useState<string | null>(null); // the petal picked on the flower
  const [plant, setPlant] = useState<number | null>(null); // how many things their plant holds (0: nothing to draw)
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
    (async () => {
      const [profile, pubs, allIdeas] = await Promise.all([getPublicProfile(id), listPublications(), listIdeas()]);
      const papers = pubs.filter((p) => p.authorId === id);
      const ideas = allIdeas.filter((i) => i.authorId === id);
      const name = profile.name || papers[0]?.authorName || ideas[0]?.authorName || "";
      if (!name && !profile.avatarUrl && papers.length === 0 && ideas.length === 0) {
        if (!cancelled) setData(null);
        return;
      }
      const posts = [...papers.map((p) => ({ kind: "paper" as const, id: p.id })), ...ideas.map((i) => ({ kind: "idea" as const, id: i.id }))];
      const [states, talk] = await Promise.all([endorsementsFor(posts, null).catch(() => ({})), commentCountsFor(posts).catch(() => ({}))]);
      const votes = Object.fromEntries(Object.entries(states).map(([k, s]) => [k, s.count]));
      if (cancelled) return;
      markSeen(`person:${id}`);
      setData({ name: name || "Anonymous", bio: profile.bio, avatarUrl: profile.avatarUrl, details: profile, papers, ideas, titles: new Map(pubs.map((p) => [p.id, p])), votes, talk });
      if (papers.length === 0 && ideas.length > 0) setTab("ideas");
    })().catch(() => !cancelled && setData(null));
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
  const voteOf = (kind: "paper" | "idea", pid: string) => data?.votes[postKey(kind, pid)] ?? 0;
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
              <button type="button" onClick={saveCrest} className={`text-muted ${LINK} hover:text-accent`}>
                save it ↓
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
    ["followers", followers?.length ?? null],
    ["following", following?.length ?? null],
  ];

  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader active={mine ? "profile" : undefined} />
      <section className="mx-auto max-w-[1180px] px-6 pb-24 pt-12 lg:px-12 lg:pt-16">
        {data === undefined && <p className={HINT}>% loading the profile…</p>}

        {data === null && (
          <div>
            <p className="font-mono text-[13px] text-muted">{"\\author"}</p>
            <h1 className="mt-4 text-[44px] leading-tight text-paper">no one here.</h1>
            <p className="mt-4 max-w-xl text-[17px] leading-8 text-soft">The link may be mistyped, or this account has nothing public yet.</p>
            <Link href="/" className="mt-6 inline-block font-mono text-[13px] text-accent underline-offset-4 hover:underline">
              {"\\discover"} →
            </Link>
          </div>
        )}

        {data && d && (
          <>
            {/* their own plant: only what they've made, drawn the way the map of everything draws it */}
            {plant !== 0 && (
              <figure className="relative mb-10 border border-rule bg-ink">
                <MiniLocus who={id} mode="embed" detail={0.45} speed={0.6} pose={PLANT_VIEW} onReady={setPlant} waiting="% growing their plant…" className="h-[260px] w-full sm:h-[300px]" />
                <figcaption className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 px-4 py-3 font-mono text-[11.5px] text-soft">
                  <span>% {mine ? "your" : "their"} plant: everything {mine ? "you've" : `${data.name.split(" ")[0]} has`} made here. drag to turn it.</span>
                  <Link href={`/locus?who=${id}`} className="pointer-events-auto shrink-0 text-accent underline-offset-4 hover:underline">
                    find it on \locus →
                  </Link>
                </figcaption>
              </figure>
            )}

            {/* who they are, beside the flower of their fields */}
            <header className="grid items-center gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_300px]">
              <div className="min-w-0">
                <div className="flex flex-wrap items-start gap-6">
                  <Avatar url={data.avatarUrl ?? undefined} name={data.name} size={104} seed={id} />
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-[13px] text-muted">{"\\author"}</p>
                    <h1 className="mt-3 text-4xl leading-none md:text-6xl">{data.name}</h1>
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
                  <Link href={`/locus?who=${id}`} className={BUTTON} title="Everything of theirs, lit on the map of everything">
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
                </div>
                {missing.length > 0 && (
                  <p className={`mt-3 ${HINT}`}>
                    % only you see this: your profile has no {missing.join(", ")} yet.{" "}
                    <Link href="/settings" className={`text-accent ${LINK}`}>
                      add in \settings →
                    </Link>
                  </p>
                )}
              </div>
              {all.length > 0 && (
                <figure className="flex flex-col items-center">
                  <FieldRose counts={counts} active={field} onPick={setField} shape={crestOf(id)} />
                  <figcaption className={`mt-1 text-center ${HINT}`}>{field ? `% showing ${field.toLowerCase()} · click it again for everything` : "% their fields. click a petal to filter."}</figcaption>
                </figure>
              )}
            </header>

            {/* in numbers */}
            <dl className="mt-10 grid grid-cols-2 gap-px border border-rule bg-rule sm:grid-cols-3 lg:grid-cols-6">
              {[
                [data.papers.length, data.papers.length === 1 ? "paper" : "papers"],
                [data.ideas.length, data.ideas.length === 1 ? "idea" : "ideas"],
                [sum(data.votes), "upvotes"],
                [sum(data.talk), "comments received"],
                [followers?.length ?? "…", "followers"],
                [following?.length ?? "…", "following"],
              ].map(([n, label]) => (
                <div key={label} className="bg-ink px-4 py-3.5">
                  <dd className="text-[28px] leading-none text-paper">{n}</dd>
                  <dt className="mt-1.5 font-mono text-[12px] text-muted">{label}</dt>
                </div>
              ))}
            </dl>

            {/* their rings: sittings in the scriptorium, drawn like a tree's */}
            {rings && (rings.length > 0 || mine) && (
              <section id="rings" aria-label="Rings" className="mt-8 grid scroll-mt-24 items-center gap-x-9 gap-y-4 border border-rule px-5 py-5 sm:grid-cols-[auto_minmax(0,1fr)] sm:px-7">
                <GrowthRings sessions={rings} seed={id} size={156} className="mx-auto" />
                <div className="min-w-0">
                  <p className="font-mono text-[13px] text-muted">{"\\rings"}</p>
                  {rings.length > 0 ? (
                    <>
                      <p className="mt-2 text-[24px] leading-tight text-paper">
                        {rings.length} {rings.length === 1 ? "sitting" : "sittings"} · {spanOf(rings.reduce((sum, r) => sum + r.minutes, 0))} by candlelight
                      </p>
                      <p className="mt-2 max-w-xl text-[16px] leading-7 text-soft">
                        A ring for each sitting sealed in the editor&apos;s {"\\focus"}: the first at the heart, the latest under the bark. A longer sitting leaves a wider ring.
                      </p>
                      <p className={`mt-2 ${HINT}`}>
                        % latest: {shortDate(rings[rings.length - 1].endedAt)} · {spanOf(rings[rings.length - 1].minutes)} · +{rings[rings.length - 1].words.toLocaleString()} words
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="mt-2 text-[20px] text-soft">No rings yet.</p>
                      <p className={`mt-1 ${HINT}`}>% only you see this: open a document, press \focus, and light a candle. each sitting you finish is a ring here.</p>
                    </>
                  )}
                </div>
              </section>
            )}

            {/* what they've earned here */}
            <Honors userId={id} name={data.name} papers={data.papers} votes={data.votes} rings={rings?.length ?? 0} citations={citations} mine={mine} />

            <div className="sticky top-0 z-20 mt-8 flex items-center gap-6 overflow-x-auto border-y border-rule bg-ink/95 py-3.5 backdrop-blur [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist" aria-label="What to show">
              {tabs.map(([t, n]) => (
                <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`${TAB} ${tab === t ? "text-paper underline decoration-2" : "text-muted hover:text-paper"}`}>
                  {t} {n !== null && <span className="font-mono text-[13px] font-normal text-muted">{n}</span>}
                </button>
              ))}
              {(tab === "papers" || tab === "ideas") && (
                <span className="ml-auto flex shrink-0 items-center gap-3 font-mono text-[12.5px] text-muted">
                  sort
                  {(["newest", "endorsed"] as const).map((s) => (
                    <button key={s} type="button" aria-pressed={sort === s} onClick={() => setSort(s)} className={sort === s ? "text-accent" : "hover:text-paper"}>
                      {s === "endorsed" ? "most upvoted" : s}
                    </button>
                  ))}
                </span>
              )}
            </div>

            <div className="mt-5">
              {tab === "papers" &&
                (papers.length ? (
                  <div className="grid items-stretch gap-4 md:grid-cols-2">
                    {papers.map((p) => (
                      <article key={p.id} className="locus-box flex flex-col px-5 pb-3.5 pt-4" style={{ "--field": fieldColor(p.field) } as CSSProperties}>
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
                        {(p.abstract || p.excerpt) && <MathText inline text={p.abstract || p.excerpt} className="mt-2 line-clamp-3 text-[15.5px] leading-7 text-soft" />}
                        <p className="mt-auto flex flex-wrap items-center gap-x-5 pt-3.5 font-mono text-[12.5px] text-muted">
                          <span>{voteOf("paper", p.id)} upvotes</span>
                          <span>{talkOf("paper", p.id)} comments</span>
                          <Link href={`/p/${p.slug}`} className={`ml-auto text-[13px] text-accent ${LINK}`}>
                            read →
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
                            <span>{voteOf("idea", i.id)} upvotes</span>
                            <span>{talkOf("idea", i.id)} comments</span>
                            <Link href={`/#post-${i.id}`} className={`ml-auto text-[13px] text-accent ${LINK}`}>
                              see it in the feed →
                            </Link>
                          </p>
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <p className={`py-6 ${HINT}`}>% no ideas{field ? ` in ${field.toLowerCase()}` : ""} yet</p>
                ))}

              {tab === "followers" && <People ids={followers} />}
              {tab === "following" && <People ids={following} />}
            </div>
          </>
        )}
      </section>
      <SiteFooter />
    </main>
  );
}

// The id is only known when someone visits, so the profile waits inside Suspense (required with cacheComponents).
export default function ProfilePage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-ink" />}>
      <ProfileContent />
    </Suspense>
  );
}
