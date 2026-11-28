"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import MathText from "@/components/MathText";
import ReportLink from "@/components/ReportLink";
import PdfThumb from "@/components/PdfThumb";
import GraphView from "@/components/GraphView";
import PointCloud, { type CloudItem } from "@/components/PointCloud";
import { listPublications, type PublicationSummary } from "@/lib/publications";
import { listIdeas, deleteIdea, type Idea } from "@/lib/ideas";
import { createClient } from "@/lib/supabase/client";
import { FIELDS, fieldColor } from "@/lib/fields";

// One feed, two kinds of item.
type FeedItem =
  | { kind: "article"; id: string; date: number; publication: PublicationSummary }
  | { kind: "idea"; id: string; date: number; idea: Idea };

function fieldOf(item: FeedItem) {
  return item.kind === "article" ? item.publication.field : item.idea.field;
}

// "NOV 26" for this year, "NOV 26, 2025" for older posts.
function shortDate(ms: number) {
  const d = new Date(ms);
  const thisYear = d.getFullYear() === new Date().getFullYear();
  return d
    .toLocaleDateString("en-US", thisYear ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" })
    .toUpperCase();
}

const EYEBROW = "flex items-center gap-2 text-xs font-medium text-paper/50";
const BYLINE = "mt-3 text-xs text-paper/45";
const SMALL_LINK = "text-xs text-paper/55 underline underline-offset-4 transition-colors hover:text-paper";
const FILTER = "border px-4 py-2.5 text-xs transition-colors duration-200";
const FILTER_ON = "border-accent bg-accent text-ink";
const FILTER_OFF = "border-accent/50 text-accent hover:bg-accent hover:text-ink";

// The small colored dot for a field.
function FieldDot({ field }: { field: string }) {
  return <span aria-hidden="true" className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: fieldColor(field) }} />;
}

export default function Home() {
  const [activeField, setActiveField] = useState<string>("ALL");
  const [all, setAll] = useState<FeedItem[] | null>(null); // everything, newest first; null = loading
  const [failed, setFailed] = useState(false);
  const [myUserId, setMyUserId] = useState<string | null>(null); // to show Delete on your own ideas
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);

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

  const feed = all === null ? null : activeField === "ALL" ? all : all.filter((item) => fieldOf(item) === activeField);

  // What the point cloud draws: papers with their sections, ideas as single dots.
  const cloudItems = useMemo<CloudItem[]>(
    () =>
      (all ?? []).map((item) =>
        item.kind === "article"
          ? {
              id: item.id,
              field: item.publication.field,
              title: item.publication.title,
              sections: item.publication.sections,
              href: `/p/${item.publication.slug}`,
            }
          : {
              id: item.id,
              field: item.idea.field,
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

  return (
    <main className="min-h-screen bg-ink text-paper">
      <SiteHeader active="discover" />

      <section className="mx-auto max-w-[860px] px-6 pb-24 pt-10 lg:pt-14">
        <h1 className="text-6xl font-semibold leading-none tracking-[-0.045em] text-accent md:text-8xl lg:text-9xl">DISCOVER</h1>
        <p className="mt-6 max-w-xl text-xs uppercase leading-6 text-accent">
          Every dot is a section of a paper or an idea shared on locus. Hover to see it, click to read.
        </p>

        {all !== null && all.length > 0 && (
          <div className="mt-8 border-b border-paper/10 pb-8">
            <PointCloud items={cloudItems} activeField={activeField} onPickField={setActiveField} />
          </div>
        )}

        {/* Fields */}
        <div className="flex flex-wrap gap-2 border-b border-paper/10 py-6">
          {["ALL", ...FIELDS].map((field) => (
            <button
              key={field}
              aria-pressed={activeField === field}
              onClick={() => setActiveField(field)}
              className={`${FILTER} ${activeField === field ? FILTER_ON : FILTER_OFF}`}
            >
              {field.toUpperCase()}
            </button>
          ))}
        </div>

        {feed === null && <p className="py-10 text-xs text-paper/50">LOADING…</p>}

        {feed !== null && feed.length === 0 && (
          <div className="py-16">
            <p className="text-base leading-7 text-paper/70">
              {failed
                ? "Discover could not be loaded. Please try again."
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

        {feed?.map((item) =>
          item.kind === "article" ? (
            /* ---------- Paper ---------- */
            <article key={item.id} className="flex gap-6 border-b border-paper/10 py-7">
              <div className="min-w-0 flex-1">
                <p className={EYEBROW}>
                  <FieldDot field={item.publication.field} />
                  <span style={{ color: fieldColor(item.publication.field) }}>{item.publication.field.toUpperCase()}</span> · PAPER
                </p>
                <Link href={`/p/${item.publication.slug}`}>
                  <h2 className="mt-2 text-lg font-semibold leading-snug tracking-tight transition-opacity hover:opacity-80">
                    {item.publication.title}
                  </h2>
                </Link>
                {item.publication.abstract && (
                  <p className="mt-1.5 line-clamp-2 text-sm leading-6 text-paper/65">{item.publication.abstract}</p>
                )}
                <p className={BYLINE}>
                  {item.publication.authorName.toUpperCase()} · {shortDate(item.date)}
                </p>
              </div>
              {/* Same link as the title; hidden from keyboard/screen readers so it isn't announced twice. */}
              <Link
                href={`/p/${item.publication.slug}`}
                tabIndex={-1}
                aria-hidden="true"
                className="hidden shrink-0 gap-3 transition-opacity hover:opacity-85 sm:flex"
              >
                {item.publication.featuredGraph && (
                  <div className="hidden border border-dashed border-paper/25 md:block" style={{ width: 176, height: 110 }}>
                    <GraphView graph={item.publication.featuredGraph} color={fieldColor(item.publication.field)} width={174} height={108} compact />
                  </div>
                )}
                <PdfThumb url={item.publication.pdfUrl} />
              </Link>
            </article>
          ) : (
            /* ---------- Idea ---------- */
            <article key={item.id} className="border-b border-paper/10 py-7">
              <p className={EYEBROW}>
                <FieldDot field={item.idea.field} />
                <span style={{ color: fieldColor(item.idea.field) }}>{item.idea.field.toUpperCase()}</span> · IDEA
              </p>
              <MathText text={item.idea.body} className="mt-2 text-base leading-7" />
              <p className={BYLINE}>
                {item.idea.authorName.toUpperCase()} · {shortDate(item.date)}
              </p>

              {myUserId !== item.idea.authorId && (
                <div className="mt-3">
                  <ReportLink kind="idea" targetId={item.id} />
                </div>
              )}

              {myUserId === item.idea.authorId && (
                <div className="mt-3 flex gap-5">
                  {confirmingDeleteId === item.id ? (
                    <>
                      <button onClick={() => removeIdea(item.id)} className={SMALL_LINK}>
                        Delete permanently
                      </button>
                      <button onClick={() => setConfirmingDeleteId(null)} className={SMALL_LINK}>
                        Keep it
                      </button>
                    </>
                  ) : (
                    <button onClick={() => setConfirmingDeleteId(item.id)} className={SMALL_LINK}>
                      Delete
                    </button>
                  )}
                </div>
              )}
            </article>
          ),
        )}
      </section>

      <SiteFooter />
    </main>
  );
}
