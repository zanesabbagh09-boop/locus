"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import Avatar from "@/components/Avatar";
import FollowBar from "@/components/FollowBar";
import { IdeaPost, PaperCard } from "@/components/FeedCards";
import { listPublications, type PublicationSummary } from "@/lib/publications";
import { listIdeas, type Idea } from "@/lib/ideas";
import { getPublicProfile } from "@/lib/profile/avatar";
import { endorsementsFor } from "@/lib/social/endorse";
import { createClient } from "@/lib/supabase/client";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TAB = "border px-4 py-2.5 text-xs uppercase transition-colors";

// "NOV 26" this year, "NOV 26, 2025" before.
function shortDate(ms: number) {
  const d = new Date(ms);
  const thisYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString("en-US", thisYear ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" }).toUpperCase();
}

type Loaded = { name: string; bio: string | null; avatarUrl: string | null; papers: PublicationSummary[]; ideas: Idea[]; endorsed: number };

function ProfileContent() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<Loaded | null | undefined>(undefined); // undefined = loading, null = no one here
  const [tab, setTab] = useState<"papers" | "ideas">("papers");
  const [me, setMe] = useState<string | null>(null);

  useEffect(() => {
    createClient()
      .auth.getSession()
      .then(({ data: s }) => setMe(s.session?.user.id ?? null));
  }, []);

  useEffect(() => {
    if (!UUID.test(id)) {
      setData(null); // not a real id: don't even ask the database
      return;
    }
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
  }, [id]);

  const mine = me !== null && me === id;
  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader active={mine ? "profile" : undefined} />
      <section className="mx-auto max-w-[860px] px-6 pb-24 pt-14 lg:pt-20">
        {data === undefined && <p className="text-xs uppercase text-paper/50">Loading…</p>}
        {data === null && (
          <div>
            <h1 className="text-5xl font-semibold tracking-[-0.045em]">No one here.</h1>
            <Link href="/" className="mt-6 inline-block text-xs uppercase text-accent underline-offset-4 hover:underline">
              Back to Discover →
            </Link>
          </div>
        )}
        {data && (
          <>
            <div className="flex flex-wrap items-start gap-6 border-b border-paper/10 pb-10">
              <Avatar url={data.avatarUrl} name={data.name} size={96} />
              <div className="min-w-0 flex-1">
                <h1 className="text-4xl font-semibold uppercase leading-none tracking-[-0.03em] md:text-6xl">{data.name}</h1>
                {data.bio && <p className="mt-4 max-w-xl whitespace-pre-wrap text-base leading-7 text-paper/80">{data.bio}</p>}
                <p className="mt-5 text-xs uppercase text-accent">
                  {data.papers.length} paper{data.papers.length === 1 ? "" : "s"} · {data.ideas.length} idea{data.ideas.length === 1 ? "" : "s"} · {data.endorsed} endorsement
                  {data.endorsed === 1 ? "" : "s"} received
                </p>
                <FollowBar userId={id} me={me} />
              </div>
              {mine && (
                <Link href="/settings" className="border border-accent/50 px-3 py-2 text-xs uppercase text-accent transition-colors hover:bg-accent hover:text-ink">
                  Edit profile
                </Link>
              )}
            </div>

            <div className="flex gap-2 py-6">
              {(["papers", "ideas"] as const).map((t) => (
                <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)} className={`${TAB} ${tab === t ? "border-accent bg-accent text-ink" : "border-accent/50 text-accent hover:bg-accent hover:text-ink"}`}>
                  {t} ({t === "papers" ? data.papers.length : data.ideas.length})
                </button>
              ))}
            </div>

            {tab === "papers" &&
              (data.papers.length ? (
                data.papers.map((p) => <PaperCard key={p.id} publication={p} avatarUrl={data.avatarUrl ?? undefined} date={shortDate(p.publishedAt)} />)
              ) : (
                <p className="py-10 text-sm text-paper/50">No papers yet.</p>
              ))}
            {tab === "ideas" &&
              (data.ideas.length ? (
                data.ideas.map((i) => <IdeaPost key={i.id} idea={i} avatarUrl={data.avatarUrl ?? undefined} date={shortDate(i.createdAt)} />)
              ) : (
                <p className="py-10 text-sm text-paper/50">No ideas yet.</p>
              ))}
          </>
        )}
      </section>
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
