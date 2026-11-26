"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import MathText from "@/components/MathText";
import ReportLink from "@/components/ReportLink";
import { listPublications, type PublicationSummary } from "@/lib/publications";
import { listIdeas, deleteIdea, type Idea } from "@/lib/ideas";
import { createClient } from "@/lib/supabase/client";
import { FIELDS } from "@/lib/fields";

// One feed, two kinds of item.
type FeedItem =
  | { kind: "article"; id: string; date: number; publication: PublicationSummary }
  | { kind: "idea"; id: string; date: number; idea: Idea };

function formatDate(ms: number) {
  return new Date(ms).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

const TEXT_LINK = "text-sm font-medium underline underline-offset-4 transition-opacity hover:opacity-60";

export default function Home() {
  const [activeField, setActiveField] = useState<string>("ALL");
  const [feed, setFeed] = useState<FeedItem[] | null>(null); // null = loading
  const [failed, setFailed] = useState(false);
  const [myUserId, setMyUserId] = useState<string | null>(null); // to show Delete on your own ideas
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);

  useEffect(() => {
    createClient()
      .auth.getSession()
      .then(({ data }) => setMyUserId(data.session?.user.id ?? null));
  }, []);

  async function load(field: string) {
    const f = field === "ALL" ? undefined : field;
    // Fetch articles and ideas at the same time.
    const [publications, ideas] = await Promise.all([listPublications(f), listIdeas(f)]);
    const items: FeedItem[] = [
      ...publications.map((p) => ({ kind: "article" as const, id: p.id, date: p.publishedAt, publication: p })),
      ...ideas.map((i) => ({ kind: "idea" as const, id: i.id, date: i.createdAt, idea: i })),
    ];
    return items.sort((a, b) => b.date - a.date); // newest first
  }

  useEffect(() => {
    let cancelled = false;
    setFeed(null);
    setFailed(false);
    load(activeField)
      .then((items) => !cancelled && setFeed(items))
      .catch(() => {
        if (!cancelled) {
          setFailed(true);
          setFeed([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeField]);

  async function removeIdea(id: string) {
    await deleteIdea(id);
    setConfirmingDeleteId(null);
    setFeed((items) => items?.filter((item) => item.id !== id) ?? null);
  }

  return (
    <main className="min-h-screen bg-[#111184] text-white">
      <SiteHeader active="discover" />

      {/* Introduction */}
      <section className="mx-auto max-w-[1500px] px-6 py-20 lg:px-12 lg:py-28">
        <p className="mb-6 text-xs font-medium tracking-[0.25em] text-white/65">THEOREM / DISCOVER</p>
        <h1 className="max-w-4xl text-5xl font-semibold leading-[1.06] tracking-[-0.045em] md:text-7xl">
          Research without boundaries.
        </h1>
        <p className="mt-7 max-w-xl text-base leading-8 text-white/80 md:text-lg">
          Explore ideas, challenge existing work, and discover new perspectives across mathematics,
          science, and beyond.
        </p>
      </section>

      {/* Discovery Feed */}
      <section className="mx-auto max-w-[1500px] px-6 pb-24 lg:px-12">
        <div className="flex flex-wrap items-end justify-between gap-5 border-b border-white pb-6">
          <div>
            <p className="mb-4 text-xs font-medium tracking-[0.25em] text-white/65">THEOREM / PUBLICATIONS</p>
            <h2 className="text-4xl font-semibold tracking-tight md:text-5xl">Discover</h2>
          </div>
          <p className="text-xs tracking-wide text-white/65">IDEAS · RESEARCH · DISCOVERY</p>
        </div>

        {/* Fields */}
        <div className="flex flex-wrap gap-2 border-b border-white/40 py-5">
          {["ALL", ...FIELDS].map((field) => (
            <button
              key={field}
              onClick={() => setActiveField(field)}
              className={`border px-4 py-2.5 text-xs transition-colors duration-200 ${
                activeField === field
                  ? "border-white bg-white text-[#111184]"
                  : "border-white/50 text-white hover:bg-white hover:text-[#111184]"
              }`}
            >
              {field.toUpperCase()}
            </button>
          ))}
        </div>

        {feed === null && <p className="py-10 text-xs tracking-[0.15em] text-white/65">LOADING…</p>}

        {feed !== null && feed.length === 0 && (
          <div className="border-b border-white/40 py-16">
            <p className="text-base leading-8 text-white/80">
              {failed
                ? "Discover could not be loaded. Please try again."
                : activeField === "ALL"
                  ? "Nothing has been shared yet."
                  : `Nothing has been shared in ${activeField} yet.`}
            </p>
            {!failed && (
              <Link href="/publish" className={`mt-4 inline-block ${TEXT_LINK}`}>
                Share the first one →
              </Link>
            )}
          </div>
        )}

        {feed?.map((item) =>
          item.kind === "article" ? (
            /* ---------- Article ---------- */
            <article
              key={item.id}
              className="grid gap-5 border-b border-white/40 py-10 md:grid-cols-[220px_minmax(0,1fr)] md:gap-12"
            >
              <div>
                <p className="text-xs font-medium tracking-[0.15em] text-white/75">
                  {item.publication.field.toUpperCase()}
                </p>
                <p className="mt-3 text-sm text-white">ARTICLE</p>
                <p className="mt-5 text-sm text-white/75">{item.publication.authorName}</p>
                <p className="mt-1 text-xs leading-6 text-white/55">{formatDate(item.date)}</p>
              </div>

              <div>
                <Link href={`/p/${item.publication.slug}`}>
                  <h3 className="max-w-3xl text-3xl font-semibold leading-tight tracking-tight transition-opacity hover:opacity-80 md:text-4xl">
                    {item.publication.title}
                  </h3>
                </Link>
                {item.publication.abstract && (
                  <p className="mt-4 line-clamp-3 max-w-2xl text-base leading-8 text-white/80">
                    {item.publication.abstract}
                  </p>
                )}
                <div className="mt-6">
                  <Link href={`/p/${item.publication.slug}`} className={TEXT_LINK}>
                    Read publication →
                  </Link>
                </div>
              </div>
            </article>
          ) : (
            /* ---------- Idea ---------- */
            <article
              key={item.id}
              className="grid gap-5 border-b border-white/40 py-10 md:grid-cols-[220px_minmax(0,1fr)] md:gap-12"
            >
              <div>
                <p className="text-xs font-medium tracking-[0.15em] text-white/75">
                  {item.idea.field.toUpperCase()}
                </p>
                <p className="mt-3 text-sm text-white">IDEA</p>
                <p className="mt-5 text-sm text-white/75">{item.idea.authorName}</p>
                <p className="mt-1 text-xs leading-6 text-white/55">{formatDate(item.date)}</p>
              </div>

              <div>
                <MathText text={item.idea.body} className="max-w-3xl text-lg leading-9 md:text-xl" />

                {myUserId !== item.idea.authorId && (
                  <div className="mt-6">
                    <ReportLink kind="idea" targetId={item.id} />
                  </div>
                )}

                {myUserId === item.idea.authorId && (
                  <div className="mt-6 flex gap-6">
                    {confirmingDeleteId === item.id ? (
                      <>
                        <button onClick={() => removeIdea(item.id)} className={TEXT_LINK}>
                          Delete permanently
                        </button>
                        <button onClick={() => setConfirmingDeleteId(null)} className={TEXT_LINK}>
                          Keep it
                        </button>
                      </>
                    ) : (
                      <button onClick={() => setConfirmingDeleteId(item.id)} className={TEXT_LINK}>
                        Delete
                      </button>
                    )}
                  </div>
                )}
              </div>
            </article>
          )
        )}
      </section>

      <SiteFooter />
    </main>
  );
}