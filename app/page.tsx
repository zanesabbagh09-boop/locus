"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { listPublications, type PublicationSummary } from "@/lib/publications";
import { FIELDS } from "@/lib/fields";

function formatDate(ms: number) {
  return new Date(ms).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

export default function Home() {
  const [activeField, setActiveField] = useState<string>("ALL");
  const [publications, setPublications] = useState<PublicationSummary[] | null>(null); // null = loading
  const [failed, setFailed] = useState(false);

  // Reload whenever the field filter changes.
  useEffect(() => {
    let cancelled = false;
    setPublications(null);
    setFailed(false);
    listPublications(activeField === "ALL" ? undefined : activeField)
      .then((list) => !cancelled && setPublications(list))
      .catch(() => {
        if (!cancelled) {
          setFailed(true);
          setPublications([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeField]);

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

        {/* Publications */}
        {publications === null && (
          <p className="py-10 text-xs tracking-[0.15em] text-white/65">LOADING…</p>
        )}

        {publications !== null && publications.length === 0 && (
          <div className="border-b border-white/40 py-16">
            <p className="text-base leading-8 text-white/80">
              {failed
                ? "Publications could not be loaded. Please try again."
                : activeField === "ALL"
                  ? "Nothing has been published yet."
                  : `Nothing has been published in ${activeField} yet.`}
            </p>
            {!failed && (
              <Link
                href="/create"
                className="mt-4 inline-block text-sm font-medium underline underline-offset-4 transition-opacity hover:opacity-60"
              >
                Write the first one →
              </Link>
            )}
          </div>
        )}

        {publications?.map((publication) => (
          <article
            key={publication.id}
            className="grid gap-5 border-b border-white/40 py-10 md:grid-cols-[220px_minmax(0,1fr)] md:gap-12"
          >
            <div>
              <p className="text-xs font-medium tracking-[0.15em] text-white/75">
                {publication.field.toUpperCase()}
              </p>
              <p className="mt-5 text-sm text-white/75">{publication.authorName}</p>
              <p className="mt-1 text-xs leading-6 text-white/55">{formatDate(publication.publishedAt)}</p>
            </div>

            <div>
              <Link href={`/p/${publication.slug}`}>
                <h3 className="max-w-3xl text-3xl font-semibold leading-tight tracking-tight transition-opacity hover:opacity-80 md:text-4xl">
                  {publication.title}
                </h3>
              </Link>

              {publication.abstract && (
                <p className="mt-4 line-clamp-3 max-w-2xl text-base leading-8 text-white/80">
                  {publication.abstract}
                </p>
              )}

              <div className="mt-6">
                <Link
                  href={`/p/${publication.slug}`}
                  className="text-sm font-medium underline underline-offset-4 transition-opacity hover:opacity-60"
                >
                  Read publication →
                </Link>
              </div>
            </div>
          </article>
        ))}
      </section>

      <SiteFooter />
    </main>
  );
}