"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import Avatar from "@/components/Avatar";
import FollowBar from "@/components/FollowBar";
import { FeedGrid, IdeaPost, PaperCard } from "@/components/FeedCards";
import { BUTTON, HINT } from "@/components/panelUi";
import { listPublications, type PublicationSummary } from "@/lib/publications";
import { listIdeas, type Idea } from "@/lib/ideas";
import { getPublicProfile } from "@/lib/profile/avatar";
import { endorsementsFor } from "@/lib/social/endorse";
import { createClient } from "@/lib/supabase/client";

// Someone's page: who they are, then their papers and ideas as the same panels Discover shows.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// The same tabs as Discover's field filters: words, the chosen one underlined.
const TAB = "shrink-0 whitespace-nowrap py-1 text-base font-semibold lowercase underline-offset-[6px] transition-colors";
const TAB_ON = "text-paper underline decoration-2";
const TAB_OFF = "text-faint hover:text-paper";

// "nov 26" this year, "nov 26, 2025" before (the same dates as Discover).
function shortDate(ms: number) {
  const d = new Date(ms);
  const thisYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString("en-US", thisYear ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" }).toLowerCase();
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

type Loaded = { name: string; bio: string | null; avatarUrl: string | null; papers: PublicationSummary[]; ideas: Idea[]; endorsed: number };

function ProfileContent() {
  const { id } = useParams<{ id: string }>();
  const [loaded, setData] = useState<Loaded | null | undefined>(undefined); // undefined = loading, null = no one here
  const valid = UUID.test(id);
  const data = valid ? loaded : null; // not a real id: no one here (and the database isn't even asked)
  const [tab, setTab] = useState<"papers" | "ideas">("papers");
  const [me, setMe] = useState<string | null>(null);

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
      // every endorsement on their work, in one query
      const counts = await endorsementsFor(
        [...papers.map((p) => ({ kind: "paper" as const, id: p.id })), ...ideas.map((i) => ({ kind: "idea" as const, id: i.id }))],
        null,
      ).catch(() => ({}));
      const endorsed = Object.values(counts).reduce((sum, c) => sum + c.count, 0);
      if (!cancelled) setData({ name: name || "Anonymous", bio: profile.bio, avatarUrl: profile.avatarUrl, papers, ideas, endorsed });
      if (!cancelled && papers.length === 0 && ideas.length > 0) setTab("ideas");
    })().catch(() => !cancelled && setData(null));
    return () => {
      cancelled = true;
    };
  }, [id, valid]);

  const mine = me !== null && me === id;
  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader active={mine ? "profile" : undefined} />
      <section className="mx-auto max-w-[1180px] px-6 pb-24 pt-14 lg:px-12 lg:pt-20">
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

        {data && (
          <>
            <header className="flex flex-wrap items-start gap-6 border-b border-rule pb-10">
              <Avatar url={data.avatarUrl} name={data.name} size={96} />
              <div className="min-w-0 flex-1">
                <p className="font-mono text-[13px] text-muted">{"\\author"}</p>
                <h1 className="mt-3 text-4xl leading-none md:text-6xl">{data.name}</h1>
                {data.bio && <p className="mt-4 max-w-xl whitespace-pre-wrap text-[17px] leading-8 text-soft">{data.bio}</p>}
                <p className="mt-5 font-mono text-[12.5px] text-muted">
                  {plural(data.papers.length, "paper")} · {plural(data.ideas.length, "idea")} · {plural(data.endorsed, "endorsement")} received
                </p>
                <FollowBar userId={id} me={me} />
              </div>
              {mine && (
                <Link href="/settings" className={BUTTON}>
                  edit profile
                </Link>
              )}
            </header>

            <div role="tablist" aria-label="What to show" className="flex gap-6 py-6">
              {(["papers", "ideas"] as const).map((t) => (
                <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`${TAB} ${tab === t ? TAB_ON : TAB_OFF}`}>
                  {t} <span className="font-mono text-[13px] font-normal text-faint">{t === "papers" ? data.papers.length : data.ideas.length}</span>
                </button>
              ))}
            </div>

            {tab === "papers" &&
              (data.papers.length ? (
                <FeedGrid>
                  {data.papers.map((p) => (
                    <PaperCard key={p.id} publication={p} avatarUrl={data.avatarUrl ?? undefined} date={shortDate(p.publishedAt)} />
                  ))}
                </FeedGrid>
              ) : (
                <p className={`py-6 ${HINT}`}>% no papers yet</p>
              ))}
            {tab === "ideas" &&
              (data.ideas.length ? (
                <FeedGrid>
                  {data.ideas.map((i) => (
                    <IdeaPost key={i.id} idea={i} avatarUrl={data.avatarUrl ?? undefined} date={shortDate(i.createdAt)} />
                  ))}
                </FeedGrid>
              ) : (
                <p className={`py-6 ${HINT}`}>% no ideas yet</p>
              ))}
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
